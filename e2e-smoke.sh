#!/usr/bin/env bash
set -euo pipefail

PROXY="http://localhost:3000"
KEY="${NULL_PROXY_TEST_KEY:?Set NULL_PROXY_TEST_KEY to an active test API key}"
BASE="http://127.0.0.1:4100"
WORK="/tmp/null-proxys-e2e"
mkdir -p "$WORK"

curl -fsS -H "x-api-key: $KEY" "$PROXY/api/proxy/http://127.0.0.1:4100/html" > "$WORK/path.html"
grep -q "Headline" "$WORK/path.html"

curl -fsS -H "x-api-key: $KEY" "$PROXY/api/proxy?url=${BASE}/html&extract=1&selector=article&strip=.ads&format=json" > "$WORK/extract.json"
grep -q '"title": "Fixture page"' "$WORK/extract.json"
grep -q '"text": "HeadlineBody copy"' "$WORK/extract.json"
! grep -q "Ad content" "$WORK/extract.json"

curl -fsS -H "x-api-key: $KEY" "$PROXY/api/proxy?url=${BASE}/csv&input=csv&output=json" > "$WORK/csv.json"
grep -q '"name": "Ada"' "$WORK/csv.json"

grep -q '"score": "10"' "$WORK/csv.json"

curl -fsS -H "x-api-key: $KEY" "$PROXY/api/proxy?url=${BASE}/xml&input=xml&output=json" > "$WORK/xml.json"
grep -q '"Fixture item"' "$WORK/xml.json"

curl -fsS -D "$WORK/headers.txt" -o "$WORK/header-body" -H "x-api-key: $KEY" "$PROXY/api/proxy?url=${BASE}/html&resHeaders=x-smoke%3Aok&resHeaders=x-upstream-fixture%3A"
grep -qi '^x-smoke: ok' "$WORK/headers.txt"
! grep -qi '^x-upstream-fixture:' "$WORK/headers.txt"

curl -fsS -H "x-api-key: $KEY" "$PROXY/api/proxy?url=${BASE}/csv&input=csv&output=json&ttl=30" > "$WORK/ttl-one.json"
curl -fsS -H "x-api-key: $KEY" "$PROXY/api/proxy?url=${BASE}/csv&input=csv&output=json&ttl=30" > "$WORK/ttl-two.json"
cmp "$WORK/ttl-one.json" "$WORK/ttl-two.json"

echo "E2E smoke tests passed: path routing, extraction, conversion, response rewrites, and TTL cache."
