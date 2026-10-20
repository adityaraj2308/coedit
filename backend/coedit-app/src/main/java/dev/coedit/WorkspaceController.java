package dev.coedit;

import static org.springframework.http.HttpStatus.*;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.nio.charset.StandardCharsets;
import java.security.*;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api")
public class WorkspaceController {
  final JdbcTemplate db;
  final Access access;
  final DocumentStore store;

  WorkspaceController(JdbcTemplate db, Access access, DocumentStore store) {
    this.db = db;
    this.access = access;
    this.store = store;
  }

  static UUID user(Authentication auth) {
    return UUID.fromString(auth.getName());
  }

  record Name(@NotBlank @Size(max = 120) String name) {}

  record NewDocument(@NotNull UUID workspaceId, @NotBlank @Size(max = 200) String title) {}

  record Invite(
      @Email @NotBlank String email,
      @Pattern(regexp = "EDITOR|COMMENTER|VIEWER") @NotNull String role) {}

  record Permission(
      @NotNull UUID userId, @Pattern(regexp = "EDITOR|COMMENTER|VIEWER") @NotNull String role) {}

  record Metadata(
      @NotBlank @Size(max = 200) String title,
      @Pattern(regexp = "private|workspace") @NotNull String visibility) {}

  // Serialize resource creation against account anonymization.
  void activeAccount(UUID id) {
    if (db.queryForList("select id from users where id=? and deleted_at is null for share", id)
        .isEmpty()) throw new ResponseStatusException(UNAUTHORIZED, "Account is no longer active");
  }

  @GetMapping("/workspaces")
  public List<Map<String, Object>> workspaces(Authentication auth) {
    return db.queryForList(
        "select w.*,m.role from workspaces w join workspace_members m on m.workspace_id=w.id where"
            + " m.user_id=? order by w.created_at",
        user(auth));
  }

  @PostMapping("/workspaces")
  @Transactional
  public Map<String, Object> createWorkspace(@Valid @RequestBody Name body, Authentication auth) {
    activeAccount(user(auth));
    UUID id = UUID.randomUUID();
    db.update(
        "insert into workspaces(id,name,owner_id) values(?,?,?)", id, body.name(), user(auth));
    db.update("insert into workspace_members values(?,?,'OWNER')", id, user(auth));
    return Map.of("id", id, "name", body.name(), "role", "OWNER");
  }

  @GetMapping("/workspaces/{id}/members")
  public List<Map<String, Object>> members(@PathVariable UUID id, Authentication auth) {
    access.workspace(id, user(auth));
    return db.queryForList(
        "select u.id,u.name,u.email,m.role from workspace_members m join users u on u.id=m.user_id"
            + " where m.workspace_id=? order by u.name",
        id);
  }

  @PatchMapping("/workspaces/{id}")
  @Transactional
  public void renameWorkspace(
      @PathVariable UUID id, @Valid @RequestBody Name body, Authentication auth) {
    db.queryForList("select id from workspaces where id=? for update", id);
    access.workspaceOwner(id, user(auth));
    db.update("update workspaces set name=? where id=?", body.name().strip(), id);
  }

  @DeleteMapping("/workspaces/{id}/members/{who}")
  @Transactional
  public void removeMember(@PathVariable UUID id, @PathVariable UUID who, Authentication auth) {
    db.queryForList("select id from workspaces where id=? for update", id);
    if (!who.equals(user(auth))) access.workspaceOwner(id, user(auth));
    if (access.workspace(id, who).equals("OWNER"))
      throw new ResponseStatusException(
          CONFLICT, "The owner cannot leave. Delete the workspace only if it is no longer needed.");
    db.queryForList("select id from documents where workspace_id=? order by id for update", id);
    if (db.queryForObject(
            "select count(*) from documents where workspace_id=? and owner_id=?",
            Long.class,
            id,
            who)
        > 0)
      throw new ResponseStatusException(
          CONFLICT,
          "This member owns documents. Removal is blocked to preserve ownership; contact the"
              + " workspace owner.");
    db.update(
        "delete from document_permissions where user_id=? and document_id in (select id from"
            + " documents where workspace_id=?)",
        who,
        id);
    db.update(
        "delete from invitations where workspace_id=? and email=(select email from users where"
            + " id=?)",
        id,
        who);
    db.update("delete from workspace_members where workspace_id=? and user_id=?", id, who);
  }

  @DeleteMapping("/workspaces/{id}")
  @Transactional
  public void deleteWorkspace(@PathVariable UUID id, Authentication auth) {
    db.queryForList("select id from workspaces where id=? for update", id);
    access.workspaceOwner(id, user(auth));
    db.update("delete from workspaces where id=?", id);
  }

  @GetMapping("/workspaces/{id}/invitations")
  public List<Map<String, Object>> invitations(@PathVariable UUID id, Authentication auth) {
    access.workspaceOwner(id, user(auth));
    return db.queryForList(
        "select email,role,expires_at from invitations where workspace_id=? and expires_at>now()"
            + " order by expires_at desc",
        id);
  }

  @DeleteMapping("/workspaces/{id}/invitations")
  public void revokeInvitations(
      @PathVariable UUID id, @RequestParam String email, Authentication auth) {
    access.workspaceOwner(id, user(auth));
    db.update(
        "delete from invitations where workspace_id=? and email=?", id, AccountTokens.email(email));
  }

  @GetMapping("/workspaces/{id}/activity")
  public List<Map<String, Object>> activity(@PathVariable UUID id, Authentication auth) {
    access.workspace(id, user(auth));
    return db.queryForList(
        "select a.id,a.action,a.created_at,u.name,d.title from audit_events a join users u on"
            + " u.id=a.actor_id left join documents d on d.id=a.document_id where a.workspace_id=?"
            + " and (a.document_id is null or d.deleted_at is null) and (a.document_id is null or"
            + " d.owner_id=? or exists(select 1 from document_permissions p where"
            + " p.document_id=d.id and p.user_id=?) or d.visibility='workspace') order by"
            + " a.created_at desc limit 40",
        id,
        user(auth),
        user(auth));
  }

  @PostMapping("/workspaces/{id}/invitations")
  @Transactional
  public Map<String, Object> invite(
      @PathVariable UUID id, @Valid @RequestBody Invite body, Authentication auth) {
    access.workspaceOwner(id, user(auth));
    db.update(
        "delete from invitations where workspace_id=? and email=?",
        id,
        AccountTokens.email(body.email()));
    String token = token();
    db.update(
        "insert into invitations(token_hash,workspace_id,email,role,expires_at,created_by)"
            + " values(?,?,?,?,now()+interval '7 days',?)",
        hash(token),
        id,
        body.email().toLowerCase(Locale.ROOT),
        body.role(),
        user(auth));
    return Map.of("token", token, "expiresInDays", 7);
  }

  @PostMapping("/invitations/{token}/accept")
  @Transactional
  public void accept(@PathVariable String token, Authentication auth) {
    activeAccount(user(auth));
    var rows =
        db.queryForList(
            "select i.* from invitations i join users u on u.email=i.email where token_hash=? and"
                + " u.id=? and expires_at>now() for update of i",
            hash(token),
            user(auth));
    if (rows.isEmpty())
      throw new ResponseStatusException(NOT_FOUND, "Invitation expired or for another email");
    var i = rows.getFirst();
    db.update(
        "insert into workspace_members values(?,?,?) on conflict(workspace_id,user_id) do nothing",
        i.get("workspace_id"),
        user(auth),
        i.get("role"));
    db.update("delete from invitations where token_hash=?", hash(token));
    db.update(
        "insert into audit_events(workspace_id,actor_id,action) values(?,?,'Joined the workspace')",
        i.get("workspace_id"),
        user(auth));
  }

  @GetMapping("/documents")
  public List<Map<String, Object>> documents(
      @RequestParam(required = false) UUID workspace,
      @RequestParam(defaultValue = "") String q,
      Authentication auth) {
    if (q.length() > 200) throw new ResponseStatusException(BAD_REQUEST);
    return db.queryForList(
        "select"
            + " d.id,d.workspace_id,d.title,d.title_alignment,d.title_alignment_version,d.owner_id,d.visibility,d.updated_at,d.revision,w.name"
            + " as workspace_name,case when d.owner_id=? then 'OWNER' else coalesce(p.role,m.role)"
            + " end as role, (f.user_id is not null) as favorite,r.opened_at from documents d join"
            + " workspaces w on w.id=d.workspace_id left join workspace_members m on"
            + " m.workspace_id=d.workspace_id and m.user_id=? left join document_permissions p on"
            + " p.document_id=d.id and p.user_id=? left join favorites f on f.document_id=d.id and"
            + " f.user_id=? left join recents r on r.document_id=d.id and r.user_id=? where"
            + " d.deleted_at is null and (d.owner_id=? or p.role is not null or"
            + " (d.visibility='workspace' and m.role is not null)) and (?::uuid is null or"
            + " d.workspace_id=?::uuid) and (?='' or d.search @@ websearch_to_tsquery('english',?)"
            + " or d.title ilike ?) order by d.updated_at desc limit 100",
        user(auth),
        user(auth),
        user(auth),
        user(auth),
        user(auth),
        user(auth),
        workspace,
        workspace,
        q,
        q,
        "%" + q + "%");
  }

  @PostMapping("/documents")
  @Transactional
  public Map<String, Object> createDocument(
      @Valid @RequestBody NewDocument body, Authentication auth) {
    activeAccount(user(auth));
    String role = access.workspace(body.workspaceId(), user(auth));
    if (!Set.of("OWNER", "EDITOR").contains(role)) throw new ResponseStatusException(FORBIDDEN);
    UUID id = UUID.randomUUID();
    db.update(
        "insert into documents(id,workspace_id,owner_id,title) values(?,?,?,?)",
        id,
        body.workspaceId(),
        user(auth),
        body.title());
    store.audit(id, user(auth), "Created a document");
    return Map.of(
        "id", id, "title", body.title(), "workspace_id", body.workspaceId(), "role", "OWNER");
  }

  @GetMapping("/documents/{id}")
  public Map<String, Object> document(@PathVariable UUID id, Authentication auth) {
    String role = access.role(id, user(auth));
    var doc =
        db.queryForMap(
            "select"
                + " id,workspace_id,owner_id,title,title_alignment,title_alignment_version,visibility,revision,updated_at"
                + " from documents where id=?",
            id);
    doc.put("role", role);
    db.update(
        "insert into recents(document_id,user_id) values(?,?) on conflict(document_id,user_id) do"
            + " update set opened_at=now()",
        id,
        user(auth));
    return doc;
  }

  @PatchMapping("/documents/{id}")
  @Transactional
  public void metadata(
      @PathVariable UUID id, @Valid @RequestBody Metadata body, Authentication auth) {
    db.queryForList("select id from documents where id=? for update", id);
    access.require(id, user(auth), "owner");
    db.update(
        "update documents set title=?,visibility=?,updated_at=now() where id=?",
        body.title(),
        body.visibility(),
        id);
    store.audit(id, user(auth), "Updated document settings");
  }

  record TitleAlignment(@NotNull @Pattern(regexp = "left|center|right") String alignment) {}

  @PutMapping("/documents/{id}/title-alignment")
  @Transactional
  public Map<String, Object> titleAlignment(
      @PathVariable UUID id, @Valid @RequestBody TitleAlignment body, Authentication auth) {
    db.queryForList("select id from documents where id=? for update", id);
    access.require(id, user(auth), "edit");
    // One field, serialized by PostgreSQL: concurrent updates cannot overwrite title/content.
    return db.queryForMap(
        "update documents set title_alignment=?, title_alignment_version=title_alignment_version+1"
            + " where id=? returning id,title_alignment,title_alignment_version",
        body.alignment(),
        id);
  }

  @PutMapping("/documents/{id}/favorite")
  public void favorite(@PathVariable UUID id, Authentication auth) {
    access.require(id, user(auth), "read");
    db.update("insert into favorites values(?,?) on conflict do nothing", id, user(auth));
  }

  @DeleteMapping("/documents/{id}/favorite")
  public void unfavorite(@PathVariable UUID id, Authentication auth) {
    access.require(id, user(auth), "read");
    db.update("delete from favorites where document_id=? and user_id=?", id, user(auth));
  }

  @GetMapping("/documents/{id}/permissions")
  public List<Map<String, Object>> permissions(@PathVariable UUID id, Authentication auth) {
    access.require(id, user(auth), "owner");
    return db.queryForList(
        "select p.user_id,p.role,u.name,u.email from document_permissions p join users u on"
            + " u.id=p.user_id where document_id=?",
        id);
  }

  @PutMapping("/documents/{id}/permissions")
  @Transactional
  public void permission(
      @PathVariable UUID id, @Valid @RequestBody Permission p, Authentication auth) {
    db.queryForList("select id from documents where id=? for update", id);
    access.require(id, user(auth), "owner");
    db.update(
        "insert into document_permissions values(?,?,?) on conflict(document_id,user_id) do update"
            + " set role=excluded.role",
        id,
        p.userId(),
        p.role());
    store.audit(id, user(auth), "Changed document access");
  }

  @DeleteMapping("/documents/{id}/permissions/{who}")
  @Transactional
  public void revoke(@PathVariable UUID id, @PathVariable UUID who, Authentication auth) {
    db.queryForList("select id from documents where id=? for update", id);
    access.require(id, user(auth), "owner");
    db.update("delete from document_permissions where document_id=? and user_id=?", id, who);
    store.audit(id, user(auth), "Removed explicit document access");
  }

  @GetMapping("/documents/{id}/shares")
  public Map<String, Object> shares(@PathVariable UUID id, Authentication auth) {
    access.require(id, user(auth), "owner");
    return Map.of(
        "active",
        db.queryForObject(
            "select count(*) from share_links where document_id=? and expires_at>now()",
            Long.class,
            id));
  }

  @PostMapping("/documents/{id}/shares")
  @Transactional
  public Map<String, Object> share(@PathVariable UUID id, Authentication auth) {
    db.queryForList("select id from documents where id=? for update", id);
    access.require(id, user(auth), "owner");
    String token = token();
    db.update(
        "insert into share_links values(?,?,now()+interval '7 days',?)",
        hash(token),
        id,
        user(auth));
    store.audit(id, user(auth), "Created a public read-only link");
    return Map.of("token", token);
  }

  @DeleteMapping("/documents/{id}/shares")
  public void revokeShares(@PathVariable UUID id, Authentication auth) {
    access.require(id, user(auth), "owner");
    db.update("delete from share_links where document_id=?", id);
  }

  @GetMapping("/public/{token}")
  public Map<String, Object> publicDocument(@PathVariable String token) {
    var rows =
        db.queryForList(
            "select d.id,d.title,d.title_alignment,d.revision from documents d join share_links s"
                + " on s.document_id=d.id where s.token_hash=? and s.expires_at>now() and"
                + " d.deleted_at is null",
            hash(token));
    if (rows.isEmpty()) throw new ResponseStatusException(NOT_FOUND);
    var d = rows.getFirst();
    return Map.of(
        "title",
        d.get("title"),
        "title_alignment",
        d.get("title_alignment"),
        "snapshot",
        store.reconstruct((UUID) d.get("id"), ((Number) d.get("revision")).longValue()).snapshot());
  }

  @GetMapping("/notifications")
  public List<Map<String, Object>> notifications(Authentication auth) {
    return db.queryForList(
        "select c.id,c.document_id,c.body,u.name,m.read_at from mentions m join comments c on"
            + " c.id=m.comment_id join users u on u.id=c.author_id join documents d on"
            + " d.id=c.document_id where m.user_id=? and d.deleted_at is null and (d.owner_id=? or"
            + " exists(select 1 from document_permissions p where p.document_id=d.id and"
            + " p.user_id=?) or (d.visibility='workspace' and exists(select 1 from"
            + " workspace_members w where w.workspace_id=d.workspace_id and w.user_id=?))) order by"
            + " c.created_at desc limit 40",
        user(auth),
        user(auth),
        user(auth),
        user(auth));
  }

  static String token() {
    byte[] bytes = new byte[32];
    new SecureRandom().nextBytes(bytes);
    return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
  }

  static String hash(String token) {
    if (token.length() > 200) throw new ResponseStatusException(BAD_REQUEST);
    try {
      return HexFormat.of()
          .formatHex(
              MessageDigest.getInstance("SHA-256").digest(token.getBytes(StandardCharsets.UTF_8)));
    } catch (NoSuchAlgorithmException e) {
      throw new IllegalStateException(e);
    }
  }
}
