const DEFAULT_URL = "https://www.bocatennisladder.com/api/sms/ping";

function pingUrl() {
  return String(process.env.SMS_PING_URL || DEFAULT_URL).trim() || DEFAULT_URL;
}

function parseJsonBody(text) {
  const trimmed = String(text || "").trim();
  if (!trimmed || trimmed.startsWith("<")) {
    return { parsed: null, parseError: "response is not JSON (HTML or empty)" };
  }
  try {
    return { parsed: JSON.parse(trimmed), parseError: null };
  } catch (error) {
    return { parsed: null, parseError: error.message };
  }
}

export async function pingSmsOnce({ url = pingUrl(), apiKey } = {}) {
  if (!apiKey) {
    return { ok: false, status: 0, body: null, error: "SMS_PING_API_KEY is not set" };
  }

  let response;
  try {
    response = await fetch(url, {
      method: "GET",
      headers: {
        "X-Sms-Ping-Key": apiKey,
        Accept: "application/json",
      },
    });
  } catch (error) {
    return {
      ok: false,
      status: 0,
      body: null,
      error: error.message || String(error),
    };
  }

  const contentType = response.headers.get("content-type") || "";
  const text = await response.text();
  const { parsed, parseError } = parseJsonBody(text);

  if (parseError) {
    const snippet = text.replace(/\s+/g, " ").slice(0, 200);
    return {
      ok: false,
      status: response.status,
      body: null,
      error: `${parseError}; status=${response.status}; content-type=${contentType}; body=${snippet}`,
    };
  }

  const success = response.status === 200 && parsed?.success === true;
  return {
    ok: success,
    status: response.status,
    body: parsed,
    error: success ? undefined : `status=${response.status}; body=${JSON.stringify(parsed)}`,
  };
}
