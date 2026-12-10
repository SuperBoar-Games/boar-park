#!/bin/bash
#
# Boar Park deployment.
#   Usage: sudo ./deploy.sh [environment] [branch] [commit]
#   e.g.   sudo ./deploy.sh production main
#          sudo ./deploy.sh production main 1a2b3c4
#   Without a commit it deploys the tip of the branch.
#
# Ordering matters here. The service keeps running through fetch, install and
# build, so anything that fails in that stretch aborts with production still up
# and untouched. Only once a working build exists on disk do we stop the
# service, migrate, and start again — downtime is that window, not the whole
# deploy. A failed health check rolls the code back to the previous commit.

set -euo pipefail

ENVIRONMENT=${1:-production}
BRANCH=${2:-main}
COMMIT=${3:-}
DEPLOY_DIR="/var/www/boar-park"
REPO_URL="https://github.com/SuperBoar-Games/boar-park.git"
BACKUP_DIR="/var/backups/boar-park"
SERVICE_NAME="boar-park"
SERVICE_USER="boar-park"
LOG_FILE="/var/log/boar-park-deploy.log"
NGINX_SITE="/etc/nginx/sites-available/boar-park"
SYSTEMD_UNIT="/etc/systemd/system/boar-park.service"
HEALTH_URL="http://127.0.0.1:3000/health"

# bun is not on PATH for a non-interactive SSH session from GitHub Actions
export PATH="/usr/local/bin:/root/.bun/bin:$PATH"

RED='\033[0;31m'; GREEN='\033[0;32m'; YELLOW='\033[1;33m'; NC='\033[0m'

log()  { echo -e "${GREEN}[$(date +'%F %T')]${NC} $1" | tee -a "$LOG_FILE"; }
warn() { echo -e "${YELLOW}[$(date +'%F %T')] WARNING:${NC} $1" | tee -a "$LOG_FILE"; }
error() { echo -e "${RED}[$(date +'%F %T')] ERROR:${NC} $1" | tee -a "$LOG_FILE"; exit 1; }

# ---------------------------------------------------------------- preflight --
log "Deploying $BRANCH to $ENVIRONMENT"

[ "$EUID" -eq 0 ] || error "Must run as root (use sudo)"
[ -d "$DEPLOY_DIR" ] || error "Deploy directory does not exist: $DEPLOY_DIR"
[ -f "$DEPLOY_DIR/.env" ] || error ".env not found in $DEPLOY_DIR — create it before deploying"
command -v bun >/dev/null || error "bun not found on PATH"
command -v pg_dump >/dev/null || error "pg_dump not found on PATH"

cd "$DEPLOY_DIR"

# Sourcing preserves values containing spaces, quotes or '#'; the old
# `export $(cat .env | xargs)` mangled them.
set -a
# shellcheck disable=SC1091
source .env
set +a
: "${PGHOST:?}" "${PGPORT:?}" "${PGUSER:?}" "${PGDATABASE:?}"
export PGPASSWORD

mkdir -p "$BACKUP_DIR"
TIMESTAMP=$(date +%Y%m%d-%H%M%S)

# ------------------------------------------------------------------ backups --
# Taken before anything changes, while the service is still serving.
log "Backing up database..."
DB_BACKUP_FILE="$BACKUP_DIR/db-backup-$TIMESTAMP.sql"
if ! pg_dump -h "$PGHOST" -p "$PGPORT" -U "$PGUSER" -d "$PGDATABASE" \
        --clean --if-exists --create > "$DB_BACKUP_FILE"; then
    rm -f "$DB_BACKUP_FILE"
    error "Database backup failed — aborting before any change is made"
fi
# pg_dump --create omits the \connect, so a restore would run the rest against
# the wrong database.
sed -i "/^CREATE DATABASE $PGDATABASE/a\\\\connect $PGDATABASE" "$DB_BACKUP_FILE"
log "Database backup: $DB_BACKUP_FILE ($(du -h "$DB_BACKUP_FILE" | cut -f1))"

log "Backing up application files..."
FILE_BACKUP="$BACKUP_DIR/files-backup-$TIMESTAMP.tar.gz"
tar -czf "$FILE_BACKUP" --exclude=node_modules --exclude=.git \
    -C "$(dirname "$DEPLOY_DIR")" "$(basename "$DEPLOY_DIR")" 2>/dev/null \
    || warn "File backup failed"

# ------------------------------------------------------------------- source --
if [ ! -d ".git" ]; then
    error "$DEPLOY_DIR is not a git checkout — clone it first with: git clone $REPO_URL $DEPLOY_DIR"
fi

PREV_COMMIT=$(git rev-parse HEAD)
log "Current commit: $(git rev-parse --short HEAD)"

# A clone made with `git clone -b <branch>` gets a single-branch refspec, so
# fetch dies with "couldn't find remote ref" the moment that branch is deleted
# upstream. Normalise to the full refspec so the checkout below can reach any
# branch. (This is what took production down on 2026-09-01.)
git config --unset-all remote.origin.fetch 2>/dev/null || true
git config --add remote.origin.fetch "+refs/heads/*:refs/remotes/origin/*"

log "Fetching..."
git fetch --prune origin || error "Failed to fetch from remote"
git rev-parse --verify "origin/$BRANCH" >/dev/null 2>&1 \
    || error "origin/$BRANCH does not exist on the remote"

# CI passes the commit it checked; the branch tip may already be a newer, unchecked push.
TARGET="origin/$BRANCH"
if [ -n "$COMMIT" ]; then
    git cat-file -e "$COMMIT^{commit}" 2>/dev/null || error "Commit $COMMIT not found"
    git merge-base --is-ancestor "$COMMIT" "origin/$BRANCH" \
        || error "Commit $COMMIT is not on $BRANCH"
    TARGET="$COMMIT"
fi

log "Checking out $BRANCH at $TARGET..."
# The deploy directory is a build artifact, not a workspace: whatever is in
# origin/$BRANCH wins. A plain checkout aborts on any locally modified tracked
# file (a hand-patched script, an edit made while debugging on the box) and
# takes the deploy with it. Force, but log the drift rather than hiding it.
if ! git diff --quiet HEAD; then
    warn "Local modifications will be discarded:"
    git diff --name-only HEAD | sed 's/^/           /' | tee -a "$LOG_FILE"
fi
git checkout -f -B "$BRANCH" "$TARGET" || error "Failed to check out $TARGET"
NEW_COMMIT=$(git rev-parse HEAD)
log "New commit: $(git rev-parse --short HEAD)"

# --------------------------------------------------------- install / build ---
# Still serving old traffic. Anything failing from here to the end of the build
# aborts with production untouched.
log "Installing dependencies..."
bun install --no-progress || error "bun install failed — production unchanged"

# Builds into .output; the service runs .output-live, which is only swapped while stopped.
log "Building..."
bun run build || error "Build failed — production unchanged"

# -------------------------------------------------------------------- nginx --
# The site config lives in the repo; without this step it silently drifts from
# what is committed. /media/ went six months serving files publicly because the
# `internal` directive was committed but never deployed.
if [ -f "$DEPLOY_DIR/deployment/nginx.conf" ] && [ -f "$NGINX_SITE" ]; then
    if ! cmp -s "$DEPLOY_DIR/deployment/nginx.conf" "$NGINX_SITE"; then
        log "nginx config changed — applying"
        cp "$NGINX_SITE" "$BACKUP_DIR/nginx-boar-park-$TIMESTAMP.conf"
        cp "$DEPLOY_DIR/deployment/nginx.conf" "$NGINX_SITE"
        if nginx -t 2>&1 | tee -a "$LOG_FILE"; then
            systemctl reload nginx && log "nginx reloaded"
        else
            cp "$BACKUP_DIR/nginx-boar-park-$TIMESTAMP.conf" "$NGINX_SITE"
            error "nginx config test failed — reverted, production unchanged"
        fi
    else
        log "nginx config unchanged"
    fi
fi

# --------------------------------------------------- downtime window opens ---
log "Stopping service..."
systemctl stop "$SERVICE_NAME" || warn "Service was not running"

log "Running database migrations..."
if ! bun run db:migrate 2>&1 | tee -a "$LOG_FILE"; then
    systemctl start "$SERVICE_NAME" || true
    error "Migration failed. Schema is unchanged (migrations run in one transaction).
       Old code restarted. To restore the database anyway:
         sudo -u postgres psql -f $DB_BACKUP_FILE"
fi

log "Swapping in the new build..."
rm -rf .output-live.prev
[ -d .output-live ] && mv .output-live .output-live.prev
mv .output .output-live

if ! cmp -s "$DEPLOY_DIR/deployment/$SERVICE_NAME.service" "$SYSTEMD_UNIT"; then
    log "systemd unit changed — installing"
    [ -f "$SYSTEMD_UNIT" ] && cp "$SYSTEMD_UNIT" "$BACKUP_DIR/$SERVICE_NAME-$TIMESTAMP.service"
    cp "$DEPLOY_DIR/deployment/$SERVICE_NAME.service" "$SYSTEMD_UNIT"
    systemctl daemon-reload
fi

log "Setting permissions..."
mkdir -p "$DEPLOY_DIR/media/talkies/cards"
chown -R "$SERVICE_USER:$SERVICE_USER" "$DEPLOY_DIR" || warn "Failed to set ownership"

log "Starting service..."
systemctl start "$SERVICE_NAME" || error "Failed to start service"

# ------------------------------------------------------------ health check ---
log "Health check..."
HEALTHY=0
for i in $(seq 1 10); do
    if [ "$(curl -s -o /dev/null -w '%{http_code}' --max-time 5 "$HEALTH_URL")" = "200" ]; then
        HEALTHY=1
        log "Health check passed (attempt $i)"
        break
    fi
    sleep 2
done

# The app answering on :3000 does not prove nginx will serve it — a bad site
# config, a wrong root, or the SPA fallback breaking all pass the check above.
# Go through nginx too. Not through Cloudflare: the edge 403s datacenter IPs,
# so a CI-side public check fails on runs where the deploy was fine.
if [ "$HEALTHY" -eq 1 ]; then
    NGINX_CODE=$(curl -s -o /dev/null -w '%{http_code}' --max-time 5 \
        -H "Host: ${DOMAIN:-superboar.com}" http://127.0.0.1/health || true)
    if [ "$NGINX_CODE" = "200" ]; then
        log "nginx path check passed"
    else
        warn "App is healthy but nginx returned $NGINX_CODE for /health"
        HEALTHY=0
    fi
fi

if [ "$HEALTHY" -ne 1 ]; then
    warn "Health check failed — rolling back to $(git rev-parse --short "$PREV_COMMIT")"
    systemctl stop "$SERVICE_NAME" || true
    git reset --hard "$PREV_COMMIT" || warn "git rollback failed"
    bun install --no-progress || warn "rollback install failed"
    if [ -d .output-live.prev ]; then
        rm -rf .output-live
        mv .output-live.prev .output-live
    else
        warn "No previous build to restore"
    fi
    PREV_UNIT="$BACKUP_DIR/$SERVICE_NAME-$TIMESTAMP.service"
    if [ -f "$PREV_UNIT" ]; then
        cp "$PREV_UNIT" "$SYSTEMD_UNIT"
        systemctl daemon-reload
    fi
    chown -R "$SERVICE_USER:$SERVICE_USER" "$DEPLOY_DIR" || true
    systemctl start "$SERVICE_NAME" || true
    sleep 3
    if [ "$(curl -s -o /dev/null -w '%{http_code}' --max-time 5 "$HEALTH_URL")" = "200" ]; then
        error "Deploy of $NEW_COMMIT failed health check. Rolled back to $PREV_COMMIT and the site is up.
       Any migrations that ran are NOT rolled back — check them against the old code."
    fi
    error "Deploy failed AND rollback failed. Site is DOWN.
       Logs: journalctl -u $SERVICE_NAME -n 50
       DB backup: $DB_BACKUP_FILE"
fi

# ------------------------------------------------------------------ cleanup --
log "Pruning old backups (keeping 10)..."
cd "$BACKUP_DIR"
# `ls` exits 2 when a glob matches nothing, and under `set -euo pipefail` that
# aborts the script — after a fully successful deploy. Housekeeping must never
# decide the outcome, so each prune swallows its own failure.
prune_old() {
    ls -t $1 2>/dev/null | tail -n +11 | xargs -r rm -f || true
}
prune_old 'db-backup-*.sql'
prune_old 'files-backup-*.tar.gz'
prune_old 'nginx-boar-park-*.conf'
prune_old 'boar-park-*.service'

log "Deployed $(cd "$DEPLOY_DIR" && git rev-parse --short HEAD) to $ENVIRONMENT"
