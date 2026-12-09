#!/usr/bin/env bash
# Install Apache vhost for MMS_APP_DOMAIN only (apex + *.domain → :5002).
set -Eeuo pipefail

# ANSI color codes
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[0;33m'
NC='\033[0m'

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT_DIR"

# shellcheck source=../lib/deploy-ports.sh
source "$ROOT_DIR/scripts/lib/deploy-ports.sh"
# shellcheck source=../lib/read-env.sh
source "$ROOT_DIR/scripts/lib/read-env.sh"

ENV_FILE="${1:-apps/api/.env}"
TEMPLATE="$ROOT_DIR/scripts/apache/mmsv2-vhost.conf.template"
# 000- prefix: load before Moodle/default SSL vhosts when SNI matching fails.
TARGET="/etc/apache2/sites-available/000-mmsv2.conf"

APP_DOMAIN="$(read_env_var MMS_APP_DOMAIN "${MMS_APP_DOMAIN:-}" "$ENV_FILE")"
BACKEND_PORT="$(read_env_var PORT "$MMS_PROD_BACKEND_PORT" "$ENV_FILE")"

if [[ -z "$APP_DOMAIN" ]]; then
  echo -e "${RED}ERROR: MMS_APP_DOMAIN required${NC}"
  exit 1
fi

if ! command -v apache2ctl >/dev/null 2>&1; then
  echo -e "${YELLOW}WARNING: Apache not installed — skip vhost install${NC}"
  exit 0
fi

run_priv() {
  if [[ "$(id -u)" -eq 0 ]]; then
    "$@"
  elif command -v sudo >/dev/null 2>&1; then
    sudo "$@"
  else
    echo "ERROR: need root/sudo"
    exit 1
  fi
}

TMP="$(mktemp)"
trap 'rm -f "$TMP"' EXIT

sed \
  -e "s/@@MMS_APP_DOMAIN@@/${APP_DOMAIN}/g" \
  -e "s/@@BACKEND_PORT@@/${BACKEND_PORT}/g" \
  "$TEMPLATE" >"$TMP"

CERT_DIR="/etc/letsencrypt/live/${APP_DOMAIN}"
if [[ -d "$CERT_DIR" ]]; then
  {
    echo ""
    echo "    SSLCertificateFile ${CERT_DIR}/fullchain.pem"
    echo "    SSLCertificateKeyFile ${CERT_DIR}/privkey.pem"
  } >>"$TMP"
  if command -v openssl >/dev/null 2>&1; then
    CERT_SANS="$(openssl x509 -in "${CERT_DIR}/fullchain.pem" -noout -ext subjectAltName 2>/dev/null || true)"
    if ! echo "$CERT_SANS" | grep -qF "DNS:*.${APP_DOMAIN}"; then
      if echo "$CERT_SANS" | grep -qF ".${APP_DOMAIN}"; then
        echo -e "${YELLOW}WARNING: cert lacks wildcard DNS:*.${APP_DOMAIN} (named tenant SANs only)${NC}"
        echo "         Registered tenants work; new madrasas need: certbot --expand --apache -d slug.${APP_DOMAIN}"
      else
        echo -e "${RED}ERROR: cert at ${CERT_DIR} lacks DNS:*.${APP_DOMAIN}${NC}"
        echo "       Tenant subdomains will route to the default SSL site (e.g. Moodle → edu.aabtaab.com)."
        echo "       Fix: bash scripts/production/fix-tenant-tls-wildcard.sh ${ENV_FILE}"
      fi
      if [[ "${MMS_REQUIRE_WILDCARD_TLS:-}" == "1" ]]; then
        exit 1
      fi
    fi
  fi
else
  echo -e "${YELLOW}WARNING: no cert at ${CERT_DIR} — edit SSL paths in ${TARGET} after certbot${NC}"
fi

echo -e "${GREEN}Installing ${TARGET} for ${APP_DOMAIN} → :${BACKEND_PORT}${NC}"
run_priv cp "$TMP" "$TARGET"

run_priv a2dissite mmsv2.conf z-mmsv2.conf 2>/dev/null || true
run_priv rm -f /etc/apache2/sites-enabled/mmsv2.conf /etc/apache2/sites-enabled/z-mmsv2.conf 2>/dev/null || true
run_priv rm -f /etc/apache2/sites-enabled/000-mmsv2.conf 2>/dev/null || true
run_priv a2ensite 000-mmsv2.conf 2>/dev/null || true

# Enable the modules the vhost template depends on, then VERIFY. This used to be
# `… 2>/dev/null || true` with no check, so a failed enable was invisible: the
# template advertised `Protocols h2 http/1.1` and Brotli while the server had
# neither, and every response was re-compressed by Apache over HTTP/1.1. The
# vhost is only correct if the modules behind it actually loaded.
REQUIRED_MODULES=(proxy proxy_http proxy_wstunnel headers ssl rewrite http2 brotli deflate)
run_priv a2enmod "${REQUIRED_MODULES[@]}" 2>&1 | grep -vE "already enabled|^Enabling module" || true

# HTTP/2 requires a threaded MPM. Under mpm_prefork `a2enmod http2` succeeds but
# the protocol is never negotiated, which is how this drifted unnoticed.
ACTIVE_MPM="$(run_priv apache2ctl -M 2>/dev/null | grep -oE 'mpm_(event|worker|prefork)' | head -1 || true)"
if [[ "$ACTIVE_MPM" == "mpm_prefork" ]]; then
  echo -e "${YELLOW}WARNING: ${ACTIVE_MPM} is active — HTTP/2 will NOT be negotiated.${NC}"
  echo "         Switching affects every vhost on this host; do it deliberately:"
  echo "           a2dismod mpm_prefork && a2enmod mpm_event && systemctl restart apache2"
  echo "         Skip if any site here needs mod_php/prefork."
fi

LOADED_MODULES="$(run_priv apache2ctl -M 2>/dev/null || true)"
MISSING_MODULES=()
for mod in "${REQUIRED_MODULES[@]}"; do
  if ! grep -qE "[_ ]${mod}_module" <<<"$LOADED_MODULES"; then
    MISSING_MODULES+=("$mod")
  fi
done
if (( ${#MISSING_MODULES[@]} > 0 )); then
  echo -e "${RED}ERROR: Apache modules failed to load: ${MISSING_MODULES[*]}${NC}"
  echo "       The vhost references them, so the site is serving degraded (no HTTP/2 and/or no Brotli)."
  echo "       Install the matching packages, e.g. on Debian/Ubuntu:"
  echo "         apt-get install -y apache2 libapache2-mod-brotli"
  echo "       Then re-run this script."
  exit 1
fi

run_priv apache2ctl configtest

if command -v systemctl >/dev/null 2>&1 && systemctl is-active --quiet apache2 2>/dev/null; then
  run_priv systemctl reload apache2
elif command -v service >/dev/null 2>&1; then
  run_priv service apache2 reload
else
  run_priv apache2ctl graceful
fi

if [[ -f /etc/apache2/sites-enabled/000-mmsv2.conf ]] \
  && grep -F -q "ServerAlias *.${APP_DOMAIN}" /etc/apache2/sites-enabled/000-mmsv2.conf 2>/dev/null; then
  echo -e "${GREEN}MMS vhost enabled — ${APP_DOMAIN} and *.${APP_DOMAIN} → :${BACKEND_PORT}${NC}"
else
  echo -e "${YELLOW}WARNING: 000-mmsv2.conf missing ServerAlias *.${APP_DOMAIN} on :443${NC}"
fi
