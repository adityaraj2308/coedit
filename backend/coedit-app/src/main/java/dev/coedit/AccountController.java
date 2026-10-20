package dev.coedit;

import static org.springframework.http.HttpStatus.*;

import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/account")
public class AccountController {
  final JdbcTemplate db;
  final PasswordEncoder passwords;
  final AuthController auth;
  final EventBus events;

  AccountController(
      JdbcTemplate db, PasswordEncoder passwords, AuthController auth, EventBus events) {
    this.db = db;
    this.passwords = passwords;
    this.auth = auth;
    this.events = events;
  }

  record DeleteRequest(
      @NotBlank @Size(max = 72) String password,
      @Pattern(regexp = "DELETE") @NotNull String confirmation) {}

  @DeleteMapping
  @Transactional
  public void delete(
      @Valid @RequestBody DeleteRequest body,
      Authentication principal,
      HttpServletResponse response) {
    UUID id = WorkspaceController.user(principal);
    var users =
        db.queryForList(
            "select password_hash,email from users where id=? and deleted_at is null for update",
            id);
    if (users.isEmpty()
        || !"DELETE".equals(body.confirmation())
        || body.password().getBytes(java.nio.charset.StandardCharsets.UTF_8).length > 72
        || !passwords.matches(body.password(), (String) users.getFirst().get("password_hash")))
      throw new ResponseStatusException(FORBIDDEN, "Password or confirmation is incorrect");
    // Lock parent workspaces before inspecting their children. FK insert checks block here,
    // so concurrent document creation cannot slip between the safety check and cascade.
    db.queryForList("select id from workspaces where owner_id=? order by id for update", id);
    var documents =
        db.queryForList("select id from documents where owner_id=? order by id for update", id);
    long foreignOwned =
        db.queryForObject(
            "select count(*) from documents d join workspaces w on w.id=d.workspace_id where"
                + " w.owner_id=? and d.owner_id<>?",
            Long.class,
            id,
            id);
    if (foreignOwned > 0)
      throw new ResponseStatusException(
          CONFLICT,
          "Your workspaces contain "
              + foreignOwned
              + " document(s) owned by other people, including Trash. Those owners must remove"
              + " their documents before this account can be deleted. Nothing has been deleted.");
    db.update("delete from documents where owner_id=?", id);
    db.update("delete from workspaces where owner_id=?", id);
    for (var document : documents)
      events.afterCommit((UUID) document.get("id"), "PERMISSION_EVENT");
    db.update(
        "delete from invitations where created_by=? or email=?", id, users.getFirst().get("email"));
    db.update("delete from share_links where created_by=?", id);
    for (String table :
        java.util.List.of(
            "workspace_members", "document_permissions", "mentions", "favorites", "recents"))
      db.update("delete from " + table + " where user_id=?", id);
    db.update("delete from account_tokens where user_id=?", id);
    // Retain a non-login actor tombstone for collaborators' operation/history/comment FKs.
    db.update(
        "update users set email=?,name='Deleted"
            + " account',password_hash=?,email_verified=false,session_version=session_version+1,deleted_at=now(),verification_sent_at=null,reset_sent_at=null"
            + " where id=?",
        id + "@deleted.invalid",
        passwords.encode(UUID.randomUUID().toString()),
        id);
    auth.clearCookie(response);
  }
}
