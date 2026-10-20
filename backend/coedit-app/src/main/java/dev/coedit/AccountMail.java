package dev.coedit;

/** Delivery boundary for account email. */
public interface AccountMail {
  void send(String address, String purpose, String token);
}
