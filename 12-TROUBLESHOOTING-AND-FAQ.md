# Troubleshooting and FAQ

**On this page**

- [CoEdit does not open](#coedit-does-not-open)
- [A container is unhealthy](#a-container-is-unhealthy)
- [PostgreSQL rejects the password](#postgresql-rejects-the-password)
- [Why does verification go to Mailpit instead of Gmail?](#why-does-verification-go-to-mailpit-instead-of-gmail)
- [I forgot my password](#i-forgot-my-password)
- [Can two people edit together?](#can-two-people-edit-together)
- [Does it work offline?](#does-it-work-offline)
- [My title alignment looks different in another session](#my-title-alignment-looks-different-in-another-session)
- [Can I recover a deleted document?](#can-i-recover-a-deleted-document)
- [How do I download a PDF?](#how-do-i-download-a-pdf)
- [Can anyone open a private document?](#can-anyone-open-a-private-document)
- [What happens when I delete my account?](#what-happens-when-i-delete-my-account)
- [How do I preserve data during restart?](#how-do-i-preserve-data-during-restart)
- [How do I reset a disposable test installation?](#how-do-i-reset-a-disposable-test-installation)
- [What remains before public launch?](#what-remains-before-public-launch)


Start with the smallest relevant check. Do not delete database volumes to fix an unknown startup problem.

## CoEdit does not open

From the source-project folder in Windows CMD:

```bat
docker info
docker compose config --quiet
docker compose ps
docker compose logs --tail=100 web backend-a backend-b
```

`docker info` checks that Docker Desktop's engine is available. Configuration validation checks Compose syntax and required environment substitutions. Container status and logs show which dependency failed. Open `http://localhost:8088`, not a backend's internal port.

If a host port is already occupied, stop the conflicting service or deliberately adjust the port configuration. Do not change random container addresses. The frontend service is `web`; `docker compose logs frontend` is not valid for this project.

## A container is unhealthy

Inspect the named service and its dependencies:

```bat
docker compose logs --tail=100 postgres redis
docker compose logs --tail=200 backend-a backend-b
```

Backend readiness can fail because PostgreSQL/Redis is unavailable, a migration fails, configuration is missing or startup has not completed. An unhealthy status is a symptom; the logs supply the cause. Redact private values before sharing logs.

## PostgreSQL rejects the password

`FATAL: password authentication failed for user "coedit"` often means `.env` no longer matches the password stored in an existing PostgreSQL volume. Changing the environment variable does not reset that database role's password.

First restore the matching private `.env` if available. If you are the database administrator, use the supported interactive password-change procedure in [Getting started](02-GETTING-STARTED.md), then update `.env` consistently and recreate the backends. Preserve the volume. Only reset volumes when the data is deliberately disposable.

## Why does verification go to Mailpit instead of Gmail?

Local Compose routes SMTP to Mailpit by design. Open `http://localhost:8025`, locate the message and follow its verification link. A Gmail address entered in the form does not change the SMTP server. Public delivery requires an owner-configured provider; see [deployment](10-DOCKER-AND-DEPLOYMENT.md).

If a message is absent, check Mailpit/backend logs, wait for the resend cooldown and request a new message. Use the newest link. A neutral response protects account privacy and does not guarantee mail delivery.

## I forgot my password

Use **Forgot password?** on the login page. Request a reset, open the newest message and choose a new password. Local messages appear in Mailpit. Reset links expire and are single-use. Resetting a password revokes old sessions; it does not bypass email verification.

## Can two people edit together?

Yes, the implementation supports shared-document collaboration. Give both accounts suitable access and use separate browser sessions. A public read-only link does not grant editing rights. Check [the collaboration guide](04-REAL-TIME-COLLABORATION.md) and distinguish the owner's local experience from automated evidence in [testing](11-TESTING-AND-VERIFICATION.md).

## Does it work offline?

Text editing in an already loaded document can queue changes locally and merge after reconnect. It depends on browser storage, a recoverable session and continued access. Account actions, sharing and title-alignment writes are online features. Do not clear site data while edits are pending.

## My title alignment looks different in another session

Confirm the save succeeded and both sessions have connectivity. Authenticated open documents refresh metadata about every two seconds and on focus/reconnect. Alignment is shared metadata, not a WebSocket text operation. A later authorized concurrent write can replace your setting. Viewer/commenter roles cannot change it.

## Can I recover a deleted document?

The actual document owner can open **Trash** and choose **Restore**. Permanent deletion cannot be undone through the application. Restoring a trashed document does not reactivate its old public share links.

![Document lifecycle](assets/diagrams/lifecycle.png)
*Illustration: Trash is reversible; permanent deletion is not an application undo action.*

## How do I download a PDF?

Open **Document settings**, find **Download document**, then select PDF. The title follows its saved alignment; the body keeps its normal layout. TXT and Markdown are also available. Unsupported PDF glyphs can cause an explicit export error; use TXT/Markdown when necessary. An export is a readable copy, not a complete backup of history and permissions.

## Can anyone open a private document?

Ordinary access requires ownership or explicit authorization. But anyone holding an active public share link can read its shared document. Changing visibility to private does not automatically revoke a previously created link; revoke links explicitly when needed.

## What happens when I delete my account?

Deletion requires the current password and `DELETE`. It can be blocked when an owned workspace contains other people's documents. When allowed, owned data and personal records are removed and sessions revoked; references retained in other people's content use a deleted-account identity. Downloads, backups and device copies are not remotely erased. Read the warning in Personal Settings carefully.

## How do I preserve data during restart?

Use normal stop/start or restart operations and retain the same Compose project and database volume:

```bat
docker compose restart backend-a backend-b
docker compose ps
```

Keep your private `.env` and backups. Avoid `down --volumes` and global Docker pruning when you need the data.

## How do I reset a disposable test installation?

**This deletes that Compose project's named volumes, including PostgreSQL data. It is not a normal repair step.** Follow the deliberate reset procedure in [Getting started](02-GETTING-STARTED.md) only after confirming the project and accepting data loss.

## What remains before public launch?

A real host/domain, HTTPS/WSS checks, provider email delivery, protected secrets, backup/restore rehearsal, monitoring and full deployment acceptance tests. Production Compose exists, but that does not prove a production deployment is running or secure. Keep registration disabled until mail and account flows are verified.

---

[Documentation home](README.md) · [Previous guide](11-TESTING-AND-VERIFICATION.md) · [Next guide](13-GLOSSARY.md)
