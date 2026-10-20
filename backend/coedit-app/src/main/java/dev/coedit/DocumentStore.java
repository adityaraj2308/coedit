package dev.coedit;

import static org.springframework.http.HttpStatus.*;

import com.fasterxml.jackson.databind.ObjectMapper;
import dev.coedit.crdt.*;
import io.micrometer.core.instrument.MeterRegistry;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class DocumentStore {
  public record Stored(long seq, Operation operation) {}

  public record Sync(
      long cursor,
      long head,
      CRDTDocument.Snapshot snapshot,
      List<Stored> operations,
      boolean more) {}

  public record Accepted(List<String> acknowledged, long head) {}

  final JdbcTemplate db;
  final ObjectMapper json;
  final Access access;
  final MeterRegistry metrics;

  DocumentStore(JdbcTemplate db, ObjectMapper json, Access access, MeterRegistry metrics) {
    this.db = db;
    this.json = json;
    this.access = access;
    this.metrics = metrics;
  }

  String encode(Object value) {
    try {
      return json.writeValueAsString(value);
    } catch (Exception e) {
      throw new IllegalStateException(e);
    }
  }

  <T> T decode(String value, Class<T> type) {
    try {
      return json.readValue(value, type);
    } catch (Exception e) {
      throw new IllegalStateException("Invalid persisted data", e);
    }
  }

  private long head(UUID doc, boolean lock) {
    var rows =
        db.queryForList(
            "select revision from documents where id=?" + (lock ? " for update" : ""), doc);
    if (rows.isEmpty()) throw new ResponseStatusException(NOT_FOUND);
    return ((Number) rows.getFirst().get("revision")).longValue();
  }

  public CRDTDocument reconstruct(UUID doc, long through) {
    var snaps =
        db.queryForList(
            "select revision,state::text from document_snapshots where document_id=? and"
                + " revision<=? order by revision desc limit 1",
            doc,
            through);
    CRDTDocument state = new CRDTDocument();
    long after = 0;
    if (!snaps.isEmpty()) {
      state =
          new CRDTDocument(
              decode((String) snaps.getFirst().get("state"), CRDTDocument.Snapshot.class));
      after = ((Number) snaps.getFirst().get("revision")).longValue();
    }
    final CRDTDocument target = state;
    db.query(
        "select payload::text from crdt_operations where document_id=? and seq>? and seq<=? order"
            + " by seq",
        rs -> {
          target.apply(decode(rs.getString(1), Operation.class));
        },
        doc,
        after,
        through);
    return state;
  }

  @Transactional(readOnly = true)
  public Sync sync(UUID doc, UUID actor, long after) {
    access.require(doc, actor, "read");
    long start = System.nanoTime();
    metrics.counter("sync_requests_total").increment();
    long head = head(doc, false);
    if (after < 0 || after > head)
      throw new ResponseStatusException(CONFLICT, "Invalid sync cursor");
    CRDTDocument.Snapshot snapshot = null;
    if (after == 0 || head - after > 5000) {
      var rows =
          db.queryForList(
              "select revision,state::text from document_snapshots where document_id=? and"
                  + " revision<=? order by revision desc limit 1",
              doc,
              head);
      if (!rows.isEmpty()) {
        after = ((Number) rows.getFirst().get("revision")).longValue();
        snapshot = decode((String) rows.getFirst().get("state"), CRDTDocument.Snapshot.class);
      }
    }
    List<Stored> ops =
        db.query(
            "select seq,payload::text from crdt_operations where document_id=? and seq>? and seq<=?"
                + " order by seq limit 1000",
            (rs, n) -> new Stored(rs.getLong(1), decode(rs.getString(2), Operation.class)),
            doc,
            after,
            head);
    long cursor = ops.isEmpty() ? after : ops.getLast().seq();
    metrics
        .timer("sync_duration")
        .record(System.nanoTime() - start, java.util.concurrent.TimeUnit.NANOSECONDS);
    return new Sync(cursor, head, snapshot, ops, cursor < head);
  }

  @Transactional
  public Accepted append(UUID doc, UUID actor, List<Operation> ops) {
    if (ops == null || ops.isEmpty() || ops.size() > 500)
      throw new ResponseStatusException(BAD_REQUEST, "Batch must contain 1–500 operations");
    long head = head(doc, true);
    access.require(doc, actor, "edit");
    CRDTDocument state = reconstruct(doc, head);
    List<String> ack = new ArrayList<>();
    int persisted = 0;
    for (Operation op : ops) {
      op.validate();
      metrics.counter("crdt_operations_received_total").increment();
      String encoded = encode(op);
      var old =
          db.queryForList(
              "select payload = ?::jsonb as same from crdt_operations where document_id=? and"
                  + " operation_id=?",
              encoded,
              doc,
              op.id());
      if (!old.isEmpty()) {
        if (!Boolean.TRUE.equals(old.getFirst().get("same")))
          throw new ResponseStatusException(CONFLICT, "Operation ID collision");
        metrics.counter("duplicate_operations_total").increment();
        ack.add(op.id());
        continue;
      }
      if (head >= 1000000)
        throw new ResponseStatusException(PAYLOAD_TOO_LARGE, "Document operation capacity reached");
      if (ElementId.parse(op.id()).clock() > state.clock() + 1000000)
        throw new ResponseStatusException(BAD_REQUEST, "Logical clock jump exceeds limit");
      state.apply(op);
      if (state.elementCount() > 250000)
        throw new ResponseStatusException(PAYLOAD_TOO_LARGE, "Document capacity reached");
      db.update(
          "insert into crdt_operations(document_id,seq,operation_id,actor_id,payload)"
              + " values(?,?,?,?,?::jsonb)",
          doc,
          ++head,
          op.id(),
          actor,
          encoded);
      ack.add(op.id());
      persisted++;
    }
    if (persisted > 0) {
      db.update(
          "update documents set revision=?,content=?,updated_at=now() where id=?",
          head,
          state.plainText(),
          doc);
      final int committedCount = persisted;
      org.springframework.transaction.support.TransactionSynchronizationManager
          .registerSynchronization(
              new org.springframework.transaction.support.TransactionSynchronization() {
                public void afterCommit() {
                  metrics.counter("crdt_operations_persisted_total").increment(committedCount);
                }
              });
      metrics.summary("operations_per_document").record(head);
      Long last =
          db.queryForObject(
              "select coalesce(max(revision),0) from document_snapshots where document_id=?",
              Long.class,
              doc);
      if (head - last >= 500) snapshot(doc, actor, head, state, "Automatic checkpoint");
    }
    return new Accepted(ack, head);
  }

  private UUID snapshot(UUID doc, UUID actor, long revision, CRDTDocument state, String summary) {
    long start = System.nanoTime();
    UUID id = UUID.randomUUID();
    db.update(
        "insert into document_snapshots(id,document_id,revision,state,actor_id,summary)"
            + " values(?,?,?,?::jsonb,?,?)",
        id,
        doc,
        revision,
        encode(state.snapshot()),
        actor,
        summary);
    metrics
        .timer("snapshot_creation_duration")
        .record(System.nanoTime() - start, java.util.concurrent.TimeUnit.NANOSECONDS);
    return id;
  }

  @Transactional
  public UUID checkpoint(UUID doc, UUID actor, String summary) {
    long head = head(doc, true);
    access.require(doc, actor, "edit");
    UUID id = snapshot(doc, actor, head, reconstruct(doc, head), summary);
    audit(doc, actor, "Created a checkpoint");
    return id;
  }

  @Transactional
  public void restore(UUID doc, UUID actor, UUID snapshot) {
    long head = head(doc, true);
    access.require(doc, actor, "owner");
    var rows =
        db.queryForList(
            "select state::text from document_snapshots where id=? and document_id=?",
            snapshot,
            doc);
    if (rows.isEmpty()) throw new ResponseStatusException(NOT_FOUND);
    CRDTDocument
        old =
            new CRDTDocument(
                decode((String) rows.getFirst().get("state"), CRDTDocument.Snapshot.class)),
        current = reconstruct(doc, head);
    String client = "restore_" + UUID.randomUUID().toString().replace("-", "");
    long clock = current.clock();
    List<Operation> ops = new ArrayList<>();
    for (var b : current.sequence(ElementId.ROOT))
      ops.add(new Operation(++clock + "@" + client, "B-", null, null, b.id(), null));
    String predecessor = ElementId.ROOT;
    for (var b : old.sequence(ElementId.ROOT)) {
      String block = ++clock + "@" + client;
      ops.add(new Operation(block, "B+", null, predecessor, null, old.kind(b)));
      predecessor = block;
      String after = ElementId.ROOT;
      for (var e : old.sequence(b.id())) {
        String id = ++clock + "@" + client;
        ops.add(new Operation(id, "T+", block, after, null, e.value()));
        after = id;
      }
      var checked = old.snapshot().registers().get(b.id() + "|CHECK");
      if (checked != null)
        ops.add(new Operation(++clock + "@" + client, "CHECK", block, null, null, checked.value()));
    }
    for (int i = 0; i < ops.size(); i += 500)
      append(doc, actor, ops.subList(i, Math.min(i + 500, ops.size())));
    checkpoint(doc, actor, "Restored version " + snapshot.toString().substring(0, 8));
    audit(doc, actor, "Restored a version");
  }

  void audit(UUID doc, UUID actor, String action) {
    db.update(
        "insert into audit_events(workspace_id,actor_id,document_id,action) select"
            + " workspace_id,?,id,? from documents where id=?",
        actor,
        action,
        doc);
  }
}
