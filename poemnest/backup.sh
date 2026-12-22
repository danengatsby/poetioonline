#!/bin/bash
# poetio.online · daily archive. See deploy/RESTORE.md for the recovery procedure.
set -euo pipefail
umask 077
APP=$(cd -- "$(dirname -- "$0")" && pwd -P)
ROOT=$(dirname -- "$APP")
DEST=$APP/backups/daily
KEEP=14
WORK=
finish() {
  local status=$?
  if [[ -n $WORK ]]; then rm -rf -- "$WORK"; fi
  if (( status != 0 )); then
    logger -p user.err -t poemnest-backup "poetio.online backup failed (status $status)" || true
    echo "$(date -u +%FT%TZ) backup failed (status $status)" >&2
  fi
}
trap finish EXIT
mkdir -p "$DEST"
exec 9>"$DEST/.lock"
flock -w 30 9
# Build the archive on the destination filesystem. Only a verified archive becomes visible.
WORK=$(mktemp -d "$DEST/.work.XXXXXXXX")
NAME=poemnest-$(date -u +%Y%m%dT%H%M%SZ).tar.gz
mkdir "$WORK/data"
/usr/bin/node --disable-warning=ExperimentalWarning - "$APP/data/poemnest.db" "$WORK/data/poemnest.db" <<'JS'
const { DatabaseSync, backup } = require('node:sqlite');
const [src,dest] = process.argv.slice(2);
(async () => {
  const db = new DatabaseSync(src, {readOnly:true});
  try { await backup(db, dest); } finally { db.close(); }
  const check = new DatabaseSync(dest, {readOnly:true});
  try {
    if (check.prepare('PRAGMA integrity_check').get().integrity_check !== 'ok' ||
        check.prepare('PRAGMA foreign_key_check').get()) throw Error('SQLite integrity check failed');
    const n = check.prepare('SELECT (SELECT COUNT(*) FROM users) u, (SELECT COUNT(*) FROM poems) p').get();
    console.log(`snapshot ok: ${n.u} users, ${n.p} poems`);
  } finally { check.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
JS
# Include both host configurations, the service, health timer and backup schedule.
files=(poemnest/{server.js,access.js,geoip.py,edition-mail.py,community-extra.js,quiz.js,assessments.js,editions.js,recordings.js,classroom.js,atlas.json,interpretations.js,discover.js,participation.js,portal.js,short-classics.js,guides.js,members.js,explore.js,resources.js,reading.js,workshop.js,compare.js,anagrams.json,build-anagrams.cjs,build-resources.cjs,admin.js,lexicon.sqlite,build-lexicon.py,backup.sh,package.json,poemnest.service,seed-{data,community,classics,samples,readings,english}.json}
       poemnest/deploy/{nginx-{poetio-online,contabo-space}.conf,poemnest-health.{sh,service,timer},poemnest.cron,edition-smtp.conf,RESTORE.md}
       html)
tar -czf "$WORK/$NAME" -C "$WORK" data/poemnest.db -C "$APP" data/media -C "$ROOT" "${files[@]}"
gzip -t "$WORK/$NAME"
tar -xOzf "$WORK/$NAME" data/poemnest.db | cmp - "$WORK/data/poemnest.db"
tar -tzf "$WORK/$NAME" >"$WORK/list"
for entry in poemnest/lexicon.sqlite html/js/glossary.json html/index.html html/js/data.js html/images/poetio-share.jpg html/css/portal.css html/js/pages-poems.js html/images/poetio-journal.webp \
    poemnest/server.js poemnest/access.js poemnest/geoip.py html/css/access.css poemnest/edition-mail.py poemnest/community-extra.js poemnest/quiz.js poemnest/assessments.js poemnest/editions.js poemnest/recordings.js poemnest/classroom.js poemnest/atlas.json poemnest/interpretations.js poemnest/discover.js poemnest/portal.js poemnest/participation.js poemnest/short-classics.js poemnest/guides.js html/js/portal-data.js html/js/pages-portal.js html/css/poetry.css poemnest/resources.js poemnest/reading.js poemnest/workshop.js poemnest/compare.js poemnest/anagrams.json html/js/pages-resources.js html/js/resources.js html/css/resources.css poemnest/members.js poemnest/explore.js html/js/pages-members.js html/css/members.css poemnest/seed-english.json poemnest/deploy/nginx-{poetio-online,contabo-space}.conf poemnest/deploy/poemnest-health.timer; do
  grep -Fxq "$entry" "$WORK/list"
done
mv -- "$WORK/$NAME" "$DEST/$NAME"
# Rotate only after a successful backup. UTC timestamps sort in chronological order.
archives=("$DEST"/poemnest-????????T??????Z.tar.gz)
for ((i=0; i<${#archives[@]}-KEEP; i++)); do rm -- "${archives[i]}"; done
echo "$(date -u +%FT%TZ) $DEST/$NAME $(stat -c %s "$DEST/$NAME") bytes"
