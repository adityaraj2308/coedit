package dev.coedit;

import static org.springframework.http.HttpStatus.*;

import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

@Service
public class Access {
  final JdbcTemplate db;

  Access(JdbcTemplate db) {
    this.db = db;
  }

  public String role(UUID document, UUID user) {
    var rows =
        db.queryForList(
            "select case when d.owner_id=? then 'OWNER' else coalesce(p.role,case when"
                + " d.visibility='workspace' then m.role end) end as role from documents d left"
                + " join document_permissions p on p.document_id=d.id and p.user_id=? left join"
                + " workspace_members m on m.workspace_id=d.workspace_id and m.user_id=? where"
                + " d.id=? and d.deleted_at is null",
            user,
            user,
            user,
            document);
    if (rows.isEmpty() || rows.getFirst().get("role") == null)
      throw new ResponseStatusException(NOT_FOUND, "Document not found");
    return (String) rows.getFirst().get("role");
  }

  public void require(UUID doc, UUID user, String action) {
    String role = role(doc, user);
    boolean allowed =
        switch (action) {
          case "read" -> true;
          case "comment" -> !role.equals("VIEWER");
          case "edit" -> Set.of("OWNER", "EDITOR").contains(role);
          case "owner" -> role.equals("OWNER");
          default -> false;
        };
    if (!allowed) throw new ResponseStatusException(FORBIDDEN, "Insufficient permission");
  }

  public String workspace(UUID workspace, UUID user) {
    var rows =
        db.queryForList(
            "select role from workspace_members where workspace_id=? and user_id=?",
            workspace,
            user);
    if (rows.isEmpty()) throw new ResponseStatusException(NOT_FOUND, "Workspace not found");
    return (String) rows.getFirst().get("role");
  }

  public void workspaceOwner(UUID workspace, UUID user) {
    if (!workspace(workspace, user).equals("OWNER"))
      throw new ResponseStatusException(FORBIDDEN, "Workspace owner required");
  }
}
