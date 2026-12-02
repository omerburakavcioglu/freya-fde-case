#!/usr/bin/env bash
# .env.local dosyasını YEREL Supabase'den ve rastgele üretilen sırlardan oluşturur. Var olan satırı değiştirmez, değer yazdırmaz.
set -euo pipefail
cd "$(dirname "$0")/.."
f=.env.local; touch $f; chmod 600 $f
status="$(supabase status -o env 2>/dev/null)"
get() { printf '%s\n' "$status" | sed -n "s/^$1=\"\{0,1\}\([^\"]*\)\"\{0,1\}$/\1/p" | head -1; }
put() { grep -q "^$1=" $f || { printf '%s=%s\n' "$1" "$2" >> $f; echo "  + $1"; }; }
put CASE_SUPABASE_URL "$(get API_URL)"
put CASE_SUPABASE_SECRET_KEY "$(get SECRET_KEY)"
put SESSION_SECRET "$(openssl rand -hex 32)"
put CASE_BRIDGE_SECRET "$(openssl rand -hex 32)"
put BANK_ACCESS_CODE "banka-$(openssl rand -hex 3)"
put COURIER_ACCESS_CODES "kurye-1:k1-$(openssl rand -hex 3),kurye-2:k2-$(openssl rand -hex 3)"
echo ".env.local hazır."
