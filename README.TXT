Google Voice daily SMS ping (Docker on OpenMediaVault)

Keeps your Google Voice number active by calling Boca Tennis Ladder on a schedule (default twice daily):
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

Schedule: RUN_AT=13:00,19:00 (1pm and 7pm Eastern by default; comma-separated HH:MM), TZ=America/New_York.
Later you can switch to fewer runs (e.g. quarterly) by changing RUN_AT or replacing the scheduler logic.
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
  5. On OMV: one folder with .env + docker-compose.omv.yml; run compose from that folder (env_file: .env).

Image: ghcr.io/elubin/text-eric-google-quarterly:latest (linux/arm64 from GitHub Actions)
