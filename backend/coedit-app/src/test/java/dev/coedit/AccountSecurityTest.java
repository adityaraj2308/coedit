package dev.coedit;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import java.time.Instant;
import java.util.*;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.*;
import org.springframework.transaction.support.TransactionSynchronizationManager;

class AccountSecurityTest {
  @Test
  void tokensAreRandomAndOnlyHashesMatch() {
    Set<String> unique = new HashSet<>();
    for (int i = 0; i < 1000; i++) {
      String token = WorkspaceController.token();
      assertTrue(token.matches("[A-Za-z0-9_-]{43}"));
      assertTrue(unique.add(token));
      assertEquals(64, WorkspaceController.hash(token).length());
      assertNotEquals(token, WorkspaceController.hash(token));
    }
  }

  @Test
  void passwordPolicyCountsUtf8Bytes() {
    AccountTokens.validatePassword("a".repeat(11));
    assertThrows(RuntimeException.class, () -> AccountTokens.validatePassword("a".repeat(10)));
    AccountTokens.validatePassword("a".repeat(72));
    assertThrows(RuntimeException.class, () -> AccountTokens.validatePassword("short"));
    assertThrows(RuntimeException.class, () -> AccountTokens.validatePassword("🙂".repeat(19)));
    assertEquals("person@example.test", AccountTokens.email(" Person@Example.test "));
  }

  @Test
  void decoderRejectsUnverifiedRevokedAndLegacySessions() {
    JdbcTemplate db = mock(JdbcTemplate.class);
    SecurityConfig config = new SecurityConfig();
    var key = config.key("test-only-long-random-placeholder-key-12345");
    var encoder = config.encoder(key);
    var decoder = config.decoder(key, db);
    UUID id = UUID.randomUUID();
    when(db.queryForList(
            "select email_verified,session_version from users where id=? and deleted_at is null",
            id))
        .thenReturn(List.of(Map.of("email_verified", true, "session_version", 2L)));
    String valid = jwt(encoder, id, 2L);
    assertEquals(id.toString(), decoder.decode(valid).getSubject());
    assertThrows(JwtException.class, () -> decoder.decode(jwt(encoder, id, 1L)));
    assertThrows(JwtException.class, () -> decoder.decode(jwt(encoder, id, null)));
    when(db.queryForList(
            "select email_verified,session_version from users where id=? and deleted_at is null",
            id))
        .thenReturn(List.of(Map.of("email_verified", false, "session_version", 2L)));
    assertThrows(JwtException.class, () -> decoder.decode(valid));
    when(db.queryForList(
            "select email_verified,session_version from users where id=? and deleted_at is null",
            id))
        .thenReturn(List.of());
    assertThrows(JwtException.class, () -> decoder.decode(valid));
  }

  @Test
  void mailUsesConfiguredOriginAndFragmentToken() {
    var sender = mock(JavaMailSender.class);
    new SmtpAccountMail(
            sender,
            Runnable::run,
            new SimpleMeterRegistry(),
            "CoEdit <sender@example.test>",
            "https://app.example.test/")
        .send("reader@example.test", "verify", "test-token");
    var message = ArgumentCaptor.forClass(SimpleMailMessage.class);
    verify(sender).send(message.capture());
    assertTrue(
        message.getValue().getText().contains("https://app.example.test/#verify/test-token"));
    assertEquals("reader@example.test", message.getValue().getTo()[0]);
  }

  @Test
  void productionConfigurationFailsClosed() {
    assertDoesNotThrow(
        () ->
            new ProductionSafety(
                true, "https://coedit.example", true, false, "smtp.example", true));
    assertThrows(
        IllegalStateException.class,
        () -> new ProductionSafety(true, "http://localhost:8088", false, false, "mailpit", false));
    assertThrows(
        IllegalStateException.class,
        () -> new ProductionSafety(true, "https://coedit.example", true, true, "mailpit", false));
  }

  @Test
  void emailIsDeferredUntilCommit() {
    var sender = mock(JavaMailSender.class);
    var mail =
        new SmtpAccountMail(
            sender,
            Runnable::run,
            new SimpleMeterRegistry(),
            "sender@example.test",
            "https://coedit.example");
    TransactionSynchronizationManager.initSynchronization();
    try {
      mail.send("reader@example.test", "verify", "test-token");
      verifyNoInteractions(sender);
      for (var sync : TransactionSynchronizationManager.getSynchronizations()) sync.afterCommit();
      verify(sender).send(any(SimpleMailMessage.class));
    } finally {
      TransactionSynchronizationManager.clearSynchronization();
    }
  }

  @Test
  void deliveryFailureIsCountedWithoutExposingProviderError() {
    var sender = mock(JavaMailSender.class);
    doThrow(new org.springframework.mail.MailSendException("sensitive provider detail"))
        .when(sender)
        .send(any(SimpleMailMessage.class));
    var metrics = new SimpleMeterRegistry();
    assertDoesNotThrow(
        () ->
            new SmtpAccountMail(
                    sender, Runnable::run, metrics, "sender@example.test", "https://coedit.example")
                .send("reader@example.test", "reset", "test-token"));
    assertEquals(
        1.0, metrics.counter("account_email_delivery_failures", "purpose", "reset").count());
  }

  private String jwt(JwtEncoder encoder, UUID id, Long version) {
    var claims =
        JwtClaimsSet.builder()
            .issuer("coedit")
            .subject(id.toString())
            .issuedAt(Instant.now())
            .expiresAt(Instant.now().plusSeconds(60));
    if (version != null) claims.claim("session_version", version);
    return encoder
        .encode(
            JwtEncoderParameters.from(JwsHeader.with(MacAlgorithm.HS256).build(), claims.build()))
        .getTokenValue();
  }
}
