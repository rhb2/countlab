#!/usr/bin/env bash
# ==============================================================================
# Independent Deploy Script for CountLab -> https://closeuplab.com/cards/
#
# Publishes ONLY to:
#   - /var/www/apps/countlab
#   - /etc/caddy/routes.d/countlab.caddy
#
# Never touches /var/www/closeuplab or any other app on the VM.
#
# Usage:
#   cd /home/robert/ws/poker
#   ./deploy/deploy_to_vm.sh
# ==============================================================================
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"

STATIC_IP="${STATIC_IP:-136.71.127.186}"
SSH_USER="${SSH_USER:-robert}"
SSH_KEY="${SSH_KEY:-$HOME/.ssh/google_compute_engine}"
APP_NAME="countlab"
REMOTE_APP_DIR="/var/www/apps/${APP_NAME}"
REMOTE_ROUTE_FILE="/etc/caddy/routes.d/${APP_NAME}.caddy"

SSH_OPTS=(-4 -i "${SSH_KEY}" -o StrictHostKeyChecking=accept-new -o ConnectTimeout=15)

if [[ ! -f "${SSH_KEY}" ]]; then
  echo "ERROR: SSH key not found: ${SSH_KEY}" >&2
  exit 1
fi

STAGE_DIR="$(mktemp -d)"
TARBALL="$(mktemp /tmp/countlab_bundle_XXXXXX.tar.gz)"
trap 'rm -rf "${STAGE_DIR}" "${TARBALL}"' EXIT

echo "==> Packaging CountLab from ${REPO_ROOT}..."
mkdir -p "${STAGE_DIR}/app" "${STAGE_DIR}/route"
cp "${REPO_ROOT}/index.html" "${STAGE_DIR}/app/"
rsync -a "${REPO_ROOT}/styles/" "${STAGE_DIR}/app/styles/"
rsync -a "${REPO_ROOT}/src/" "${STAGE_DIR}/app/src/"
if [[ -d "${REPO_ROOT}/assets" ]]; then
  rsync -a "${REPO_ROOT}/assets/" "${STAGE_DIR}/app/assets/"
fi
cp "${SCRIPT_DIR}/countlab.caddy" "${STAGE_DIR}/route/countlab.caddy"

tar -C "${STAGE_DIR}" -czf "${TARBALL}" .

echo "==> Uploading CountLab bundle to ${SSH_USER}@${STATIC_IP}..."
scp "${SSH_OPTS[@]}" "${TARBALL}" "${SSH_USER}@${STATIC_IP}:/tmp/countlab_bundle.tar.gz"

echo "==> Publishing ${REMOTE_APP_DIR} and reloading Caddy..."
ssh "${SSH_OPTS[@]}" "${SSH_USER}@${STATIC_IP}" "
  set -euo pipefail
  sudo mkdir -p '${REMOTE_APP_DIR}' /etc/caddy/routes.d /tmp/countlab_unpack
  sudo rm -rf /tmp/countlab_unpack/*
  sudo tar -xzf /tmp/countlab_bundle.tar.gz -C /tmp/countlab_unpack

  sudo rm -rf '${REMOTE_APP_DIR}'/*
  sudo cp -a /tmp/countlab_unpack/app/. '${REMOTE_APP_DIR}'/
  sudo chown -R caddy:caddy '${REMOTE_APP_DIR}'

  sudo cp /tmp/countlab_unpack/route/countlab.caddy '${REMOTE_ROUTE_FILE}'
  sudo caddy validate --config /etc/caddy/Caddyfile
  sudo systemctl reload caddy

  rm -rf /tmp/countlab_bundle.tar.gz /tmp/countlab_unpack
"

echo ""
echo "✅ CountLab deployed independently!"
echo "   Live URL : https://closeuplab.com/cards/"
echo "   VM Root  : ${REMOTE_APP_DIR}"
echo "   Caddy    : ${REMOTE_ROUTE_FILE}"

