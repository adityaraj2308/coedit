package dev.coedit;

import static org.springframework.http.HttpStatus.*;

import io.micrometer.core.instrument.MeterRegistry;
import java.nio.charset.StandardCharsets;
import java.util.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mail.MailException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class AccountTokens {
  private final JdbcTemplate db;
  private final AccountMail mail;
  private final PasswordEncoder passwords;
  private final MeterRegistry metrics;
  private final int verifyMinutes, resetMinutes;

  public AccountTokens(
      JdbcTemplate db,
      AccountMail mail,
      PasswordEncoder passwords,
      MeterRegistry metrics,
      @Value("${coedit.verify-minutes:1440}") int verifyMinutes,
      @Value("${coedit.reset-minutes:30}") int resetMinutes) {
    if (verifyMinutes < 1 || verifyMinutes > 10080 || resetMinutes < 1 || resetMinutes > 60)
      throw new IllegalArgumentException("Invalid account token lifetimes");
    this.db = db;
    this.mail = mail;
    this.passwords = passwords;
    this.metrics = metrics;
    this.verifyMinutes = verifyMinutes;
    this.resetMinutes = resetMinutes;
  }

  static String email(String value) {
    return value.strip().toLowerCase(Locale.ROOT);
  }

  static void validatePassword(String password) {
    if (password == null
        || password.length() < 11
        || password.getBytes(StandardCharsets.UTF_8).length > 72)
      throw new ResponseStatusException(
          BAD_REQUEST, "Use at least 11 characters and at most 72 UTF-8 bytes");
  }

  @Transactional
  public void request(String address, String purpose) {
    if (!Set.of("verify", "reset").contains(purpose))
      throw new IllegalArgumentException("Token purpose");
    var users =
        db.queryForList(
            "select id,email,email_verified from users where email=? and deleted_at is null for"
                + " update",
            email(address));
    if (users.isEmpty()) return;
    var user = users.getFirst();
    if (purpose.equals("verify") && Boolean.TRUE.equals(user.get("email_verified"))) return;
    // The selected column is a constant, never user input. This cooldown is shared by all nodes.
    String column = purpose.equals("verify") ? "verification_sent_at" : "reset_sent_at";
    if (db.update(
            "update users set "
                + column
                + "=now() where id=? and ("
                + column
                + " is null or "
                + column
                + "<now()-interval '60 seconds')",
            user.get("id"))
        == 0) return;
    String token = WorkspaceController.token();
    db.update(
        "insert into account_tokens(token_hash,user_id,purpose,expires_at) values(?,?,?,now()+(? *"
            + " interval '1 minute')) on conflict(user_id,purpose) do update set"
            + " token_hash=excluded.token_hash,expires_at=excluded.expires_at",
        WorkspaceController.hash(token),
        user.get("id"),
        purpose,
        purpose.equals("verify") ? verifyMinutes : resetMinutes);
    try {
      mail.send((String) user.get("email"), purpose, token);
    } catch (MailException failed) {
      // Keep the account and permit a retry after the cooldown. Never log provider
      // exceptions/tokens.
      metrics.counter("account_email_delivery_failures", "purpose", purpose).increment();
    }
  }

  @Transactional
  public void verify(String token) {
    UUID user = consume(token, "verify");
    db.update("update users set email_verified=true where id=?", user);
  }

  @Transactional
  public void reset(String token, String password) {
    validatePassword(password);
    UUID user = consume(token, "reset");
    db.update(
        "update users set password_hash=?,session_version=session_version+1 where id=?",
        passwords.encode(password),
        user);
    // A password reset deliberately does not bypass mandatory verification.
  }

  private UUID consume(String token, String purpose) {
    if (token == null || !token.matches("[A-Za-z0-9_-]{43}")) throw invalid();
    String hash = WorkspaceController.hash(token);
    // Consistent user-first locking serializes resend and consume across nodes.
    var rows =
        db.queryForList(
            "select u.id from users u join account_tokens t on t.user_id=u.id where t.token_hash=?"
                + " and t.purpose=? for update of u",
            hash,
            purpose);
    if (rows.isEmpty()
        || db.update(
                "delete from account_tokens where token_hash=? and purpose=? and expires_at>now()",
                hash,
                purpose)
            != 1) throw invalid();
    return (UUID) rows.getFirst().get("id");
  }

  private ResponseStatusException invalid() {
    return new ResponseStatusException(
        BAD_REQUEST,
        "This link is invalid, expired or already used. Request a new link, or log in if already"
            + " verified.");
  }
}
