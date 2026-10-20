# Getting started on Windows

**On this page**

- [Prepare the folder and tools](#prepare-the-folder-and-tools)
- [Situation A: preserve an existing installation](#situation-a-preserve-an-existing-installation)
- [Situation B: first installation or disposable reset](#situation-b-first-installation-or-disposable-reset)
- [Register, verify and write](#register-verify-and-write)
- [Fix a PostgreSQL password mismatch without losing data](#fix-a-postgresql-password-mismatch-without-losing-data)
- [Everyday commands](#everyday-commands)


These commands use **Windows CMD**, Docker Desktop with Linux containers, and the separate CoEdit source project. This documentation ZIP is not the application source.

Docker Desktop runs packaged services such as the database and backend. Compose starts the services together, so you do not need to install PostgreSQL or Redis directly on Windows.

![Local services and entry points](assets/diagrams/docker.png)
*Illustration: open the application on port 8088 and the local email inbox on port 8025.*

## Prepare the folder and tools

Install and start Docker Desktop. Install Python for the provided initialization script. Node 24 is needed for host-side test commands, but the frontend container build supplies its own Node runtime.

Extract the application ZIP. Open its `coedit` folder containing `compose.yaml`; type `cmd` in File Explorer's address bar and press Enter. Check:

```bat
dir compose.yaml
docker info
python --version
```

If Docker is unavailable, start Desktop and wait for its engine. If Python is unavailable, install it and reopen CMD.

## Situation A: preserve an existing installation

Keep the existing private `.env` and use the same Compose project name and Docker engine as the current installation. `.env` supplies passwords and runtime settings; it is not a file to publish or share.

```bat
docker compose ls
docker compose ps
docker compose config --quiet
docker compose up --build -d --wait --wait-timeout 180
docker compose ps
start http://localhost:8088
start http://localhost:8025
```

The local configuration names the project `coedit`. If your installation deliberately used another name, set `COMPOSE_PROJECT_NAME` to that actual name before running commands. A different project name can select different volumes and make an existing database appear missing.

For an upgrade, take a backup first and stop application writers:

```bat
if not exist backups mkdir backups
docker compose exec -T postgres pg_dump -U coedit -d coedit -Fc > backups\coedit-before-upgrade.dump
```

Confirm success and a nonempty backup before continuing:

```bat
docker compose stop web backend-a backend-b
docker compose up --build -d --wait --wait-timeout 180
docker compose logs --tail=100 backend-a backend-b
```

The frontend service is `web`. The latest title-alignment migration is additive; do not delete volumes to apply it.

## Situation B: first installation or disposable reset

For a genuinely new installation with no existing data:

```bat
python scripts\init-env.py
docker compose config --quiet
docker compose up --build -d --wait --wait-timeout 180
```

The initializer generates private development secrets and does not overwrite an existing `.env`. It does not create a preverified user; register through the application.

**Destructive reset: the following command deletes this Compose project's named volumes, including accounts and documents. Use it only for disposable test data. It is not normal startup or a routine repair.**

Confirm the project with `docker compose ls` and back up anything needed. Then, only if loss is intentional:

```bat
docker compose down --volumes --remove-orphans
docker compose up --build -d --wait --wait-timeout 180
```

Keep a valid `.env`; a fresh database initializes with its configured password. Never use global pruning as a substitute for identifying the correct project.

## Register, verify and write

![First-use journey](assets/diagrams/journey.png)
*Illustration: verification is required before login; local messages are captured in Mailpit.*

1. Open `http://localhost:8088` and choose the account-registration flow.
2. Enter a display name, email and password. Use a disposable identity for testing.
3. Open `http://localhost:8025`, find the verification email and follow the link. Complete the verification action.
4. Return to login and enter the same credentials. Verification does not automatically sign you in.
5. Use the workspace switcher to create a workspace, then choose **New document**.
6. Give the document a title and start writing. See [the illustrated user guide](03-COMPLETE-USER-GUIDE.md) for all controls.

A local email addressed to Gmail still goes to Mailpit. No real email provider is configured by these steps.

## Fix a PostgreSQL password mismatch without losing data

The message `FATAL: password authentication failed for user "coedit"` often means `.env` differs from the password already stored in the database volume. Changing `POSTGRES_PASSWORD` does not rewrite an existing role's password.

First restore the private `.env` that matches the existing database. Recreate the backends after correcting it:

```bat
docker compose up -d --force-recreate backend-a backend-b
```

If the matching password is unavailable and you administer this local database, the standard container may allow the local Unix-socket administrative connection:

```bat
docker compose exec postgres psql -U coedit -d coedit
```

Inside `psql`, run `\password coedit` and enter a new strong password at its prompts, then `\q`. Update the private `.env` DB_PASSWORD to match and recreate both backends. The interactive prompt avoids putting the password in shell history. If customized local authentication denies this connection, use your authorized database recovery procedure; do not bypass access controls.

If data is deliberately disposable, the warned reset above initializes a new database. Never choose that path merely because it is shorter.

## Everyday commands

| Goal | CMD command |
|---|---|
| Container status | `docker compose ps` |
| Backend logs | `docker compose logs --tail=100 backend-a backend-b` |
| Stop without deleting data | `docker compose stop` |
| Start stopped containers | `docker compose start` |
| Restart application nodes | `docker compose restart backend-a backend-b` |
| Rebuild current source | `docker compose up --build -d --wait --wait-timeout 180` |
| Remove containers, keep named volumes | `docker compose down` |

Commands are grounded in the supplied configuration and statically validated where supported. They were not executed against a live Docker engine during documentation generation.

---

[Documentation home](README.md) · [Previous guide](01-PROJECT-OVERVIEW.md) · [Next guide](03-COMPLETE-USER-GUIDE.md)
