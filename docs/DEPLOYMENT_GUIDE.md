# Deployment

One VPS: nginx in front, the app as the `boar-park` systemd service on `127.0.0.1:3000`, and
PostgreSQL on the same machine. A push to `main` deploys through GitHub Actions once CI passes.

## Deploys

When CI succeeds on a push to `main` (or when started by hand from the Actions tab),
`.github/workflows/deploy.yml` runs `deployment/deploy.sh production main <commit>` over SSH,
passing the commit CI checked (none when started by hand, which deploys the tip of `main`). The script:

1. Backs up the database and app files.
2. Checks out that commit and builds into `.output/`. A failure here leaves production untouched.
3. Installs `deployment/nginx.conf` if it changed (checked with `nginx -t`, reverted on failure).
4. Stops the service, runs migrations, swaps the build into `.output-live/` (the old one is kept
   as `.output-live.prev`), installs the systemd unit if it changed, and starts the service.
5. Checks `/health` directly and through nginx. On failure it restores the previous build, commit
   and unit. Migrations are not rolled back.

### First deploy after the rewrite

The workflow runs the `deploy.sh` already on the server, and the old one calls a build step that
no longer exists; it stops before touching the running site. Before the first deploy:

- Compare the production schema with `src/server/db/migrations/0000_baseline.sql`; the deploy
  marks the baseline applied without running it.
- Update `/var/www/boar-park/.env` from `.env.example`: `APP_URL` is required, `HOST` should be
  `127.0.0.1`, and `JWT_*` and `CORS_ORIGIN` can go.

Then, before merging, deploy the branch by hand once with the branch's own script:

```bash
cd /var/www/boar-park && sudo git fetch origin
sudo git show origin/<branch>:deployment/deploy.sh | sudo install -m 755 /dev/stdin /tmp/boar-park-deploy.run
sudo /tmp/boar-park-deploy.run production <branch>
```

After that the server holds the new script, and merging deploys `main` as usual.

## New server

```bash
# as root
useradd -r -m -d /var/www/boar-park -s /bin/bash boar-park
apt update && apt install -y postgresql nginx certbot python3-certbot-nginx git
curl -fsSL https://bun.sh/install | BUN_INSTALL=/usr/local bash

sudo -u postgres psql -c "CREATE USER boar_park WITH PASSWORD '<password>';"
sudo -u postgres psql -c "CREATE DATABASE boar_park OWNER boar_park;"

git clone https://github.com/SuperBoar-Games/boar-park.git /var/www/boar-park
cp /var/www/boar-park/.env.example /var/www/boar-park/.env   # then fill it in
chown -R boar-park:boar-park /var/www/boar-park
```

Load data as in [A new database](DATABASE.md#a-new-database), then:

```bash
cp /var/www/boar-park/deployment/nginx.conf /etc/nginx/sites-available/boar-park
ln -s /etc/nginx/sites-available/boar-park /etc/nginx/sites-enabled/
# run the first deploy, then:
systemctl enable boar-park
certbot --nginx -d superboar.com -d www.superboar.com   # skip if TLS ends at Cloudflare
ufw allow OpenSSH && ufw allow 'Nginx Full' && ufw enable
```

Then install the [daily backup timer](DATABASE.md#backups).

## Environment

All keys are in `.env.example`. The ones that need care:

- `APP_URL`: the public origin, exactly as browsers see it (`https://superboar.com`). Email links
  use it and every save is checked against it.
- `DOMAIN`: the host name `deploy.sh` uses for the health check through nginx.
- `SMTP_*`: without them, emails are skipped with a warning, so invite and reset links reach no one.
- `VAPID_*`: enable web push (`bunx web-push generate-vapid-keys`). Without them the Inbox still works.

## GitHub Actions

- Deploy secrets: `VPS_HOST`, `VPS_USER`, `VPS_SSH_KEY` (a deploy-only key), optional `VPS_PORT`.
  A non-root user needs passwordless sudo for `install` and the copied script. The workflow uses
  the `production` environment, where approvals can be required.
- CI (`ci.yml`) runs on pull requests and pushes to `main` and `dev`: lint, tests, build,
  typecheck and shellcheck.

## nginx

`deployment/nginx.conf` proxies everything to the app, except:

- `/assets/`: served from `.output-live/public/assets/`, cached for a year.
- `/api/events` (live updates): unbuffered, one-hour timeout.
- `/api/download/` (ZIP exports): unbuffered, five-minute timeout.
- `/media/`: internal only. The app checks access on `/files/cards/...` and answers with
  `X-Accel-Redirect`; nginx sends the file.

## Troubleshooting

```bash
journalctl -u boar-park -n 100                              # app log
tail -f /var/log/boar-park-deploy.log                       # deploy log
tail -f /var/log/nginx/boar-park-error.log
curl -s http://127.0.0.1:3000/health                        # app directly
curl -s -H 'Host: superboar.com' http://127.0.0.1/health    # through nginx
```

- Service exits at start: a missing or invalid `.env` value; the log names it.
- Every save fails with 403: `APP_URL` doesn't match the address in the browser.
- Live updates don't arrive: the `/api/events` block is missing from the active nginx config.
