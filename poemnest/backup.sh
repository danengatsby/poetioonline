#!/bin/bash
# POETIO community (contabo.space) local backup — run daily by the ubuntu user's crontab.
# Consistent SQLite snapshot (VACUUM INTO + integrity_check) + profile photos + site code → backups/daily/poemnest-<UTC>.tar.gz, last 14 kept.
# Restore: tar xzf <file> data/poemnest.db; sudo systemctl stop poemnest; cp data/poemnest.db /var/www/poemnest/data/; rm -f /var/www/poemnest/data/poemnest.db-{wal,shm}; sudo systemctl start poemnest
set -euo pipefail
APP=/var/www/poemnest; DEST=$APP/backups/daily; KEEP=14
TS=$(date -u +%Y%m%dT%H%M%SZ); NAME=poemnest-$TS.tar.gz
umask 077; mkdir -p "$DEST"
WORK=$(mktemp -d /tmp/poemnest-backup.XXXXXX); trap 'rm -rf "$WORK"' EXIT; mkdir "$WORK/data"
/usr/bin/node --disable-warning=ExperimentalWarning -e '
  const { DatabaseSync } = require("node:sqlite");
  const [src, out] = process.argv.slice(1);
  const db = new DatabaseSync(src); db.exec("PRAGMA busy_timeout=10000"); db.exec("VACUUM INTO \x27" + out + "\x27"); db.close();
  const copy = new DatabaseSync(out, { readOnly: true });
  const ok = copy.prepare("PRAGMA integrity_check").get().integrity_check;
  const n = copy.prepare("SELECT (SELECT COUNT(*) FROM users) u, (SELECT COUNT(*) FROM poems) p").get();
  if (ok !== "ok") { console.error("integrity_check: " + ok); process.exit(2); }
  console.log(`snapshot ok: ${n.u} users, ${n.p} poems`);' "$APP/data/poemnest.db" "$WORK/data/poemnest.db"
MEDIA=(); [ -d "$APP/data/media" ] && MEDIA=(-C "$APP" data/media)   # profile photos
tar -czf "$DEST/$NAME" -C "$WORK" data "${MEDIA[@]}" -C /var/www poemnest/server.js poemnest/admin.js poemnest/backup.sh poemnest/package.json poemnest/seed-data.json poemnest/seed-community.json poemnest/seed-classics.json poemnest/seed-samples.json poemnest/poemnest.service html
ls -1t "$DEST"/poemnest-*.tar.gz | tail -n +$((KEEP+1)) | xargs -r rm -f
echo "$(date -u +%FT%TZ) $DEST/$NAME $(stat -c %s "$DEST/$NAME") bytes"
