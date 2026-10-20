package dev.coedit;

import static org.junit.jupiter.api.Assertions.*;

import java.nio.charset.StandardCharsets;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.*;

class GuardFilterTest {
  @Test
  void rejectsUnknownLengthOversizeBody() throws Exception {
    var req =
        new MockHttpServletRequest("POST", "/api/documents") {
          public long getContentLengthLong() {
            return -1;
          }

          public int getContentLength() {
            return -1;
          }
        };
    req.setContent(new byte[262145]);
    var res = new MockHttpServletResponse();
    new SecurityConfig.GuardFilter("https://coedit.test")
        .doFilter(req, res, (a, b) -> fail("Oversize body reached application"));
    assertEquals(413, res.getStatus());
  }

  @Test
  void retainsValidBody() throws Exception {
    var req = new MockHttpServletRequest("POST", "/api/documents");
    req.setContent("hello".getBytes(StandardCharsets.UTF_8));
    var res = new MockHttpServletResponse();
    new SecurityConfig.GuardFilter("https://coedit.test")
        .doFilter(
            req,
            res,
            (a, b) ->
                assertEquals(
                    "hello",
                    new String(a.getInputStream().readAllBytes(), StandardCharsets.UTF_8)));
    assertEquals(200, res.getStatus());
  }

  @Test
  void rejectsCrossOriginMutation() throws Exception {
    var req = new MockHttpServletRequest("POST", "/api/documents");
    req.addHeader("Origin", "https://evil.test");
    var res = new MockHttpServletResponse();
    new SecurityConfig.GuardFilter("https://coedit.test")
        .doFilter(req, res, (a, b) -> fail("Cross-origin request reached application"));
    assertEquals(403, res.getStatus());
  }

  @Test
  void authenticationRateLimitRejectsThirtyFirstRequest() throws Exception {
    var filter = new SecurityConfig.GuardFilter("https://coedit.test");
    for (int i = 0; i < 31; i++) {
      var req = new MockHttpServletRequest("POST", "/api/auth/forgot-password");
      var res = new MockHttpServletResponse();
      filter.doFilter(req, res, (a, b) -> {});
      assertEquals(i < 30 ? 200 : 429, res.getStatus());
    }
  }
}
