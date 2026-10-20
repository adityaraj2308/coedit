// Test-only inbox reader. Never use a production mailbox for acceptance tests.
export async function mailToken(email, purpose, excluded = "") {
  const base = process.env.MAILPIT_URL || "http://localhost:8025";
  for (let i = 0; i < 40; i++) {
    const list = await fetch(
      `${base}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`,
    ).then((r) => {
      if (!r.ok) throw Error("Mailpit unavailable");
      return r.json();
    });
    for (const item of list.messages ?? []) {
      const message = await fetch(`${base}/api/v1/message/${item.ID}`).then(
        (r) => r.json(),
      );
      const token = message.Text?.match(
        new RegExp(`#${purpose}/([A-Za-z0-9_-]{43})`),
      )?.[1];
      if (token && token !== excluded) return token;
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw Error(`No ${purpose} message arrived in local Mailpit`);
}
