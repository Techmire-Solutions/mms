# Streamed to the production host by scripts/ci/ssh-exec.sh (renew-tls-cert.yml).
# Keeps the certbot-managed certificate valid for the apex and every registered
# tenant subdomain using ACME HTTP-01 through the Apache plugin. Certbot is the
# only writer of /etc/letsencrypt; there is no second ACME client on the host.
set -euo pipefail

DOMAIN="${MMS_APP_DOMAIN:?MMS_APP_DOMAIN is required}"
DRY_RUN="${DRY_RUN:-false}"
FORCE_RENEW="${FORCE_RENEW:-false}"
BACKEND_PORT="${MMS_PROD_BACKEND_PORT:-5002}"
CERT_NAME="${DOMAIN}"
CERT_DIR="/etc/letsencrypt/live/${CERT_NAME}"
RENEWAL_CONF="/etc/letsencrypt/renewal/${CERT_NAME}.conf"
BACKUP_ROOT="/var/backups/mms-tls"
BACKUP_DIR="${BACKUP_ROOT}/latest"
CERTBOT=(sudo certbot)

if ! [[ "${DOMAIN}" =~ ^[A-Za-z0-9][A-Za-z0-9.-]*[A-Za-z0-9]$ ]]; then
  echo "ERROR: Invalid MMS_APP_DOMAIN: ${DOMAIN}" >&2
  exit 1
fi

log() { printf '== %s ==\n' "$*"; }
die() { printf 'ERROR: %s\n' "$*" >&2; exit 1; }

log "Certificate status for ${DOMAIN}"
"${CERTBOT[@]}" certificates 2>&1 | awk -v name="Certificate Name: ${DOMAIN}" '$0 ~ name {f=1} f {print; if (/Private Key Path/) f=0}' || true

cert_sans() {
  local cert_file="$1"
  sudo openssl x509 -in "${cert_file}" -noout -ext subjectAltName 2>/dev/null \
    | grep -oE 'DNS:[^,[:space:]]+' \
    | sed 's/^DNS://' \
    | sort -u
}

desired_hosts=("${DOMAIN}")
log "Discovering registered tenant subdomains"
REGISTRY_JSON="$(curl -fsS --connect-timeout 3 --max-time 8 \
  -H "Host: ${DOMAIN}" \
  -H "X-Forwarded-Host: ${DOMAIN}" \
  -H "X-Forwarded-Proto: https" \
  "http://127.0.0.1:${BACKEND_PORT}/api/workspace/registry" 2>/dev/null || true)"

if [ -n "${REGISTRY_JSON}" ]; then
  mapfile -t TENANT_SLUGS < <(printf '%s' "${REGISTRY_JSON}" \
    | grep -oE '"subdomain":"[a-z0-9-]+"' \
    | cut -d'"' -f4 \
    | sort -u)
  if [ "${#TENANT_SLUGS[@]}" -eq 0 ]; then
    echo "WARNING: workspace registry returned no subdomains" >&2
  else
    printf 'Tenant subdomains: %s\n' "${TENANT_SLUGS[*]}"
  fi
  for slug in "${TENANT_SLUGS[@]}"; do
    [ -n "${slug}" ] || continue
    desired_hosts+=("${slug}.${DOMAIN}")
  done
elif sudo test -s "${CERT_DIR}/fullchain.pem"; then
  echo "WARNING: workspace registry unavailable; keeping hostnames from the current certificate" >&2
  mapfile -t EXISTING < <(cert_sans "${CERT_DIR}/fullchain.pem")
  for host in "${EXISTING[@]}"; do
    [ -n "${host}" ] || continue
    case "${host}" in
      \*.*) continue ;;
      "${DOMAIN}"|*.${DOMAIN}) desired_hosts+=("${host}") ;;
    esac
  done
else
  die "Workspace registry is unavailable and no current certificate exists to enumerate hostnames"
fi

mapfile -t DESIRED < <(printf '%s\n' "${desired_hosts[@]}" | sort -u)
printf 'Desired hostnames (%d): %s\n' "${#DESIRED[@]}" "${DESIRED[*]}"

NEED_RENEW=0
RENEW_REASON=""
MISSING_HOSTS=()

if ! sudo test -s "${CERT_DIR}/fullchain.pem"; then
  NEED_RENEW=1
  RENEW_REASON="no certificate is installed"
else
  mapfile -t CURRENT < <(cert_sans "${CERT_DIR}/fullchain.pem")
  for host in "${DESIRED[@]}"; do
    match=0
    for existing in "${CURRENT[@]}"; do
      if [ "${existing}" = "${host}" ]; then
        match=1
        break
      fi
    done
    if [ "${match}" -eq 0 ]; then
      MISSING_HOSTS+=("${host}")
    fi
  done
  if [ "${#MISSING_HOSTS[@]}" -gt 0 ]; then
    NEED_RENEW=1
    RENEW_REASON="certificate is missing hostnames: ${MISSING_HOSTS[*]}"
  fi
  if ! sudo openssl x509 -in "${CERT_DIR}/fullchain.pem" -noout -checkend $((30 * 86400)) >/dev/null 2>&1; then
    NEED_RENEW=1
    RENEW_REASON="${RENEW_REASON:+${RENEW_REASON}; }expires within 30 days"
  fi
fi

if [ "${FORCE_RENEW}" = "true" ]; then
  NEED_RENEW=1
  RENEW_REASON="${RENEW_REASON:+${RENEW_REASON}; }force_renew requested"
fi

CERTBOT_ARGS=()
build_certbot_args() {
  local mode="$1"
  CERTBOT_ARGS=(certonly)
  if [ "${mode}" = "dry-run" ]; then
    CERTBOT_ARGS+=(--dry-run)
  fi
  CERTBOT_ARGS+=(--cert-name "${CERT_NAME}" --expand --apache --non-interactive --agree-tos)
  if [ "${mode}" = "issue" ] && [ "${NEED_RENEW}" -eq 1 ]; then
    CERTBOT_ARGS+=(--force-renewal)
  fi
  for host in "${DESIRED[@]}"; do
    CERTBOT_ARGS+=(-d "${host}")
  done
}

run_certbot() {
  local attempt=1 status
  local out
  while [ "${attempt}" -le 6 ]; do
    if out="$("${CERTBOT[@]}" "$@" 2>&1)"; then
      printf '%s\n' "${out}"
      return 0
    else
      status=$?
    fi
    printf '%s\n' "${out}"
    if printf '%s' "${out}" | grep -qi 'Another instance of Certbot is already running'; then
      echo "Another certbot process holds the lock; retrying in 20s (${attempt}/6)"
      sleep 20
      attempt=$((attempt + 1))
      continue
    fi
    return "${status}"
  done
  return 1
}

if [ "${DRY_RUN}" = "true" ]; then
  log "Dry run: validating the ACME HTTP-01 path without saving a certificate"
  build_certbot_args dry-run
  run_certbot "${CERTBOT_ARGS[@]}"
  echo "Dry run completed; no production certificate files were changed."
  exit 0
fi

make_backup() {
  sudo mkdir -p "${BACKUP_ROOT}"
  sudo rm -rf "${BACKUP_DIR}"
  sudo mkdir -p "${BACKUP_DIR}"
  if sudo test -d "${CERT_DIR}"; then
    sudo cp -a "${CERT_DIR}" "${BACKUP_DIR}/live"
  fi
  if sudo test -f "${RENEWAL_CONF}"; then
    sudo cp -a "${RENEWAL_CONF}" "${BACKUP_DIR}/renewal.conf"
  fi
}

rollback() {
  echo "ERROR: verification failed; restoring the previous certificate state" >&2
  if sudo test -d "${BACKUP_DIR}/live"; then
    sudo rm -rf "${CERT_DIR}"
    sudo cp -a "${BACKUP_DIR}/live" "${CERT_DIR}"
  fi
  if sudo test -f "${BACKUP_DIR}/renewal.conf"; then
    sudo cp -a "${BACKUP_DIR}/renewal.conf" "${RENEWAL_CONF}"
  fi
  sudo systemctl reload apache2 >/dev/null 2>&1 || true
}

BACKUP_MADE=0
VERIFIED=0
on_exit() {
  local status=$?
  trap - EXIT
  if [ "${status}" -ne 0 ] && [ "${BACKUP_MADE}" -eq 1 ] && [ "${VERIFIED}" -ne 1 ]; then
    rollback
  fi
  exit "${status}"
}
trap on_exit EXIT

verify_certificate() {
  sudo test -s "${CERT_DIR}/fullchain.pem" || die "issued certificate is missing"
  mapfile -t INSTALLED < <(cert_sans "${CERT_DIR}/fullchain.pem")
  for host in "${DESIRED[@]}"; do
    match=0
    for existing in "${INSTALLED[@]}"; do
      if [ "${existing}" = "${host}" ]; then
        match=1
        break
      fi
    done
    [ "${match}" -eq 1 ] || die "issued certificate does not cover ${host}"
  done
  if ! sudo openssl x509 -in "${CERT_DIR}/fullchain.pem" -noout -checkend $((14 * 86400)) >/dev/null 2>&1; then
    die "issued certificate expires within 14 days"
  fi
  echo "Installed certificate covers ${#DESIRED[@]} hostnames and is valid for more than 14 days."

  local installed_fp served_fp
  installed_fp="$(sudo openssl x509 -in "${CERT_DIR}/fullchain.pem" -noout -fingerprint -sha256 | sed 's/^.*=//')"
  for host in "${DESIRED[@]}"; do
    served_fp="$(echo | openssl s_client -servername "${host}" -connect "${host}:443" 2>/dev/null | openssl x509 -noout -fingerprint -sha256 2>/dev/null | sed 's/^.*=//' || true)"
    [ -n "${served_fp}" ] || die "no TLS certificate served for ${host}"
    [ "${served_fp}" = "${installed_fp}" ] || die "served certificate for ${host} does not match the installed certificate"
    curl -fsS --max-time 10 "https://${host}/health" >/dev/null || die "health check failed for ${host}"
    echo "OK ${host}"
  done
}

if [ "${NEED_RENEW}" -eq 1 ]; then
  log "Renewing certificate: ${RENEW_REASON}"
  make_backup
  BACKUP_MADE=1
  build_certbot_args issue
  run_certbot "${CERTBOT_ARGS[@]}"
else
  log "Certificate already covers ${#DESIRED[@]} hostnames and is not due for renewal"
fi

verify_certificate
VERIFIED=1

sudo openssl x509 -in "${CERT_DIR}/fullchain.pem" -noout -subject -dates

if ! sudo grep -qE '^authenticator = apache$' "${RENEWAL_CONF}"; then
  die "Renewal configuration for ${CERT_NAME} is not using certbot's apache authenticator"
fi

if ! sudo systemctl is-active --quiet certbot.timer; then
  log "certbot.timer is not active; enabling it"
  sudo systemctl enable --now certbot.timer
fi

log "TLS renewal complete: ${DOMAIN} + ${#DESIRED[@]} total hostnames verified"
