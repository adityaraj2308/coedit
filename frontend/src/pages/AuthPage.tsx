import { ArrowLeft, ArrowUpRight, Eye, EyeOff, Mail } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { api, type User } from "../api";
import type { AppModel } from "../hooks/useAppModel";
import { Brand, Toast } from "../ui";
export default function AuthPage({
  go,
  route,
  setUser,
  error,
  setError,
  toast,
}: Pick<
  AppModel,
  "go" | "route" | "setUser" | "error" | "setError" | "toast"
>) {
  const [busy, setBusy] = useState(false),
    [email, setEmail] = useState(""),
    [message, setMessage] = useState(""),
    [showPassword, setShowPassword] = useState(false);
  const submitting = useRef(false),
    title = useRef<HTMLHeadingElement>(null);
  const mode =
    route === "register"
      ? "register"
      : route === "verification-pending"
        ? "pending"
        : route === "forgot-password"
          ? "forgot"
          : route.startsWith("verify/")
            ? "verify"
            : route.startsWith("reset/")
              ? "reset"
              : "login";
  useEffect(() => {
    setError("");
    setMessage("");
    setShowPassword(false);
    title.current?.focus();
    if (route.startsWith("invite/"))
      sessionStorage.setItem("coedit-invite", route);
  }, [route]);
  const headings = {
    register: "Make room for what’s next.",
    login: "Welcome back.",
    pending: "Check your email.",
    forgot: "Let’s get you back in.",
    verify: "A little confirmation.",
    reset: "A fresh start.",
  };
  const descriptions = {
    register:
      "Create an account. Verify your email to start a shared workspace.",
    login: "Your ideas are right where you left them.",
    pending:
      "If this address is eligible, a verification link is on its way. Check your inbox and spam folder.",
    forgot: "We’ll send a reset link if this email belongs to an account.",
    verify:
      "Confirm your email to unlock your workspace. This does not log you in automatically.",
    reset: "Choose a new password. Existing sessions will be signed out.",
  };
  async function submit(data: FormData) {
    if (submitting.current) return;
    submitting.current = true;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const password = String(data.get("password") ?? "");
      if (
        ["register", "reset"].includes(mode) &&
        new TextEncoder().encode(password).length > 72
      )
        throw Error(
          "Your password must be at most 72 UTF-8 bytes. Use fewer characters.",
        );
      if (mode === "register") {
        await api("/auth/register", "POST", Object.fromEntries(data));
        go("verification-pending");
      } else if (mode === "pending" || mode === "forgot") {
        const result = await api<{ message: string }>(
          mode === "pending"
            ? "/auth/resend-verification"
            : "/auth/forgot-password",
          "POST",
          { email },
        );
        setMessage(result.message);
      } else if (mode === "verify") {
        await api("/auth/verify-email", "POST", { token: route.slice(7) });
        history.replaceState(null, "", "/#login");
        go("login");
        setTimeout(() => setMessage("Email verified. You can now log in."), 0);
      } else if (mode === "reset") {
        if (password !== data.get("confirm"))
          throw Error("The passwords don’t match.");
        await api("/auth/reset-password", "POST", {
          token: route.slice(6),
          password,
        });
        setUser(null);
        localStorage.removeItem("coedit-account");
        history.replaceState(null, "", "/#login");
        go("login");
        setTimeout(
          () => setMessage("Password updated. Log in with your new password."),
          0,
        );
      } else {
        const u = await api<User>(
          "/auth/login",
          "POST",
          Object.fromEntries(data),
        );
        setUser(u);
        localStorage.setItem("coedit-account", JSON.stringify(u));
        go(sessionStorage.getItem("coedit-invite") || "home");
        sessionStorage.removeItem("coedit-invite");
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }
  return (
    <div className="auth-page">
      <button className="back-link" onClick={() => go("landing")}>
        <ArrowLeft size={16} />
        Back to CoEdit
      </button>
      <div className="auth-story">
        <Brand />
        <div>
          <div className="eyebrow">A LITTLE SPACE. A LOT OF POSSIBILITY.</div>
          <h1>
            Good ideas
            <br />
            grow together.
          </h1>
          <p>Your next chapter starts with a shared page.</p>
          <div className="auth-quote">
            “Consistency is a property of the system.
            <br />
            Confidence is how it feels to use it.”
          </div>
        </div>
        <span>YOUR TEAM’S NEXT GREAT IDEA LIVES HERE.</span>
      </div>
      <main className="auth-form">
        <Brand />
        {mode === "pending" && (
          <Mail className="auth-mail" size={28} aria-hidden="true" />
        )}
        <h2 ref={title} tabIndex={-1}>
          {headings[mode]}
        </h2>
        <p>{descriptions[mode]}</p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submit(new FormData(e.currentTarget));
          }}
          aria-busy={busy}
        >
          <fieldset disabled={busy} className="auth-fields">
            {mode === "register" && (
              <label>
                Your name
                <input
                  name="name"
                  autoComplete="name"
                  required
                  maxLength={80}
                  placeholder="Your name"
                />
              </label>
            )}
            {!["verify", "reset"].includes(mode) && (
              <label>
                Email address
                <input
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  maxLength={254}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@company.com"
                />
              </label>
            )}
            {["login", "register", "reset"].includes(mode) && (
              <>
                <label htmlFor="auth-password">
                  {mode === "reset" ? "New password" : "Password"}
                </label>
                <div className="password-field">
                  <input
                    id="auth-password"
                    name="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete={
                      mode === "login" ? "current-password" : "new-password"
                    }
                    required
                    minLength={mode === "login" ? undefined : 11}
                    maxLength={mode === "login" ? undefined : 72}
                    aria-describedby={
                      mode === "login" ? undefined : "password-help"
                    }
                  />
                  <button
                    type="button"
                    className="icon"
                    aria-label={
                      showPassword ? "Hide password" : "Show password"
                    }
                    aria-pressed={showPassword}
                    onClick={() => setShowPassword(!showPassword)}
                  >
                    {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                </div>
                {mode !== "login" && (
                  <p className="tiny" id="password-help">
                    At least 11 characters
                  </p>
                )}
              </>
            )}
            {mode === "reset" && (
              <label>
                Confirm new password
                <input
                  name="confirm"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  required
                  minLength={11}
                  maxLength={72}
                />
              </label>
            )}
            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}
            {message && (
              <p className="auth-feedback" role="status">
                {message}
              </p>
            )}
            <button className="primary full" disabled={busy}>
              {busy
                ? "One moment…"
                : {
                    register: "Create account",
                    login: "Log in",
                    pending: "Resend verification email",
                    forgot: "Send reset link",
                    verify: "Verify email",
                    reset: "Update password",
                  }[mode]}
            </button>
          </fieldset>
        </form>
        {mode === "login" && (
          <div className="auth-links">
            <button
              className="text-button"
              onClick={() => go("forgot-password")}
            >
              Forgot password?
            </button>
            <button
              className="text-button"
              onClick={() => go("verification-pending")}
            >
              Resend verification
            </button>
          </div>
        )}
        {mode === "verify" && (
          <p className="tiny">
            Already verified? Log in. Expired or used link?{" "}
            <button
              className="text-button"
              onClick={() => go("verification-pending")}
            >
              Request a new link
            </button>
          </p>
        )}
        {mode === "reset" && (
          <button className="text-button" onClick={() => go("forgot-password")}>
            Request a new reset link
          </button>
        )}
        <p className="auth-switch">
          {mode === "login" ? "New to CoEdit?" : "Ready to continue?"}{" "}
          <button onClick={() => go(mode === "login" ? "register" : "login")}>
            {mode === "login" ? "Create an account" : "Return to login"}
          </button>
        </p>
        <button className="secondary full" onClick={() => go("demo")}>
          Explore without an account <ArrowUpRight size={15} />
        </button>
        <p className="tiny">
          Browser demo uses local storage. Team accounts require a verified
          email.
        </p>
      </main>
      <Toast message={toast} />
    </div>
  );
}
