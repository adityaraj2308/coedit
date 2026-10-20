package dev.coedit;

import static org.springframework.http.HttpStatus.*;

import dev.coedit.crdt.Operation;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/documents/{id}")
public class DocumentController {
  final DocumentStore store;
  final JdbcTemplate db;
  final Access access;
  final EventBus events;

  DocumentController(DocumentStore store, JdbcTemplate db, Access access, EventBus events) {
    this.store = store;
    this.db = db;
    this.access = access;
    this.events = events;
  }

  @GetMapping("/sync")
  public DocumentStore.Sync sync(
      @PathVariable UUID id, @RequestParam(defaultValue = "0") long after, Authentication auth) {
    return store.sync(id, WorkspaceController.user(auth), after);
  }

  @PostMapping("/operations")
  public DocumentStore.Accepted operations(
      @PathVariable UUID id, @RequestBody List<Operation> ops, Authentication auth) {
    var result = store.append(id, WorkspaceController.user(auth), ops);
    events.dirty(id);
    return result;
  }

  record Checkpoint(@NotBlank @Size(max = 200) String summary) {}

  @PostMapping("/versions")
  public Map<String, Object> checkpoint(
      @PathVariable UUID id, @Valid @RequestBody Checkpoint body, Authentication auth) {
    return Map.of("id", store.checkpoint(id, WorkspaceController.user(auth), body.summary()));
  }

  @GetMapping("/versions")
  public List<Map<String, Object>> versions(@PathVariable UUID id, Authentication auth) {
    access.require(id, WorkspaceController.user(auth), "read");
    return db.queryForList(
        "select s.id,s.revision,s.summary,s.created_at,u.name from document_snapshots s join users"
            + " u on u.id=s.actor_id where s.document_id=? order by s.created_at desc limit 100",
        id);
  }

  @GetMapping("/versions/{version}")
  public Object version(@PathVariable UUID id, @PathVariable UUID version, Authentication auth) {
    access.require(id, WorkspaceController.user(auth), "read");
    var rows =
        db.queryForList(
            "select state::text from document_snapshots where id=? and document_id=?", version, id);
    if (rows.isEmpty()) throw new ResponseStatusException(NOT_FOUND);
    return store.decode(
        (String) rows.getFirst().get("state"), dev.coedit.crdt.CRDTDocument.Snapshot.class);
  }

  @PostMapping("/versions/{version}/restore")
  public void restore(@PathVariable UUID id, @PathVariable UUID version, Authentication auth) {
    store.restore(id, WorkspaceController.user(auth), version);
    events.dirty(id);
  }

  record Comment(
      @NotBlank @Size(max = 4000) String body,
      @Size(max = 100) String blockId,
      @Size(max = 100) String anchorId,
      UUID parentId,
      @Size(max = 30) List<UUID> mentions) {}

  @GetMapping("/comments")
  public List<Map<String, Object>> comments(@PathVariable UUID id, Authentication auth) {
    access.require(id, WorkspaceController.user(auth), "read");
    return db.queryForList(
        "select c.*,u.name from comments c join users u on u.id=c.author_id where document_id=?"
            + " order by created_at",
        id);
  }

  @PostMapping("/comments")
  @Transactional
  public Map<String, Object> comment(
      @PathVariable UUID id, @Valid @RequestBody Comment c, Authentication auth) {
    UUID user = WorkspaceController.user(auth);
    access.require(id, user, "comment");
    if (c.parentId() != null
        && db.queryForObject(
                "select count(*) from comments where id=? and document_id=?",
                Long.class,
                c.parentId(),
                id)
            == 0) throw new ResponseStatusException(BAD_REQUEST, "Reply target not found");
    UUID comment = UUID.randomUUID();
    db.update(
        "insert into comments(id,document_id,block_id,anchor_id,parent_id,author_id,body)"
            + " values(?,?,?,?,?,?,?)",
        comment,
        id,
        c.blockId(),
        c.anchorId(),
        c.parentId(),
        user,
        c.body());
    if (c.mentions() != null)
      for (UUID mentioned : new HashSet<>(c.mentions())) {
        access.require(id, mentioned, "read");
        db.update("insert into mentions(comment_id,user_id) values(?,?)", comment, mentioned);
      }
    store.audit(id, user, "Added a comment");
    events.afterCommit(id, "COMMENT_EVENT");
    return Map.of("id", comment);
  }

  record Resolve(boolean resolved) {}

  @PatchMapping("/comments/{comment}")
  @Transactional
  public void resolve(
      @PathVariable UUID id,
      @PathVariable UUID comment,
      @RequestBody Resolve body,
      Authentication auth) {
    access.require(id, WorkspaceController.user(auth), "comment");
    if (db.update(
            "update comments set resolved=? where id=? and document_id=?",
            body.resolved(),
            comment,
            id)
        == 0) throw new ResponseStatusException(NOT_FOUND);
    events.afterCommit(id, "COMMENT_EVENT");
  }
}
