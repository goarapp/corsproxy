#!/usr/bin/env bash
set -e

PORT=3000
BASE_URL="http://localhost:$PORT"

echo "=== 1. Starting Upstream Test Server ==="
node e2e-upstream.mjs &
UPSTREAM_PID=$!
sleep 1

echo "=== 2. Testing API Key Generation ==="
KEY_JSON=$(curl -sS -X POST "$BASE_URL/api/trpc/apiKey.generate" \
  -H "Content-Type: application/json" \
  -d '{"json": {"label": "e2e-verify"}}')
echo "API Key Response: $KEY_JSON"

API_KEY=$(echo "$KEY_JSON" | grep -o '"key":"[^"]*"' | head -1 | cut -d'"' -f4)
if [ -z "$API_KEY" ]; then
  echo "❌ Failed to generate API key"
  kill $UPSTREAM_PID || true
  exit 1
fi
echo "✓ Generated API key: $API_KEY"

echo "=== 3. Testing Path-Based CORS Proxy Forwarding ==="
PROXY_RESP=$(curl -sS -i "$BASE_URL/api/proxy/http://127.0.0.1:4100/html?apikey=$API_KEY")
echo "$PROXY_RESP" | head -n 10
if echo "$PROXY_RESP" | grep -q "200 OK"; then
  echo "✓ Path proxy successful"
else
  echo "❌ Path proxy failed"
  kill $UPSTREAM_PID || true
  exit 1
fi

echo "=== 4. Testing HTML Extraction ==="
EXTRACT_RESP=$(curl -sS "$BASE_URL/api/proxy/http://127.0.0.1:4100/html?extract=1&selector=h1&apikey=$API_KEY")
echo "Extract response: $EXTRACT_RESP"
if echo "$EXTRACT_RESP" | grep -q "Headline"; then
  echo "✓ HTML extraction successful"
else
  echo "❌ HTML extraction failed"
  kill $UPSTREAM_PID || true
  exit 1
fi

echo "=== 5. Testing Format Conversion (CSV to JSON) ==="
CSV_RESP=$(curl -sS "$BASE_URL/api/proxy/http://127.0.0.1:4100/csv?input=csv&output=json&apikey=$API_KEY")
echo "CSV conversion response: $CSV_RESP"
if echo "$CSV_RESP" | grep -q "Ada"; then
  echo "✓ CSV conversion successful"
else
  echo "❌ CSV conversion failed"
  kill $UPSTREAM_PID || true
  exit 1
fi

echo "=== 6. Testing Wisp WebSocket Telemetry Endpoint ==="
WISP_STATS=$(curl -sS "$BASE_URL/api/trpc/proxy.wispStats")
echo "Wisp Stats Response: $WISP_STATS"
if echo "$WISP_STATS" | grep -q "activeCount"; then
  echo "✓ Wisp telemetry endpoint active"
else
  echo "❌ Wisp telemetry endpoint failed"
  kill $UPSTREAM_PID || true
  exit 1
fi

kill $UPSTREAM_PID || true
echo "=== ALL COMPREHENSIVE E2E TESTS PASSED SUCCESSFULLY ==="
