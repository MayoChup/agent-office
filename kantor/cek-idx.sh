#!/usr/bin/env bash
# Uji sumber data saham IDX dari VPS ini. Hanya MEMBACA halaman publik; tidak mengubah apa pun.
UA='Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
TGL=$(date -d 'yesterday' +%Y%m%d)
uji() {
  local nama="$1" url="$2"; shift 2
  local out kode isi
  out=$(curl -s -m 20 -A "$UA" -H 'Accept: application/json, text/plain, */*' "$@" -w '\n%{http_code}' "$url" 2>/dev/null)
  kode=$(printf '%s' "$out" | tail -n1); isi=$(printf '%s' "$out" | sed '$d' | head -c 4000)
  if [ "$kode" = "200" ] && ! printf '%s' "$isi" | grep -qi 'just a moment\|cf-chl\|captcha'; then
    printf '%-34s OK  (%s byte)\n' "$nama" "$(printf '%s' "$out" | wc -c)"
  else
    printf '%-34s GAGAL (HTTP %s)\n' "$nama" "${kode:-0}"
  fi
}
echo "== Uji sumber data IDX dari VPS =="
uji "Harga Yahoo (query1)"        "https://query1.finance.yahoo.com/v8/finance/chart/BBCA.JK?range=1mo&interval=1d"
uji "Harga Yahoo (query2)"        "https://query2.finance.yahoo.com/v8/finance/chart/BBCA.JK?range=1mo&interval=1d"
uji "Fundamental Yahoo (timeseries)" "https://query2.finance.yahoo.com/ws/fundamentals-timeseries/v1/finance/timeseries/BBCA.JK?type=annualNetIncome,annualTotalRevenue&period1=1600000000&period2=1900000000"
uji "Ringkasan harian IDX (asing)" "https://www.idx.co.id/primary/TradingSummary/GetStockSummary?length=5&start=0&date=$TGL" -H 'Referer: https://www.idx.co.id/id/data-pasar/ringkasan-perdagangan/ringkasan-saham/'
uji "Berita CNBC Indonesia (RSS)"  "https://www.cnbcindonesia.com/market/rss"
uji "Berita Kontan (RSS)"          "https://rss.kontan.co.id/news/investasi"
echo "== Selesai. Kirim tangkapan layar hasil ini ke Claude. =="
