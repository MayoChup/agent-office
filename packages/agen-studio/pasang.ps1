# Penginstal Agen Studio (Windows) — Kantor Virtual Pak Rico.
# Dijalankan dari perintah yang disalin di halaman Konten → Perangkat render:
#   $env:KANTOR_SERVER='https://…'; $env:KANTOR_KODE='123456'; irm https://…/api/kantor/studio-agen/pasang.ps1 | iex
# Memasang Node.js portabel (kalau belum ada), Agen Studio, lalu menjalankannya diam-diam setiap komputer menyala.
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$server = $env:KANTOR_SERVER; $kode = $env:KANTOR_KODE
if (-not $server -or -not $kode) { Write-Host 'Salin ulang perintah lengkap dari halaman Konten (alamat server & kode belum ada).' -ForegroundColor Red; return }
$dir = Join-Path $env:LOCALAPPDATA 'AgenStudio'
$app = Join-Path $dir 'app'
New-Item -ItemType Directory -Force -Path $app | Out-Null
Write-Host '== Agen Studio: memasang ==' -ForegroundColor Cyan

# 1) Node.js (pakai yang sudah ada kalau versi >= 18)
$node = $null
try { $v = (& node -v) 2>$null; if ($v -match '^v(\d+)' -and [int]$Matches[1] -ge 18) { $node = (Get-Command node).Source } } catch {}
if (-not $node) {
  $nv = 'v22.12.0'; $zip = Join-Path $dir 'node.zip'
  Write-Host "Mengunduh Node.js $nv (portabel)…"
  Invoke-WebRequest "https://nodejs.org/dist/$nv/node-$nv-win-x64.zip" -OutFile $zip
  Expand-Archive $zip -DestinationPath $dir -Force; Remove-Item $zip
  $node = Join-Path $dir "node-$nv-win-x64\node.exe"
}
$nodeDir = Split-Path $node
$npm = Join-Path $nodeDir 'npm.cmd'
if (-not (Test-Path $npm)) { $npm = 'npm.cmd' }

# 2) Paket Agen Studio dari server kantor
Write-Host 'Mengunduh Agen Studio dari server kantor…'
$tgz = Join-Path $dir 'agen.tgz'
Invoke-WebRequest "$server/api/kantor/studio-agen/paket.tgz" -OutFile $tgz
tar -xzf $tgz -C $app; Remove-Item $tgz
Write-Host 'Memasang perender video (beberapa menit)…'
$env:Path = "$nodeDir;$env:Path"
Push-Location $app; & $npm install --omit=dev --no-audit --no-fund | Out-Null; Pop-Location

# 3) Sambungkan ke kantor dengan kode
& $node (Join-Path $app 'agen.js') sambung $server $kode
if ($LASTEXITCODE -ne 0) { Write-Host 'Gagal menyambung. Buat kode baru di halaman Konten lalu jalankan lagi.' -ForegroundColor Red; return }

# 4) Jalan otomatis saat komputer menyala (tersembunyi, mulai ulang sendiri)
$cmd = Join-Path $dir 'jalan.cmd'
@"
@echo off
cd /d "$app"
set PATH=$nodeDir;%PATH%
:ulang
"$node" agen.js jalan >> "$dir\agen.log" 2>&1
timeout /t 5 /nobreak > nul
goto ulang
"@ | Set-Content -Encoding ASCII $cmd
$vbs = Join-Path ([Environment]::GetFolderPath('Startup')) 'AgenStudio.vbs'
"CreateObject(""Wscript.Shell"").Run """"""$cmd"""""", 0, False" | Set-Content -Encoding ASCII $vbs
$pidF = Join-Path $env:USERPROFILE '.agen-studio\agen.pid'
if (Test-Path $pidF) { try { Stop-Process -Id ([int](Get-Content $pidF)) -Force -ErrorAction SilentlyContinue } catch {} }
Start-Process wscript.exe -ArgumentList "`"$vbs`""
Write-Host ''
Write-Host 'Selesai! Agen Studio berjalan di latar & otomatis menyala saat komputer hidup.' -ForegroundColor Green
Write-Host 'Suara terbaik: pasang VoiceStudio (github.com/debpalash/VoiceStudio) lalu biarkan terbuka. Tanpa itu, kantor memakai suara cadangan.'
Write-Host "Catatan kerja: $dir\agen.log"
