package dev.coedit;

import com.fasterxml.jackson.databind.*;
import dev.coedit.crdt.Operation;
import io.micrometer.core.instrument.MeterRegistry;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.web.socket.*;
import org.springframework.web.socket.config.annotation.*;
import org.springframework.web.socket.handler.*;

@Configuration
@EnableWebSocket
public class CollaborationSocket extends TextWebSocketHandler implements WebSocketConfigurer {
  static final class Client {
    final WebSocketSession session;
    final UUID user;
    final String name, token;
    volatile UUID document;
    long minute = 0;
    int messages = 0;

    Client(WebSocketSession session, JwtAuthenticationToken auth) {
      this.session = new ConcurrentWebSocketSessionDecorator(session, 5000, 262144);
      this.user = UUID.fromString(auth.getName());
      this.name = auth.getToken().getClaimAsString("name");
      this.token = auth.getToken().getTokenValue();
    }
  }

  final Map<String, Client> clients = new ConcurrentHashMap<>();
  final ObjectMapper json;
  final DocumentStore store;
  final Access access;
  final EventBus events;
  final JwtDecoder decoder;
  final MeterRegistry metrics;
  final String origin;
  final int maxSessions;

  CollaborationSocket(
      ObjectMapper json,
      DocumentStore store,
      Access access,
      EventBus events,
      JwtDecoder decoder,
      MeterRegistry metrics,
      @Value("${coedit.origin}") String origin,
      @Value("${coedit.max-sessions-per-user:12}") int maxSessions) {
    this.json = json;
    this.store = store;
    this.access = access;
    this.events = events;
    this.decoder = decoder;
    this.metrics = metrics;
    this.origin = origin;
    this.maxSessions = maxSessions;
    events.listeners.add(this::broadcast);
    metrics.gauge("active_websocket_connections", clients, Map::size);
    metrics.gauge(
        "active_collaboration_sessions",
        clients,
        c -> c.values().stream().filter(x -> x.document != null).count());
  }

  public void registerWebSocketHandlers(WebSocketHandlerRegistry registry) {
    registry.addHandler(this, "/ws").setAllowedOrigins(origin);
  }

  public synchronized void afterConnectionEstablished(WebSocketSession session) throws Exception {
    if (!(session.getPrincipal() instanceof JwtAuthenticationToken auth)
        || clients.size() >= 5000) {
      session.close(CloseStatus.POLICY_VIOLATION);
      return;
    }
    UUID user = UUID.fromString(auth.getName());
    if (clients.values().stream().filter(c -> c.user.equals(user)).count() >= maxSessions) {
      session.close(CloseStatus.POLICY_VIOLATION);
      return;
    }
    session.setTextMessageSizeLimit(262144);
    clients.put(session.getId(), new Client(session, auth));
    metrics.counter("reconnect_total").increment();
  }

  protected void handleTextMessage(WebSocketSession raw, TextMessage message) {
    Client c = clients.get(raw.getId());
    if (c == null) return;
    long started = System.nanoTime();
    synchronized (c) {
      try {
        decoder.decode(c.token);
        long minute = System.currentTimeMillis() / 60000;
        if (c.minute != minute) {
          c.minute = minute;
          c.messages = 0;
        }
        if (++c.messages > 1800) throw new IllegalArgumentException("Rate limit");
        JsonNode frame = json.readTree(message.getPayload());
        if (frame.path("version").asInt() != 1)
          throw new IllegalArgumentException("Unsupported protocol version");
        String type = frame.path("type").asText();
        JsonNode payload = frame.path("payload");
        if (type.equals("JOIN_DOCUMENT")) {
          UUID doc = UUID.fromString(frame.path("documentId").asText());
          access.require(doc, c.user, "read");
          if (c.document != null && !doc.equals(c.document)) leave(c);
          c.document = doc;
          send(c, "SYNC_RESPONSE", store.sync(doc, c.user, payload.path("after").asLong()));
          return;
        }
        if (c.document == null || !c.document.toString().equals(frame.path("documentId").asText()))
          throw new IllegalArgumentException("Join the document first");
        access.require(c.document, c.user, "read");
        switch (type) {
          case "SYNC_REQUEST" ->
              send(
                  c,
                  "SYNC_RESPONSE",
                  store.sync(c.document, c.user, payload.path("after").asLong()));
          case "CRDT_OPERATION" -> {
            List<Operation> ops =
                json.readerForListOf(Operation.class).readValue(payload.path("operations"));
            var accepted = store.append(c.document, c.user, ops);
            send(c, "OPERATION_ACK", accepted);
            events.dirty(c.document);
          }
          case "PRESENCE_UPDATE", "CURSOR_UPDATE" -> {
            String block = payload.path("block").asText("");
            String anchor = payload.path("anchor").asText("");
            String focus = payload.path("focus").asText("");
            if (block.length() > 100 || anchor.length() > 100 || focus.length() > 100)
              throw new IllegalArgumentException("Invalid cursor");
            events.publish(
                new EventBus.Event(
                    c.document,
                    "PRESENCE_UPDATE",
                    Map.of(
                        "session",
                        raw.getId(),
                        "userId",
                        c.user,
                        "name",
                        c.name,
                        "block",
                        block,
                        "anchor",
                        anchor,
                        "focus",
                        focus,
                        "expiresAt",
                        System.currentTimeMillis() + 30000)));
          }
          case "LEAVE_DOCUMENT" -> {
            leave(c);
            c.document = null;
          }
          default -> throw new IllegalArgumentException("Unknown message type");
        }
      } catch (Exception e) {
        metrics.counter("collaboration_errors_total", "stage", "websocket").increment();
        send(
            c,
            "ERROR",
            Map.of(
                "code",
                "REQUEST_REJECTED",
                "message",
                "Request rejected. Check access, connection, or operation data."));
      } finally {
        metrics
            .timer("websocket_message_latency")
            .record(System.nanoTime() - started, java.util.concurrent.TimeUnit.NANOSECONDS);
      }
    }
  }

  void send(Client c, String type, Object payload) {
    send(c, c.document, type, payload);
  }

  void send(Client c, UUID document, String type, Object payload) {
    try {
      Map<String, Object> frame = new HashMap<>();
      frame.put("version", 1);
      frame.put("type", type);
      frame.put("documentId", document);
      frame.put("payload", payload);
      c.session.sendMessage(new TextMessage(json.writeValueAsString(frame)));
    } catch (Exception e) {
      try {
        c.session.close(CloseStatus.SERVER_ERROR);
      } catch (Exception ignored) {
      }
    }
  }

  private void broadcast(EventBus.Event event) {
    for (Client c : clients.values())
      if (event.documentId().equals(c.document))
        try {
          decoder.decode(c.token);
          access.require(event.documentId(), c.user, "read");
          send(c, event.documentId(), event.type(), event.payload());
        } catch (Exception denied) {
          try {
            c.session.close(CloseStatus.POLICY_VIOLATION);
          } catch (Exception ignored) {
          }
        }
  }

  private void leave(Client c) {
    if (c.document != null)
      events.publish(
          new EventBus.Event(
              c.document, "PRESENCE_UPDATE", Map.of("session", c.session.getId(), "expiresAt", 0)));
  }

  public void afterConnectionClosed(WebSocketSession session, CloseStatus status) {
    Client c = clients.remove(session.getId());
    if (c != null) leave(c);
  }

  public void handleTransportError(WebSocketSession session, Throwable exception) throws Exception {
    session.close(CloseStatus.SERVER_ERROR);
  }

  @Scheduled(fixedDelay = 15000)
  void expire() {
    for (Client c : clients.values())
      try {
        decoder.decode(c.token);
      } catch (Exception e) {
        try {
          c.session.close(CloseStatus.POLICY_VIOLATION);
        } catch (Exception ignored) {
        }
      }
  }
}
