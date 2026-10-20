package dev.coedit;

import io.micrometer.core.instrument.MeterRegistry;
import java.util.concurrent.Executor;
import org.springframework.beans.factory.annotation.*;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.*;

@Service
public class SmtpAccountMail implements AccountMail {
  private final JavaMailSender sender;
  private final Executor executor;
  private final MeterRegistry metrics;
  private final String from, publicUrl;

  public SmtpAccountMail(
      JavaMailSender sender,
      @Qualifier("accountMailExecutor") Executor executor,
      MeterRegistry metrics,
      @Value("${coedit.mail-from}") String from,
      @Value("${coedit.public-url}") String publicUrl) {
    this.sender = sender;
    this.executor = executor;
    this.metrics = metrics;
    this.from = from;
    this.publicUrl = publicUrl.replaceAll("/+$", "");
  }

  public void send(String address, String purpose, String token) {
    boolean verify = purpose.equals("verify");
    var message = new SimpleMailMessage();
    message.setFrom(from);
    message.setTo(address);
    message.setSubject(verify ? "Verify your CoEdit email" : "Reset your CoEdit password");
    // Fragment tokens never reach HTTP request paths or referrer headers.
    message.setText(
        (verify ? "Confirm your email to start using CoEdit." : "Choose a new CoEdit password.")
            + "\n\n"
            + publicUrl
            + "/#"
            + (verify ? "verify/" : "reset/")
            + token
            + "\n\nThis link expires and can be used once. Request a new link if it has expired."
            + "\nIf you did not request this, you can ignore this email.");
    Runnable enqueue =
        () -> {
          try {
            executor.execute(
                () -> {
                  try {
                    sender.send(message);
                  } catch (RuntimeException failed) {
                    failure(purpose);
                  }
                });
          } catch (RuntimeException unavailable) {
            failure(purpose);
          }
        };
    // Avoid sending an unusable link before commit; avoid disclosing SMTP timing in public
    // responses.
    if (TransactionSynchronizationManager.isSynchronizationActive())
      TransactionSynchronizationManager.registerSynchronization(
          new TransactionSynchronization() {
            @Override
            public void afterCommit() {
              enqueue.run();
            }
          });
    else enqueue.run();
  }

  private void failure(String purpose) {
    metrics.counter("account_email_delivery_failures", "purpose", purpose).increment();
  }
}
