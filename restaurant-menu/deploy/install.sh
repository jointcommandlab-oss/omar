#!/usr/bin/env bash
# Installs or updates the menu on this server (Ubuntu or Debian, as root):
# the site, its small server with a SQLite database, a system service, and HTTPS through Caddy.
#
#   bash install.sh                               the server's own name, or its IP address
#   DOMAIN=menu.example.com bash install.sh       your own address (point its A record here first)
#   MENU_FRONT=tunnel DOMAIN=menu.example.com bash install.sh
#                                                 your own address through a Cloudflare tunnel, for a server
#                                                 whose ports 80/443 belong to another program
#
# Safe to run again: it updates the site and keeps the data in /var/lib/offcafe-menu.
set -euo pipefail

# Where the menu's files are kept on GitHub: the repository, its branch, and the folder inside it
# that holds the menu (empty when the menu is the whole repository). scripts/rehome.sh sets these
# when the menu moves to another repository.
REPO="jointcommandlab-oss/omar"
BRANCH="claude/practical-ptolemy-jgy45p"
SUB="restaurant-menu"
# The menu is moving to a repository of its own. Once that one holds an installer, this one hands
# over to it, so a server that was set up from here follows by itself at its next update.
MOVED_TO="https://raw.githubusercontent.com/abdullah55665-lang/offcafe-menu/refs/heads/main/deploy/install.sh"

SOURCE="${MENU_SOURCE:-https://codeload.github.com/$REPO/tar.gz/refs/heads/$BRANCH}"
INSTALLER="https://raw.githubusercontent.com/$REPO/refs/heads/$BRANCH/${SUB:+$SUB/}deploy/install.sh"
NAME="offcafe-menu"
# MENU_ROOT and MENU_NO_SYSTEM are for trying the installer out without touching the machine.
ROOT="${MENU_ROOT:-}"
NO_SYSTEM="${MENU_NO_SYSTEM:-0}"
APP="$ROOT/opt/$NAME"
DATA="$ROOT/var/lib/$NAME"
RUN_USER="offcafe"
PORT="${MENU_PORT:-8787}"
DOMAIN="${DOMAIN:-}"

say() { printf '\n==> %s\n' "$*"; }
note() { printf '    %s\n' "$*"; }
warn() { printf '!!  %s\n' "$*"; }
die() { printf 'xx  %s\n' "$*" >&2; exit 1; }
sys() { [ "$NO_SYSTEM" = 1 ] || "$@"; }

if [ "$NO_SYSTEM" != 1 ]; then
  [ "$(id -u)" = 0 ] || die "Run this as root."
  command -v systemctl >/dev/null || die "This installer needs systemd."
  command -v apt-get >/dev/null || die "This installer is for Ubuntu or Debian."
fi

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
export DEBIAN_FRONTEND=noninteractive

say "Preparing"
MISSING=""
for tool in curl tar xz; do command -v "$tool" >/dev/null || MISSING="$MISSING $tool"; done
if [ -n "$MISSING" ]; then
  sys apt-get update -qq </dev/null
  sys apt-get install -y -qq curl tar xz-utils ca-certificates </dev/null
fi

# ---------------------------------------------------------------- has the menu moved?
if [ -n "$MOVED_TO" ] && [ "$MOVED_TO" != "$INSTALLER" ] && [ -z "${MENU_SOURCE:-}" ] && [ "${MENU_MOVED:-}" != 1 ]; then
  if curl -fsSL --max-time 20 "$MOVED_TO" -o "$TMP/next.sh" 2>/dev/null && head -1 "$TMP/next.sh" | grep -q '^#!/usr/bin/env bash' && bash -n "$TMP/next.sh" 2>/dev/null; then
    say "The menu's files have a new home: going on with the installer from there"
    STATUS=0
    MENU_MOVED=1 bash "$TMP/next.sh" || STATUS=$?
    exit "$STATUS"
  fi
fi

# ---------------------------------------------------------------- the site and its server
say "Downloading the menu"
curl -fsSL --retry 3 "$SOURCE" -o "$TMP/src.tgz"
mkdir "$TMP/src"
# In the archive everything sits under one top folder, and under $SUB inside it when there is one.
if [ -n "$SUB" ]; then STRIP=2; UNDER="*/$SUB"; else STRIP=1; UNDER="*"; fi
tar -xzf "$TMP/src.tgz" -C "$TMP/src" --no-same-owner --strip-components="$STRIP" --wildcards \
  "$UNDER/public/*" "$UNDER/deploy/site-bundle/*" "$UNDER/server/*.mjs"
[ -f "$TMP/src/deploy/site-bundle/index.html" ] || die "The download is incomplete (no site)."
[ -f "$TMP/src/server/server.mjs" ] || die "The download is incomplete (no server)."

REL="$APP/releases/$(date +%Y%m%d-%H%M%S)"
mkdir -p "$REL/site"
cp -a "$TMP/src/public/." "$REL/site/"
cp -a "$TMP/src/deploy/site-bundle/." "$REL/site/"
# The server and the parts it is made of (not their tests).
for f in "$TMP"/src/server/*.mjs; do
  case "$f" in *.test.mjs) ;; *) cp "$f" "$REL/" ;; esac
done
note "$(find "$REL/site" -type f | wc -l) files, $(du -sh "$REL/site" | cut -f1)"

# ---------------------------------------------------------------- Node.js, kept beside the app
node_ok() {
  [ -x "$APP/node/bin/node" ] && "$APP/node/bin/node" -e 'const [a,b]=process.versions.node.split(".").map(Number);process.exit(a>22||(a===22&&b>=13)?0:1)' 2>/dev/null
}
if ! node_ok; then
  say "Getting Node.js"
  case "$(uname -m)" in
    x86_64) ARCH=x64 ;;
    aarch64 | arm64) ARCH=arm64 ;;
    *) die "Unsupported processor: $(uname -m)" ;;
  esac
  DIST="https://nodejs.org/dist/latest-v22.x"
  curl -fsSL --retry 3 "$DIST/SHASUMS256.txt" -o "$TMP/SHASUMS256.txt"
  FILE="$(grep -oE "node-v22\.[0-9]+\.[0-9]+-linux-$ARCH\.tar\.xz" "$TMP/SHASUMS256.txt" | head -1)"
  [ -n "$FILE" ] || die "Could not find a Node.js download for this processor."
  curl -fsSL --retry 3 "$DIST/$FILE" -o "$TMP/$FILE"
  (cd "$TMP" && grep " $FILE\$" SHASUMS256.txt | sha256sum -c - >/dev/null) || die "The Node.js download is damaged."
  rm -rf "$APP/node.new"
  mkdir -p "$APP/node.new"
  tar -xJf "$TMP/$FILE" -C "$APP/node.new" --no-same-owner --strip-components=1
  rm -rf "$APP/node"
  mv "$APP/node.new" "$APP/node"
  note "$("$APP/node/bin/node" --version)"
fi

# ---------------------------------------------------------------- where it answers
IP="$(ip -4 route get 1.1.1.1 2>/dev/null | awk '{for (i = 1; i <= NF; i++) if ($i == "src") print $(i + 1)}' | head -1 || true)"
[ -n "$IP" ] || IP="$(hostname -I 2>/dev/null | awk '{print $1}' || true)"

# Does this name point at this server, as the rest of the internet sees it?
points_here() {
  [ -n "$IP" ] || return 1
  curl -fsS --max-time 8 "https://dns.google/resolve?name=$1&type=A" 2>/dev/null | grep -q "\"data\":\"$IP\"" && return 0
  curl -fsS --max-time 8 -H 'accept: application/dns-json' "https://cloudflare-dns.com/dns-query?name=$1&type=A" 2>/dev/null | grep -q "\"data\":\"$IP\""
}

mkdir -p "$APP"
# A tunnel is the owner's choice ($NAME tunnel <name>) and stays chosen until they say otherwise
# ($NAME direct). The other ways in are worked out afresh each run.
ASKED="${MENU_FRONT:-}"
[ -n "$ASKED" ] || ASKED="$(cat "$APP/front" 2>/dev/null || true)"
[ -n "$DOMAIN" ] || DOMAIN="$(cat "$APP/domains" 2>/dev/null || true)"
DOMAIN="$(printf '%s' "$DOMAIN" | tr ',' ' ' | tr -s ' ' | sed 's/^ //; s/ $//' | tr 'A-Z' 'a-z')"
for d in $DOMAIN; do
  printf '%s' "$d" | grep -qE '^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$' || die "Not a valid address: $d"
done
if [ "$ASKED" = tunnel ]; then
  [ -n "$DOMAIN" ] || die "A tunnel needs the address guests will use:  $NAME tunnel menu.example.com"
  # Before the door by number is closed, the name must already reach this menu through the tunnel.
  if [ "${MENU_FRONT:-}" = tunnel ] && [ "$NO_SYSTEM" != 1 ] && [ "${MENU_TUNNEL_UNCHECKED:-}" != 1 ]; then
    for d in $DOMAIN; do
      curl -fsS --max-time 20 "https://$d/api/info" 2>/dev/null | grep -q '"app":"menu"' ||
        die "https://$d/ does not reach this menu yet. Set the tunnel up first (its route: http://localhost:$PORT), check that the address opens, then run this again."
    done
  fi
else
  if [ -z "$DOMAIN" ]; then
    # No address given: the name the hosting company gave this server works, if it points here.
    OWN="$(hostname -f 2>/dev/null || hostname)"
    case "$OWN" in *.*) if points_here "$OWN"; then DOMAIN="$OWN"; fi ;; esac
  fi
  for d in $DOMAIN; do
    points_here "$d" || warn "$d does not point at this server ($IP) yet. Set its A record; HTTPS starts by itself once it does."
  done
fi
printf '%s\n' "$DOMAIN" >"$APP/domains"

# Something else already answering on the web ports is left alone.
listeners() { ss -ltnpH "sport = :$1" 2>/dev/null || true; }
FRONT=caddy
if [ "$NO_SYSTEM" != 1 ]; then
  for p in 80 443; do
    L="$(listeners "$p")"
    if [ -n "$L" ] && ! printf '%s' "$L" | grep -q '"caddy"'; then FRONT=direct; fi
  done
  if [ "$FRONT" = caddy ] && [ -f /etc/caddy/Caddyfile ] && ! grep -q "# $NAME" /etc/caddy/Caddyfile && ! grep -q '/usr/share/caddy' /etc/caddy/Caddyfile; then
    FRONT=direct # a Caddy set up by someone else: not ours to rewrite
  fi
fi
case "$ASKED" in
  tunnel) FRONT=tunnel; printf 'tunnel\n' >"$APP/front" ;;
  caddy | direct) FRONT="$ASKED"; rm -f "$APP/front" ;;
  *) rm -f "$APP/front" ;;
esac

# ---------------------------------------------------------------- the service
say "Starting the menu"
if [ "$NO_SYSTEM" != 1 ]; then
  id "$RUN_USER" >/dev/null 2>&1 || useradd --system --home-dir "$DATA" --shell /usr/sbin/nologin "$RUN_USER"
fi
mkdir -p "$DATA"
sys chown -R "$RUN_USER:$RUN_USER" "$DATA"
chmod 700 "$DATA"
ln -sfn "$REL" "$APP/current"

# Behind a front on this machine the menu listens to that front only, and takes the visitor's
# address from it. Without one it answers the internet itself.
case "$FRONT" in
  caddy) BIND=127.0.0.1; PROXY=1 ;;
  tunnel) BIND=127.0.0.1; PROXY=cf ;;
  *) BIND=0.0.0.0; PROXY=0 ;;
esac
# The address guests use, for the server to send them back to after paying: its names over HTTPS
# where there is a front for them, else the server by its number.
PUBLIC=""
if [ "$FRONT" != direct ]; then for d in $DOMAIN; do PUBLIC="$PUBLIC https://$d/"; done; fi
if [ -z "$PUBLIC" ] && [ -n "$IP" ]; then
  if [ "$FRONT" = caddy ]; then PUBLIC="http://$IP/"; else PUBLIC="http://$IP:$PORT/"; fi
fi
PUBLIC="$(printf '%s' "$PUBLIC" | sed 's/^ //')"
mkdir -p "$ROOT/etc/systemd/system"
cat >"$ROOT/etc/systemd/system/$NAME.service" <<UNIT
[Unit]
Description=OFF CAFE menu
After=network-online.target
Wants=network-online.target

[Service]
User=$RUN_USER
Group=$RUN_USER
WorkingDirectory=/opt/$NAME/current
ExecStart=/opt/$NAME/node/bin/node /opt/$NAME/current/server.mjs
Environment=PORT=$PORT HOST=$BIND DATA_DIR=/var/lib/$NAME SITE_DIR=/opt/$NAME/current/site TRUST_PROXY=$PROXY QUIET=1
Environment="PUBLIC_URL=$PUBLIC"
Restart=always
RestartSec=2
NoNewPrivileges=true
ProtectSystem=strict
ProtectHome=true
PrivateTmp=true
ReadWritePaths=/var/lib/$NAME

[Install]
WantedBy=multi-user.target
UNIT
sys systemctl daemon-reload
sys systemctl enable "$NAME" >/dev/null 2>&1
sys systemctl restart "$NAME"
if [ "$NO_SYSTEM" != 1 ]; then
  for _ in $(seq 1 30); do
    curl -fsS --max-time 2 "http://127.0.0.1:$PORT/api/info" >/dev/null 2>&1 && break
    sleep 0.5
  done
  curl -fsS --max-time 3 "http://127.0.0.1:$PORT/api/info" >/dev/null 2>&1 || {
    journalctl -u "$NAME" -n 30 --no-pager || true
    die "The menu did not start. The lines above say why."
  }
fi

# Older copies of the site: keep the last three.
ls -1d "$APP"/releases/* 2>/dev/null | sort | head -n -3 | while read -r old; do rm -rf "$old"; done

# ---------------------------------------------------------------- the web front
if [ "$FRONT" = caddy ]; then
  say "Setting up HTTPS"
  if ! command -v caddy >/dev/null && [ "$NO_SYSTEM" != 1 ]; then
    apt-get update -qq </dev/null
    apt-get install -y -qq caddy </dev/null
  fi
  mkdir -p "$ROOT/etc/caddy"
  CF="$ROOT/etc/caddy/Caddyfile"
  if [ -f "$CF" ] && ! grep -q "# $NAME" "$CF"; then cp "$CF" "$CF.before-$NAME"; fi
  {
    printf '# %s: written by the menu installer. Change the address with:  %s domain <name>\n' "$NAME" "$NAME"
    if [ -n "$DOMAIN" ]; then
      printf '%s {\n\tencode zstd gzip\n\treverse_proxy 127.0.0.1:%s\n}\n\n' "$(printf '%s' "$DOMAIN" | sed 's/ /, /g')" "$PORT"
    fi
    # By its number the server answers too, without HTTPS.
    printf ':80 {\n\tencode zstd gzip\n\treverse_proxy 127.0.0.1:%s\n}\n' "$PORT"
  } >"$CF"
  if [ "$NO_SYSTEM" != 1 ]; then
    caddy validate --config "$CF" --adapter caddyfile >/dev/null 2>&1 || die "The web front's settings were refused. See: caddy validate --config $CF --adapter caddyfile"
    systemctl enable caddy >/dev/null 2>&1 || true
    systemctl reload caddy 2>/dev/null || systemctl restart caddy
    if command -v ufw >/dev/null && ufw status 2>/dev/null | grep -q '^Status: active'; then
      ufw allow 80/tcp >/dev/null
      ufw allow 443/tcp >/dev/null
    fi
  fi
elif [ "$FRONT" = tunnel ]; then
  say "Behind the tunnel"
  note "The menu now answers the tunnel only (127.0.0.1:$PORT). Ports 80/443 and the program that has them were not touched."
else
  warn "Ports 80/443 are already used by another program on this server, so nothing there was changed."
  if [ "$NO_SYSTEM" != 1 ] && command -v ufw >/dev/null && ufw status 2>/dev/null | grep -q '^Status: active'; then ufw allow "$PORT/tcp" >/dev/null; fi
fi

# ---------------------------------------------------------------- a short command for later
# "$NAME update" runs this installer from inside that very command. So the new copy is written
# beside it and moved into place in one step: the copy still running keeps reading its own file
# to the end, instead of finding the new text halfway through its lines.
mkdir -p "$ROOT/usr/local/bin"
TOOL_NEW="$ROOT/usr/local/bin/.$NAME.new"
cat >"$TOOL_NEW" <<TOOL
#!/usr/bin/env bash
# The menu on this server:  $NAME status | key | new-key | cashier-code | new-cashier-code | pay | pay-off | logs | update | domain <name> | tunnel <name> | direct | backup
set -euo pipefail
srv() { runuser -u $RUN_USER -- env DATA_DIR=/var/lib/$NAME /opt/$NAME/node/bin/node /opt/$NAME/current/server.mjs "\$@"; }
case "\${1:-status}" in
  status) systemctl --no-pager --lines=0 status $NAME || true; echo; echo "Address(es): \$(cat /opt/$NAME/domains 2>/dev/null)"; curl -fsS http://127.0.0.1:$PORT/api/info && echo ;;
  key) cat /var/lib/$NAME/OWNER-KEY.txt; echo; cat /var/lib/$NAME/CASHIER-CODE.txt 2>/dev/null || true ;;
  new-key) systemctl stop $NAME; srv --new-key; systemctl start $NAME ;;
  cashier-code) cat /var/lib/$NAME/CASHIER-CODE.txt ;;
  new-cashier-code) systemctl stop $NAME; srv --new-cashier-code; systemctl start $NAME ;;
  pay) srv --pay-setup && systemctl restart $NAME ;;
  pay-off) srv --pay-off; systemctl restart $NAME ;;
  logs) journalctl -u $NAME -n 100 -f ;;
  update) curl -fsSL "$INSTALLER" | bash ;;
  domain) [ -n "\${2:-}" ] || { echo "usage: $NAME domain menu.example.com"; exit 1; }; shift; curl -fsSL "$INSTALLER" | DOMAIN="\$*" bash ;;
  tunnel) [ -n "\${2:-}" ] || { echo "usage: $NAME tunnel menu.example.com   (once that address opens the menu through the tunnel)"; exit 1; }; shift; curl -fsSL "$INSTALLER" | MENU_FRONT=tunnel DOMAIN="\$*" bash ;;
  direct) curl -fsSL "$INSTALLER" | MENU_FRONT=auto bash ;;
  backup) f="/root/$NAME-backup-\$(date +%Y%m%d-%H%M%S).tar.gz"; systemctl stop $NAME; tar -czf "\$f" -C /var/lib/$NAME .; systemctl start $NAME; echo "Saved \$f" ;;
  *) sed -n 2p "\$0" ;;
esac; exit
TOOL
chmod 700 "$TOOL_NEW"
mv -f "$TOOL_NEW" "$ROOT/usr/local/bin/$NAME"

# ---------------------------------------------------------------- done
KEY="$(sed -n 's/^ *\([A-Z0-9]\{4\}\(-[A-Z0-9]\{4\}\)\{3,4\}\) *$/\1/p' "$DATA/OWNER-KEY.txt" 2>/dev/null | head -1 || true)"
CODE="$(sed -n 's/^ *\([0-9]\{4\}-[0-9]\{4\}\) *$/\1/p' "$DATA/CASHIER-CODE.txt" 2>/dev/null | head -1 || true)"
echo
echo "=============================================================="
echo " The menu is running."
echo
if [ "$FRONT" = caddy ]; then
  for d in $DOMAIN; do echo "   Link:        https://$d/"; done
  [ -n "$IP" ] && echo "   By number:   http://$IP/"
elif [ "$FRONT" = tunnel ]; then
  for d in $DOMAIN; do echo "   Link:        https://$d/   (through the tunnel)"; done
  echo "   By number:   closed. To open it again:  $NAME direct"
else
  [ -n "$IP" ] && echo "   Link:        http://$IP:$PORT/"
fi
echo "   Admin:       the link followed by  admin    (lock code 1234, change it in Settings)"
[ -n "$KEY" ] && echo "   Owner key:   $KEY"
echo "   Cashier:     the link followed by  cashier  (the screen at the till: orders, the menu, the tables' codes)"
[ -n "$CODE" ] && echo "   Cashier code: $CODE"
echo
echo "   Later:  $NAME status | key | cashier-code | pay | logs | update | domain <name> | tunnel <name> | backup"
echo "=============================================================="
