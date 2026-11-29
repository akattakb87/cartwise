#!/bin/sh
# Daily re-check of all watches (replaces Vercel Cron). Runs inside the "cron" container.
set -e
apk add --no-cache curl >/dev/null
printf '0 15 * * * curl -fsS -H "Authorization: Bearer %s" http://app:3000/api/cron/evaluate\n' "$CRON_SECRET" > /etc/crontabs/root
exec crond -f -l 8
