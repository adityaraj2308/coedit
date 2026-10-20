# Security and permissions

**On this page**

- [Accounts and session protection](#accounts-and-session-protection)
- [Document roles](#document-roles)
- [Sharing boundaries](#sharing-boundaries)
- [Deletion and demo isolation](#deletion-and-demo-isolation)
- [Implemented protections versus assurances](#implemented-protections-versus-assurances)


Authentication asks **who are you?** Authorization asks **may you do this?** Logging in does not grant access to every document.

![Verified-account flow](assets/diagrams/auth.png)
*Illustration: account creation, verification and login are separate steps.*

## Accounts and session protection

Passwords are stored as BCrypt hashes with cost 12. New/reset passwords require at least 11 characters and at most 72 UTF-8 bytes. Login requires verification.

Verification/reset links contain random, purpose-specific, single-use tokens stored as hashes. Defaults are 24 hours for verification and 30 minutes for reset, with a resend cooldown; newer tokens invalidate old ones. Verification requires the confirmation action rather than treating a link-opening GET as sufficient.

An eight-hour signed JWT is carried in an HttpOnly, SameSite=Strict cookie; production enables Secure cookies. The server also checks verification, deletion and session-version state. Reset/revocation invalidates older sessions. Resetting does not bypass verification.

Email sending is asynchronous after commit, not a durable mail outbox. A process crash can lose a queued send, so a neutral response is not evidence of successful delivery.

## Document roles

![Permission levels](assets/diagrams/permissions.png)
*Illustration: roles constrain actions; actual ownership adds a separate deletion boundary.*

| Action | Owner | Editor | Commenter | Viewer |
|---|---|---|---|---|
| Read/export/history/comments | Yes | Yes | Yes | Yes |
| Comment/reply/resolve | Yes | Yes | Yes | No |
| Edit body/title alignment | Yes | Yes | No | No |
| Create checkpoint | Yes | Yes | No | No |
| Document settings/sharing | Yes | No | No | No |
| Restore historical version | Yes | No | No | No |
| Trash/restore/purge | Actual owner only | No | No | No |

Most rows use the effective document role. The actual document owner is the stored owner; a workspace owner may have effective OWNER access to another member's workspace-visible document without owning it for deletion purposes.

Access precedence: actual owner always OWNER; otherwise an explicit document grant takes precedence; otherwise a workspace-visible document falls back to workspace membership; private documents do not use that fallback. Removing an explicit grant may reveal existing workspace access rather than eliminate access.

Workspace owners manage members/invitations/naming/deletion. Workspace owners/editors can create documents; creators become actual document owners. Workspace deletion is a destructive cascade, including other members' documents.

## Sharing boundaries

Workspace invitations are email-bound, expiring links copied by the inviter, not automatically sent emails. Document grants apply to workspace members. Public share links are read-only bearer links: anyone holding an active link can read it. They expire after seven days, use hashed tokens and can be revoked.

Private visibility does not itself revoke an existing public link. Never include private share URLs or tokens in screenshots or public logs.

## Deletion and demo isolation

Account deletion requires the current password and exact `DELETE` confirmation. It is blocked atomically if an owned workspace contains other people's documents. When allowed, owned/personal data is removed, sessions revoked and retained authorship references use a deleted-account identity. Copies in exports/backups/devices are not remotely erased.

Document Trash is soft deletion by the actual owner. It denies access and revokes public links. Restore retains content/history/comments/permissions, but old public links stay revoked. Purge is irreversible through the application.

Demo mode uses local storage and same-origin tab messaging. It does not create authenticated backend workspaces or prove server security.

## Implemented protections versus assurances

The implementation includes origin checks for writes, server-side authorization, payload limits, rate/session limits, escaped text rendering and proxy security headers. WebSocket checks extend beyond the handshake. Some rate limits are per-node/in-memory.

These are implemented protections, not an independent security certification. The server reads document contents; this is not end-to-end encryption. SSO/MFA are not implemented claims. HTTPS, secrets, backups, provider delivery and deployment validation remain owner responsibilities.

---

[Documentation home](README.md) · [Previous guide](07-SYSTEM-ARCHITECTURE.md) · [Next guide](09-OFFLINE-EDITING-AND-PERSISTENCE.md)
