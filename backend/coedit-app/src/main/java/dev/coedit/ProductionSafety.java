package dev.coedit;

import java.net.URI;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/** Fail closed when the explicit production stack is selected. */
@Component
public class ProductionSafety {
  public ProductionSafety(
      @Value("${coedit.production:false}") boolean production,
      @Value("${coedit.origin}") String origin,
      @Value("${coedit.cookie-secure}") boolean secure,
      @Value("${coedit.signup-enabled:true}") boolean signup,
      @Value("${spring.mail.host}") String smtp,
      @Value("${spring.mail.properties.mail.smtp.starttls.required:false}") boolean tls) {
    URI url = URI.create(origin);
    if (url.getHost() == null
        || url.getUserInfo() != null
        || url.getQuery() != null
        || url.getFragment() != null
        || (url.getPath() != null && !url.getPath().isEmpty()))
      throw new IllegalStateException(
          "APP_ORIGIN must be an origin without a path or trailing slash");
    if (production
        && (!url.getScheme().equals("https")
            || !secure
            || (signup
                && (!tls || smtp.isBlank() || smtp.equals("mailpit") || smtp.equals("localhost")))))
      throw new IllegalStateException(
          "Production requires HTTPS and secure cookies. Public signup additionally requires"
              + " configured SMTP with TLS.");
  }
}
