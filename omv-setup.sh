#!/usr/bin/env sh
# Run once on the NAS. Set BASE to the folder on your disk.
BASE="/path/to/text-eric-google-quarterly"
set -e
if [ ! -f "$BASE/.env" ]; then
  cp -n .env.example "$BASE/.env" 2>/dev/null || cat > "$BASE/.env" <<'EOF'
SMS_PING_API_KEY=
SMS_PING_URL=https://www.bocatennisladder.com/api/sms/ping
QUARTERLY_MONTHS=1,4,7,10
QUARTERLY_DAY_OF_MONTH=1
RUN_AT=13:00
TZ=America/New_York
EOF
  echo "Edit $BASE/.env and set SMS_PING_API_KEY (same as Azure SmsPing__ApiKey)."
fi
echo "Deploy docker-compose.omv.yml from Portainer or: docker compose -f docker-compose.omv.yml up -d"
