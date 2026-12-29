#!/usr/bin/env bash
set -euo pipefail

API_URL="${API_URL:-http://localhost:4000/api/v1}"
PASSWORD="${SEED_PASSWORD:-Password123!}"

echo "=== HelpDesk Pro Smoke Test ($API_URL) ==="

# 1. Health check
echo "1) Checking /health..."
curl -sf "$API_URL/health" | grep -q '"database":"connected"'
echo "   OK: API and PostgreSQL are connected."

# Helper to extract a JSON field using Node (already installed for backend/frontend)
json_get() {
  node -e "const d = JSON.parse(require('fs').readFileSync(0,'utf8')); console.log($1 ?? '');"
}

# 2. Login as Admin, Agent, and Customer
echo "2) Logging in as admin, agent, and customer..."
ADMIN_TOKEN=$(curl -sf -X POST "$API_URL/auth/login" \
  -H "Content-Type: application/json" \
  -d "{\"email\":\"admin@bigbucksinnovation.com\",\"password\":\"$PASSWORD\"}" \
  | json_get "d.token")

AGENT_TOKEN=$(curl -sf -X POST "$API_URL/auth/login" \
  -H "Content-Type: application/json" \
  -d "{\"email\":\"sarah.agent@bigbucksinnovation.com\",\"password\":\"$PASSWORD\"}" \
  | json_get "d.token")

CUSTOMER_TOKEN=$(curl -sf -X POST "$API_URL/auth/login" \
  -H "Content-Type: application/json" \
  -d "{\"email\":\"alice@acme.example\",\"password\":\"$PASSWORD\"}" \
  | json_get "d.token")

test -n "$ADMIN_TOKEN" && test -n "$AGENT_TOKEN" && test -n "$CUSTOMER_TOKEN"
echo "   OK: Obtained JWT tokens for all 3 roles."

# 3. RBAC Denial: Customer cannot list users or view metrics
echo "3) Verifying RBAC denials for customer..."
USERS_CODE=$(curl -s -o /dev/null -w "%{http_code}" "$API_URL/users" \
  -H "Authorization: Bearer $CUSTOMER_TOKEN")
test "$USERS_CODE" -eq 403

METRICS_CODE=$(curl -s -o /dev/null -w "%{http_code}" "$API_URL/metrics/summary" \
  -H "Authorization: Bearer $CUSTOMER_TOKEN")
test "$METRICS_CODE" -eq 403

NOTE_CODE=$(curl -s -o /dev/null -w "%{http_code}" \
  -X POST "$API_URL/tickets/22222222-2222-2222-2222-222222222201/messages" \
  -H "Authorization: Bearer $CUSTOMER_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"message_body":"Trying internal note","is_internal_note":true}')
test "$NOTE_CODE" -eq 403
echo "   OK: Customer blocked with 403 on /users, /metrics/summary, and internal note creation."

# 4. Internal-note redaction check on seeded ticket TKT-1002 (has an internal note)
echo "4) Verifying customer never sees internal notes..."
TICKET_ID="22222222-2222-2222-2222-222222222202"
INTERNAL_COUNT=$(curl -sf "$API_URL/tickets/$TICKET_ID" \
  -H "Authorization: Bearer $CUSTOMER_TOKEN" \
  | json_get "(d.messages || []).filter(m => m.is_internal_note).length")
test "$INTERNAL_COUNT" -eq 0

AGENT_INTERNAL_COUNT=$(curl -sf "$API_URL/tickets/$TICKET_ID" \
  -H "Authorization: Bearer $AGENT_TOKEN" \
  | json_get "(d.messages || []).filter(m => m.is_internal_note).length")
test "$AGENT_INTERNAL_COUNT" -ge 1
echo "   OK: Customer saw 0 internal notes; agent saw $AGENT_INTERNAL_COUNT internal note(s)."

# 5. Attachment upload (TXT allowlist) + cleanup
echo "5) Testing attachment upload..."
TMP_FILE=$(mktemp --suffix=.txt)
echo "HelpDesk Pro smoke test attachment" > "$TMP_FILE"
ATT_ID=$(curl -sf -X POST "$API_URL/tickets/22222222-2222-2222-2222-222222222201/attachments" \
  -H "Authorization: Bearer $CUSTOMER_TOKEN" \
  -F "file=@$TMP_FILE;type=text/plain" \
  | json_get "d.attachment.id")
rm -f "$TMP_FILE"
test -n "$ATT_ID"
echo "   OK: Uploaded attachment $ATT_ID."

DEL_CODE=$(curl -s -o /dev/null -w "%{http_code}" -X DELETE "$API_URL/attachments/$ATT_ID" \
  -H "Authorization: Bearer $CUSTOMER_TOKEN")
test "$DEL_CODE" -eq 200
echo "   OK: Deleted smoke test attachment."

# 6. Invalid status transition rejection (open -> resolved must return 409)
echo "6) Testing invalid status transition rejection (open -> resolved)..."
INVALID_TRANS_CODE=$(curl -s -o /dev/null -w "%{http_code}" \
  -X PATCH "$API_URL/tickets/22222222-2222-2222-2222-222222222201/status" \
  -H "Authorization: Bearer $AGENT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"to_status":"resolved","reason":"Skipping in_progress"}')
test "$INVALID_TRANS_CODE" -eq 409
echo "   OK: Invalid transition open -> resolved rejected with 409."

# 7. Admin metrics summary
echo "7) Checking admin /metrics/summary..."
curl -sf "$API_URL/metrics/summary" \
  -H "Authorization: Bearer $ADMIN_TOKEN" | grep -q '"by_status"'
echo "   OK: Metrics summary returned."

echo "=== All smoke tests passed! ==="
