#!/usr/bin/env bash
# Penginstal Agen Studio (Mac / Linux) — Kantor Virtual Pak Rico.
# Dijalankan dari perintah yang disalin di halaman Konten → Perangkat render:
#   curl -fsSL https://…/api/kantor/studio-agen/pasang.sh | bash -s -- https://… 123456
set -euo pipefail
SERVER="${1:-${KANTOR_SERVER:-}}"; KODE="${2:-${KANTOR_KODE:-}}"
if [ -z "$SERVER" ] || [ -z "$KODE" ]; then echo "Salin ulang perintah lengkap dari halaman Konten (alamat server & kode belum ada)."; exit 1; fi
DIR="$HOME/.agen-studio"; APP="$DIR/app"; mkdir -p "$APP"
echo "== Agen Studio: memasang =="

# 1) Node.js (pakai yang sudah ada kalau versi >= 18)
NODE=""
if command -v node >/dev/null 2>&1 && [ "$(node -v | sed 's/v\([0-9]*\).*/\1/')" -ge 18 ]; then NODE="$(command -v node)"; fi
if [ -z "$NODE" ]; then
  NV=v22.12.0; OS=$(uname -s | tr '[:upper:]' '[:lower:]'); AR=$(uname -m)
  case "$AR" in arm64|aarch64) AR=arm64;; *) AR=x64;; esac
  echo "Mengunduh Node.js $NV (portabel)…"
  curl -fsSL "https://nodejs.org/dist/$NV/node-$NV-$OS-$AR.tar.gz" | tar -xz -C "$DIR"
  NODE="$DIR/node-$NV-$OS-$AR/bin/node"
fi
NODEDIR="$(dirname "$NODE")"; export PATH="$NODEDIR:$PATH"

# 2) Paket Agen Studio
echo "Mengunduh Agen Studio dari server kantor…"
curl -fsSL "$SERVER/api/kantor/studio-agen/paket.tgz" | tar -xz -C "$APP"
echo "Memasang perender video (beberapa menit)…"
(cd "$APP" && npm install --omit=dev --no-audit --no-fund >/dev/null)

# 3) Sambungkan dengan kode
"$NODE" "$APP/agen.js" sambung "$SERVER" "$KODE"

# 4) Jalan otomatis
[ -f "$HOME/.agen-studio/agen.pid" ] && kill "$(cat "$HOME/.agen-studio/agen.pid")" 2>/dev/null || true
cat > "$DIR/jalan.sh" <<EOF
#!/usr/bin/env bash
export PATH="$NODEDIR:\$PATH"
cd "$APP"
while true; do "$NODE" agen.js jalan >> "$DIR/agen.log" 2>&1; sleep 5; done
EOF
chmod +x "$DIR/jalan.sh"
if [ "$(uname -s)" = "Darwin" ]; then
  PL="$HOME/Library/LaunchAgents/com.kantor.agenstudio.plist"; mkdir -p "$(dirname "$PL")"
  cat > "$PL" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>Label</key><string>com.kantor.agenstudio</string>
<key>ProgramArguments</key><array><string>$DIR/jalan.sh</string></array>
<key>RunAtLoad</key><true/><key>KeepAlive</key><true/>
</dict></plist>
EOF
  launchctl unload "$PL" 2>/dev/null || true; launchctl load "$PL"
elif command -v systemctl >/dev/null 2>&1 && systemctl --user status >/dev/null 2>&1; then
  mkdir -p "$HOME/.config/systemd/user"
  printf '[Unit]\nDescription=Agen Studio Kantor\n[Service]\nExecStart=%s\nRestart=always\n[Install]\nWantedBy=default.target\n' "$DIR/jalan.sh" > "$HOME/.config/systemd/user/agen-studio.service"
  systemctl --user daemon-reload; systemctl --user enable --now agen-studio.service
else
  nohup "$DIR/jalan.sh" >/dev/null 2>&1 &
  echo "(Tambahkan $DIR/jalan.sh ke program yang berjalan saat login supaya menyala otomatis.)"
fi
echo ""
echo "Selesai! Agen Studio berjalan di latar & menyala otomatis."
echo "Suara terbaik: pasang VoiceStudio (github.com/debpalash/VoiceStudio) dan biarkan terbuka. Tanpa itu, kantor memakai suara cadangan."
echo "Catatan kerja: $DIR/agen.log"
