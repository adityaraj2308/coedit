package dev.coedit.crdt;

public record ElementId(long clock, String client) implements Comparable<ElementId> {
  public static final String ROOT = "0@root";

  public static ElementId parse(String value) {
    if (value == null || !value.matches("(?:0@root|[1-9][0-9]{0,14}@[A-Za-z0-9_-]{1,80})"))
      throw new IllegalArgumentException("Invalid element identifier");
    String[] parts = value.split("@");
    return new ElementId(Long.parseLong(parts[0]), parts[1]);
  }

  public int compareTo(ElementId other) {
    int order = Long.compare(clock, other.clock);
    return order != 0 ? order : client.compareTo(other.client);
  }

  public String toString() {
    return clock + "@" + client;
  }
}
