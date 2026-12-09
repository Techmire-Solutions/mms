#!/usr/bin/env bash
# READ-ONLY Apache diagnostic for the MMS production host.
#
# Why this exists: after two deploys, HTTP/2 was still absent from the live site
# (ALPN offering only `h2` fails outright, so `mod_http2` is not loaded in the
# running Apache — not merely MPM-blocked). The deploy reported success but its
# logs are not readable from the development sandbox, so the only way to stop
# inferring was to have the server state itself printed into a CI log.
#
# SAFETY: this script performs NO writes. No `a2enmod`, no `a2dismod`, no
# restart, no file creation, no `sudo` state change. Every command is a query.
# It is dispatched deliberately via `diagnose_apache=true`.
set -uo pipefail

echo "=================================================="
echo "MMS Apache diagnostic (read-only)"
echo "host: $(hostname)   date: $(date -u +%FT%TZ)"
echo "=================================================="

section() { printf '\n===== %s =====\n' "$1"; }

section "MPM in effect"
# The MPM decides whether mod_http2 can negotiate at all.
(apache2ctl -M 2>/dev/null || true) | grep -E 'mpm_(event|worker|prefork)' || echo "(no MPM line found)"

section "HTTP/2 + compression modules"
(apache2ctl -M 2>/dev/null || true) | grep -E 'http2|brotli|deflate' || echo "(none loaded)"

section "PHP modules (prefork dependency)"
# mod_php REQUIRES mpm_prefork. Its presence is why an MPM switch is refused.
(apache2ctl -M 2>/dev/null || true) | grep -iE 'php' || echo "(no php module loaded)"
if php -v >/dev/null 2>&1; then echo "cli php: $(php -v 2>/dev/null | head -1)"; fi

section "Which vhosts actually USE a PHP handler"
# The decisive question for the MPM switch. A loaded `php_module` is only a
# *risk*; a vhost with a PHP handler is a *hard* dependency on prefork. Verified
# from outside on 2026-12-09 that edu.aabtaab.com (Moodle) executes PHP via
# Apache — `/login/index.php` returns 200 text/html — so a bare switch would
# take Moodle down. This section records the on-disk evidence for that.
if command -v grep >/dev/null 2>&1; then
  HANDLER_HITS="$(grep -rlE 'SetHandler|AddHandler|AddType' /etc/apache2/sites-enabled 2>/dev/null \
    | xargs -r grep -lE 'php' 2>/dev/null || true)"
  if [[ -n "$HANDLER_HITS" ]]; then
    while IFS= read -r f; do
      [[ -z "$f" ]] && continue
      echo "--- $f"
      grep -nE 'SetHandler|AddHandler|AddType' "$f" 2>/dev/null | head -5 || true
    done <<<"$HANDLER_HITS"
  else
    echo "(no PHP handler directives found in sites-enabled)"
  fi
fi
echo "-- php-fpm availability (a prerequisite for dropping mod_php):"
if command -v systemctl >/dev/null 2>&1; then
  systemctl list-units --type=service --all 2>/dev/null | grep -i 'php.*fpm' || echo "   (no php-fpm service)"
fi
ls -1 /etc/php/*/fpm 2>/dev/null | head -3 || echo "   (no /etc/php/*/fpm)"
echo "-- mods-available php-fpm/proxy_fcgi:"
ls -1 /etc/apache2/mods-available/ 2>/dev/null | grep -E 'proxy_fcgi|php' || echo "   (none)"

section "mods-enabled on disk"
ls -1 /etc/apache2/mods-enabled/ 2>/dev/null | grep -E 'http2|mpm|brotli|deflate|php' || echo "(none)"

section "Which vhost serves the app domain"
(apache2ctl -S 2>/dev/null || true) | head -30

section "Protocols directive in the MMS vhost"
for f in /etc/apache2/sites-enabled/000-mmsv2.conf /etc/apache2/sites-enabled/mmsv2.conf; do
  if [[ -f "$f" ]]; then
    echo "--- $f"
    grep -nE 'Protocols|ServerName|ServerAlias' "$f" || echo "  (no Protocols/ServerName lines)"
  fi
done

section "vhost file mtime (was it re-installed?)"
ls -l --time-style=long-iso /etc/apache2/sites-enabled/ 2>/dev/null | grep -i mms || echo "(not found)"

section "ALPN as seen from the host itself"
# Offering ONLY h2 is the decisive probe: a working server negotiates h2.
DOMAIN="${MMS_APP_DOMAIN:-localhost}"
for target in "127.0.0.1:443" "${DOMAIN}:443"; do
  printf -- '--- %s -alpn h2 : ' "$target"
  if command -v openssl >/dev/null 2>&1; then
    line="$(echo | openssl s_client -connect "$target" -servername "$DOMAIN" -alpn h2 2>/dev/null \
      | grep -i 'ALPN protocol' || true)"
    echo "${line:-<no ALPN negotiated>}"
  else
    echo "(openssl unavailable)"
  fi
done

section "Environment flags seen by this script"
for v in MMS_APACHE_SWITCH_MPM MMS_FORCE_APACHE MMS_APP_DOMAIN; do
  echo "  $v=${!v:-<unset>}"
done

echo ""
echo "=================================================="
echo "Diagnostic complete (no changes made)."
echo "=================================================="
