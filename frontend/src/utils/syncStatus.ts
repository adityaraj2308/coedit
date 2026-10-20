/** Presentation only. The existing client sets Saved after persistence acknowledgement. */
export function syncStatus(
  client: { status: string; offline: boolean; error: string },
  demo: boolean,
) {
  if (client.error) return "Unable to save — check the editor warning";
  if (client.offline) return "Working offline";
  if (demo) return "Connected to this device";
  return (
    (
      {
        Saved: "All changes saved",
        Saving: "Saving…",
        Syncing: "Syncing changes…",
        Connecting: "Connecting…",
        Reconnecting: "Reconnecting…",
        Offline: "Working offline",
      } as Record<string, string>
    )[client.status] ?? client.status
  );
}
