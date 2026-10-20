package dev.coedit.crdt;

import java.util.*;

/** RGA forests: root forest orders blocks; each block owns a text forest. Not thread-safe. */
public final class CRDTDocument {
  public record Element(String id, String after, String value, String block) {}

  public record Register(String id, String value) {}

  public record Snapshot(
      List<Element> elements, Set<String> deleted, Map<String, Register> registers, long clock) {}

  private final Map<String, Element> elements = new HashMap<>();
  private final Set<String> deleted = new HashSet<>();
  private final Map<String, Register> registers = new HashMap<>();
  private long clock;

  public CRDTDocument() {}

  public CRDTDocument(Snapshot snapshot) {
    snapshot.elements().forEach(e -> elements.put(e.id(), e));
    deleted.addAll(snapshot.deleted());
    registers.putAll(snapshot.registers());
    clock = snapshot.clock();
  }

  public long clock() {
    return clock;
  }

  public int elementCount() {
    return elements.size();
  }

  public void apply(Operation op) {
    op.validate();
    clock = Math.max(clock, ElementId.parse(op.id()).clock());
    if (op.type().endsWith("+")) {
      Element e =
          new Element(
              op.id(),
              op.after(),
              op.value(),
              op.type().equals("B+") ? ElementId.ROOT : op.block());
      Element old = elements.putIfAbsent(e.id(), e);
      if (old != null && !old.equals(e)) throw new IllegalArgumentException("Identifier collision");
    } else if (op.type().endsWith("-")) {
      deleted.add((op.type().equals("B-") ? ElementId.ROOT : op.block()) + "|" + op.target());
    } else {
      String key = op.block() + "|" + op.type();
      Register old = registers.get(key);
      if (old == null || ElementId.parse(op.id()).compareTo(ElementId.parse(old.id())) > 0)
        registers.put(key, new Register(op.id(), op.value()));
    }
  }

  public List<Element> sequence(String block) {
    Map<String, List<Element>> children = new HashMap<>();
    for (Element e : elements.values())
      if (e.block().equals(block))
        children.computeIfAbsent(e.after(), k -> new ArrayList<>()).add(e);
    children
        .values()
        .forEach(
            list ->
                list.sort((a, b) -> ElementId.parse(b.id()).compareTo(ElementId.parse(a.id()))));
    Deque<Element> stack = new ArrayDeque<>();
    pushReverse(stack, children.getOrDefault(ElementId.ROOT, List.of()));
    List<Element> result = new ArrayList<>();
    while (!stack.isEmpty()) {
      Element e = stack.pop();
      if (!deleted.contains(block + "|" + e.id())) result.add(e);
      pushReverse(stack, children.getOrDefault(e.id(), List.of()));
    }
    return result;
  }

  private void pushReverse(Deque<Element> stack, List<Element> list) {
    for (int i = list.size() - 1; i >= 0; i--) stack.push(list.get(i));
  }

  public String text(String block) {
    StringBuilder s = new StringBuilder();
    sequence(block).forEach(e -> s.append(e.value()));
    return s.toString();
  }

  public String plainText() {
    return String.join("\n", sequence(ElementId.ROOT).stream().map(b -> text(b.id())).toList());
  }

  public String kind(Element e) {
    Register r = registers.get(e.id() + "|KIND");
    return r == null ? e.value() : r.value();
  }

  public Snapshot snapshot() {
    List<Element> sorted = new ArrayList<>(elements.values());
    sorted.sort(Comparator.comparing(e -> ElementId.parse(e.id())));
    return new Snapshot(sorted, new TreeSet<>(deleted), new TreeMap<>(registers), clock);
  }
}
