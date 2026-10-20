package dev.coedit.crdt;

import static org.junit.jupiter.api.Assertions.*;

import java.util.*;
import org.junit.jupiter.api.Test;

class ConvergenceTest {
  static final class Replica {
    String client;
    CRDTDocument doc = new CRDTDocument();
    List<Operation> log = new ArrayList<>();

    Replica(String client) {
      this.client = client;
    }

    Operation emit(String type, String block, String after, String target, String value) {
      Operation op =
          new Operation((doc.clock() + 1) + "@" + client, type, block, after, target, value);
      doc.apply(op);
      log.add(op);
      return op;
    }

    void edit(String block, String value) {
      var old = doc.sequence(block);
      var next = value.codePoints().mapToObj(cp -> new String(Character.toChars(cp))).toList();
      int left = 0, right = 0;
      while (left < old.size()
          && left < next.size()
          && old.get(left).value().equals(next.get(left))) left++;
      while (right < old.size() - left
          && right < next.size() - left
          && old.get(old.size() - 1 - right).value().equals(next.get(next.size() - 1 - right)))
        right++;
      for (var e : old.subList(left, old.size() - right)) emit("T-", block, null, e.id(), null);
      String after = left == 0 ? ElementId.ROOT : old.get(left - 1).id();
      for (String v : next.subList(left, next.size() - right))
        after = emit("T+", block, after, null, v).id();
    }
  }

  @Test
  void compatibleEdits() {
    Replica seed = new Replica("seed");
    String block = seed.emit("B+", null, ElementId.ROOT, null, "paragraph").id();
    seed.edit(block, "Distributed systems are useful.");
    Replica a = new Replica("A"), b = new Replica("B");
    seed.log.forEach(a.doc::apply);
    seed.log.forEach(b.doc::apply);
    a.edit(block, "Modern distributed systems are useful.");
    b.edit(block, "Distributed systems are very useful.");
    a.log.forEach(b.doc::apply);
    b.log.forEach(a.doc::apply);
    assertEquals("Modern distributed systems are very useful.", a.doc.text(block));
    assertEquals(a.doc.snapshot(), b.doc.snapshot());
  }

  @Test
  void randomizedDelivery() {
    for (int seed = 0; seed < 1000; seed++) {
      Random random = new Random(seed);
      Replica initial = new Replica("seed");
      String block = initial.emit("B+", null, ElementId.ROOT, null, "paragraph").id();
      initial.edit(block, "Distributed systems are useful.");
      List<Operation> log = new ArrayList<>(initial.log);
      List<Replica> replicas =
          List.of(new Replica("A"), new Replica("B"), new Replica("C"), new Replica("D"));
      replicas.forEach(r -> log.forEach(r.doc::apply));
      for (int step = 0; step < 60; step++) {
        Replica r = replicas.get(random.nextInt(4));
        if (random.nextBoolean()) log.forEach(r.doc::apply);
        String t = r.doc.text(block);
        int pos = random.nextInt(t.length() + 1);
        r.log.clear();
        r.edit(
            block,
            random.nextBoolean() && pos < t.length()
                ? t.substring(0, pos) + t.substring(pos + 1)
                : t.substring(0, pos) + "x" + t.substring(pos));
        log.addAll(r.log);
      }
      log.addAll(new ArrayList<>(log));
      CRDTDocument.Snapshot expected = null;
      for (Replica r : replicas) {
        Collections.shuffle(log, random);
        r.doc = new CRDTDocument(r.doc.snapshot());
        log.forEach(r.doc::apply);
        if (expected == null) expected = r.doc.snapshot();
        assertEquals(expected, r.doc.snapshot(), "seed " + seed);
      }
    }
  }

  @Test
  void deleteBeforeInsertAndCycleRejection() {
    CRDTDocument d = new CRDTDocument();
    d.apply(new Operation("3@a", "T-", "1@a", null, "2@a", null));
    d.apply(new Operation("2@a", "T+", "1@a", ElementId.ROOT, null, "x"));
    d.apply(new Operation("1@a", "B+", null, ElementId.ROOT, null, "paragraph"));
    assertEquals("", d.text("1@a"));
    assertThrows(
        IllegalArgumentException.class,
        () -> d.apply(new Operation("4@a", "T+", "1@a", "4@a", null, "y")));
  }
}
