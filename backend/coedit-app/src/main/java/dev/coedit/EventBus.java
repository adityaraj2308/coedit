package dev.coedit;

import com.fasterxml.jackson.databind.ObjectMapper;
import io.micrometer.core.instrument.MeterRegistry;
import java.util.*;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.function.Consumer;
import org.springframework.context.annotation.Bean;
import org.springframework.data.redis.connection.RedisConnectionFactory;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.listener.*;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.*;

@Component
public class EventBus {
  public record Event(UUID documentId, String type, Map<String, Object> payload) {}

  private final StringRedisTemplate redis;
  private final ObjectMapper json;
  private final MeterRegistry metrics;
  final List<Consumer<Event>> listeners = new CopyOnWriteArrayList<>();

  EventBus(StringRedisTemplate redis, ObjectMapper json, MeterRegistry metrics) {
    this.redis = redis;
    this.json = json;
    this.metrics = metrics;
  }

  @Bean
  RedisMessageListenerContainer collaborationSubscription(RedisConnectionFactory connection) {
    var container = new RedisMessageListenerContainer();
    container.setConnectionFactory(connection);
    container.addMessageListener(
        (message, pattern) -> {
          try {
            Event event = json.readValue(message.getBody(), Event.class);
            listeners.forEach(listener -> listener.accept(event));
          } catch (Exception e) {
            metrics.counter("collaboration_errors_total", "stage", "redis_receive").increment();
          }
        },
        new ChannelTopic("coedit:events:v1"));
    return container;
  }

  public void dirty(UUID doc) {
    publish(new Event(doc, "DIRTY", Map.of()));
  }

  public void publish(Event event) {
    listeners.forEach(listener -> listener.accept(event));
    try {
      redis.convertAndSend("coedit:events:v1", json.writeValueAsString(event));
    } catch (Exception e) {
      metrics
          .counter("collaboration_errors_total", "stage", "redis_publish")
          .increment(); /* Durable anti-entropy repairs this loss. */
    }
  }

  public void afterCommit(UUID doc, String type) {
    if (TransactionSynchronizationManager.isSynchronizationActive())
      TransactionSynchronizationManager.registerSynchronization(
          new TransactionSynchronization() {
            public void afterCommit() {
              publish(new Event(doc, type, Map.of()));
            }
          });
    else publish(new Event(doc, type, Map.of()));
  }
}
