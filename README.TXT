Google Voice daily SMS ping (Docker on OpenMediaVault)

Keeps your Google Voice number active by calling Boca Tennis Ladder on a schedule (default twice daily):
  GET https://www.bocatennisladder.com/api/sms/ping
  Header: X-Sms-Ping-Key (from .env SMS_PING_API_KEY)

Azure (App Service TennisLadder — the Windows site behind www.bocatennisladder.com):
  SmsPing__ApiKey = same value as SMS_PING_API_KEY
  Publish with profile "TennisLadder - Zip Deploy" (not only tennisladderlinux) until custom domain moves.

OMV setup:
  1. Copy .env.example to .env and set SMS_PING_API_KEY
  2. docker compose build && docker compose up -d
  3. Test immediately: docker compose run --rm -e RUN_PING_NOW=1 google-voice-ping
     or: npm run ping-now

Schedule: RUN_AT=13:00,19:00 (1pm and 7pm Eastern by default; comma-separated HH:MM), TZ=America/New_York.
Later you can switch to fewer runs (e.g. quarterly) by changing RUN_AT or replacing the scheduler logic.
Polls every 10s for the next wall-clock minute.
Retries: SMS_PING_MAX_ATTEMPTS=3, SMS_PING_RETRY_DELAY_MS=60000

GitHub / GHCR (OMV pulls linux/arm64):
  1. Create repo text-eric-google-quarterly on GitHub (private is fine).
  2. git init, commit, push branch main.
  3. Actions workflow .github/workflows/docker-publish.yml builds on push to main.
  4. GitHub → Packages → text-eric-google-quarterly → Package settings → set Visibility Public
     (or docker login ghcr.io on the NAS for a private package).
  5. On OMV: copy .env, use docker-compose.omv.yml, docker compose pull && up -d.

Image: ghcr.io/elubin/text-eric-google-quarterly:latest (linux/arm64 from GitHub Actions)
