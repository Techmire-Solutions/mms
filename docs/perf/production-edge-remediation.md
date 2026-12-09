# Production edge remediation — HTTP/2, Brotli, and precompressed assets

**Context.** A Lighthouse mobile run against `https://dq.mmsv2.aabtaab.com/` on 2026-12-09
scored **Performance 50** with **LCP 29.0 s** and **Speed Index 15.2 s**, while the repo's own
LHCI gate (`lighthouserc.cjs`) was green at perf ≈ 59 / LCP ≈ 6.4 s.

The gate was not wrong — it measures `vite preview` on `localhost`, which has **no Apache in
front of it**. Production had drifted from the repo's vhost template in ways the lab run cannot
observe. This document is the server-side half of the fix; the repo-side changes
(`preCompressed`, self-hosted fonts) are described in `perf/BASELINE.md`.

## Measured evidence (2026-12-09)

| Probe | Command | Result |
| --- | --- | --- |
| HTTP version | `curl -s -o /dev/null -w '%{http_version}\n' --http2 https://<host>/` | `1.1` — **HTTP/2 not negotiated** |
| gzip on HTML | `curl -s -D - --compressed https://<host>/` | `Content-Encoding: gzip` (works) |
| gzip on entry JS | `curl -s -o /dev/null -w '%{size_download}' --compressed …/assets/vendor-react-*.js` | 86,750 B gzip vs 272,498 B raw (works) |
| Hashed asset cache | `curl -s -D - …/assets/index-*.js` | `public, max-age=31536000, immutable` (correct) |
| Origin TTFB | `curl -s -o /dev/null -w '%{time_starttransfer}' https://<host>/health` | ~0.38 s fixed floor |
| Google Fonts CSS | `curl -s -o /dev/null -w '%{time_starttransfer}' fonts.googleapis.com/css2?family=…` | ~2.05 s for 1.7 KB |

The dominant finding is the **HTTP/1.1-only** origin. The app's entry graph is 62 modules /
226 KiB gzip at depth ≤ 3; simulating that graph on Slow 4G costs only ~1.2 s (HTTP/1.1, 6
connections) to ~1.6 s (HTTP/2), so the JS payload is *not* the bottleneck. What the missing
protocol changes is connection reuse and head-of-line behaviour across the many small
same-origin requests on a cold mobile load.

## Root cause of the drift

`scripts/apache/install-mms-vhost.sh` enabled the modules like this:

```bash
run_priv a2enmod proxy proxy_http proxy_wstunnel headers ssl rewrite http2 brotli deflate 2>/dev/null || true
```

`2>/dev/null || true` discarded both the error and the exit status, so a failed enable was
invisible. The template shipped `Protocols h2 http/1.1` and `mod_brotli` blocks while the server
had neither. An earlier audit (`docs/archive/CONTACTS_NETWORK_OPTIMIZATION.md`) had already
identified this and handed it off as a manual VPS task; it was never completed.

**Fixed in-repo:** the script now enables the modules, verifies each one against
`apache2ctl -M`, and **exits non-zero** when any is missing. It also detects `mpm_prefork`,
under which `a2enmod http2` *succeeds* but HTTP/2 is never negotiated — the most likely reason
the enable silently did nothing here.

## Post-deploy status (2026-12-09, after PR #559 shipped)

Deploy `48372785190` succeeded and **Brotli is live** (`content-encoding: br`, CSS 36.6 KB → 27.6 KB).
**HTTP/2 is still not negotiated**, so the dominant "Modern HTTP — est. 18,680 ms" finding remains.

Verified from outside:

```bash
# Offers BOTH: server picks http/1.1
echo | openssl s_client -connect dq.mmsv2.aabtaab.com:443 -alpn h2,http/1.1 2>/dev/null | grep 'ALPN protocol'
# => ALPN protocol: http/1.1

# Offers ONLY h2: the handshake FAILS outright — h2 is not available at all
echo | openssl s_client -connect dq.mmsv2.aabtaab.com:443 -alpn h2 2>/dev/null | grep -i 'ALPN'
# => No ALPN negotiated  (bad extension)
```

**Why the earlier fix did not work.** `mod_http2` loads fine under `mpm_prefork`; it simply never
negotiates. The installer's first version *detected* prefork but only **warned**, and the module
presence check passed because `http2_module` genuinely is loaded — so the deploy was green while
production still served HTTP/1.1. That gap is now closed in the repo:

- the installer has an opt-in, guarded switch: `MMS_APACHE_SWITCH_MPM=1`;
- it **refuses** to switch when `mod_php` / a PHP handler is present, because this host also serves
  Moodle (`edu.aabtaab.com`) and mod_php *requires* prefork;
- it verifies the **outcome** via an ALPN probe, not module presence;
- `check:production-serving-parity` fails if any of those three properties regress (16 tests).

## CONFIRMED BLOCKER — HTTP/2 needs a PHP migration first

> **RESOLVED (2026-12-10): HTTP/2 enabled; verified `ALPN protocol: h2`.**
> The blocker rested on a false premise. `mod_php` (`php8.4`) was **loaded but had no consumer**:
> `conf-enabled/php8.3-fpm.conf` is included *after* `mods-enabled`, and its
> `<IfModule !mod_php8.c>` guard always passes — Apache knows no module compiled from
> `mod_php8.c` — so a global `SetHandler "proxy:unix:/run/php/php8.3-fpm.sock|fcgi://localhost"`
> already owned every PHP request. Proven on the host with a one-line probe returning
> `SAPI=fpm-fcgi VER=8.3.33`, which **kept returning that after the switch** — no vhost changed
> SAPI, and no PHP migration was needed. The change was `a2dismod php8.4` + `a2dismod mpm_prefork`
> + `a2enmod mpm_event` + restart, followed by all eight vhosts verified (Moodle included) and
> `modern-http-insight` falling from **est. 21,380 ms to est. 0 ms**.
>
> Two defects this exposed, both fixed here: the guard counted php-fpm's `SetHandler "proxy:…"`
> as a prefork dependency (so `switch_mpm=true` would still have refused on a migrated host), and
> this document's conclusion was inferred from "PHP executes" rather than "which SAPI executes it".
>
> The section below is retained as the evidence trail, including the diagnostic that ultimately
> disproved its own conclusion.

The read-only diagnostic (`diagnose_apache=true`, run `48397453908`) settled this. Server state:

```
===== MPM in effect =====
 mpm_prefork_module (shared)

===== HTTP/2 + compression modules =====
 brotli_module (shared)
 deflate_module (shared)
 http2_module (shared)          <-- loaded

===== PHP modules (prefork dependency) =====
 php_module (shared)            <-- mod_php, REQUIRES prefork
cli php: PHP 8.5.10

===== mods-enabled on disk =====
 http2.load, mpm_prefork.load, php8.4.load, brotli.load, deflate.load

===== Protocols directive =====
 18:    Protocols h2 http/1.1      <-- correct

===== ALPN from the host itself =====
 127.0.0.1:443 -alpn h2 : ALPN protocol: http/1.1
```

So `mod_http2` **is** loaded and `Protocols h2` **is** set — the only blocker is `mpm_prefork`,
which is forced by **`mod_php`**. The guarded switch correctly **refused to run**.

### The dependency is real, not theoretical

Verified from outside on 2026-12-09 — a loaded `php_module` is only a *risk*, so the question was
whether anything actually *executes* PHP through Apache:

```bash
curl -sS -o /dev/null -w '%{http_code} %{content_type}\n' https://edu.aabtaab.com/login/index.php
# => 200 text/html        <-- executed, not served as a static file
curl -sS https://edu.aabtaab.com/login/index.php | grep -o '<title>[^<]*</title>'
# => <title>Log in to the site | Aabtaab</title>   (Moodle)
```

Moodle is genuinely running through `mod_php`. **Apache's MPM is a server-wide directive — there
is no per-vhost MPM** — so enabling `mpm_event` would take Moodle down. The refusal was correct,
and `diagnose_apache=true` now also records the PHP handler directives, php-fpm availability and
`proxy_fcgi` availability so a future migration starts from evidence.

**This is not an MMS-only host.** `apache2ctl -S` shows it serving, among others:

| vhost | site |
| --- | --- |
| `edu.aabtaab.com` | Moodle (`edu_moodle.conf`) |
| `aabtaab.com`, `darulquran.pk`, `mujahidhussaindamani.com`, `bookfair.aabtaab.com` | other sites |
| `mail.aabtaab.com` | postfixadmin |
| `questionbank.aabtaab.com` | question bank |

Every one of those runs on `mod_php` via `prefork`. **Switching the MPM unilaterally would take
them all down.** That is why the guard exists, and why it must stay.

### The actual prerequisite

Apache's MPM is server-wide, so HTTP/2 for MMS cannot be enabled selectively. Two viable paths,
both of which change production topology and need their own risk assessment:

1. **Migrate the PHP vhosts to php-fpm** (`proxy_fcgi`, MPM-agnostic), then switch to `mpm_event`.
   Affects Moodle plus the other PHP sites on this box.
2. **Put a front proxy** (nginx/HAProxy) in front of the MMS vhost to terminate HTTP/2, leaving
   Apache on prefork for Moodle.

Neither belongs inside a page-speed change.

Until then, the remaining page-speed work that does **not** need HTTP/2:

- render-blocking requests — the deploy took this from est. 2,530 ms to 750 ms, and only the app's
  own stylesheet remains (locally 456 ms, 37 KiB gzipped, of which 3.4 KiB is `@font-face`);
- unused JavaScript — reduced 145 → 57 KiB locally by dropping the eager Sentry chunk; the
  remainder is React core (35.9 KiB) and validation (21.4 KiB), largely irreducible;
- **"Forced reflow"** — measured locally at **score 1 with zero sources**, so it is not currently
  reproducible here. It carries no score weight. If it reappears, the login page's `autoFocus`
  (`Login.tsx:94`) is an untested candidate, not a confirmed cause.

## Applying the MPM switch (applied manually on 2026-12-10)

> **No longer blocked.** The prerequisite was believed to be a php-fpm migration for the PHP
> vhosts; in fact they were already on php-fpm and only an unused `mod_php` had to be disabled.
> Use this when re-provisioning, or when a fresh host still loads `php_module`.

Run the **Deploy MMSv2 to Hetzner** workflow via `workflow_dispatch` with **switch_mpm = true**
(and `force_apache = true` so the vhost is re-installed in the same run). The job refuses and exits
non-zero if PHP is detected, so it is safe to trigger on a shared host.

Manual equivalent, if you prefer SSH:

```bash
sudo cp -a /etc/apache2 /root/apache2-backup-$(date +%F-%H%M)

# REFUSE TO CONTINUE if this is non-empty — mod_php needs prefork.
apache2ctl -M | grep -E 'php[0-9]*_module|php_module'

sudo a2dismod mpm_prefork
sudo a2enmod mpm_event
sudo systemctl restart apache2        # restart, not reload: the MPM loads at startup

# Verify the OUTCOME, not the module list:
echo | openssl s_client -connect 127.0.0.1:443 -servername "$MMS_APP_DOMAIN" \
  -alpn h2 2>/dev/null | grep -i 'ALPN protocol'   # expect: h2
```

> **Risk.** The MPM is host-wide. If anything on this box uses `mod_php`, HTTP/2 cannot be enabled
> without first moving it to php-fpm. The guarded workflow step enforces that precondition.

## Remediation (run on the production host over SSH)

Take a config backup first — this host also serves other vhosts (`Moodle`/`edu.aabtaab.com` is
referenced by the install script's own warnings).

```bash
sudo cp -a /etc/apache2 /root/apache2-backup-$(date +%F-%H%M)
```

### 1. Inspect the current state

```bash
apache2ctl -M | grep -E 'http2|brotli|deflate|proxy_http|ssl|mpm'
apache2ctl -S          # which vhost actually serves the domain
apache2ctl -M | grep -oE 'mpm_(event|worker|prefork)'
```

### 2. Enable the modules

```bash
sudo a2enmod http2 brotli deflate headers proxy proxy_http proxy_wstunnel ssl rewrite
```

If `brotli` is unavailable, the package is missing:

```bash
sudo apt-get install -y libapache2-mod-brotli
```

### 3. Switch to a threaded MPM (only if step 1 showed `mpm_prefork`)

HTTP/2 requires `mpm_event` or `mpm_worker`.

```bash
# Verify no site on this host needs prefork (e.g. mod_php):
apache2ctl -M | grep -E 'php|prefork'
```

If nothing depends on prefork:

```bash
sudo a2dismod mpm_prefork
sudo a2enmod mpm_event
sudo systemctl restart apache2
```

`restart` (not `reload`) is required — the MPM is loaded at startup.

> **Risk:** this affects every vhost on the host. If another site uses `mod_php`, leave prefork
> in place; HTTP/2 will stay unavailable and the remaining gains come from Brotli + the
> repo-side `preCompressed` change.

### 4. Re-install the vhost from the repo template

```bash
bash scripts/apache/install-mms-vhost.sh
```

The script now fails loudly instead of silently degrading. Expect `apache2ctl configtest` to
print `Syntax OK`.

### 5. Avoid double compression

Apache must **not** re-compress what Fastify now serves precompressed. The template already
sends `X-No-Compression: 1` and `X-Edge-Compression: brotli,gzip`, and `apps/api/src/plugins/http.ts`
honours them, but confirm the headers survive the proxy hop:

```bash
# Request the entry chunk and check it is not encoded twice
curl -s -o /dev/null -D - --compressed -H 'Accept-Encoding: br' \
  https://<host>/assets/$(curl -s https://<host>/ | grep -oE 'index-[A-Za-z0-9_-]+\.js' | head -1) \
  | grep -iE 'content-encoding|content-length|vary'
```

The response must show exactly one `Content-Encoding`.

## Verification (from outside the host)

```bash
# 1. HTTP/2 is negotiated
curl -s -o /dev/null -w 'http_version=%{http_version}\n' --http2 https://<host>/
# expect: http_version=2

# 2. Brotli (not gzip) is preferred on a compressible asset
curl -s -o /dev/null -D - --compressed -H 'Accept-Encoding: br, gzip' https://<host>/ \
  | grep -i content-encoding
# expect: br

# 3. Assets are still immutable and the document is still no-cache
curl -s -D - -o /dev/null https://<host>/assets/<entry>.js | grep -i cache-control
curl -s -D - -o /dev/null https://<host>/                     | grep -i cache-control
```

## Success criteria

Re-run Lighthouse mobile (3 runs, median) against the same URL:

| Metric | Before | Target |
| --- | --- | --- |
| Performance | 50 | ≥ 85 |
| LCP | 29.0 s | ≤ 2.5 s |
| Speed Index | 15.2 s | ≤ 4.0 s |
| FCP | 4.9 s | ≤ 1.8 s |
| TBT / CLS | 300 ms / 0.009 | unchanged or better |

Accessibility (100), Best Practices (100) and SEO (66, blocked by a deliberate `noindex`) must
not regress.

## Known residual: ~0.38 s origin TTFB — **diagnosed as geographic, no fix warranted**

Every response — including a 54-byte `/health` — costs ~380 ms. This was investigated on
2026-12-09 and is **not** an application or server defect. Decomposition of one cold request:

| Phase | Time | Interpretation |
| --- | ---: | --- |
| DNS | 1.9 ms | cached |
| TCP handshake | 121.1 ms | exactly 1 RTT |
| TLS handshake | +127.1 ms | ~1 RTT (TLS 1.3) |
| Request → first byte | +127.6 ms | ~1 RTT |
| **Total** | **377.7 ms** | **≈ 3.1 × RTT** |

The host resolves to `157.90.168.216` (**Hetzner Nuremberg, DE**); the client is in Karachi,
~5,500 km away. RTT ≈ 121 ms, and 3.1 × RTT is the theoretical floor for a cold HTTPS
connection (TCP + TLS + one round trip).

**The decisive check** is that a static file and a dynamic route cost the same:

```bash
curl -s -o /dev/null -w 'robots.txt: %{time_starttransfer}\n' https://<host>/robots.txt  # 0.3777 s
curl -s -o /dev/null -w 'health:     %{time_starttransfer}\n' https://<host>/health     # 0.3762 s
```

Identical to within 1.5 ms. If the Node process, Apache proxy, or DB were adding work, the
route would be measurably slower than a file read. It is not, so there is nothing to tune
here. The earlier speculation in this document's first draft ("the Node process is not
warm-cache fast") was **wrong** and is retracted.

Note this is also outside the app's control: it is a *lab measurement from one specific
client location*. Real tenants closer to Nuremberg see a proportionally smaller figure, and
Lighthouse's simulated throttling models it separately. Do not add caching or connection
hacks to chase it.

## Out of scope

- **SEO 66** — caused by the deliberate `<meta name="robots" content="noindex, nofollow">` on an
  authenticated tenant portal. Not a defect.
- **`llms.txt` agentic advice** and the three Best-Practices trust-and-safety notes
  (CSP/Trusted Types/source maps) — advisory, score already 100.
- **RTL locale fonts** — Amiri / Noto Nastaliq Urdu / Readex Pro / Vazirmatn are already
  lazy-loaded per locale via `ensureLocaleFontsLoaded`, so they are absent from the English
  critical path and from this Lighthouse run.
