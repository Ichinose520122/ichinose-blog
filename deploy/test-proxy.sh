#!/bin/sh
# Integration test in a disposable directory, without certificates or published ports.
set -eu
cd "$(dirname "$0")/.."
root=$(mktemp -d)
export COMPOSE_PROJECT_NAME="proxytest$(basename "$root" | tr -cd a-z0-9)"
unset DOMAIN ROCO_DOMAIN ROCO_MAX_REQUEST_SIZE
cp -r compose.yaml Caddyfile deploy "$root/"
mkdir "$root/sites"
cp sites/example.caddy.example "$root/sites/"
cd "$root"
trap 'docker compose down -v >/dev/null; rm -rf "$root"' EXIT
echo 'DOMAIN=blog.example.com' > .env

render() {
    docker compose run --rm -T --no-deps caddy-config
}
current() {
    docker compose run --rm -T --no-deps --entrypoint cat caddy /routes/current.json
}
reject() {
    printf '%s\n' "$1" > .env
    if render; then
        echo "Accepted invalid configuration" >&2
        exit 1
    fi
    test "$(current)" = "$good"
}

render
single=$(current)
echo "$single" | grep -Fq 'blog:4317'
if echo "$single" | grep -Fq 'roco-world:3000'; then exit 1; fi

cat >> .env <<'EOF'
ROCO_DOMAIN=roco.example.com
SITE_1=ip.example.com,ip-query,3000
SITE_2=chat.example.com,fiora,9200
SITE_12=chat2.example.com,chat,9200
EOF
cp sites/example.caddy.example sites/media.caddy
render
good=$(current)
for value in roco-world:3000 ip-query:3000 fiora:9200 chat:9200 media:8080; do
    echo "$good" | grep -Fq "$value"
done
for invalid in 'BLOG.example.com,app,80' 'ip.example.com,app,65536' 'ip.example.com,app,0' 'bad/name,app,80' 'ip.example.com,app:1,80' 'media.example.com,app,80'; do
    reject "DOMAIN=blog.example.com
SITE_2=$invalid"
done
reject 'DOMAIN=blog.example.com
ROCO_DOMAIN=roco.example.com
SITE_8=roco.example.com,app,80'
rm sites/media.caddy
echo 'DOMAIN=blog.example.com' > .env
render
test "$(current)" = "$single"
