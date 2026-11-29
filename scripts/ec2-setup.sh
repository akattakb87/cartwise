#!/usr/bin/env bash
# One-time setup + start for CartWise on EC2 (Amazon Linux 2023 or Ubuntu 22.04/24.04).
# Usage, from the project folder on the instance:
#   DOMAIN=cartwise.example.com ./scripts/ec2-setup.sh     # with HTTPS (DNS A record must point here)
#   ./scripts/ec2-setup.sh                                 # no domain: plain HTTP on the public IP
# Re-running is safe: it keeps the existing .env and just rebuilds/restarts.
set -euo pipefail
cd "$(dirname "$0")/.."

ARCH=$(uname -m); [ "$ARCH" = "aarch64" ] && BIN_ARCH=arm64 || BIN_ARCH=amd64
SUDO=""; [ "$(id -u)" -ne 0 ] && SUDO="sudo"

echo "==> Installing Docker"
if ! command -v docker >/dev/null; then
  if command -v dnf >/dev/null; then
    $SUDO dnf install -y docker git openssl
  else
    $SUDO apt-get update -y && $SUDO apt-get install -y docker.io git openssl curl
  fi
fi
$SUDO systemctl enable --now docker

PLUGINS=/usr/local/lib/docker/cli-plugins
$SUDO mkdir -p "$PLUGINS"
if ! $SUDO docker compose version >/dev/null 2>&1; then
  echo "==> Installing Docker Compose plugin"
  $SUDO curl -fsSL "https://github.com/docker/compose/releases/download/v2.29.7/docker-compose-linux-${ARCH}" -o "$PLUGINS/docker-compose"
  $SUDO chmod +x "$PLUGINS/docker-compose"
fi
if ! $SUDO docker buildx version >/dev/null 2>&1; then
  echo "==> Installing Docker Buildx plugin"
  $SUDO curl -fsSL "https://github.com/docker/buildx/releases/download/v0.17.1/buildx-v0.17.1.linux-${BIN_ARCH}" -o "$PLUGINS/docker-buildx"
  $SUDO chmod +x "$PLUGINS/docker-buildx"
fi

# The Next.js build needs ~2 GB of memory; add swap on small instances (t3.micro / t3.small).
MEM_MB=$(awk '/MemTotal/ {print int($2/1024)}' /proc/meminfo)
if [ "$MEM_MB" -lt 3000 ] && ! swapon --show | grep -q /swapfile; then
  echo "==> Adding 2 GB swap (instance has ${MEM_MB} MB RAM)"
  $SUDO fallocate -l 2G /swapfile || $SUDO dd if=/dev/zero of=/swapfile bs=1M count=2048
  $SUDO chmod 600 /swapfile && $SUDO mkswap /swapfile && $SUDO swapon /swapfile
  echo '/swapfile none swap sw 0 0' | $SUDO tee -a /etc/fstab >/dev/null
fi

if [ ! -f .env ]; then
  echo "==> Creating .env"
  if [ -n "${DOMAIN:-}" ]; then
    APP_URL="https://${DOMAIN}"
  else
    TOKEN=$(curl -fsS -X PUT http://169.254.169.254/latest/api/token -H "X-aws-ec2-metadata-token-ttl-seconds: 60" || true)
    IP=$(curl -fsS -H "X-aws-ec2-metadata-token: $TOKEN" http://169.254.169.254/latest/meta-data/public-ipv4 || echo localhost)
    APP_URL="http://${IP}"
  fi
  ADMIN_PASSWORD=$(openssl rand -base64 18 | tr -d '/+=')
  cat > .env <<EOF
# CartWise configuration. Edit, then: docker compose up -d
DOMAIN=${DOMAIN:-}
APP_URL=${APP_URL}
POSTGRES_PASSWORD=$(openssl rand -hex 24)
ADMIN_PASSWORD=${ADMIN_PASSWORD}
CRON_SECRET=$(openssl rand -hex 32)
# Email via Resend. Blank = emails are logged in /admin/alerts instead of sent.
RESEND_API_KEY=
EMAIL_FROM=
STALE_HOURS=26
CHECK_CADENCE_TEXT=
EOF
  chmod 600 .env
  echo "    Admin password: ${ADMIN_PASSWORD}   (also stored in .env)"
fi

echo "==> Building and starting (first build takes a few minutes)"
$SUDO docker compose up -d --build
$SUDO docker compose ps

APP_URL=$(grep '^APP_URL=' .env | cut -d= -f2-)
echo
echo "CartWise is starting at ${APP_URL}   (admin: ${APP_URL}/admin)"
echo "Logs: sudo docker compose logs -f app"
