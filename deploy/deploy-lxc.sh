#!/usr/bin/env bash
# Despliegue sin cortes (azul/verde) de la app en el LXC 103 del Proxmox de casa.
#
#   Puerto 80   -> /srv/fourier-live  (lo que ve el publico)
#   Puerto 8080 -> /srv/fourier-stage (la otra carpeta: version nueva antes de
#                  publicarla, o la anterior despues, para volver atras)
#
# Uso (desde Git Bash en la raiz del repo):
#   deploy/deploy-lxc.sh             compila, sube a stage, verifica y publica
#   deploy/deploy-lxc.sh --stage     compila y sube a stage, sin publicar
#   deploy/deploy-lxc.sh --promote   publica lo que este en stage
#   deploy/deploy-lxc.sh --rollback  vuelve a la version anterior (intercambia)
#   deploy/deploy-lxc.sh --setup     prepara carpetas y nginx (una sola vez)
set -euo pipefail

HOST="${DEPLOY_HOST:-root@192.168.1.3}"
CT="${DEPLOY_CT:-103}"
LAN_IP="${DEPLOY_IP:-192.168.1.20}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

remote() { ssh -o BatchMode=yes "$HOST" "export PATH=\$PATH:/usr/sbin:/sbin; $1"; }
in_ct() { remote "pct exec $CT -- sh -c '$1'"; }

check() { # check <puerto>: los recursos clave responden 200
  local port="$1" base="http://$LAN_IP:$1" js
  js=$(curl -fsS "$base/" | grep -o 'assets/index-[^"]*\.js' | head -1)
  [ -n "$js" ] || { echo "  :$port sin index valido"; return 1; }
  for p in "" "$js" models/heart.glb data/100.json; do
    code=$(curl -s -o /dev/null -w '%{http_code}' "$base/$p")
    [ "$code" = 200 ] || { echo "  :$port /$p -> $code"; return 1; }
  done
  echo "  :$port OK ($js)"
}

setup() {
  local conf="$WORK/default.conf"
  cat > "$conf" <<'EOF'
# Generado por deploy/deploy-lxc.sh
server {
  listen 80 default_server;
  root /srv/fourier-live;
  index index.html;
  gzip on;
  gzip_types text/css application/javascript application/json model/gltf-binary;
  location / { try_files $uri $uri/ /index.html; }
  location /assets/ { expires 30d; add_header Cache-Control public; }
}
server {
  listen 8080;
  root /srv/fourier-stage;
  index index.html;
  gzip on;
  gzip_types text/css application/javascript application/json model/gltf-binary;
  add_header Cache-Control no-store;
  location / { try_files $uri $uri/ /index.html; }
}
EOF
  scp -q "$conf" "$HOST:/root/fourier-nginx.conf"
  remote "pct push $CT /root/fourier-nginx.conf /etc/nginx/http.d/default.conf"
  in_ct 'set -e
    cd /srv
    if [ -d fourier ] && [ ! -L fourier ] && [ ! -d fourier-a ]; then mv fourier fourier-a; fi
    mkdir -p fourier-a fourier-b
    [ -n "$(ls -A fourier-b)" ] || cp -a fourier-a/. fourier-b/
    [ -L fourier-live ] || ln -sfn fourier-a fourier-live
    [ -L fourier-stage ] || ln -sfn fourier-b fourier-stage
    nginx -t 2>&1 | tail -1
    nginx -s reload'
  check 80 && check 8080
}

build() {
  echo "Compilando..."
  (cd "$ROOT/web" && MSYS_NO_PATHCONV=1 npx vite build --base ./ --outDir "$(cygpath -m "$WORK/dist" 2>/dev/null || echo "$WORK/dist")" --emptyOutDir --logLevel error)
  tar -C "$WORK/dist" -czf "$WORK/dist.tgz" .
}

stage() {
  build
  echo "Subiendo a la carpeta inactiva (:8080)..."
  scp -q "$WORK/dist.tgz" "$HOST:/root/fourier-ecg-dist.tgz"
  remote "pct push $CT /root/fourier-ecg-dist.tgz /tmp/dist.tgz"
  in_ct 'set -e
    target=$(readlink -f /srv/fourier-stage)
    case "$target" in /srv/fourier-a|/srv/fourier-b) ;; *) echo "stage invalido: $target"; exit 1;; esac
    rm -rf "$target.new" && mkdir "$target.new"
    tar -xzf /tmp/dist.tgz -C "$target.new" && rm /tmp/dist.tgz
    rm -rf "$target" && mv "$target.new" "$target"'
  check 8080
}

swap() { # intercambia live y stage de forma atomica y recarga nginx sin cortar conexiones
  in_ct 'set -e
    live=$(readlink /srv/fourier-live); stage=$(readlink /srv/fourier-stage)
    ln -sfn "$stage" /srv/fourier-live.tmp && mv -T /srv/fourier-live.tmp /srv/fourier-live
    ln -sfn "$live" /srv/fourier-stage.tmp && mv -T /srv/fourier-stage.tmp /srv/fourier-stage
    nginx -s reload
    echo "  publico: $(readlink /srv/fourier-live)  anterior en :8080: $(readlink /srv/fourier-stage)"'
  check 80
}

case "${1:-}" in
  --setup) setup ;;
  --stage) stage ;;
  --promote|--rollback) swap ;;
  "") stage && swap ;;
  *) echo "opcion desconocida: $1"; exit 2 ;;
esac
