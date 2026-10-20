package dev.coedit;

import static org.junit.jupiter.api.Assertions.*;

import dev.coedit.crdt.*;
import java.util.*;
import java.util.concurrent.*;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.web.server.ResponseStatusException;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.*;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@Testcontainers
class PersistenceIntegrationTest {
  @Container
  static PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>("postgres:17-alpine");

  @Container
  static GenericContainer<?> redis =
      new GenericContainer<>("redis:7.4-alpine").withExposedPorts(6379);

  @DynamicPropertySource
  static void config(DynamicPropertyRegistry r) {
    r.add("spring.datasource.url", postgres::getJdbcUrl);
    r.add("spring.datasource.username", postgres::getUsername);
    r.add("spring.datasource.password", postgres::getPassword);
    r.add("spring.data.redis.host", redis::getHost);
    r.add("spring.data.redis.port", () -> redis.getMappedPort(6379));
    r.add("coedit.jwt-secret", () -> "test-only-secret-of-at-least-thirty-two-bytes");
    r.add("management.server.port", () -> 0);
  }

  @org.springframework.test.context.bean.override.mockito.MockitoBean AccountMail mail;
  @Autowired AccountTokens tokens;
  @Autowired AuthController auth;
  @Autowired WorkspaceController workspaces;
  @Autowired org.springframework.boot.test.web.client.TestRestTemplate http;
  @Autowired org.springframework.security.oauth2.jwt.JwtDecoder decoder;
  @Autowired DocumentStore store;
  @Autowired JdbcTemplate db;
  @Autowired Access access;
  UUID owner, editor, viewer, commenter, outsider, workspace, document;

  @BeforeEach
  void fixture() {
    owner = account();
    editor = account();
    viewer = account();
    commenter = account();
    outsider = account();
    workspace = UUID.randomUUID();
    document = UUID.randomUUID();
    db.update("insert into workspaces(id,name,owner_id) values(?,'Tests',?)", workspace, owner);
    for (var row :
        List.of(
            Map.entry(owner, "OWNER"),
            Map.entry(editor, "EDITOR"),
            Map.entry(viewer, "VIEWER"),
            Map.entry(commenter, "COMMENTER")))
      db.update(
          "insert into workspace_members values(?,?,?)", workspace, row.getKey(), row.getValue());
    db.update(
        "insert into documents(id,workspace_id,owner_id,title) values(?,?,?,'Test')",
        document,
        workspace,
        owner);
  }

  UUID account() {
    UUID id = UUID.randomUUID();
    db.update(
        "insert into users(id,email,name,password_hash) values(?,?,?,?)",
        id,
        id + "@example.test",
        "Test",
        "not-a-login-password");
    return id;
  }

  String captured(String email, String purpose, Runnable request) {
    var captured = new java.util.concurrent.atomic.AtomicReference<String>();
    org.mockito.Mockito.doAnswer(
            invocation -> {
              captured.set(invocation.getArgument(2));
              return null;
            })
        .when(mail)
        .send(
            org.mockito.ArgumentMatchers.eq(email),
            org.mockito.ArgumentMatchers.eq(purpose),
            org.mockito.ArgumentMatchers.anyString());
    request.run();
    assertNotNull(captured.get());
    return captured.get();
  }

  @Test
  void registrationVerificationAndProtectedApi() {
    String email = UUID.randomUUID() + "@example.test";
    var c = new AuthController.Credentials(email, "long-test-password", "New user");
    var res = new org.springframework.mock.web.MockHttpServletResponse();
    String token = captured(email, "verify", () -> auth.register(c, res));
    assertNull(res.getHeader("Set-Cookie"));
    assertEquals(401, http.getForEntity("/api/workspaces", String.class).getStatusCode().value());
    assertThrows(
        ResponseStatusException.class,
        () -> auth.login(new AuthController.LoginCredentials(c.email(), c.password()), res));
    assertEquals(
        WorkspaceController.hash(token),
        db.queryForObject(
            "select token_hash from account_tokens where user_id=(select id from users where"
                + " email=?)",
            String.class,
            email));
    tokens.verify(token);
    assertThrows(ResponseStatusException.class, () -> tokens.verify(token));
    auth.login(new AuthController.LoginCredentials(c.email(), c.password()), res);
    assertNotNull(res.getHeader("Set-Cookie"));
  }

  @Test
  void expiryResendAndCooldown() {
    String email = UUID.randomUUID() + "@example.test";
    auth.register(
        new AuthController.Credentials(email, "long-test-password", "New user"),
        new org.springframework.mock.web.MockHttpServletResponse());
    org.mockito.Mockito.clearInvocations(mail);
    tokens.request(email, "verify");
    org.mockito.Mockito.verifyNoInteractions(mail);
    db.update(
        "update users set verification_sent_at=now()-interval '2 minutes' where email=?", email);
    String token = captured(email, "verify", () -> tokens.request(email, "verify"));
    db.update(
        "update account_tokens set expires_at=now()-interval '1 second' where token_hash=?",
        WorkspaceController.hash(token));
    assertThrows(ResponseStatusException.class, () -> tokens.verify(token));
    assertThrows(ResponseStatusException.class, () -> tokens.verify("bad"));
    tokens.request("missing@example.test", "reset");
  }

  @Test
  void passwordResetInvalidatesTokensAndExistingSessions() {
    String email = UUID.randomUUID() + "@example.test";
    var c = new AuthController.Credentials(email, "long-test-password", "New user");
    tokens.verify(
        captured(
            email,
            "verify",
            () -> auth.register(c, new org.springframework.mock.web.MockHttpServletResponse())));
    var res = new org.springframework.mock.web.MockHttpServletResponse();
    auth.login(new AuthController.LoginCredentials(c.email(), c.password()), res);
    String jwt = res.getHeader("Set-Cookie").split(";", 2)[0].split("=", 2)[1];
    decoder.decode(jwt);
    String old = captured(email, "reset", () -> tokens.request(email, "reset"));
    db.update("update users set reset_sent_at=now()-interval '2 minutes' where email=?", email);
    String fresh = captured(email, "reset", () -> tokens.request(email, "reset"));
    assertThrows(ResponseStatusException.class, () -> tokens.reset(old, "another-long-password"));
    tokens.reset(fresh, "another-long-password");
    assertThrows(ResponseStatusException.class, () -> tokens.reset(fresh, "another-long-password"));
    assertThrows(
        org.springframework.security.oauth2.jwt.JwtException.class, () -> decoder.decode(jwt));
    assertThrows(
        ResponseStatusException.class,
        () -> auth.login(new AuthController.LoginCredentials(c.email(), c.password()), res));
    auth.login(new AuthController.LoginCredentials(email, "another-long-password"), res);
  }

  @Test
  void failedEmailRetainsAccountAndRetryPath() {
    String email = UUID.randomUUID() + "@example.test";
    org.mockito.Mockito.doThrow(new org.springframework.mail.MailSendException("test failure"))
        .when(mail)
        .send(
            org.mockito.ArgumentMatchers.eq(email),
            org.mockito.ArgumentMatchers.anyString(),
            org.mockito.ArgumentMatchers.anyString());
    auth.register(
        new AuthController.Credentials(email, "long-test-password", "New user"),
        new org.springframework.mock.web.MockHttpServletResponse());
    assertEquals(
        false,
        db.queryForObject("select email_verified from users where email=?", Boolean.class, email));
    db.update(
        "update users set verification_sent_at=now()-interval '2 minutes' where email=?", email);
    tokens.verify(captured(email, "verify", () -> tokens.request(email, "verify")));
  }

  @Test
  void roleDowngradeAndRemovalTakeEffectOnNextWrite() {
    store.append(document, editor, List.of(block()));
    db.update(
        "update workspace_members set role='VIEWER' where workspace_id=? and user_id=?",
        workspace,
        editor);
    assertThrows(
        ResponseStatusException.class,
        () ->
            store.append(
                document,
                editor,
                List.of(new Operation("2@b", "T+", "1@a", ElementId.ROOT, null, "x"))));
    var principal =
        new org.springframework.security.authentication.UsernamePasswordAuthenticationToken(
            owner.toString(), null);
    workspaces.removeMember(workspace, editor, principal);
    assertThrows(ResponseStatusException.class, () -> store.sync(document, editor, 0));
    assertThrows(
        ResponseStatusException.class, () -> workspaces.removeMember(workspace, owner, principal));
  }

  @Test
  void resetExpiryAndLegacyAccountRemainUnverified() {
    assertEquals(
        false,
        db.queryForObject("select email_verified from users where id=?", Boolean.class, owner));
    assertEquals(
        0L, db.queryForObject("select session_version from users where id=?", Long.class, owner));
    String email = owner + "@example.test";
    String token = captured(email, "reset", () -> tokens.request(email, "reset"));
    db.update(
        "update account_tokens set expires_at=now()-interval '1 second' where token_hash=?",
        WorkspaceController.hash(token));
    assertThrows(ResponseStatusException.class, () -> tokens.reset(token, "new-long-password"));
    assertEquals(
        false,
        db.queryForObject("select email_verified from users where id=?", Boolean.class, owner));
  }

  Operation block() {
    return new Operation("1@a", "B+", null, ElementId.ROOT, null, "paragraph");
  }

  @Test
  void durableAcknowledgementRetryAndCollision() {
    var result = store.append(document, editor, List.of(block()));
    assertEquals(1, result.head());
    assertEquals(1, store.append(document, editor, List.of(block())).head());
    assertEquals(1, store.sync(document, viewer, 0).operations().size());
    assertThrows(
        ResponseStatusException.class,
        () ->
            store.append(
                document,
                editor,
                List.of(new Operation("1@a", "B+", null, ElementId.ROOT, null, "code"))));
    assertEquals(1, store.sync(document, owner, 0).head());
  }

  @Test
  void rejectsRolesAndPrivateAccess() {
    for (UUID u : List.of(viewer, commenter, outsider))
      assertThrows(
          ResponseStatusException.class, () -> store.append(document, u, List.of(block())));
    access.require(document, commenter, "comment");
    assertThrows(ResponseStatusException.class, () -> access.require(document, viewer, "comment"));
    db.update("update documents set visibility='private' where id=?", document);
    assertThrows(ResponseStatusException.class, () -> store.sync(document, editor, 0));
    db.update("insert into document_permissions values(?,?,'VIEWER')", document, editor);
    assertEquals("VIEWER", access.role(document, editor));
  }

  @Test
  void failedBatchRollsBackEveryOperation() {
    var bad = new Operation("2@a", "T+", "1@a", "2@a", null, "x");
    assertThrows(
        IllegalArgumentException.class, () -> store.append(document, owner, List.of(block(), bad)));
    assertEquals(0, store.sync(document, owner, 0).head());
  }

  @Test
  void snapshotRestoreAndDelayedOperations() {
    store.append(
        document,
        owner,
        List.of(block(), new Operation("2@a", "T+", "1@a", ElementId.ROOT, null, "A")));
    UUID saved = store.checkpoint(document, owner, "First");
    store.append(document, editor, List.of(new Operation("3@b", "T+", "1@a", "2@a", null, "B")));
    assertEquals("AB", store.reconstruct(document, 3).plainText());
    store.restore(document, owner, saved);
    var sync = store.sync(document, owner, 0);
    assertNotNull(sync.snapshot());
    assertEquals("A", store.reconstruct(document, sync.head()).plainText());
    assertThrows(ResponseStatusException.class, () -> store.restore(document, editor, saved));
  }

  @Test
  void concurrentNodesAllocateContiguousSequences() throws Exception {
    store.append(document, owner, List.of(block()));
    try (var pool = Executors.newVirtualThreadPerTaskExecutor()) {
      List<Future<?>> tasks = new ArrayList<>();
      for (int i = 0; i < 40; i++) {
        int n = i;
        tasks.add(
            pool.submit(
                () ->
                    store.append(
                        document,
                        editor,
                        List.of(
                            new Operation(
                                "2@client" + n, "T+", "1@a", ElementId.ROOT, null, "x")))));
      }
      for (var task : tasks) task.get(30, TimeUnit.SECONDS);
    }
    var sync = store.sync(document, owner, 0);
    assertEquals(41, sync.head());
    for (int i = 0; i < 41; i++) assertEquals(i + 1, sync.operations().get(i).seq());
    assertEquals(40, store.reconstruct(document, 41).text("1@a").length());
  }

  @Test
  void paginatedCursorNeverSkips() {
    store.append(document, owner, List.of(block()));
    for (int b = 0; b < 3; b++) {
      List<Operation> ops = new ArrayList<>();
      for (int i = 0; i < 400; i++)
        ops.add(new Operation((b * 400 + i + 2) + "@a", "T+", "1@a", ElementId.ROOT, null, "x"));
      store.append(document, owner, ops);
    }
    var sync = store.sync(document, owner, 1);
    assertEquals(1001, sync.cursor());
    assertTrue(sync.more());
    assertEquals(1201, store.sync(document, owner, sync.cursor()).cursor());
  }

  @Autowired AccountController accounts;
  @Autowired TrashController trash;
  @Autowired org.springframework.security.crypto.password.PasswordEncoder passwordEncoder;

  org.springframework.security.core.Authentication principal(UUID id) {
    return new org.springframework.security.authentication.UsernamePasswordAuthenticationToken(
        id.toString(), "unused");
  }

  String loginCookie(UUID id) {
    db.update(
        "update users set email_verified=true,password_hash=? where id=?",
        passwordEncoder.encode("elevenchars"),
        id);
    var response = new org.springframework.mock.web.MockHttpServletResponse();
    auth.login(new AuthController.LoginCredentials(id + "@example.test", "elevenchars"), response);
    return response.getHeader("Set-Cookie").split(";")[0];
  }

  @Test
  void deletionAnonymizesActorAndRevokesSessionsWithoutDeletingSharedContent() {
    String cookie = loginCookie(editor);
    String token = cookie.substring(cookie.indexOf('=') + 1);
    store.append(
        document,
        editor,
        List.of(new Operation("1@deleteactor", "B+", null, "0@root", null, "paragraph")));
    var response = new org.springframework.mock.web.MockHttpServletResponse();
    accounts.delete(
        new AccountController.DeleteRequest("elevenchars", "DELETE"), principal(editor), response);
    var actor = db.queryForMap("select * from users where id=?", editor);
    assertEquals("Deleted account", actor.get("name"));
    assertNotEquals(editor + "@example.test", actor.get("email"));
    assertNotNull(actor.get("deleted_at"));
    assertEquals(
        0L,
        db.queryForObject(
            "select count(*) from workspace_members where user_id=?", Long.class, editor));
    assertEquals(
        1L,
        db.queryForObject(
            "select count(*) from crdt_operations where actor_id=?", Long.class, editor));
    assertThrows(
        org.springframework.security.oauth2.jwt.JwtException.class, () -> decoder.decode(token));
    assertThrows(ResponseStatusException.class, () -> access.require(document, editor, "read"));
    assertEquals(1, store.reconstruct(document, 1).snapshot().elements().size());
  }

  @Test
  void deletionRejectsWrongPasswordConfirmationAndMixedOwnershipAtomically() {
    db.update("update documents set owner_id=? where id=?", editor, document);
    loginCookie(owner);
    assertThrows(
        ResponseStatusException.class,
        () ->
            accounts.delete(
                new AccountController.DeleteRequest("wrong", "DELETE"),
                principal(owner),
                new org.springframework.mock.web.MockHttpServletResponse()));
    assertThrows(
        ResponseStatusException.class,
        () ->
            accounts.delete(
                new AccountController.DeleteRequest("elevenchars", "NO"),
                principal(owner),
                new org.springframework.mock.web.MockHttpServletResponse()));
    var error =
        assertThrows(
            ResponseStatusException.class,
            () ->
                accounts.delete(
                    new AccountController.DeleteRequest("elevenchars", "DELETE"),
                    principal(owner),
                    new org.springframework.mock.web.MockHttpServletResponse()));
    assertEquals(409, error.getStatusCode().value());
    assertNull(db.queryForMap("select deleted_at from users where id=?", owner).get("deleted_at"));
    assertEquals("OWNER", access.role(document, owner));
    assertEquals(
        401,
        http.exchange(
                "/api/account",
                org.springframework.http.HttpMethod.DELETE,
                new org.springframework.http.HttpEntity<>(
                    Map.of("password", "elevenchars", "confirmation", "DELETE")),
                String.class)
            .getStatusCode()
            .value());
  }

  @Test
  void trashRevokesAccessAndLinksAndRestorePreservesOperations() {
    store.append(
        document,
        owner,
        List.of(
            new Operation("1@trash", "B+", null, "0@root", null, "paragraph"),
            new Operation("2@trash", "T+", "1@trash", "0@root", null, "A")));
    var link = workspaces.share(document, principal(owner));
    trash.trash(document, principal(owner));
    for (UUID user : List.of(owner, editor, viewer, commenter, outsider))
      assertThrows(ResponseStatusException.class, () -> store.sync(document, user, 0));
    assertThrows(
        ResponseStatusException.class,
        () ->
            store.append(
                document,
                editor,
                List.of(new Operation("3@trash", "T+", "1@trash", "2@trash", null, "B"))));
    assertTrue(workspaces.documents(workspace, "", principal(owner)).isEmpty());
    assertEquals(1, trash.list(principal(owner)).size());
    assertTrue(trash.list(principal(editor)).isEmpty());
    assertThrows(ResponseStatusException.class, () -> trash.restore(document, principal(editor)));
    trash.restore(document, principal(owner));
    assertEquals("A", store.reconstruct(document, 2).text("1@trash"));
    assertEquals("EDITOR", access.role(document, editor));
    assertEquals(
        0L,
        db.queryForObject(
            "select count(*) from share_links where document_id=?", Long.class, document));
    assertTrue(trash.list(principal(owner)).isEmpty());
  }

  @Test
  void onlyOwnerCanTrashAndPurgeRequiresSeparateConfirmation() {
    UUID other = UUID.randomUUID();
    db.update(
        "insert into documents(id,workspace_id,owner_id,title) values(?,?,?,?)",
        other,
        workspace,
        editor,
        "Another member's document");
    assertThrows(ResponseStatusException.class, () -> trash.trash(other, principal(owner)));
    for (UUID user : List.of(editor, viewer, commenter, outsider))
      assertThrows(ResponseStatusException.class, () -> trash.trash(document, principal(user)));
    trash.trash(document, principal(owner));
    assertThrows(
        ResponseStatusException.class, () -> trash.purge(document, "DELETE", principal(editor)));
    assertThrows(
        ResponseStatusException.class, () -> trash.purge(document, "wrong", principal(owner)));
    trash.purge(document, "DELETE", principal(owner));
    assertEquals(
        0L, db.queryForObject("select count(*) from documents where id=?", Long.class, document));
    assertEquals(
        1L, db.queryForObject("select count(*) from workspaces where id=?", Long.class, workspace));
  }

  @Test
  void logoutInvalidatesIssuedJwt() {
    String cookie = loginCookie(editor), token = cookie.substring(cookie.indexOf('=') + 1);
    assertEquals(editor.toString(), decoder.decode(token).getSubject());
    auth.logout(principal(editor), new org.springframework.mock.web.MockHttpServletResponse());
    assertThrows(
        org.springframework.security.oauth2.jwt.JwtException.class, () -> decoder.decode(token));
  }

  @Test
  void deletionCleansOwnedWorkspaceDocumentsTrashAndRevokesSessions() {
    String cookie = loginCookie(owner);
    db.update("update documents set deleted_at=now() where id=?", document);
    accounts.delete(
        new AccountController.DeleteRequest("elevenchars", "DELETE"),
        principal(owner),
        new org.springframework.mock.web.MockHttpServletResponse());
    assertEquals(
        0, db.queryForObject("select count(*) from documents where id=?", Integer.class, document));
    assertEquals(
        0,
        db.queryForObject("select count(*) from workspaces where id=?", Integer.class, workspace));
    assertNotNull(
        db.queryForMap("select deleted_at from users where id=?", owner).get("deleted_at"));
    assertNull(db.queryForMap("select deleted_at from users where id=?", editor).get("deleted_at"));
    assertThrows(
        ResponseStatusException.class,
        () ->
            store.append(
                document,
                editor,
                List.of(new Operation("1@offline", "B+", null, "0@root", null, "paragraph"))));
    assertThrows(
        ResponseStatusException.class,
        () ->
            auth.login(
                new AuthController.LoginCredentials(owner + "@example.test", "elevenchars"),
                new org.springframework.mock.web.MockHttpServletResponse()));
  }

  @Test
  void deletionRollsBackOnDatabaseFailure() {
    loginCookie(owner);
    db.execute(
        "create table if not exists deletion_test_guard (user_id uuid references users(id),"
            + " document_id uuid references documents(id))");
    db.update("insert into deletion_test_guard values(?,?)", owner, document);
    try {
      assertThrows(
          org.springframework.dao.DataAccessException.class,
          () ->
              accounts.delete(
                  new AccountController.DeleteRequest("elevenchars", "DELETE"),
                  principal(owner),
                  new org.springframework.mock.web.MockHttpServletResponse()));
      assertEquals(
          1,
          db.queryForObject("select count(*) from documents where id=?", Integer.class, document));
      assertNull(
          db.queryForMap("select deleted_at from users where id=?", owner).get("deleted_at"));
    } finally {
      db.update("delete from deletion_test_guard where user_id=?", owner);
    }
  }

  @Test
  void titleAlignmentPersistsWithoutChangingContentAndEnforcesPermissions() {
    assertEquals("left", workspaces.document(document, principal(owner)).get("title_alignment"));
    var before =
        db.queryForMap("select title,content,revision from documents where id=?", document);
    for (String alignment : List.of("left", "center", "right")) {
      workspaces.titleAlignment(
          document, new WorkspaceController.TitleAlignment(alignment), principal(editor));
      assertEquals(
          alignment, workspaces.document(document, principal(viewer)).get("title_alignment"));
      assertEquals(
          alignment,
          db.queryForObject(
              "select title_alignment from documents where id=?", String.class, document));
    }
    assertEquals(
        before,
        db.queryForMap("select title,content,revision from documents where id=?", document));
    for (UUID denied : List.of(viewer, commenter, outsider)) {
      assertThrows(
          ResponseStatusException.class,
          () ->
              workspaces.titleAlignment(
                  document, new WorkspaceController.TitleAlignment("left"), principal(denied)));
    }
    assertThrows(
        org.springframework.dao.DataAccessException.class,
        () ->
            workspaces.titleAlignment(
                document, new WorkspaceController.TitleAlignment("invalid"), principal(owner)));
    assertEquals("right", workspaces.document(document, principal(owner)).get("title_alignment"));
  }

  @Test
  void concurrentTitleAlignmentWritesConvergeOnCommittedVersion() throws Exception {
    var pool = Executors.newFixedThreadPool(2);
    try {
      var first =
          pool.submit(
              () ->
                  workspaces.titleAlignment(
                      document,
                      new WorkspaceController.TitleAlignment("center"),
                      principal(owner)));
      var second =
          pool.submit(
              () ->
                  workspaces.titleAlignment(
                      document,
                      new WorkspaceController.TitleAlignment("right"),
                      principal(editor)));
      var a = first.get(10, TimeUnit.SECONDS);
      var b = second.get(10, TimeUnit.SECONDS);
      var winner =
          ((Number) a.get("title_alignment_version")).longValue()
                  > ((Number) b.get("title_alignment_version")).longValue()
              ? a
              : b;
      for (UUID user : List.of(owner, editor, viewer)) {
        var fetched = workspaces.document(document, principal(user));
        assertEquals(winner.get("title_alignment"), fetched.get("title_alignment"));
        assertEquals(2L, ((Number) fetched.get("title_alignment_version")).longValue());
      }
    } finally {
      pool.shutdownNow();
    }
  }
}
