package dev.coedit.crdt;

import java.util.Set;

public record Operation(
    String id, String type, String block, String after, String target, String value) {
  public static final Set<String> KINDS =
      Set.of("paragraph", "heading", "bullet", "number", "quote", "code", "divider", "checklist");

  public void validate() {
    long clock = ElementId.parse(id).clock();
    if (clock == 0 || !Set.of("B+", "B-", "T+", "T-", "KIND", "CHECK").contains(type))
      throw new IllegalArgumentException("Invalid operation");
    if (type.startsWith("T") || type.equals("KIND") || type.equals("CHECK")) {
      if (ElementId.parse(block).clock() == 0) throw new IllegalArgumentException("Invalid block");
    }
    if (type.endsWith("+")) {
      if (ElementId.parse(after).clock() >= clock)
        throw new IllegalArgumentException("Invalid causal predecessor");
      if (type.equals("B+") && !KINDS.contains(value))
        throw new IllegalArgumentException("Invalid block kind");
      if (type.equals("T+")
          && (value == null
              || value.codePointCount(0, value.length()) != 1
              || (value.length() == 1 && Character.isSurrogate(value.charAt(0)))))
        throw new IllegalArgumentException("Insert one Unicode scalar");
    }
    if (type.endsWith("-")
        && (ElementId.parse(target).clock() == 0 || ElementId.parse(target).clock() >= clock))
      throw new IllegalArgumentException("Invalid deletion target");
    if (type.equals("KIND") && !KINDS.contains(value))
      throw new IllegalArgumentException("Invalid kind");
    if (type.equals("CHECK") && !Set.of("true", "false").contains(value))
      throw new IllegalArgumentException("Invalid check");
  }
}
