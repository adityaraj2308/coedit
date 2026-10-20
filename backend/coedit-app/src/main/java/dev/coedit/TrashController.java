package dev.coedit;

import static org.springframework.http.HttpStatus.*;

import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api")
public class TrashController {
  final JdbcTemplate db;
  final Access access;
  final EventBus events;

  TrashController(JdbcTemplate db, Access access, EventBus events) {
    this.db = db;
    this.access = access;
    this.events = events;
  }

  @GetMapping("/trash")
  public List<Map<String, Object>> list(Authentication auth) {
    return db.queryForList(
        "select id,title,workspace_id,deleted_at from documents where owner_id=? and deleted_at is"
            + " not null order by deleted_at desc",
        WorkspaceController.user(auth));
  }

  private void ownedDeleted(UUID id, Authentication auth) {
    if (db.queryForList(
            "select id from documents where id=? and owner_id=? and deleted_at is not null for"
                + " update",
            id,
            WorkspaceController.user(auth))
        .isEmpty()) throw new ResponseStatusException(NOT_FOUND, "Trashed document not found");
  }

  @DeleteMapping("/documents/{id}")
  @Transactional
  public void trash(@PathVariable UUID id, Authentication auth) {
    if (db.queryForList(
            "select id from documents where id=? and owner_id=? and deleted_at is null for update",
            id,
            WorkspaceController.user(auth))
        .isEmpty()) throw new ResponseStatusException(NOT_FOUND, "Owned document not found");
    access.require(id, WorkspaceController.user(auth), "owner");
    db.update("update documents set deleted_at=now() where id=?", id);
    db.update("delete from share_links where document_id=?", id);
    events.afterCommit(id, "PERMISSION_EVENT");
  }

  @PostMapping("/trash/{id}/restore")
  @Transactional
  public void restore(@PathVariable UUID id, Authentication auth) {
    ownedDeleted(id, auth);
    db.update("update documents set deleted_at=null where id=?", id);
  }

  @DeleteMapping("/trash/{id}")
  @Transactional
  public void purge(@PathVariable UUID id, @RequestParam String confirmation, Authentication auth) {
    ownedDeleted(id, auth);
    if (!"DELETE".equals(confirmation))
      throw new ResponseStatusException(BAD_REQUEST, "Type DELETE to permanently delete");
    db.update("delete from documents where id=?", id);
    events.afterCommit(id, "PERMISSION_EVENT");
  }
}
