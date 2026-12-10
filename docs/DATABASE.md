# Database

PostgreSQL through Drizzle on Bun's SQL client. Connection settings are the `PG*` keys in `.env`.

## Schema

`src/server/db/schema.ts` is the source of truth.

| Area     | Tables                                                                                         |
| -------- | ---------------------------------------------------------------------------------------------- |
| Accounts | `users`, `sessions`, `password_resets` (reset and invite tokens); tokens are stored hashed       |
| Access   | `system_roles`, `permissions`, `role_permissions`, `user_game_roles` (`admin` is global, other roles are per game) |
| Games    | `games`, `heroes`, `movies`, `cards`, `tags`, `card_tags`, `card_files`                        |
| Inbox    | `notifications`, `push_subscriptions`                                                          |

Card files are on disk under `media/talkies/cards/<card id>/`, not in the database.

## Migrations

```bash
bun run db:generate -- --name short_description   # after changing schema.ts
bun run db:migrate                                 # deploy.sh runs this on every deploy
```

Migrations live in `src/server/db/migrations/` and are recorded in
`drizzle.__drizzle_migrations`. `0000_baseline` is the schema from before Drizzle; on a database
that already has those tables, `db:migrate` marks it applied instead of running it.

## Users

```bash
bun run user list
bun run user create <username> <email> --role admin
bun run user create <username> <email> --role editor --game talkies
bun run user password <username>    # also signs out their sessions
```

Without `--password`, a strong password is generated and printed once. With
`NODE_ENV=production`, commands that write need `--yes`. People can also sign up at `/signup`
and wait for an admin to approve them.

## A new database

Migrations create the tables but no roles, permissions or games, so start from a dump:

```bash
./scripts/create-db-dump.sh                       # where the data is; leaves out personal data
sudo ./scripts/import-db-dump.sh <dump file>      # on the target
bun run db:migrate
bun run user create <username> <email> --role admin --yes
```

## Backups

| When                | Where                                                     | By                         |
| ------------------- | --------------------------------------------------------- | -------------------------- |
| Every deploy        | `/var/backups/boar-park/` (last 10)                       | `deploy.sh`                |
| Daily, 02:00        | `/var/backups/boar-park/daily/` (last 7, skipped if unchanged) | `boar-park-backup.timer` |
| By hand, full       | `bkps/deploy_bkps/`                                       | `scripts/backup-db-full.sh` |
| By hand, no personal data | `bkps/deploy_bkps/`                                 | `scripts/create-db-dump.sh` |

Restore with `sudo -u postgres psql -f <file>`; dumps include `CREATE DATABASE`.

Install the daily timer once per server:

```bash
sudo cp deployment/boar-park-backup.{service,timer} /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now boar-park-backup.timer
```
