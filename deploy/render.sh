#!/bin/sh
# Runs in a short-lived, offline Caddy container. Never source the .env file.
set -eu
umask 077
case ${1:-publish} in
    check|publish) ;;
    *) echo "Usage: render.sh [check|publish]" >&2; exit 2 ;;
esac

cd /etc/ichinose
tmp=$(mktemp -d /routes/.build.XXXXXX)
trap 'rm -rf "$tmp"' EXIT
cat Caddyfile > "$tmp/Caddyfile"
if [ -n "$ROCO_DOMAIN" ]; then
    printf '\nimport roco\n' >> "$tmp/Caddyfile"
fi
awk -f deploy/routes.awk >> "$tmp/Caddyfile"
for site in /etc/ichinose/sites/*.caddy; do
    [ -f "$site" ] || continue
    printf '\nimport /etc/ichinose/sites/*.caddy\n' >> "$tmp/Caddyfile"
    break
done
caddy adapt --config "$tmp/Caddyfile" --adapter caddyfile --validate > "$tmp/routes.json"
if [ "${1:-publish}" = publish ]; then
    mv -f "$tmp/routes.json" /routes/current.json
fi
