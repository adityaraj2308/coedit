package dev.coedit;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

import java.util.*;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.server.ResponseStatusException;

class AccountLifecycleTest {
  @Test
  void accountDeletionRejectsIncorrectPasswordBeforeAnyMutation() {
    JdbcTemplate db = mock(JdbcTemplate.class);
    PasswordEncoder passwords = mock(PasswordEncoder.class);
    UUID id = UUID.randomUUID();
    when(db.queryForList(
            "select password_hash,email from users where id=? and deleted_at is null for update",
            id))
        .thenReturn(List.of(Map.of("password_hash", "hash", "email", "test@example.test")));
    var controller =
        new AccountController(db, passwords, mock(AuthController.class), mock(EventBus.class));
    assertThrows(
        ResponseStatusException.class,
        () ->
            controller.delete(
                new AccountController.DeleteRequest("incorrect", "DELETE"),
                new UsernamePasswordAuthenticationToken(id.toString(), "unused"),
                new MockHttpServletResponse()));
    assertEquals(1, mockingDetails(db).getInvocations().size());
  }

  @Test
  void OtherOwnersDocumentsBlockDeletionBeforeAnyMutation() {
    JdbcTemplate db = mock(JdbcTemplate.class);
    PasswordEncoder passwords = mock(PasswordEncoder.class);
    UUID id = UUID.randomUUID();
    when(db.queryForList(
            "select password_hash,email from users where id=? and deleted_at is null for update",
            id))
        .thenReturn(List.of(Map.of("password_hash", "hash", "email", "test@example.test")));
    when(passwords.matches("elevenchars", "hash")).thenReturn(true);
    when(db.queryForObject(
            "select count(*) from documents d join workspaces w on w.id=d.workspace_id where"
                + " w.owner_id=? and d.owner_id<>?",
            Long.class,
            id,
            id))
        .thenReturn(1L);
    var controller =
        new AccountController(db, passwords, mock(AuthController.class), mock(EventBus.class));
    var error =
        assertThrows(
            ResponseStatusException.class,
            () ->
                controller.delete(
                    new AccountController.DeleteRequest("elevenchars", "DELETE"),
                    new UsernamePasswordAuthenticationToken(id.toString(), "unused"),
                    new MockHttpServletResponse()));
    assertEquals(409, error.getStatusCode().value());
    assertEquals(4, mockingDetails(db).getInvocations().size());
  }

  @Test
  void logoutRevokesServerSessionVersionAndClearsSecureCookie() {
    JdbcTemplate db = mock(JdbcTemplate.class);
    UUID id = UUID.randomUUID();
    var controller =
        new AuthController(
            db,
            mock(PasswordEncoder.class),
            mock(org.springframework.security.oauth2.jwt.JwtEncoder.class),
            mock(AccountTokens.class),
            true);
    var response = new MockHttpServletResponse();
    controller.logout(new UsernamePasswordAuthenticationToken(id.toString(), "unused"), response);
    verify(db).update("update users set session_version=session_version+1 where id=?", id);
    assertTrue(response.getHeader("Set-Cookie").contains("Max-Age=0"));
    assertTrue(response.getHeader("Set-Cookie").contains("Secure"));
    assertTrue(response.getHeader("Set-Cookie").contains("HttpOnly"));
  }

  @Test
  void shortIncorrectLoginUsesCredentialErrorAndDoesNotApplySignupPolicy() {
    var db = mock(JdbcTemplate.class);
    var passwords = mock(PasswordEncoder.class);
    var controller =
        new AuthController(
            db,
            passwords,
            mock(org.springframework.security.oauth2.jwt.JwtEncoder.class),
            mock(AccountTokens.class),
            false);
    var error =
        assertThrows(
            ResponseStatusException.class,
            () ->
                controller.login(
                    new AuthController.LoginCredentials("reader@example.test", "short"),
                    new MockHttpServletResponse()));
    assertEquals(401, error.getStatusCode().value());
    assertEquals("Invalid email or password.", error.getReason());
    verify(passwords).matches(eq("short"), anyString());
  }

  @Test
  void ownedResourcesAreDeletedAndAccountIsRevoked() {
    var db = mock(JdbcTemplate.class);
    var passwords = mock(PasswordEncoder.class);
    var auth = mock(AuthController.class);
    var events = mock(EventBus.class);
    UUID id = UUID.randomUUID(), document = UUID.randomUUID();
    when(db.queryForList(
            "select password_hash,email from users where id=? and deleted_at is null for update",
            id))
        .thenReturn(List.of(Map.of("password_hash", "hash", "email", "test@example.test")));
    when(passwords.matches("elevenchars", "hash")).thenReturn(true);
    when(db.queryForList("select id from documents where owner_id=? order by id for update", id))
        .thenReturn(List.of(Map.of("id", document)));
    when(db.queryForObject(
            "select count(*) from documents d join workspaces w on w.id=d.workspace_id where"
                + " w.owner_id=? and d.owner_id<>?",
            Long.class,
            id,
            id))
        .thenReturn(0L);
    var response = new MockHttpServletResponse();
    new AccountController(db, passwords, auth, events)
        .delete(
            new AccountController.DeleteRequest("elevenchars", "DELETE"),
            new UsernamePasswordAuthenticationToken(id.toString(), "unused"),
            response);
    verify(db).update("delete from documents where owner_id=?", id);
    verify(db).update("delete from workspaces where owner_id=?", id);
    verify(events).afterCommit(document, "PERMISSION_EVENT");
    verify(auth).clearCookie(response);
  }

  @Test
  void disabledRegistrationCannotCreateAnAccount() {
    var db = mock(JdbcTemplate.class);
    var controller =
        new AuthController(
            db,
            mock(PasswordEncoder.class),
            mock(org.springframework.security.oauth2.jwt.JwtEncoder.class),
            mock(AccountTokens.class),
            true);
    controller.signupEnabled = false;
    var error =
        assertThrows(
            ResponseStatusException.class,
            () ->
                controller.register(
                    new AuthController.Credentials("new@example.test", "elevenchars", "New"),
                    new MockHttpServletResponse()));
    assertEquals(403, error.getStatusCode().value());
    verifyNoInteractions(db);
  }
}
