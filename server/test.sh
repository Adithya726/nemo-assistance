#!/usr/bin/env bash
# Smoke tests for every route. Usage: API=http://localhost:4000 ./test.sh
API=${API:-http://localhost:4000}
j() { curl -s -w ' [%{http_code}]\n' "$@"; }
echo "--- health"; j $API/health
T=$(curl -s -X POST $API/auth/login -H 'content-type: application/json' -d '{"email":"demo@nemo.app","password":"demo1234"}' | node -pe 'JSON.parse(require("fs").readFileSync(0)).token')
H="Authorization: Bearer $T"; C='content-type: application/json'
echo "--- bad login"; j -X POST $API/auth/login -H "$C" -d '{"email":"demo@nemo.app","password":"x"}'
E="t$RANDOM@x.com"; echo "--- signup"; j -X POST $API/auth/signup -H "$C" -d "{\"email\":\"$E\",\"password\":\"secret1\",\"name\":\"Tess\"}" | cut -c1-120
echo "--- dup signup"; j -X POST $API/auth/signup -H "$C" -d "{\"email\":\"$E\",\"password\":\"secret1\",\"name\":\"Tess\"}"
echo "--- me"; j $API/auth/me -H "$H" | cut -c1-140
echo "--- no token"; j $API/auth/me
echo "--- profile put"; j -X PUT $API/profile -H "$H" -H "$C" -d '{"data":{"city":"Bengaluru"},"onboarding":{"personal":true}}' | cut -c1-100
echo "--- tx add"; ID=$(curl -s -X POST $API/transactions -H "$H" -H "$C" -d "{\"type\":\"expense\",\"amount\":350,\"description\":\"Swiggy dinner\",\"date\":\"$(date +%F)\"}" | node -pe 'JSON.parse(require("fs").readFileSync(0)).transaction.id'); echo
echo "--- tx bad"; j -X POST $API/transactions -H "$H" -H "$C" -d '{"type":"expense","amount":-1,"date":"2026-01-01"}'
echo "--- tx edit"; j -X PUT $API/transactions/$ID -H "$H" -H "$C" -d '{"amount":400}' | cut -c1-120
echo "--- tx list food"; j "$API/transactions?category=Food&month=$(date +%Y-%m)" -H "$H" | cut -c1-100
echo "--- tx delete"; j -X DELETE $API/transactions/$ID -H "$H"
echo "--- budgets"; j -X PUT $API/budgets -H "$H" -H "$C" -d '{"category":"Entertainment","amount":1500}' | cut -c1-120
echo "--- goals"; G=$(curl -s -X POST $API/goals -H "$H" -H "$C" -d '{"name":"Test","target":1000,"emoji":"🧪"}' | node -pe 'JSON.parse(require("fs").readFileSync(0)).goal.id')
j -X PUT $API/goals/$G -H "$H" -H "$C" -d '{"add":1000}'; j -X DELETE $API/goals/$G -H "$H"
echo "--- dashboard"; j $API/dashboard -H "$H" | cut -c1-300
echo "--- insights"; j $API/insights -H "$H" | cut -c1-400
echo "--- chat"; CID=$(curl -s -X POST $API/conversations -H "$H" -H "$C" -d '{}' | node -pe 'JSON.parse(require("fs").readFileSync(0)).conversation.id')
for q in "How much money do I have left this month?" "Where am I spending most?" "Can I afford a ₹15,000 phone?" "Am I within my budget?"; do
  curl -s -X POST $API/conversations/$CID/messages -H "$H" -H "$C" -d "{\"content\":\"$q\"}" | node -pe 'const r=JSON.parse(require("fs").readFileSync(0));r.engine+" | "+r.message.mood+" | "+r.message.content'; done
j $API/conversations -H "$H" | cut -c1-160; j -X DELETE $API/conversations/$CID -H "$H"
echo "--- statement pdf"; curl -s -X POST $API/statements/upload -H "$H" -F file=@samples/sample-statement.pdf | node -pe 'const r=JSON.parse(require("fs").readFileSync(0));r.error||JSON.stringify(r.totals)+"\n"+r.transactions.map(t=>[t.date,t.type,t.amount,t.category,t.description].join(" | ")).join("\n")'
echo "--- statement csv"; curl -s -X POST $API/statements/upload -H "$H" -F file=@samples/sample-statement.csv | node -pe 'JSON.stringify(JSON.parse(require("fs").readFileSync(0)).totals)'
echo "--- statement bad"; echo "hello" > /tmp/x.pdf; j -X POST $API/statements/upload -H "$H" -F file=@/tmp/x.pdf
echo "--- confirm"; j -X POST $API/statements/confirm -H "$H" -H "$C" -d '{"transactions":[{"type":"expense","amount":99,"description":"Test import","date":"2026-11-02","category":"Other"}]}'
echo "--- notif"; j -X PUT $API/notifications/prefs -H "$H" -H "$C" -d '{"reminderTime":"21:30"}'; j $API/notifications/check -H "$H"
echo "--- voice (no key)"; j -X POST $API/voice/transcribe -H "$H" -F audio=@/tmp/x.pdf
