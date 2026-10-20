package dev.coedit;

import com.nimbusds.jose.jwk.source.ImmutableSecret;
import jakarta.servlet.*;
import jakarta.servlet.http.*;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.time.*;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.*;
import org.springframework.security.oauth2.server.resource.web.BearerTokenResolver;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.web.filter.OncePerRequestFilter;

@Configuration
public class SecurityConfig {
  @Bean
  PasswordEncoder passwords() {
    return new BCryptPasswordEncoder(12);
  }

  @Bean
  SecretKeySpec key(@Value("${coedit.jwt-secret}") String secret) {
    if (secret.length() < 32)
      throw new IllegalStateException("JWT_SECRET must contain at least 32 random characters");
    return new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256");
  }

  @Bean
  JwtEncoder encoder(SecretKeySpec key) {
    return new NimbusJwtEncoder(new ImmutableSecret<>(key));
  }

  @Bean
  JwtDecoder decoder(SecretKeySpec key, JdbcTemplate db) {
    NimbusJwtDecoder decoder =
        NimbusJwtDecoder.withSecretKey(key).macAlgorithm(MacAlgorithm.HS256).build();
    decoder.setJwtValidator(JwtValidators.createDefaultWithIssuer("coedit"));
    return token -> {
      Jwt jwt = decoder.decode(token);
      try {
        Number version = jwt.getClaim("session_version");
        var rows =
            db.queryForList(
                "select email_verified,session_version from users where id=? and deleted_at is"
                    + " null",
                UUID.fromString(jwt.getSubject()));
        if (version == null
            || rows.isEmpty()
            || !Boolean.TRUE.equals(rows.getFirst().get("email_verified"))
            || version.longValue() != ((Number) rows.getFirst().get("session_version")).longValue())
          throw new BadJwtException("Session is no longer valid");
      } catch (IllegalArgumentException e) {
        throw new BadJwtException("Invalid session");
      }
      return jwt;
    };
  }

  static String token(HttpServletRequest request) {
    String path = request.getRequestURI();
    if (Set.of(
                "/api/auth/login",
                "/api/auth/register",
                "/api/auth/verify-email",
                "/api/auth/resend-verification",
                "/api/auth/forgot-password",
                "/api/auth/reset-password")
            .contains(path)
        || path.startsWith("/api/public/")) return null;
    String bearer = request.getHeader("Authorization");
    if (bearer != null && bearer.startsWith("Bearer ")) return bearer.substring(7);
    if (request.getCookies() != null)
      for (Cookie c : request.getCookies())
        if (c.getName().equals("coedit_session")) return c.getValue();
    return null;
  }

  @Bean
  SecurityFilterChain security(HttpSecurity http, @Value("${coedit.origin}") String origin)
      throws Exception {
    http.csrf(csrf -> csrf.disable())
        .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
        .authorizeHttpRequests(
            a ->
                a.requestMatchers(
                        "/api/auth/register",
                        "/api/auth/login",
                        "/api/auth/verify-email",
                        "/api/auth/resend-verification",
                        "/api/auth/forgot-password",
                        "/api/auth/reset-password",
                        "/api/public/**",
                        "/actuator/health/**",
                        "/actuator/prometheus")
                    .permitAll()
                    .anyRequest()
                    .authenticated())
        .oauth2ResourceServer(
            o -> o.bearerTokenResolver((BearerTokenResolver) SecurityConfig::token).jwt(j -> {}))
        .headers(
            h ->
                h.contentSecurityPolicy(
                    c -> c.policyDirectives("default-src 'none'; frame-ancestors 'none'")))
        .addFilterBefore(new GuardFilter(origin), UsernamePasswordAuthenticationFilter.class);
    return http.build();
  }

  static class GuardFilter extends OncePerRequestFilter {
    record Bucket(long minute, int count) {}

    private final Map<String, Bucket> buckets = new ConcurrentHashMap<>();
    private final String origin;

    GuardFilter(String origin) {
      this.origin = origin;
    }

    protected void doFilterInternal(
        HttpServletRequest req, HttpServletResponse res, FilterChain chain)
        throws IOException, ServletException {
      String method = req.getMethod(), received = req.getHeader("Origin");
      boolean write = !Set.of("GET", "HEAD", "OPTIONS").contains(method);
      if (write
          && ((received != null && !origin.equals(received))
              || (received == null
                  && req.getHeader("Cookie") != null
                  && req.getHeader("Authorization") == null))) {
        res.setStatus(403);
        return;
      }
      long minute = System.currentTimeMillis() / 60000;
      if (buckets.size() >= 10000) buckets.entrySet().removeIf(e -> e.getValue().minute() < minute);
      String key =
          req.getRemoteAddr()
              + ":"
              + ((req.getRequestURI().startsWith("/api/auth")
                      || req.getRequestURI().equals("/api/account"))
                  ? "auth"
                  : "api");
      if (buckets.size() >= 10000 && !buckets.containsKey(key)) {
        res.setStatus(429);
        return;
      }
      Bucket b =
          buckets.compute(
              key,
              (k, v) ->
                  v == null || v.minute() != minute
                      ? new Bucket(minute, 1)
                      : new Bucket(minute, v.count() + 1));
      int limit = key.endsWith("auth") ? 30 : 1200;
      if (b.count() > limit) {
        res.setHeader("Retry-After", "60");
        res.setStatus(429);
        return;
      }
      if (req.getContentLengthLong() > 262144) {
        res.setStatus(413);
        return;
      }
      res.setHeader("X-Request-Id", UUID.randomUUID().toString());
      if (write) {
        byte[] body = req.getInputStream().readNBytes(262145);
        if (body.length > 262144) {
          res.setStatus(413);
          return;
        }
        var wrapped =
            new HttpServletRequestWrapper(req) {
              public ServletInputStream getInputStream() {
                var input = new ByteArrayInputStream(body);
                return new ServletInputStream() {
                  public int read() {
                    return input.read();
                  }

                  public boolean isFinished() {
                    return input.available() == 0;
                  }

                  public boolean isReady() {
                    return true;
                  }

                  public void setReadListener(ReadListener listener) {
                    throw new UnsupportedOperationException("Synchronous request body");
                  }
                };
              }

              public BufferedReader getReader() {
                return new BufferedReader(
                    new InputStreamReader(getInputStream(), StandardCharsets.UTF_8));
              }
            };
        chain.doFilter(wrapped, res);
        return;
      }
      chain.doFilter(req, res);
    }
  }
}
