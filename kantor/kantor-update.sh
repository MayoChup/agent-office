#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────
#  Update otomatis Kantor Virtual dari GitHub.
#
#  Dijalankan oleh timer setiap beberapa menit. Cara kerjanya:
#  1. Cek rilis "kantor-latest" di GitHub. Repo publik: tanpa token. Repo private: token baca-saja
#     ($DIR/.gh-token, diisi Pak Rico di aplikasi) + nama repo ($DIR/.repo) — keduanya ditulis kantor
#     hanya setelah "Cek akses" berhasil. Token tidak pernah dicetak ke log.
#  2. Kalau ada versi baru: unduh, simpan cadangan versi lama, pasang.
#  3. Restart service, lalu cek apakah kantor hidup.
#     Kalau gagal: otomatis kembali ke versi lama.
#  4. Kirim kabar ke Telegram lewat bot Hermes (kalau tersedia).
#
#  VPS yang MENARIK update dari GitHub, bukan GitHub yang masuk ke VPS.
#  Jadi tidak ada kunci VPS yang disimpan di GitHub.
#
#  kantor.config.json, .env, dan folder data/ tidak pernah disentuh.
# ─────────────────────────────────────────────────────────────
set -euo pipefail

REPO="${KANTOR_REPO:-MayoChup/office-ai-system-rico}"
TAG="${KANTOR_TAG:-kantor-latest}"
ASSET="kantor-virtual-linux-x64.tar.gz"
DIR="${KANTOR_DIR:-$HOME/kantor-virtual}"
PORT="${PORT:-3000}"
STATE="$DIR/.deployed"
HERMES_ENV="${HERMES_HOME:-$HOME/.hermes}/.env"

# Repo private (opsional).
[ -s "$DIR/.repo" ] && REPO="$(tr -d ' \n\r' < "$DIR/.repo")"
TOKEN=""; [ -s "$DIR/.gh-token" ] && TOKEN="$(tr -d ' \n\r' < "$DIR/.gh-token")"
gh_curl() { if [ -n "$TOKEN" ]; then curl -H "Authorization: Bearer $TOKEN" -H 'X-GitHub-Api-Version: 2022-11-28' "$@"; else curl "$@"; fi; }
# Unduh aset rilis: repo private wajib lewat API (Accept: octet-stream), repo publik lewat tautan biasa.
unduh_aset() { # $1=id $2=url-biasa $3=tujuan $4=batas-detik
  if [ -n "$TOKEN" ]; then gh_curl -fsSL -m "$4" -H 'Accept: application/octet-stream' "https://api.github.com/repos/${REPO}/releases/assets/$1" -o "$3"
  else curl -fsSL -m "$4" "$2" -o "$3"; fi
}

log() { echo "[$(date '+%Y-%m-%d %H:%M:%S')] $*"; }

notify() {
  # Kabar masuk ke chat Joni di aplikasi (lewat antrean Pusat kabar). Telegram hanya kalau kantor sedang tidak berjalan
  # (misalnya pembaruan gagal), supaya kabar tetap sampai. Token tidak pernah dicetak.
  if [ -d "$DIR/data" ] && systemctl --user is-active --quiet kantor-virtual 2>/dev/null; then
    python3 -c 'import json,sys,time; open(sys.argv[1],"a").write(json.dumps({"at":int(time.time()*1000),"ai":None,"teks":sys.argv[2]})+"\n")' "$DIR/data/kabar-antre.jsonl" "$1" && return 0
  fi
  [ -f "$HERMES_ENV" ] || return 0
  local token chat
  token="$(grep -E '^TELEGRAM_BOT_TOKEN=' "$HERMES_ENV" | head -1 | cut -d= -f2- | tr -d '"' | tr -d "'")" || true
  chat="$(grep -E '^TELEGRAM_HOME_CHANNEL=' "$HERMES_ENV" | head -1 | cut -d= -f2- | tr -d '"' | tr -d "'")" || true
  if [ -z "$chat" ]; then
    chat="$(grep -E '^TELEGRAM_ALLOWED_USERS=' "$HERMES_ENV" | head -1 | cut -d= -f2- | cut -d, -f1 | tr -d '"' | tr -d "' ")" || true
  fi
  [ -n "$token" ] && [ -n "$chat" ] || return 0
  curl -fsS -m 15 "https://api.telegram.org/bot${token}/sendMessage" \
    --data-urlencode "chat_id=${chat}" --data-urlencode "text=$1" > /dev/null || true
}

hdr="$(mktemp)"
if ! json="$(gh_curl -fsSL -m 30 -D "$hdr" -H 'Accept: application/vnd.github+json' "https://api.github.com/repos/${REPO}/releases/tags/${TAG}")"; then
  rm -f "$hdr"
  log "Tidak bisa cek GitHub (${REPO}), coba lagi nanti."
  # Repo private: kabari sekali sehari kalau token salah/kedaluwarsa (kantor tetap jalan dengan versi sekarang).
  if [ -n "$TOKEN" ] && [ "$(cat "$DIR/.gh-gagal" 2>/dev/null)" != "$(date +%F)" ]; then
    date +%F > "$DIR/.gh-gagal"
    notify "⚠️ Pembaruan otomatis tidak bisa mengambil versi baru dari repo private ${REPO}. Kemungkinan token GitHub salah atau kedaluwarsa — perbarui di Tugas → Model AI → Sumber pembaruan. Kantor tetap jalan dengan versi sekarang."
  fi
  exit 0
fi
rm -f "$DIR/.gh-gagal"
# Simpan tanggal kedaluwarsa token (dari header GitHub) supaya kantor bisa mengingatkan sebelum habis.
grep -i '^github-authentication-token-expiration:' "$hdr" | cut -d: -f2- | sed 's/^ *//' | tr -d '\r' > "$DIR/.gh-token-exp" 2>/dev/null || true
rm -f "$hdr"

read -r asset_id url commit < <(printf '%s' "$json" | python3 -c '
import sys, json
d = json.load(sys.stdin)
a = [x for x in d.get("assets", []) if x.get("name") == sys.argv[1]]
print(a[0]["id"] if a else "", a[0]["browser_download_url"] if a else "", (d.get("target_commitish") or "")[:7])
' "$ASSET")

# ── FreeLLMAPI (router AI gratis): paket terpisah, hanya diunduh kalau ukurannya berubah (versi baru). ──
read -r fl_url fl_size fl_id < <(printf '%s' "$json" | python3 -c '
import sys, json
d = json.load(sys.stdin)
a = [x for x in d.get("assets", []) if x.get("name") == "freellm-linux-x64.tar.gz"]
print(a[0]["browser_download_url"] if a else "", a[0]["size"] if a else "", a[0]["id"] if a else "")
')
if [ -n "${fl_url:-}" ] && [ "$(cat "$DIR/.freellm-size" 2>/dev/null)" != "$fl_size" ]; then
  log "Memasang FreeLLMAPI versi baru..."
  fl_tmp="$(mktemp -d)"
  if unduh_aset "$fl_id" "$fl_url" "$fl_tmp/fl.tgz" 600 && tar xzf "$fl_tmp/fl.tgz" -C "$fl_tmp" && [ -f "$fl_tmp/freellm/server/dist/index.js" ]; then
    rm -rf "$DIR/freellm.lama"; [ -d "$DIR/freellm" ] && mv "$DIR/freellm" "$DIR/freellm.lama"
    mv "$fl_tmp/freellm" "$DIR/freellm" && echo "$fl_size" > "$DIR/.freellm-size"
    rm -rf "$DIR/freellm.lama"
    systemctl --user restart kantor-virtual || true
    log "FreeLLMAPI terpasang."
  else
    log "FreeLLMAPI gagal diunduh, coba lagi nanti."
  fi
  rm -rf "$fl_tmp"
fi

if [ -z "${asset_id:-}" ]; then log "Rilis belum punya paket, lewati."; exit 0; fi

# Sidik berkas aplikasi: kalau ada yang mengubah kantor di luar update (mis. AI di server), versi resmi dipasang ulang.
sidik() { ( cd "$DIR" && { sha256sum kantor-server.js package.json 2>/dev/null; find ui -type f -print0 2>/dev/null | sort -z | xargs -0 sha256sum 2>/dev/null; } | sha256sum | cut -d' ' -f1 ); }
SIDIK="$DIR/.deployed-sidik"
if [ -f "$STATE" ] && [ "$(cat "$STATE")" = "$asset_id" ]; then
  if [ ! -f "$SIDIK" ]; then sidik > "$SIDIK"; exit 0; fi           # versi lama belum punya sidik: catat sekarang
  [ "$(sidik)" = "$(cat "$SIDIK")" ] && exit 0
  log "Berkas kantor berubah di luar update. Memasang ulang versi resmi ${commit}..."
  notify "🛡️ Berkas aplikasi Kantor Virtual diubah di luar update (kemungkinan oleh AI di server). Versi resmi dipasang ulang otomatis."
fi

log "Memasang versi ${commit}. Mengunduh..."
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
unduh_aset "$asset_id" "$url" "$tmp/paket.tgz" 300
mkdir -p "$tmp/baru"
tar xzf "$tmp/paket.tgz" -C "$tmp/baru"
[ -f "$tmp/baru/kantor-server.js" ] || { log "Paket rusak, batal."; exit 1; }

# Cadangan versi yang sedang jalan.
rm -rf "$DIR/.previous"
mkdir -p "$DIR/.previous"
for item in kantor-server.js ui node_modules package.json package-lock.json kantor-update.sh; do
  [ -e "$DIR/$item" ] && cp -a "$DIR/$item" "$DIR/.previous/"
done

# Hentikan dulu supaya file tidak diganti saat sedang dipakai.
systemctl --user stop kantor-virtual || true

# Pasang versi baru (paket tidak berisi config, .env, maupun data).
rm -rf "$DIR/ui"
cp -a "$tmp/baru/." "$DIR/"
chmod +x "$DIR/kantor-update.sh" 2>/dev/null || true

systemctl --user start kantor-virtual
ok=""
for _ in $(seq 1 15); do
  sleep 2
  # /ping tidak butuh login. /status (versi lama) dianggap hidup kalau menjawab 200 atau 401.
  if curl -fsS -m 5 "http://127.0.0.1:${PORT}/api/kantor/ping" > /dev/null 2>&1; then ok=1; break; fi
  code="$(curl -s -o /dev/null -w '%{http_code}' -m 5 "http://127.0.0.1:${PORT}/api/kantor/status" 2>/dev/null || true)"
  if [ "$code" = "200" ] || [ "$code" = "401" ]; then ok=1; break; fi
done

if [ -n "$ok" ]; then
  echo "$asset_id" > "$STATE"
  sidik > "$SIDIK"
  log "Update berhasil ke versi ${commit}."
  notify "✅ Kantor Virtual diperbarui ke versi ${commit}."
else
  log "Versi baru gagal jalan. Kembali ke versi lama..."
  systemctl --user stop kantor-virtual || true
  rm -rf "$DIR/ui"
  # Kembalikan versi lama, tapi pertahankan skrip update yang baru (yang sudah diperbaiki).
  cp "$DIR/kantor-update.sh" "$tmp/update-baru.sh" 2>/dev/null || true
  cp -a "$DIR/.previous/." "$DIR/"
  [ -f "$tmp/update-baru.sh" ] && cp "$tmp/update-baru.sh" "$DIR/kantor-update.sh" || true
  systemctl --user start kantor-virtual
  # Tandai versi ini supaya tidak dicoba berulang-ulang (sidik = versi lama yang dipulihkan, supaya tidak dipasang ulang terus).
  echo "$asset_id" > "$STATE"
  sidik > "$SIDIK"
  notify "⚠️ Update Kantor Virtual ke versi ${commit} gagal jalan, otomatis kembali ke versi lama. Cek log: journalctl --user -u kantor-virtual"
  exit 1
fi
