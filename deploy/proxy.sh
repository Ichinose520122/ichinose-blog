#!/bin/sh
# Run from the blog checkout on the server.
set -eu
cd "$(dirname "$0")/.."
case ${1:-} in
    check)
        docker compose run --rm --no-deps -T caddy-config check
        ;;
    up)
        for network in ichinose-roco ichinose-proxy; do
            docker network inspect "$network" >/dev/null 2>&1 || docker network create "$network"
        done
        docker compose run --rm --no-deps -T caddy-config check
        docker compose up -d
        ;;
    reload)
        docker compose run --rm --no-deps -T caddy-config publish
        docker compose exec -T caddy caddy reload --config /routes/current.json
        ;;
    *)
        echo 'Usage: sh deploy/proxy.sh {check|up|reload}' >&2
        exit 2
        ;;
esac
