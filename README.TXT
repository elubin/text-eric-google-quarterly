Google Voice quarterly SMS ping (Docker on OpenMediaVault)

Keeps your Google Voice number active by calling Boca Tennis Ladder on a quarterly schedule:
  GET https://www.bocatennisladder.com/api/sms/ping
  Header: X-Sms-Ping-Key (from .env SMS_PING_API_KEY)

Azure (App Service TennisLadder — the Windows site behind www.bocatennisladder.com):
  SmsPing__ApiKey = same value as SMS_PING_API_KEY
  Publish with profile "TennisLadder - Zip Deploy" (not only tennisladderlinux) until custom domain moves.

Web UI (status + manual test): http://<NAS-IP>:8891/
  Shows next scheduled run and a "Test ping now" button (one API call, no retries).

OMV setup:
  1. Copy .env.example to .env and set SMS_PING_API_KEY
  2. docker compose build && docker compose up -d
  3. Open http://<NAS-IP>:8891/ or test via UI button
  4. CLI test: docker compose run --rm -e RUN_PING_NOW=1 google-voice-ping
     (one-shot; no web UI in that mode)

Schedule (TZ=America/New_York): QUARTERLY_MONTHS=1,4,7,10, QUARTERLY_DAY_OF_MONTH=1, RUN_AT=13:00
  (Jan 1, Apr 1, Jul 1, Oct 1 at that time; multiple RUN_AT times allowed). Update .env on Network-Share and recreate.
Polls every 10s for the next wall-clock minute.
Retries: SMS_PING_MAX_ATTEMPTS=3, SMS_PING_RETRY_DELAY_MS=60000

Secrets (not in the public Docker image):
  NAS .env: SMS_PING_API_KEY (matches Azure SmsPing__ApiKey)
  Azure App Settings only (not in git): SmsPing__FromE164, SmsPing__ToE164, optional SmsPing__MessageBody,
    Twilio__AccountSid, Twilio__AuthToken

Public GHCR image is OK if .env stays on the NAS and phone numbers live in Azure only.
  Do not port-forward port 8891 to the internet; keep the UI on your home LAN.
  Use a long random SMS_PING_API_KEY.

GitHub / GHCR (OMV pulls linux/arm64):
  1. Create repo text-eric-google-quarterly on GitHub (private is fine).
  2. git init, commit, push branch main.
  3. Actions workflow .github/workflows/docker-publish.yml builds on push to main.
  4. GitHub → Packages → text-eric-google-quarterly → Package settings → set Visibility Public
     (or docker login ghcr.io on the NAS for a private package).
  5. On OMV: put .env on Network-Share (e.g. Z:\\text-eric-google-quarterly\\.env). In Services → Compose,
     use docker-compose.omv.yml with absolute env_file path (same pattern as el-tennis-booker).

Image: ghcr.io/elubin/text-eric-google-quarterly:latest (linux/arm64 from GitHub Actions)
