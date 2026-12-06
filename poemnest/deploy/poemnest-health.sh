#!/bin/bash
# POETIO health check (installed as /usr/local/sbin/poemnest-health, run every 5 min by poemnest-health.timer).
# 1. API on 127.0.0.1:3400 must answer /api/health — after two failures in a row the service is restarted.
# 2. The public site must answer over HTTPS and the certificate must be valid for 14+ more days — otherwise a warning is logged.
# Results: journalctl -t poemnest-health   (warnings have priority "warning", restarts "err")
LOCAL=http://127.0.0.1:3400/api/health PUBLIC=https://contabo.space/api/health
log() { logger -t poemnest-health -p "user.$1" "$2"; }
ok_local() { curl -fsS -m 5 "$LOCAL" 2>/dev/null | grep -q '"ok":true'; }
if ! ok_local; then
  sleep 10
  if ! ok_local; then
    log err "API not answering on $LOCAL — restarting poemnest"
    systemctl restart poemnest; sleep 3
    ok_local && log notice "poemnest restarted and healthy" || log err "poemnest still not healthy after restart"
  fi
fi
code=$(curl -s -o /dev/null -m 10 -w '%{http_code}' "$PUBLIC")
[ "$code" = 200 ] || log warning "public site check failed: $PUBLIC returned $code"
end=$(echo | timeout 10 openssl s_client -connect contabo.space:443 -servername contabo.space 2>/dev/null | openssl x509 -noout -enddate 2>/dev/null | cut -d= -f2)
if [ -n "$end" ]; then
  days=$(( ($(date -d "$end" +%s) - $(date +%s)) / 86400 ))
  [ "$days" -ge 14 ] || log warning "TLS certificate for contabo.space expires in $days days ($end)"
else
  log warning "could not read the TLS certificate of contabo.space"
fi
exit 0
