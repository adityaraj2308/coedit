package dev.coedit;

import static org.springframework.http.HttpStatus.*;

import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.time.*;
import java.util.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseCookie;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.*;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/auth")
public class AuthController {
  record Credentials(
      @Email @NotBlank @Size(max = 254) String email,
      @NotBlank @Size(min = 11, max = 72) String password,
      @Size(max = 80) String name) {}

  record LoginCredentials(
      @Email @NotBlank @Size(max = 254) String email,
      @NotEmpty @Size(max = 4096) String password) {}

  @Value("${coedit.signup-enabled:true}")
  boolean signupEnabled = true;

  final JdbcTemplate db;
  final PasswordEncoder passwords;
  final JwtEncoder encoder;
  final boolean secure;
  final AccountTokens tokens;

  AuthController(
      JdbcTemplate db,
      PasswordEncoder passwords,
      JwtEncoder encoder,
      AccountTokens tokens,
      @Value("${coedit.cookie-secure}") boolean secure) {
    this.db = db;
    this.tokens = tokens;
    this.passwords = passwords;
    this.encoder = encoder;
    this.secure = secure;
  }

  @PostMapping("/register")
  @Transactional
  public Map<String, Object> register(@Valid @RequestBody Credentials c, HttpServletResponse res) {
    if (!signupEnabled)
      throw new ResponseStatusException(
          FORBIDDEN, "Registration is not open yet. Please contact the workspace administrator.");
    AccountTokens.validatePassword(c.password());
    if (c.name() == null || c.name().isBlank())
      throw new ResponseStatusException(BAD_REQUEST, "Name required");
    UUID id = UUID.randomUUID();
    int rows =
        db.update(
            "insert into users(id,email,name,password_hash) values(?,?,?,?) on conflict(email) do"
                + " nothing",
            id,
            AccountTokens.email(c.email()),
            c.name().strip(),
            passwords.encode(c.password()));
    if (rows > 0) tokens.request(c.email(), "verify");
    return Map.of(
        "message",
        "Check your email. If this address can be registered, a verification link is on its way."
            + " Already registered? Log in or resend verification.");
  }

  @PostMapping("/login")
  public Map<String, Object> login(
      @Valid @RequestBody LoginCredentials c, HttpServletResponse res) {
    if (c.password().getBytes(java.nio.charset.StandardCharsets.UTF_8).length > 72)
      throw new ResponseStatusException(UNAUTHORIZED, "Invalid email or password.");
    var rows =
        db.queryForList(
            "select * from users where email=? and deleted_at is null",
            AccountTokens.email(c.email()));
    // Constant bcrypt work for unknown accounts, too.
    String hash =
        rows.isEmpty()
            ? "$2a$12$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy"
            : (String) rows.getFirst().get("password_hash");
    if (!passwords.matches(c.password(), hash) || rows.isEmpty())
      throw new ResponseStatusException(UNAUTHORIZED, "Invalid email or password.");
    var u = rows.getFirst();
    if (!Boolean.TRUE.equals(u.get("email_verified")))
      throw new ResponseStatusException(
          FORBIDDEN, "Verify your email before logging in. You can resend the verification link.");
    return session(
        (UUID) u.get("id"),
        (String) u.get("name"),
        (String) u.get("email"),
        ((Number) u.get("session_version")).longValue(),
        res);
  }

  private Map<String, Object> session(
      UUID id, String name, String email, long version, HttpServletResponse res) {
    Instant now = Instant.now();
    String token =
        encoder
            .encode(
                JwtEncoderParameters.from(
                    JwsHeader.with(MacAlgorithm.HS256).build(),
                    JwtClaimsSet.builder()
                        .issuer("coedit")
                        .subject(id.toString())
                        .issuedAt(now)
                        .expiresAt(now.plusSeconds(28800))
                        .claim("name", name)
                        .claim("session_version", version)
                        .build()))
            .getTokenValue();
    res.addHeader(
        "Set-Cookie",
        ResponseCookie.from("coedit_session", token)
            .httpOnly(true)
            .secure(secure)
            .sameSite("Strict")
            .path("/")
            .maxAge(Duration.ofHours(8))
            .build()
            .toString());
    return Map.of("id", id, "name", name, "email", email);
  }

  record EmailRequest(@Email @NotBlank @Size(max = 254) String email) {}

  record TokenRequest(@NotBlank @Size(max = 100) String token) {}

  record ResetRequest(
      @NotBlank @Size(max = 100) String token,
      @NotBlank @Size(min = 11, max = 72) String password) {}

  @PostMapping("/resend-verification")
  public Map<String, String> resend(@Valid @RequestBody EmailRequest body) {
    tokens.request(body.email(), "verify");
    return neutral();
  }

  @PostMapping("/verify-email")
  public void verify(@Valid @RequestBody TokenRequest body) {
    tokens.verify(body.token());
  }

  @PostMapping("/forgot-password")
  public Map<String, String> forgot(@Valid @RequestBody EmailRequest body) {
    tokens.request(body.email(), "reset");
    return neutral();
  }

  @PostMapping("/reset-password")
  public void reset(@Valid @RequestBody ResetRequest body, HttpServletResponse res) {
    tokens.reset(body.token(), body.password());
    clearCookie(res);
  }

  private Map<String, String> neutral() {
    return Map.of(
        "message",
        "If this address is eligible, an email is on its way. Check spam too. You can request"
            + " another link after one minute.");
  }

  @GetMapping("/me")
  public Map<String, Object> me(Authentication auth) {
    return db.queryForMap(
        "select id,email,name from users where id=?", UUID.fromString(auth.getName()));
  }

  @PostMapping("/logout")
  @Transactional
  public void logout(Authentication auth, HttpServletResponse res) {
    if (auth != null)
      db.update(
          "update users set session_version=session_version+1 where id=?",
          UUID.fromString(auth.getName()));
    clearCookie(res);
  }

  void clearCookie(HttpServletResponse res) {
    res.addHeader(
        "Set-Cookie",
        ResponseCookie.from("coedit_session", "")
            .httpOnly(true)
            .secure(secure)
            .sameSite("Strict")
            .path("/")
            .maxAge(0)
            .build()
            .toString());
  }
}
