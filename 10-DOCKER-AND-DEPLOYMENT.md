# Docker and deployment

**On this page**

- [Local service map](#local-service-map)
- [Configuration and persistence](#configuration-and-persistence)
- [Local commands](#local-commands)
- [Backup and restoration](#backup-and-restoration)
- [Production path](#production-path)
- [Mailpit versus real Gmail delivery](#mailpit-versus-real-gmail-delivery)


Docker packages services; Compose describes how they connect. CoEdit has separate local and standalone production configurations. Neither configuration alone proves a public deployment is running.

![Local Docker stack](assets/diagrams/docker.png)
*Illustration: local services have distinct entry points and storage responsibilities.*

## Local service map

| Service | Responsibility | Local access |
|---|---|---|
| `web` | Frontend/Nginx | `http://localhost:8088` |
| `backend-a`, `backend-b` | APIs/collaboration | Private; test override exposes loopback 8081/8082 |
| `postgres` | Durable records | Internal network |
| `redis` | Notifications | Internal network |
| `mailpit` | Test inbox | `http://localhost:8025` |
| `prometheus` | Metrics collection | `http://localhost:9091` |
| `grafana` | Dashboards | `http://localhost:3000` |
| `tests` | Gradle/Testcontainers runner | Test profile |

Run commands from the application source root. The frontend service is **web**, not frontend.

## Configuration and persistence

`python scripts\init-env.py` generates development secrets if `.env` does not exist. It does not overwrite existing configuration. Keep that file private and preserve the database password/project name when reusing existing volumes.

| Setting | Purpose | Owner responsibility |
|---|---|---|
| `DB_PASSWORD` | Database authentication | Match the existing role password |
| `JWT_SECRET` | Session signing | Protect it; rotation affects existing sessions |
| `GRAFANA_PASSWORD` | Dashboard administration | Keep private |
| `APP_ORIGIN`, `COOKIE_SECURE` | Local origin/cookie behavior | Use intended local settings |
| `DOMAIN`, `ACME_EMAIL` | Production domain/certificates | Configure real DNS/contact |
| `SMTP_*`, `MAIL_FROM` | Real mail provider | Configure credentials and verified sender |
| `SIGNUP_ENABLED` | Public registration | Keep false until mail/account flows work |

Named volumes retain PostgreSQL and monitoring data across ordinary container replacement. Production adds Caddy volumes. Redis persistence is disabled. `down --volumes` deletes named-volume data; it is not routine shutdown.

## Local commands

```bat
docker compose config --quiet
docker compose up --build -d --wait --wait-timeout 180
docker compose ps
docker compose logs --tail=100 backend-a backend-b
```

For upgrade, back up first, stop `web backend-a backend-b`, then rebuild. Flyway applies migrations; V4 adds title alignment with left default. Never edit an applied migration or reset data just to apply this additive change.

## Backup and restoration

From Windows CMD with PostgreSQL running:

```bat
if not exist backups mkdir backups
docker compose exec -T postgres pg_dump -U coedit -d coedit -Fc > backups\coedit.dump
```

Check success and nonzero size, protect the file and keep an off-machine copy. A backup is not proven useful until restored in a rehearsal.

**Restore only into a deliberately selected empty recovery database.** The next command targets the active Compose database, not an automatic safe merge. Stop writers, verify the target and use a separately provisioned empty recovery installation if the existing database has tables.

```bat
docker compose stop web backend-a backend-b
docker compose exec -T postgres pg_restore -U coedit -d coedit --no-owner --exit-on-error < backups\coedit.dump
docker compose up -d --wait --wait-timeout 180
```

These commands match configured service/user/database names. They were statically reviewed, not executed against a live database here.

## Production path

![Production edge and private services](assets/diagrams/production.png)
*Illustration: Caddy handles public HTTPS; internal services are not directly exposed.*

Use `compose.production.yaml` alone, not overlaid with local/test files. Caddy publishes ports 80/443, while the application/database/monitoring remain private. Its configured proxy network and trusted proxy address must remain consistent.

1. Provision a Docker host, persistent disk, backups and a domain; configure DNS/firewall.
2. Prepare private secrets, `DOMAIN` without a scheme and `ACME_EMAIL`. Leave signup disabled.
3. Configure real SMTP authentication/STARTTLS and a verified sender; test verification/reset delivery.
4. Validate/start the standalone stack:

```sh
docker compose -f compose.production.yaml config --quiet
docker compose -f compose.production.yaml up --build -d --wait --wait-timeout 180
docker compose -f compose.production.yaml ps
```

5. Verify HTTPS, WSS, cookie behavior, authorization, backup restoration and monitoring on the actual host.
6. Only then set `SIGNUP_ENABLED=true` and recreate backend services with the production Compose file.

HTTPS protects browser-to-edge traffic; WSS is the encrypted WebSocket transport. Neither means the server cannot read documents. No domain, cloud account or deployment was configured in this documentation task.

## Mailpit versus real Gmail delivery

Mailpit captures local SMTP messages. A Gmail address in signup does not cause delivery to Gmail while the backend points to Mailpit.

A real provider such as Brevo may be connected after deployment and before public registration is enabled. The owner must configure the provider, sender/domain verification, credentials and delivery tests. Gmail can be a recipient mailbox without being the sending infrastructure. No real provider delivery is claimed here.

---

[Documentation home](README.md) · [Previous guide](09-OFFLINE-EDITING-AND-PERSISTENCE.md) · [Next guide](11-TESTING-AND-VERIFICATION.md)
