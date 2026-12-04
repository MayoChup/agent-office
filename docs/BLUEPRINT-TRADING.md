# BLUEPRINT DIVISI TRADING — Kantor Virtual Pak Rico

> Dokumen ini ditulis untuk AI lain (Gemini di Antigravity) yang akan **membangun ulang bagian Trading dari nol**, dengan source code asli ikut dilampirkan.
> Isinya: arsitektur, semua sumber data/API luar, semua endpoint server, rumus lengkap (indikator, skor, proyeksi, backtest, simulasi), pekerjaan terjadwal, dan peta UI sampai ke fungsi tiap tombol.
> Bagian lain kantor (keuangan pribadi, CRM, sosmed, WhatsApp, HR, dsb.) **sengaja tidak dibahas**, kecuali yang disentuh Trading (chat AI, notifikasi, papan kerja).

---

## 0. Cara membaca dokumen ini (untuk Gemini)

1. Baca bab 1–3 dulu: aturan keras, arsitektur, dan sumber data. Tanpa ini kode lain tidak masuk akal.
2. Bab 4–7 = "mesin" server: harga mentah → indikator → screener → skor 4 faktor → label → target & stop → uji mundur (backtest), bobot dari data, Preset by AI.
3. Bab 8–10 = posisi & portofolio, arsip/history/simulasi, analitik per saham.
4. Bab 11–15 = berita terkait (AI), laporan otomatis, chat konsultasi, alert, Kronos.
5. Bab 16 = semua endpoint HTTP (kontrak UI ↔ server). Bab 17 = LLM gratis. Bab 18 = jadwal otomatis.
6. Bab 19 = UI: setiap tab, setiap tombol, ke endpoint mana, apa yang terjadi.
7. Bab 20–24 = berkas data, variabel lingkungan, urutan membangun ulang, checklist uji, dan hal yang sengaja tidak ada.

Nama file selalu relatif ke repo: `packages/server/src/...` (server) dan `packages/ui/src/...` (UI). Kalau dokumen ini dan kode berbeda, **kode yang benar**; dokumen ini peta, bukan pengganti.

Bahasa: seluruh UI & pesan berbahasa Indonesia sederhana untuk orang awam. Nama variabel juga banyak berbahasa Indonesia (`harga`, `skor`, `alasan`, `kurang`, `tahan`, `jalan`, `sesi`). Pertahankan, supaya kode asli dan kode baru bisa dibandingkan.

---

## 1. Aturan keras (jangan dilanggar saat membangun ulang)

| Aturan | Artinya di kode |
|---|---|
| **Tidak pernah tersambung ke broker, tidak pernah beli/jual.** | Tidak ada API order. Semua "eksekusi", "jual", "posisi" hanya **catatan** yang diketik pemilik. Pesan selalu mengingatkan "ubah juga order stop di broker Bapak". |
| **Angka dari kode, bukan dari AI.** | Semua skor, target, stop, peluang, backtest dihitung deterministik di TypeScript. LLM hanya menulis narasi dari JSON fakta, dan prompt-nya melarang menambah angka/nama/peristiwa. |
| **Framing: "prediksi statistik, bukan saran beli/jual".** | Muncul di kartu sinyal, laporan, chat, notifikasi. |
| **Data gratis tanpa kunci API** untuk pasar. | Yahoo, CNBC, Nasdaq.com, Stooq, SEC EDGAR, Google News RSS, NY Fed, FINRA (via Nasdaq). Kunci API hanya untuk LLM. |
| **Sumber gagal → cadangan otomatis + status terlihat.** | Pemutus (circuit breaker) per sumber, lalu tab "Status data". |
| **Sinyal Beli/Jual hanya keluar kalau 4 faktor datanya lengkap.** | `Screener.gerbang()` menahan label jadi "Tahan" (lihat 6.6). |
| **Jujur soal bukti.** | Indikator yang belum lulus uji mundur ditandai "belum terbukti" dan bobotnya dikecilkan. |
| **Kunci API tidak pernah dikirim ke UI / dicatat di log.** | Hanya dibaca dari environment server. |
| **Isi berita/web = data, bukan perintah** untuk AI. | Ditulis di prompt tiap agen AI tim trading. |

---

## 2. Arsitektur

### 2.1 Tumpukan teknologi
- **Server**: Node.js + TypeScript + Express (`packages/server/src/index.ts` ±2.260 baris, semua rute `app.get/post('/api/kantor/...')`). Logika trading di `packages/server/src/kantor/*.ts`. Colyseus dipakai untuk "kantor virtual" (ruangan pixel), tidak penting untuk trading.
- **UI**: React + Vite + TypeScript (`packages/ui/src`). Halaman utama trading: `pages/TradingPage.tsx`, komponen di `pages/trading/*.tsx`, grafik di `components/CandleChart.tsx` & `components/GrafikSaham.tsx`.
- **Penyimpanan**: berkas JSON di folder `config.dataDir` (di VPS). Tidak ada database untuk trading. Penulisan aman: tulis ke `*.tmp` lalu `rename`.
- **Thread terpisah**: uji mundur berjalan di `worker_threads` (`kantor-uji-worker.js`) supaya server tidak tersendat. Kronos (model AI candlestick) berjalan sebagai proses Python terpisah.
- **Auth**: semua rute trading memakai middleware `requireToken` (token login kantor di header). UI menyimpan token dan mengirimnya di setiap `fetch`.
- **Deploy**: VPS menarik branch `kantor-rico` otomatis ±3 menit setelah commit (`kantor/kantor-update.sh` + systemd timer). Frontend juga tersedia di Vercel.
- **Zona waktu**: semua jadwal dalam **WIB (UTC+7)**; jam bursa AS dihitung dengan aturan musim panas AS (lihat 4.4).

### 2.2 Diagram alur data

```
            ┌────────── SUMBER LUAR (gratis) ──────────┐
            │ Yahoo · CNBC · Nasdaq.com · Stooq        │
            │ SEC EDGAR (XBRL frames, Form 4, 8-K)     │
            │ Google News RSS · Yahoo RSS              │
            │ NY Fed (EFFR) · CBOT ZQ (fed funds)      │
            │ GitHub CSV S&P 500                       │
            └───────────────┬──────────────────────────┘
                            │ harga.ts (fallback + pemutus)
                            ▼
  ┌──────────── Screener (screener.ts) ─────────────┐
  │ semesta = S&P 500 + EKSTRA (ADR) + watchlist     │
  │ per saham: analisis() teknikal, ekstra() CMF/OBV │
  │ /ATR/proyeksi, hitungInd() untuk preset,         │
  │ fundamental (Nasdaq → cadangan SEC),             │
  │ berita 7 hari (sentimen kamus), Form 4 orang dalam│
  │ → data/screener/data.json + spark/*.json         │
  └───────┬───────────────────────────┬──────────────┘
          │ skor(b,H,mode,pt,pf)      │ potretSinyal() tiap sesi
          ▼                           ▼
  4 faktor → gabung → gerbang   arsip-sinyal/YYYY-MM-DD.json
  label Beli kuat…Jual kuat     rekam-faktor/*.json.gz
          │                           │
          ▼                           ▼
  UI tab Sinyal/Pasar/Detail    History sinyal, Simulasi arsip,
  Alert, Laporan pagi, Rekap    Uji kertas, Preset by AI (validasi)
          ▲
          │ bobot-teknikal.json, ujimundur.json, preset-ai.json
  Uji mundur mingguan (ujimundur.ts, worker thread, ±5–6,5 thn data)
```

### 2.3 "Tim AI" trading (persona)
Kantor punya agen AI berbasis **Hermes** (framework agen di VPS, profil di `~/.hermes/profiles`). Tim trading (skrip `kantor/atur-tim-trading.sh`):

| id profil | Nama | Peran |
|---|---|---|
| `trading` | **Dito** | Kepala Trading: strategi akhir, modal & risiko. Semua kabar posisi/alert dikirim "atas nama" Dito ke chat aplikasi. |
| `trading-berita` | Nina | Pembaca berita & 8-K, laporan `~/trader-desk/laporan/<tgl>-berita.md` |
| `trading-fundamental` | Raka | Analis fundamental, laporan `<tgl>-fundamental.md` |
| `trading-smartmoney` | Sari | 13F & transaksi Kongres AS, laporan `<tgl>-smartmoney.md` (dibaca `bacaLaporanSari()` → faktor Whales) |

Agen ini **opsional** untuk mesin sinyal. Mesin sinyal 100% kode. Agen dipakai untuk chat konsultasi, narasi rekap, Weekly Insight, investigasi. Saat membangun ulang, Anda boleh mengganti Hermes dengan pemanggilan LLM langsung (lihat bab 17).


### 2.4 Peta file sumber (bagian trading saja)
**Server `packages/server/src/kantor/`**
- Data & harga: `harga.ts`, `nasdaq.ts`, `sahamEkstra.ts`, `fundHistori.ts`, `statusSumber.ts`
- Mesin sinyal: `screener.ts`, `skor.ts`, `preset.ts`, `presetAi.ts`, `bobot.ts`, `fundRelatif.ts`, `diskon.ts`, `putusan.ts`, `namaLabel.ts`
- Backtest: `ujimundur.ts` (+ worker `kantor-uji-worker.js` hasil build), `ujiKertas.ts`, `simSinyal.ts`, `simulasi.ts`
- Arsip & history: `arsipSinyal.ts`, `historySinyal.ts`
- Posisi: `trading.ts`, `portofolio.ts`, `sinyalExit.ts`, `riskXray.ts`, `alert.ts`, `watchfolder.ts`
- Analitik: `shortPressure.ts`, `headToHead.ts`, `earningsPulse.ts`, `fedOdds.ts`, `acara.ts`, `supplyWeb.ts`, `investigasi.ts`
- Berita & laporan: `beritaTerkait.ts`, `rekap.ts`, `laporanPagi.ts`, `pantauWatch.ts`, `konteksTrading.ts`, `pusatKabar.ts`, `papan.ts`
- AI: `freeLlm.ts`, `freeLlmApi.ts`, `model.ts`, `kronos.ts`, `kronosAntre.ts`, `kronos/runner.py`, `kronos/pasang.sh`
- Rute & jadwal: `packages/server/src/index.ts` (semua `app.get/post('/api/kantor/...')` trading + `setInterval`)
- Agen: `kantor/atur-tim-trading.sh`

**UI `packages/ui/src/`**
- `pages/TradingPage.tsx` (kerangka), `pages/ScreenerView.tsx`, `pages/InvestigasiView.tsx`
- `pages/trading/*.tsx|ts` (±54 berkas, lihat bab 19), `components/CandleChart.tsx`, `components/GrafikSaham.tsx`, `components/autoSignal.ts`
- `kantor/api.ts` (`useApi`), `kantor/connection.ts` (`apiPost`, token)

---

## 3. Peta sumber data luar (semua gratis)

Header umum: `User-Agent` browser Chrome (`UA` di `harga.ts`). Untuk SEC wajib `User-Agent: 'KantorRico research kantor-rico@users.noreply.github.com'` (aturan SEC: nama + email), maks 10 permintaan/detik (kode tidur 250 ms antar `frame()`).

| Sumber | URL (pola) | Dipakai untuk | File |
|---|---|---|---|
| Yahoo Chart v8 | `https://{query1,query2}.finance.yahoo.com/v8/finance/chart/{SYM}?range=..&interval=..&includePrePost=..&events=div%7Csplit` | Harga harian 1 th, intraday (5m/15m/60m), harga terkini (`meta.regularMarketPrice`), prevClose, sesi pre/post | `harga.ts` (`yahooChart`) |
| Yahoo via `curl` | sama, tapi lewat `execFile('curl')` | Sidik TLS berbeda; sering lolos saat Node kena 429 | `harga.ts` |
| CNBC | `https://ts-api.cnbc.com/harmony/app/charts/{1D|5D|1Y|5Y}.json?symbol=..` (Referer cnbc.com). `^VIX`→`.VIX`, `BRK-B`→`BRK.B` | Cadangan harian & intraday | `harga.ts` |
| Nasdaq historical | `https://api.nasdaq.com/api/quote/{SYM}/historical?assetclass={stocks|etf}&fromdate=YYYY-MM-DD&limit=9999` (header Origin/Referer nasdaq.com) | Cadangan harian; **sumber utama riwayat 5 th untuk uji mundur** | `harga.ts` (`hargaPanjang`) |
| Stooq | `https://stooq.com/q/d/l/?s={sym}.us&i=d` (CSV) | Cadangan terakhir harian | `harga.ts` |
| Nasdaq screener | `https://api.nasdaq.com/api/screener/stocks?tableonly=true&limit=25&offset=0&download=true` | Kapitalisasi & industri SEMUA saham AS dalam 1 permintaan | `screener.ts` (`kapNasdaq`) |
| Nasdaq company | `https://api.nasdaq.com/api/company/{SYM}/financials?frequency=1` (tahunan) / `frequency=2` (kuartalan), `/api/company/{SYM}/company-profile`, `/api/quote/{SYM}/summary?assetclass=stocks`, `/api/quote/{SYM}/dividends?assetclass=stocks`, `/api/company/{SYM}/earnings-surprise` | Laporan keuangan ±4 th (laba rugi, neraca, arus kas), PER, dividen, profil, laba vs perkiraan | `nasdaq.ts` (`fundamentalNasdaq`), `sahamEkstra.ts`, `earningsPulse.ts` |
| Nasdaq analyst | `https://api.nasdaq.com/api/analyst/{SYM}/targetprice` , `/ratings` | Konsensus analis, target harga, rating per bank | `sahamEkstra.ts` |
| Nasdaq calendar | `https://api.nasdaq.com/api/calendar/earnings?date=..` , `/calendar/splits` | Jadwal laporan laba & stock split | `nasdaq.ts`, `sahamEkstra.ts` |
| Nasdaq short interest | `https://api.nasdaq.com/api/quote/{SYM}/short-interest?assetClass=stocks` | Short interest (FINRA, 2×/bulan) | `shortPressure.ts` |
| SEC tickers | `https://www.sec.gov/files/company_tickers.json` | Peta ticker → CIK | banyak |
| SEC XBRL frames | `https://data.sec.gov/api/xbrl/frames/{us-gaap|dei}/{Konsep}/{USD|shares}/{CY2025|CY2025Q3I}.json` | 1 angka untuk SEMUA perusahaan per periode (cadangan fundamental; fundamental historis untuk backtest) | `screener.ts`, `fundHistori.ts` |
| SEC companyfacts | `https://data.sec.gov/api/xbrl/companyfacts/CIK##########.json` | Tren fundamental per saham, arus kas | `sahamEkstra.ts` |
| SEC submissions | `https://data.sec.gov/submissions/CIK##########.json` | Daftar filing: Form 4 (orang dalam), 8-K item 2.02 (tanggal rilis laba) | `skor.ts`, `earningsPulse.ts`, `investigasi.ts` |
| SEC Archives | `https://www.sec.gov/Archives/edgar/data/{cik}/{acc}/{doc}` | Isi XML Form 4 (transactionCode P=beli, S=jual) | `skor.ts` |
| Yahoo RSS | `https://feeds.finance.yahoo.com/rss/2.0/headline?s={SYM}&region=US&lang=en-US` | Berita per saham (utama) | `skor.ts` |
| Google News RSS | `https://news.google.com/rss/search?q={SYM}+stock+when:7d&hl=en-US&gl=US&ceid=US:en` ; topik `.../headlines/section/topic/{BUSINESS|WORLD}` | Cadangan berita per saham; berita dunia untuk "berita terkait" | `skor.ts`, `beritaTerkait.ts` |
| Yahoo quoteSummary | `https://query2.finance.yahoo.com/v10/finance/quoteSummary/{SYM}` + crumb (`fc.yahoo.com`, `/v1/test/getcrumb`) | Statistik tambahan (cadangan) | `sahamEkstra.ts` |
| Finviz | `https://finviz.com/quote.ashx?t=..` | Cadangan statistik | `sahamEkstra.ts` |
| S&P 500 CSV | `https://raw.githubusercontent.com/datasets/s-and-p-500-companies/main/data/constituents.csv` | Daftar anggota + sektor GICS + sub-industri | `screener.ts` (`semesta`) |
| NY Fed | `https://markets.newyorkfed.org/api/rates/unsecured/effr/last/1.json` | Suku bunga efektif (EFFR) | `fedOdds.ts` |
| Fed funds futures (CBOT ZQ) | Yahoo chart simbol `ZQ{kodeBulan}{yy}.CBT` (kode bulan F,G,H,J,K,M,N,Q,U,V,X,Z), harga sah 90–100 | Peluang Fed turun/tahan/naik | `fedOdds.ts` |
| Kronos (GitHub) | `github.com/shiyu-coder/Kronos` + PyTorch CPU | Model sumber terbuka prediksi candlestick | `kronos/pasang.sh`, `kronos/runner.py` |
| LLM gratis | Gemini (OpenAI-compatible), Groq, Cerebras, Mistral, NVIDIA NIM, Zhipu (bigmodel.cn), OpenRouter; router opsional FreeLLMAPI lokal `127.0.0.1` | Narasi saja | `freeLlm.ts`, `freeLlmApi.ts`, `model.ts` |

### 3.1 Urutan cadangan harga harian (`hargaHarian(sym)`, `harga.ts`)
```
Yahoo (fetch) → Yahoo (curl) → CNBC (1Y) → Nasdaq (historical 400 hari) → Stooq (260 hari)
```
- Hasil < 60 hari dianggap gagal → coba sumber berikutnya.
- **Pemutus**: tiap sumber punya hitungan gagal beruntun. Gagal "keras" (HTTP 429/403/401) **atau** 3× beruntun → sumber diistirahatkan **20 menit** (`istirahat` Map). Berhasil → reset.
- Galat "tetap" (HTTP 404, saham tidak ada, indeks `^` tidak didukung Nasdaq/Stooq) tidak menghitung pemutus dan tidak mencoba sumber lain secara sia-sia.
- Setiap berhasil/gagal dicatat ke `statusSumber.ts` → tab "Status data".
- `yahooChart()` (dipakai candle & harga terkini) = Yahoo fetch → Yahoo curl saja; pemanggilnya yang beralih ke CNBC/`hargaHarian`.
- `hargaPanjang(sym, tahun=5)` untuk backtest: Nasdaq historical (≥300 baris) → Yahoo range `{tahun}y`/`10y`.
- Diagnosa CLI: `node kantor-server.js --cek-harga AAPL` mencoba semua sumber satu per satu.

Format batang: `Bar { t:'YYYY-MM-DD', o, h, l, c, v }` urut lama → baru.

### 3.2 Fundamental (`fundamentalNasdaq(sym, mcap)` di `nasdaq.ts`, cadangan SEC di `Screener.perbaruiFundamental`)
Utama Nasdaq (SEC sering memblokir IP cloud). Hasil tipe `Fund`:
`roe, roa, roaPrev, per, pbv, ps, der, npm, npmRata, gm, gmPrev, revGrowth, epsCagr3, fcf, cfo, ni, cr, crPrev, lev, levPrev, at, atPrev, labaPositifSemua, dividen, mcap(juta USD), sumber`.

Cadangan SEC (frames): NetIncomeLoss CY(y-1)/(y-2); Revenues ∪ RevenueFromContractWithCustomerExcludingAssessedTax CY(y-1..y-3); neraca kuartal terbaru `CY{y}Q{q}I` untuk StockholdersEquity, Assets, Liabilities, dei:EntityCommonStockSharesOutstanding. Rumus:
```
mcap = harga × sahamBeredar
ROE  = laba / ekuitas × 100   (hanya kalau ekuitas > 0)
ROA  = laba / aset × 100
PBV  = mcap / ekuitas
PER  = mcap / laba            (hanya kalau laba > 0)
DER  = liabilitas / ekuitas
NPM  = laba / pendapatan × 100
revGrowth = (pendapatan / pendapatanTahunSebelumnya − 1) × 100
```
Fundamental diperbarui kalau > 7 hari atau percobaan terakhir kosong. Nasdaq dianggap berhasil kalau ≥ max(10, 30% saham) terisi; kalau tidak, jatuh ke SEC.

---

## 4. Indikator teknikal & kalender bursa

### 4.1 `analisis(c, v)` — `screener.ts` (inti sinyal teknikal harian)
Input: array harga penutupan `c` dan volume `v` (urut lama→baru, ±1 tahun).

| Keluaran | Rumus |
|---|---|
| `sma(x,n)` | rata-rata bergerak sederhana; `null` sebelum n data |
| `ema(x,n)` | k = 2/(n+1); ema[0]=x[0]; ema[i]=x[i]·k + ema[i−1]·(1−k) |
| `rsi(c,14)` | RSI Wilder: rata-rata gain/loss 14 pertama, lalu smoothing (g·13+gain)/14. loss=0 → 100 |
| MACD | ema12 − ema26; garis sinyal = ema9 dari MACD |
| `goldenCross` / `deathCross` | berapa hari lalu MA50 memotong MA200 ke atas/bawah, dicari maks 10 hari ke belakang (`crossAgo`) |
| `macdBullish` / `macdBearish` | berapa hari lalu MACD memotong garis sinyal, maks 5 hari |
| `macdAtas`, `macdHari` | MACD di atas sinyal sekarang? + hari sejak potongan terakhir (maks 120) |
| `doubleTop` / `doubleBottom` (`polaGanda`) | pivot = titik maks/min jendela ±5 hari dalam 120 hari terakhir; pivot terakhir ≤40 hari lalu; dua pivot berjarak ≥10 hari, selisih ≤3%, dipisah lembah/puncak ≥5% ("garis leher"). Harga tembus leher → `'terkonfirmasi'`; harga sudah menjauh ≥3% dari pivot ke-2 → `'terbentuk'` |
| `breakout52` | penutupan terakhir ≥ maks penutupan 251 hari sebelumnya (butuh >100 hari) |
| `dekat52Low` | penutupan ≤ min 251 hari × 1,03 |
| `hi52`, `lo52` | maks/min penutupan 252 hari |
| `rsiOversold` / `rsiOverbought` | RSI <30 / >70 |
| `diAtasMa200` | harga > MA200 |
| `volumeSpike` | volume hari ini ≥ 2 × rata-rata 20 hari sebelumnya |
| `volX` | volume hari ini ÷ rata-rata 20 hari sebelumnya |
| `tren` | `'naik'` jika harga > MA50 > MA200 **dan** kemiringan MA50 (MA50 / MA50 20 hari lalu − 1) > 1%; `'turun'` jika kebalikannya dengan kemiringan < −1%; selain itu `'datar'` |
| `chg1d/1m/3m/1y` | % perubahan vs 1 / 21 / 63 / 251 hari bursa lalu |

### 4.2 `ekstra(o,h,l,c,v,ma50,ma200)` — `skor.ts`
| Keluaran | Rumus |
|---|---|
| `atr` | ATR-14 sederhana = rata-rata True Range 14 hari terakhir (TR = max(h−l, |h−c₋₁|, |l−c₋₁|)) |
| `cmf` | Chaikin Money Flow 20: Σ[((c−l)−(h−c))/(h−l) · v] / Σv |
| `obv` | OBV 20 hari dinormalkan: Σ(+v jika naik, −v jika turun) / Σv 20 hari |
| `spark` | 60 penutupan terakhir dicuplik ±40 titik (grafik mini) |
| `mom` | w1 = % vs 5 hari lalu, m1 = vs 21, m3 = vs 63 |
| `trenLabel` | "Momentum" (harga>MA50>MA200) · "Tren turun" · "Koreksi" (di atas MA200 tapi m1 < −3%) · "Pemulihan" (di bawah MA200 tapi m1 > 3%) · "Konsolidasi" |
| `proyeksi` | lihat bab 6.2 (H=20 default) |

### 4.3 `hitungInd(d, spy, pasarNaik)` — `preset.ts` (indikator untuk preset guru & Preset by AI)
`ma5, ma20, ma50, ma150, ma200, ema20`, `ma150naik` (MA150 > MA150 20 hari lalu), `ma200naik` (vs 22 hari lalu), `ema20naik` (vs 5 hari lalu), `hi52/lo52` (dari high/low 252 hari), `hi20prev` (high tertinggi 20 hari sebelum hari ini), `lo20`, `rentang20` (% lebar kotak 20 hari), `rs3`/`rs6` (return saham − return SPY 63/126 hari, poin persen), `rsi2` (RSI periode 2 dari 60 penutupan terakhir), `rsi14`, `adx` (ADX-14 Wilder), `posisiHari` ((c−l)/(h−l) hari ini), `chg1d`, `volX`, `harga`, `pasarNaik` (SPY > SMA50 SPY), plus tambahan: `bbPctB` (Bollinger 20,2: (c−(m−2s))/(4s)), `bbSqueeze` (lebar pita sekarang ≤ persentil 20% dari 120 hari), `stochK` (rata-rata %K-14 3 hari), `mfi` (Money Flow Index 14), `gapPct` ((open hari ini / close kemarin −1)×100), `ekorBawah` (ekor bawah ≥35% rentang & tutup di separuh atas).

### 4.4 Kalender & jam bursa — `trading.ts`
- `NYSE_HOLIDAYS` (2026–2027 hard-coded) dan `NYSE_EARLY_CLOSE` (tutup 13:00 ET).
- `easternOffset(utcMs)`: −4 (EDT) dari Minggu ke-2 Maret 07:00 UTC sampai Minggu ke-1 November 06:00 UTC, selain itu −5.
- `marketOpen()`: Senin–Jumat, bukan libur, 09:30 ≤ ET < 16:00 (atau 13:00 hari tutup awal).
- `sessionWib()`: teks jam buka–tutup dalam WIB (mis. "21.30–04.00 WIB" musim panas, "22.30–05.00 WIB" musim dingin).
- `hariBursaSejak(openedAt)`: jumlah hari Senin–Jumat (zona New York) sejak posisi dibuka (hari buka tidak dihitung; libur belum dikurangi).

---

## 5. Screener (penyaring) — `screener.ts`, kelas `Screener`

### 5.1 Semesta saham (`semesta()`)
1. CSV S&P 500 dari GitHub (kolom Symbol, Security, GICS Sector, GICS Sub-Industry). `BRK.B` → `BRK-B`. Sektor diterjemahkan ke Indonesia (`SEKTOR` map: Teknologi, Kesehatan, Keuangan, Konsumen sekunder, Komunikasi, Industri, Konsumen primer, Energi, Utilitas, Properti, Bahan baku).
2. Gagal → pakai daftar lama dari `data.json`.
3. Tambah `EKSTRA` (±40 saham populer non-S&P: TSM, ASML, ARM, SAP, BABA, PDD, NVO, SHOP, MELI, SE, GRAB, NU, SPOT, MSTR, RIVN, SNOW, NET, RBLX, SOFI, ASTS, RKLB, dll.; ditandai `luar: 'ADR' | 'non-S&P'`).
4. Tambah semua simbol dari watchlist utama + semua folder watchlist + posisi terbuka (callback dari `index.ts`).
5. **Semesta luas** (`luar: 'luas'`): semua saham AS dari Nasdaq screener (1 permintaan, `kapNasdaq` → `pilihLuas`) dengan kapitalisasi ≥ $2 miliar (`BATAS_MCAP_LUAS`), harga ≥ $5, nilai transaksi hari itu ≥ $2 juta, bukan waran/hak/unit/preferen/obligasi/reksa dana; kelas saham ganda dibuang lewat `namaDasar()` (yang paling ramai dipertahankan). Sektor Nasdaq dipetakan ke nama sektor kantor. Saat teknikal dihitung, saham luas dengan rata-rata nilai transaksi 20 hari < $10 juta dibuang (`tipis`). Ringkasan jumlah di `semesta` (sp, pilihan, luas, calon, tipis).
   - Fundamental saham yang belum punya diisi tiap sesi (`isiFundamentalKosong`, coba ulang ≥3 hari); pembaruan penuh tetap mingguan.
   - Berita saham luas diambil bergiliran (separuh per sesi, `giliranBerita`), gerbang data berita untuk saham luas ≤6 hari (lainnya ≤4 hari).
   - Uji mundur hanya memakai `simbolUji()` (S&P 500 + pilihan + watchlist), supaya tetap selesai di akhir pekan.
   - UI: tombol **Saham: S&P 500 / Semua AS** (`pages/trading/Semesta.tsx`, disimpan `kantor:semesta`) menyaring Trend Signal, Reversal, Pasar (ikhtisar dihitung ulang), Peta panas, dan Penyaring. Watchlist selalu lengkap.

### 5.2 Siklus pembaruan
`start(isClosed)`: 3 menit setelah server hidup, lalu **tiap 60 menit**, jalankan `perbaruiTeknikal()` **hanya saat bursa AS tutup** (`!marketOpen()`).

`perbaruiTeknikal(paksa)`:
1. Ambil SPY; `sesi` = tanggal batang terakhir SPY. Kalau `sesi` sama dengan `teknikalSesi` tersimpan dan tidak `paksa` → berhenti (sudah dihitung).
2. Semesta diproses dengan **3 pekerja paralel**, jeda 150 ms per saham. Per saham: `hargaHarian` → `analisis` → `ekstra` → `hitungInd` → simpan baris (`Baris`) + berkas grafik:
   - `screener/spark/{S}.hlc.json` = 270 h/l/c/o terakhir (untuk proyeksi H lain & simulasi)
   - `screener/spark/{S}.json` = 130 penutupan + MA50/MA200 (grafik mini)
3. Pita indeks (`tape`): SPY (S&P 500), QQQ (Nasdaq 100), DIA (Dow), IWM (Russell 2000), ^VIX.
4. Kapitalisasi semua saham dari `kapNasdaq()` (1 permintaan) → `mcap` (juta USD) & `industri`.
5. Fundamental kalau > 7 hari (bab 3.2), lalu `perbaruiBerita()`.

`perbaruiBerita()`: berita 7 hari semua saham (2 pekerja, jeda 350 ms, berhenti kalau 25 gagal beruntun), lalu **orang dalam Form 4** hanya untuk watchlist/posisi (maks 25 saham).

Status tiap langkah (`langkah(k, n, galat)`) disimpan → UI menampilkan "fundamental 480 saham", "berita gagal: …".

### 5.3 Tambah satu saham (`tambahSatu`) — tombol "+ Tambah saham"
Hitung teknikal + fundamental Nasdaq sekarang juga (±1 menit), simpan ke baris, dan (dari rute) masukkan ke Watchlist Utama supaya ikut siklus rutin. Berita & whales menyusul di siklus berikutnya.

### 5.4 Cache
`data(H, mode, pt, pf)` di-cache per kombinasi 2 menit; dibersihkan setiap `simpan()`.

---

## 6. Skor 4 faktor → label sinyal

Skala setiap faktor **−1 … +1**. Label:
```
skor ≥ 0,45 → "Beli kuat"   (untuk skor GABUNGAN batasnya = ambangBeliKuat, dikalibrasi backtest 0,20–0,45)
skor ≥ 0,15 → "Beli"
−0,15 < skor < 0,15 → "Tahan"
skor > −0,45 → "Jual"
selain itu → "Jual kuat"
```
Di UI/pesan, nama label diganti lebih halus (`namaLabel.ts`): Beli kuat = **Sangat kuat**, Beli = **Kuat**, Tahan = **Netral**, Jual = **Lemah**, Jual kuat = **Sangat lemah**. Logika internal tetap pakai nama lama.

Setiap faktor mengembalikan `Faktor { skor, label, alasan[] }`. Setiap alasan diawali `+`, `−`, atau `·` (netral/info) — UI mewarnai berdasarkan karakter pertama.

### 6.1 Gaya posisi / horison H
Semua skor bergantung pada **H = rencana lama pegang (hari bursa)**. UI menawarkan gaya:

| Gaya (UI) | H | `mode` |
|---|---|---|
| Scalping | 1 | `scalping` |
| Day trading | 1 | — |
| Swing pendek | 5 | — |
| Swing | 20 | — |
| Posisi | 60 | — |
| Investasi | 120 | — |

`hModel(H)`: H≤1→1, ≤5→5, ≤20→20, selain itu 60 (horison model bobot & backtest).

### 6.2 Proyeksi target & stop + peluang historis (`proyeksi(h,l,c,atr,H)`, `skor.ts`)
Langkah:
1. `awal` = setiap hari i dalam ±250 hari terakhir yang masih punya H hari sesudahnya. Butuh ≥60.
2. `peluangNaik` = % dari `awal` di mana `c[i+H] > c[i]`.
3. **Stop**: `jendela = clamp(H×2, 10, 60)` hari; `rendah` = low terendah jendela. `stopHarga = min(harga − ATR, rendah − 0,25·ATR)`. `risk = clamp(1 − stop/harga, 0,5%, 25%)`.
   (Varian `opsiStop {k, cap}` dipakai di simulasi: stop = yang lebih dekat antara k×ATR dan struktur, maks −cap.)
4. **Satuan target** `u = (ATR/harga) × √H × 0,6`.
5. Tiga target: **Konservatif** g = 0,75u, **Moderat** g = 1,5u, **Agresif** g = 2,5u (min 0,5%).
6. Untuk tiap target, **uji historis**: untuk setiap i di `awal`, beli di c[i], target = c[i]·(1+g), stop = c[i]·(1−risk). Jalan hari demi hari k=i+1..i+H: kalau `low ≤ stop` → hasil −risk (dicek dulu = konservatif kalau dua-duanya kena hari yang sama); kalau `high ≥ target` → +g. Tidak kena → c[i+H]/c[i]−1.
   - `peluang` = % kena target, `harapan` = rata-rata hasil (%), `rr` = g/risk.
7. `terbaik` (★) = target dengan `harapan` tertinggi. `stop.peluang` = % kena stop.

Hasil: `{ horizon, target:[K,M,A], stop:{harga,pct,peluang}, peluangNaik, terbaik, rr }`.
Proyeksi H≠20 dihitung saat diminta dari berkas `.hlc.json` dan di-cache (`proyeksiH`).

### 6.3 Faktor Teknikal
Dua jalur:
- **Model data (bobot ridge)** dipakai jika `statusModel(model[hModel(H)])` = `'lulus'` atau `'lebihBaik'` → `skorModel()` (bab 7.3).
- Jika tidak, **rumus manual** `skorTeknikal(b, H, proyeksi)` + alasan pertama "· belum terbukti …".

Rumus manual (`skor.ts`). Bobot kelompok tergantung H:
```
kilat = H ≤ 2 ; swing = H ≤ 10 ; panjang = H > 40
wTren   = kilat 0,2 | swing 0,55 | panjang 1,3 | lainnya 1
wOsc    = kilat 1,7 | swing 1,3  | panjang 0,4 | 1
wSilang = kilat 1,4 | swing 1,3  | panjang 0,5 | 1
segar(hari) = hari ≤ max(2, ceil(1,5H))
```
| Kondisi | Sumbangan |
|---|---|
| tren naik / turun | ±0,30 × wTren |
| di atas / di bawah MA200 | ±0,12 × wTren |
| golden / death cross (panjang, atau segar) | ±0,25 × wTren |
| MACD potong naik/turun (segar) | ±0,12 × wSilang |
| double bottom terkonfirmasi / terbentuk | +0,30 / +0,15 (×0,6 jika kilat) |
| double top terkonfirmasi / terbentuk | −0,30 / −0,15 (×0,6 jika kilat) |
| (swing saja) turun >7% 5 hari | +0,12 × wOsc ("rawan memantul") |
| (swing saja) naik >10% 5 hari | −0,10 × wOsc |
| (swing saja) volume ≥2× | ±0,15 searah harga hari itu |
| proyeksi ada | ((peluangNaik−50)/50) × (kilat 0,35 | swing 0,3 | 0,2) |
| tembus puncak 52 mgg | +0,18 |
| dekat dasar 52 mgg | −0,08 |
| RSI <30 | +0,10 × wOsc |
| RSI >75 | −0,12 × wOsc |
| (bukan kilat) naik/turun >8% sebulan | ±0,08 × wTren |
Total di-clamp ke [−1, 1].

### 6.4 Faktor Fundamental
Jalur: **relatif-industri** (`skorFundamentalRelatif`, `fundRelatif.ts`) hanya jika berkas `fund-relatif.json` menyatakan menang di backtest; selain itu rumus tetap `skorFundamental`:

| Kondisi | Sumbangan |
|---|---|
| ROE ≥20% / ≥10% / <0 | +0,30 / +0,12 / −0,30 |
| PER 0–15 / >45 | +0,20 / −0,15 ; tidak ada PER & ROE<0 → −0,10 |
| PBV <1,5 / >12 (dan ROE<30) | +0,15 / −0,12 |
| DER <1 / >3 (bukan sektor keuangan) | +0,12 / −0,15 |
| NPM ≥20% / <0 | +0,15 / −0,20 |
| revGrowth ≥15% / <0 | +0,20 / −0,15 |
Tidak ada data sama sekali → `null` (faktor tidak ikut).

Relatif-industri: median per industri (min 8 saham, kalau kurang pakai sektor; PER/PBV hanya dari yang positif). ROE ≥1,5×median +0,30, >median +0,12; PER ≤0,7×median +0,20, ≥1,5× −0,15, >80× −0,15; PBV ≤0,7× +0,15, ≥2× tanpa ROE tinggi −0,12, >30× (ROE<30) −0,12; NPM ≥1,5× +0,15, ≤0,5× −0,10; DER >5 −0,15, ≤0,5×median +0,12, ≥2× −0,15; tetap: rugi −0,30, margin negatif −0,20, revGrowth ±.

### 6.5 Faktor Berita & Whales
**Berita langsung** (`ambilBerita`, `skor.ts`): RSS Yahoo (istirahat 20 menit jika 429/403) → Google News. Ambil ≤12 judul 7 hari terakhir. **Sentimen kamus** (tanpa AI): daftar kata positif (`beat, surge, upgrade, record, buyback, approval…`) dan negatif (`miss, plunge, downgrade, lawsuit, probe, recall, layoff, tariff, fraud…`); skor judul = clamp((#pos − #neg)/2, −1, 1). Skor saham = rata-rata berbobot waktu (bobot 1 + umur relatif → berita baru maks bobot 2). Disimpan 6 judul.
`skorBerita` = skor itu; alasan "N berita 7 hari: x positif, y negatif" + 3 judul.

**Berita terkait** (makro, AI) digabung dengan berita langsung lewat `gabungBerita(langsung, terkait, atur)` — porsi bisa diatur di UI (bab 11).

**Whales** (`skorWhales`):
| Kondisi | Sumbangan |
|---|---|
| CMF > 0,08 | +min(0,3, CMF×1,5) ; CMF < −0,08 → max(−0,3, CMF×1,5) |
| OBV > 0,2 / < −0,2 | ±0,10 |
| CMF ≥0,10 & OBV >0 ("akumulasi") | +0,08 |
| volume ≥2× | ±0,12 searah harga |
| orang dalam beli bersih (Form 4, 30 hari) | +min(0,4, 0,15 + log10(1+net/100rb)×0,08) |
| orang dalam jual bersih > $1 jt | −0,10 |
| laporan Sari: dibeli / dijual investor besar/Kongres | +0,25 / −0,20 |

Form 4: dari `submissions` ambil ≤8 filing form "4" 30 hari terakhir, baca XML, `transactionCode P` = beli (shares×price), `S` = jual.

### 6.6 Gabungan, gerbang data lengkap, preset, pantul
**Bobot dasar per horison** (`bobotDasar`):

| H / mode | teknikal | fundamental | berita | whales |
|---|---|---|---|---|
| scalping | 0,65 | 0 | 0,25 | 0,10 |
| ≤2 | 0,55 | 0 | 0,30 | 0,15 |
| ≤5 | 0,50 | 0,05 | 0,25 | 0,20 |
| ≤20 | 0,40 | 0,20 | 0,15 | 0,25 |
| ≤60 | 0,30 | 0,40 | 0,10 | 0,20 |
| >60 | 0,20 | 0,55 | 0,05 | 0,20 |

Jika teknikal horison itu **belum terbukti** (`teknikalTerbukti().terbukti=false`): bobot teknikal dibagi 2, sisanya dibagi proporsional ke faktor lain.

`gabung()`: rata-rata berbobot faktor yang ada. **Peredam netral**: bobot berita & whales efektif = W × (0,35 + 0,65 × min(1, |skor|/0,3)) — faktor yang netral tidak menyeret skor ke tengah. Label gabungan pakai `labelGabung` (ambang Beli kuat terkalibrasi).

**Preset aktif** (guru dipilih di UI `pt`/`pf`, atau "Preset by AI" jika tidak dipilih): untuk faktor teknikal/fundamental, `skor = clamp(0,55 × (persenLolos/50 − 1) + 0,45 × skorLama)`, alasan pertama "preset X: lolos a/b kriteria".

**Gerbang data lengkap** (`kesiapan` + `gerbang`), permintaan pemilik 19 Nov 2026:
- teknikal siap: ada `x`, harga, RSI, dan sesi teknikal ≤5 hari.
- fundamental siap: ≥3 dari 6 rasio (ROE, PER, PBV, DER, NPM, revGrowth) dan fundamental ≤21 hari.
- berita siap: berita diambil ≤4 hari (boleh 0 judul).
- whales siap: CMF & OBV ada.
Jika ada yang kurang dan label ≠ Tahan → skor dipersempit ke ±0,14, label jadi **"Tahan"**, simpan `asli` (label asli), `skorAsli`, `kurang[]`, alasan "⏸ Sinyal X ditahan: data … belum siap". UI menampilkan jumlah sinyal yang ditahan per faktor.

**Dorongan pantul**: jika backtest "uji tanding" membuktikan pantul naik mengalahkan ikut-arus (`pantulTerbukti()`), dan saham di tahap pantul Zona/Mulai berbalik dengan H ≤30 → skor gabungan +0,20 (zona) / +0,35 (balik), tanda `pantul: true`.

### 6.7 Peluang pantul & ambil untung — `diskon.ts`
Dipakai **sama persis** di screener dan backtest.

`cekDiskon(b, skorFund)` → `{tahap, jenis, dariPuncak, alasan}` atau null:
- jenis **koreksi**: harga > MA200, fundamental ≥ Tahan (> −0,15 atau tidak ada), dan (RSI <40 atau turun ≥8% sebulan).
- jenis **diskon**: fundamental kuat (≥0,15) dan (harga < MA50 atau ≥15% di bawah puncak 52 mgg).
- tahap **balik** (Mulai berbalik): MACD baru potong naik ≤5 hari, atau naik ≥1,5% dengan volume ≥1,5× dan RSI <50.
- tahap **zona** (Zona beli): RSI <35, atau harga dalam −5%…+3% dari MA200, atau ≤5% di atas dasar 52 mgg, atau turun ≥12% sebulan.
- selain itu **pantau**.

`cekAmbilUntung(b)`: RSI >72 dan ≥10% di atas MA50. Tahap balik jika MACD baru potong turun ≤3 hari atau turun ≥1,5% dengan volume ≥1,5×; zona jika RSI >78; selain itu pantau. Ini tanda "ambil untung sebagian" untuk yang memegang, **bukan short**.

Notifikasi: tiap 30 menit `cekTahapDiskon()` membandingkan tahap saham watchlist dengan berkas `diskon-tahap.json`; yang naik tahap (pantau→zona→balik) dikabarkan lewat Dito.

### 6.8 Putusan (Layak masuk / Tunggu dulu / Hindari) — `putusan.ts` = `ui/.../Putusan.tsx` (`hitungPutusan`)
Input: label gabungan, label fundamental, RSI, peluang & harapan target ★, jarak stop, hari ke laporan laba, tahap pantul, H, CMF, OBV, jenis pantul.
"Rem" (alasan menunda):
- `laba`: laporan laba dalam 0…max(3, min(14, ceil(H×1,4))) hari.
- `rsi`: RSI ≥75.
- `harapan`: harapan target ★ < 0.
- `fund`: fundamental Lemah/Sangat lemah dan H ≥20 (bukan pantul).
- `distribusi`: CMF < −0,05 dan OBV < 0 (bukan pantul) — dari backtest 4 th.
- `pantulPanjang`: pantul jenis koreksi dengan H ≥10 — backtest: koreksi hanya unggul untuk ±1 minggu.

Keputusan: pantul → "masuk" hanya jika tahap balik dan tidak ada rem selain rsi, selain itu "tunggu". Non-pantul: label turun → **hindari**; label naik → tanpa rem **masuk**, ada rem **tunggu**; Tahan → tunggu. `pendek=true` jika masuk padahal fundamental lemah (ditandai "jangka pendek").
**Harus identik** di server & UI (dipakai di Rencana pagi, urutan daftar, kartu sinyal).

---

## 7. Uji mundur (backtest) — `ujimundur.ts`

### 7.1 Kapan & bagaimana jalan
- Otomatis: dicek **tiap jam**; jalan jika hari **Sabtu/Minggu WIB** dan hasil terakhir ≥6 hari (`UJI_HARI = 7`). Manual: tombol "Jalankan uji mundur" → `POST /api/kantor/ujimundur/jalankan`.
- Jalan di **worker thread** (`kantor-uji-worker.js`, heap 1,5 GB) dan dicatat di Papan kerja atas nama Dito. Status (`jalan, progres, mulai, selesai, galat`) dibaca UI lewat polling `GET /api/kantor/ujimundur`.
- Semesta = semua simbol screener (±540). Data: `hargaPanjang(s, 6,5 th)`, jeda 120 ms per saham. ±20–40 menit.
- Setelah selesai: `setAmbangBeliKuat(ambangDariUji())` dan `buatSaran()` (rekomendasi angka + paragraf AI awam, bab 17).

### 7.2 Sampel
Untuk tiap saham, **tiap 5 hari bursa** (`langkah = 5`) mulai indeks 260 (butuh MA200 & 1 th data):
1. Potong semua data **sampai hari t** (tidak mengintip masa depan): `analisis`, `ekstra(ringan)`, `hitungInd` dengan SPY sampai t.
2. Fitur teknikal (`fitur()` → bitmask 26 ciri), aturan Preset by AI (`maskTeknikal`), fundamental pada tanggal t (`fundHistori`: hanya laporan yang **sudah terbit** — tahunan Y dianggap terbit 31 Maret Y+1, neraca kuartal 60 hari setelah akhir kuartal) → `maskFundamental`, skor fundamental dasar.
3. **Beta** saham vs SPY dari ±252 hari sebelum t (min 120 titik, di-clamp 0,2–3).
4. Untuk tiap H ∈ {1, 5, 20, 60}:
   ```
   ex = (c[t+H]/c[t] − 1) − beta × (SPY[t+H]/SPY[t] − 1)      // selisih vs pasar, disesuaikan risiko
   ```
   Lalu dicatat ke akumulator: semua, per label skor teknikal manual, per **komponen alasan** (teks alasan dinormalkan: angka diganti `#`), per preset guru (lolos ≥75% / ≥50% / kurang), per kuintil skor, peluang pantul (jenis×tahap), ambil untung, sisi jual (tekJualKuat ≤−0,45, tekJual ≤−0,15, fundJual, gabLemah), dan **keranjang bulanan** (H=20, satu sampel per jendela 20 hari SPY).
5. `ringkas(akum)` = `{ n, rataEx %, menang % (ex>0), galatStd % = sd/√n }`.

### 7.3 Bobot teknikal dari data (ridge) — `latihUji()` + `bobot.ts`
- **BATAS = '2025-01-01'**: sebelum = data LATIH, sesudah = data UJI.
- Target y = `ex` yang di-**demean per tanggal** (model belajar memilih saham yang lebih baik dari saham lain di hari yang sama, bukan menebak pasar).
- Fitur = 26 ciri ya/tidak (`FITUR`: trenNaik, trenTurun, atasMa200, golden ≤20h, death ≤20h, macdNaik ≤5h, macdTurun ≤5h, dbKonf, dbBentuk, dtKonf, dtBentuk, breakout52, dekatPuncak (≤5%), dekatDasar, rsiRendah <30, rsiTinggi >70, naik1b >8%, turun1b <−8%, turun1m (5h <−7%), naik1m (5h >10%), volNaik, volTurun, jauhMa50 (>15% di atas), rsKuat (rs6>10), rsLemah (rs6<−10), volatil (ATR>3%)).
- Ridge lewat persamaan normal + Gauss-Jordan; intersep tidak dihukum. **Lambda** dipilih dari {100, 500, 2000, 10000, 50000} dengan validasi di tahun terakhir data latih (metrik: IC = korelasi peringkat rata-rata per tanggal).
- `cut` = 101 persentil skor mentah data latih. `keSkor(raw, cut)` memetakan persentil ke −1…+1 sehingga **10% teratas = Beli kuat, 20% berikutnya = Beli, 40% tengah = Tahan, 20% = Jual, 10% terbawah = Jual kuat**.
- **Lulus** jika di data UJI: (1) t-stat selisih "Beli kuat − Jual kuat" per tanggal > 2 (galat diperbesar √(H/langkah) karena periode tumpang tindih), (2) rata-rata Beli kuat > rata-rata semua, (3) IC > 0.
- `statusModel`: `'lulus'`; `'lebihBaik'` jika belum lulus tapi t ≥1, IC >0, dan selisih baru > selisih rumus lama + galat; selain itu null (pakai rumus manual).
- Disimpan ke `bobot-teknikal.json` per H. Alasan skor model: ciri yang menyala diurut |bobot|, teks "secara historis +x% vs pasar dalam H hari bursa".

### 7.4 Preset by AI — `presetAi.ts` (pencarian statistik, BUKAN chatbot)
- Aturan teknikal `ATURAN_T` (24 aturan, tiap aturan punya kelompok `grp`: tren, tren2, momentum, jenuhJual, jenuhJual2, jenuhJual3, koreksi, tembus, tembus2, volume, volume2, candle, pasar) dan fundamental `ATURAN_F` (12: per15, per25, pbv15, pbv3, roe15, roe25, der1, npm10, npm20, tumbuh10, tumbuh20, labaPositif). Lihat kode untuk ambang tiap aturan.
- Semua kombinasi 1–3 aturan dari **kelompok berbeda** diuji. Statistik per kombinasi dihitung "jujur": rata-rata per tanggal dulu, galat antar tanggal × √(H/langkah).
- Lolos ke kandidat jika di data LATIH n ≥ MIN_N (H1:600, H5:400, H20:300, H60:200), ≥30 tanggal, dan t-unggul vs dasar > 2. 15 teratas (urut keyakinan latih) lalu diuji di data UJI: lulus jika n_uji ≥ MIN_N/3, rataEx > 0, dan unggul vs dasar > 2× galat. **Terbaik = kandidat pertama yang lulus menurut urutan latih** (memilih berdasarkan data uji = menyontek).
- **Juara vs penantang** (`preset-ai.json`, per jenis × H; teknikal H 1/5/20/60, fundamental H 20/60):
  - Juara awal = "dasar" (bobot data / rumus fundamental).
  - Juara kombinasi yang tidak lagi lulus → turun ke dasar.
  - Penantang harus unggul > unggulJuara + max(galat, 0,05) **3 uji mundur berturut-turut** (`MENANG_BERTURUT = 3`) dan tidak buruk di sinyal nyata (`ujiArsip`: masuk penutupan arsip hari i, keluar arsip hari i+H, minus SPY; jika ≥30 kejadian dan rata-rata <0 → ditahan).
  - Riwayat peristiwa (maks 30) ditampilkan di UI.
- Saat menghitung skor, jika tidak ada preset guru yang dipilih, juara kombinasi aktif dipakai sebagai preset "AI" (bab 6.6).

### 7.5 Hasil lain dari uji mundur (`ujimundur.json`)
| Kunci | Isi |
|---|---|
| `H[h].semua / label / kuintil / komponen / preset` | tabel per horison |
| `bobot` | ringkasan model (6 ciri teratas & terbawah, lulus/tidak, alasan) |
| `presetAi` | hasil pencarian kombinasi per H |
| `fundBanding` | skor fundamental lama vs relatif-industri: menang hanya jika sampel ≥2000, selisih kuintil (20% atas − 20% bawah per bulan) lebih besar di H20 **dan** H60, dan rata-rata "Beli" tidak lebih buruk >0,05. Hasil ke `fund-relatif.json` → mengaktifkan skor relatif. |
| `sisiJual` | per kelompok lemah: rataEx, kalahPasar %, hasilShort (= −rataEx − biaya 0,10% − pinjam 1%/th × H/252), terbukti (n≥300 & rataEx < −2 galat). Keranjang bulanan: long 10 teratas, short 10 terbawah (biaya 0,25%/bln), longSaja, shortSaja, SPY → rapor {total, perBulan, winrate, pf, ddMaks, terbukti (≥24 bln & rata > 2 SE)} |
| `diskon` | hasil per jenis pantul × tahap, fundKuat, untung_zona/balik |
| `tanding` | **Uji tanding 4 kuadran** (keranjang bulanan maks 10 saham, bobot sama): arusNaik (tek ≥0,15 teratas), arusTurun (short tek ≤−0,15), pantulNaik (tahap pantul ≥zona, urut tahap lalu "kedalaman" = −chg1m + (50−RSI)), pantulTurun (short ambil-untung ≥zona), spy. Biaya beli 0,1%/bln, short 0,18%/bln. Rapor + `vsSpyPerBulan` + `unggulTerbukti`. `pantulTerbukti()` = pantulNaik unggul terbukti dan vsSpy > arusNaik. |
| `ambang` | **Kalibrasi Beli kuat**: dari keranjang bulanan, skor gabungan (tek+fund)/2 vs hasil 20 hari − SPY. Ambang terendah di {0,20…0,45} yang kelompoknya n≥300, rata >0, dan > rata semua + 2 SE. Tidak ada → 0,45. |
| `fundInfo`, `catatan` | catatan jujur (bias survivorship S&P 500 hari ini, tanpa biaya, beta, data menit tidak ada) |

### 7.6 Rekomendasi otomatis (`saranDariUji`) & bukti per alasan
- Per H: status teknikal (lulus/lebihBaik/tidak/belum), daftar preset guru **terbukti** (lolos75 n≥300 dan rataEx > max(0, rata semua) + 2 galat), keputusan `pakai` / `tipis` (H=1 & unggul <0,15%) / `sama`, teks saran.
- `buktiAlasan()`: setiap alasan skor teknikal di halaman detail diberi lencana "terbukti naik/turun" (beda vs rata semua > 2 galat, n≥300) dan "cocok" jika arahnya sama dengan tanda +/−.
- `rekomendasiUji()`: preset teknikal terbaik per H (untuk tombol "Pakai rekomendasi").

---

## 8. Meja trading & posisi — `trading.ts` (`TradingDesk`, `data/trading.json`)

### 8.1 State
```ts
TradingState { capital=1000, riskPct=1, maxPositionPct=25, atrMult=2, rewardRisk=2,
  watchlist=[AAPL,MSFT,GOOGL,AMZN,NVDA,META,KO,JPM,V,COST], plans[], positions[], history[], dana[], lastPlansDate, lastTrailDate }
Position { symbol, shares (boleh pecahan), entry, stop, target, openedAt, planId?, notified{stop,target,durasi},
  stopAwal?, trail{at,n,puncak,atr,mult}, closedAt?, exit?, pnl?, profil?, ai{label,skor,mode,H,pt,pf}, catatan? }
Dana { id, tgl, jenis:'awal'|'setor'|'tarik', jumlah, catatan }
```
Setiap simpan juga menyalin posisi ke `~/trader-desk/trader/portfolio.json` (dibaca skill AI).

### 8.2 Rencana strategi klasik (`buildPlan`)
Hanya saat tren naik: harga > SMA50 dan SMA20 > SMA50 (kecuali dipaksa).
```
risikoPerLembar = atrMult × ATR14
entry  = harga ; stop = entry − risikoPerLembar ; target = entry + rewardRisk × risikoPerLembar
lembar = (modal × riskPct%) / risikoPerLembar, dibatasi modal × maxPositionPct% / entry, dibulatkan ke 0,01
```
`strategi()` memilih maks 3 dari watchlist, urut kekuatan tren (% di atas SMA50). Pengiriman otomatis harian ada di kode (`start(strategyHourWib)`: hari kerja ≥ jam itu, hanya dikabarkan bila ada rencana), **tetapi saat ini mati** karena `index.ts` memanggil `tradingDesk.start()` tanpa jam (−1); strategi dibuat lewat perintah/AI. Perintah teks/CLI: `strategi | rencana <SAHAM..> | eksekusi #n <harga> [lembar] | pasang <S> <harga> --target --stop [--lembar] | jual <S> <harga> | posisi | modal <usd> <risk%> | watchlist tambah/hapus/lihat | cek | trail`.

### 8.3 Pemantauan posisi (`check()`, tiap 5 menit saat bursa buka)
Untuk tiap posisi (harga terkini Yahoo 1d/1m, cadangan harian):
- harga ≥ target & belum dikabari → "🟢 TARGET tercapai".
- harga ≤ stop → jika stop ≥ entry "🟡 TRAILING STOP kena (untung terkunci)", selain itu "🔴 STOP LOSS kena".
- **Impas 70%**: harga ≥ entry + 0,7 × (target − entry) dan stop < entry → stop langsung dinaikkan ke entry, dikabari.
- **Lewat durasi**: hari bursa sejak beli > H (gaya sinyal saat beli) → "🟠 LEWAT DURASI".
Penyimpanan hati-hati: baca ulang berkas lalu gabungkan hanya tanda `notified`/stop supaya tidak menimpa perubahan lain.

### 8.4 Trailing stop ATR gaya Chandelier (`hitungTrailing`, sekali sehari Selasa–Sabtu ≥05.00 WIB)
```
mult = H≤5 → 2 ; H≤20 → 2,5 ; lainnya → 3        (H dari sinyal saat beli, default 20)
puncak = high tertinggi sejak beli ; a = ATR14
mulai mengikuti hanya jika puncak ≥ entry + min(a, 0,7×jarakTarget)
calon = puncak − mult×a
jika puncak ≥ entry + min(1,5a, 0,7×jarakTarget) → calon = max(calon, entry)   (impas)
calon = min(calon, harga − 0,5a) ; jika impas & harga > entry → calon = max(calon, entry)
naikkan hanya jika calon > stop + max(0,25a, 0,5% entry)     // stop hanya NAIK
```
Pesan: "📈 Naikkan stop X: $lama → $baru … Ubah juga order stop di broker Bapak. Bukan saran keuangan."

### 8.5 Portofolio pencatatan — `portofolio.ts`
- `buka()` (tombol "Catat beli"): validasi kode, entry >0, lembar dari `shares` atau `modal/entry`, target > entry, 0 < stop < entry, belum dipegang. Simpan `profil` (konservatif/moderat/agresif/kustom) dan `ai` (label/skor/mode/H/preset saat beli) untuk statistik "hasil pakai AI".
- `ubah()`, `tutup(harga, lembar?)` (bisa sebagian), `hapus()`, `aturDana()` (awal/setor/tarik).
- `laporan(res)`:
  - kas = totalDana + terealisasi − modalTerpakai ; nilaiTotal = kas + nilaiSaham.
  - **Kurva** per hari bursa (harian/mingguan/bulanan) + pembanding "dana yang sama dibelikan S&P 500 pada tanggal setor" (unit SPY).
  - Statistik: winrate, rata menang/kalah %, profit factor, terbaik/terburuk, rata hari pegang, drawdown terdalam.
  - **perLabel**: hasil dikelompokkan menurut label sinyal saat beli.
  - Harga harian per saham di-cache di `data/portofolio-harga/`.

### 8.6 Sinyal exit posisi — `sinyalExit.ts`
Tingkat `aman | waspada | keluar` dari tanda: alasan beli hilang (dulu Kuat, sekarang Lemah → keluar), skor melemah (waspada), laporan laba ≤3 hari, ambil untung sebagian (tanda kantor atau RSI ≥78 saat untung), dekat stop (<2%), lewat masa pegang, dan info aturan otomatis (impas/trailing aktif, % jalan ke target). Endpoint `GET /api/kantor/posisi-exit`.

---

## 9. Arsip, history, uji kertas, simulasi

### 9.1 Arsip sinyal harian — `arsipSinyal.ts` (`data/arsip-sinyal/YYYY-MM-DD.json`, tidak pernah dihapus)
Tiap 30 menit: kalau sesi bursa baru belum diarsip → `screener.potretSinyal([1,5,20,60])`:
```
{ tgl, at, spy, baris: [ { s, c (harga), L: { "1":[skor,label,tgtModerat,stop,tgtKonservatif,tgtAgresif], "5":…, "20":…, "60":… },
                          g: {presetId: %lolos}, a: maskTeknikalAI, fa: maskFundamentalAI } ] }
```
Komponen mentah (`k`: skor tiap faktor, RSI, volX, CMF, OBV, ATR%, chg, jarak MA, rasio fundamental, mcap, sektor, tahap diskon, proyeksi p5/p20) disimpan terpisah, di-gzip, di `data/rekam-faktor/YYYY-MM-DD.json.gz` (±50 MB/th) untuk evaluasi "by data" nanti.

### 9.2 History sinyal — `historySinyal.ts` (tab History)
- Strategi lahir saat label (saham, H) menjadi Beli/Beli kuat dan tidak ada strategi (saham, H, profil) yang masih berjalan.
- 3 profil target: M = target Moderat tercatat; K/A = tercatat di arsip baru, untuk arsip lama dihitung ulang = kuantil 30% / 72% dari kenaikan tertinggi H hari historis (`targetDariSejarah`).
- Masuk = penutupan hari sinyal. Dicek hari demi hari dengan **high/low** harian (diambil tiap jam oleh `periksaHistory`, cache 6 jam, `history-ohlc.json`): low ≤ stop → **Kena stop** (diutamakan kalau sama hari), high ≥ target → **Kena target**, lewat H hari → **Lewat durasi** (dikunci di penutupan hari ke-H), selain itu **Berjalan** (floating harga sekarang).
- Ringkasan (modal $1.000 per strategi): total, selesai, target/stop/durasi/berjalan, winrate, %target, rata %, gain/loss/bersih, profit factor, floating.
- Filter UI: H, profil K/M/A, rentang tanggal, status, urut terbaru/cuan/rugi, cari kode, halaman.

### 9.3 Rekor sinyal (`GET /api/kantor/rekor-sinyal`)
Hasil nyata strategi Beli (profil Moderat) dibanding S&P 500 di periode yang sama → pita "rekor" di beranda Trading.

### 9.4 Uji kertas (forward test) — `ujiKertas.ts`
Tiap sesi baru: catat saham skor gabungan ≥ Beli kuat dan ≤ Jual kuat + harga + SPY. Dinilai 28 dan 84 hari kalender kemudian sebagai selisih vs SPY. "Satu-satunya bukti yang tidak bisa dicurangi data lampau."

### 9.5 Simulasi dari arsip — `ArsipSinyal.simulasi(opsi)` (`POST /api/kantor/simulasi-arsip`)
Opsi: modal, H, daftar label yang dibeli, guru (≥75% lolos), beliPerHari, maksPosisi, porsi (% nilai portofolio per posisi), biaya per sisi, keluar {target, stop, jual}, dari tanggal. Tiap hari: cek posisi (kena target/stop dengan harga **penutupan**, label jadi Jual, atau masa pegang habis) lalu beli kandidat skor tertinggi. Untung diputar (bola salju). Keluaran: kurva vs SPY, %, maxDD, trade, winrate, rata/trade, aksi, posisi terbuka.

### 9.6 Simulasi sinyal backdate — `simSinyal.ts` (`POST /api/kantor/simulasi-sinyal`, berjalan di latar + polling GET)
Sama ide dengan uji mundur tapi bentuk portofolio: skor teknikal manual dihitung **ulang tiap hari** dari data sampai hari itu, beli jika label ∈ pilihan (+ lolos ≥75% preset guru bila dipilih), tutup setelah H hari atau saat label jadi Jual (opsional). Periode `bulan` (+1,4 th pemanasan). Bandingkan dengan beli-tahan SPY. Hasil: kurva (maks ±180 titik), transaksi, terbaik/terburuk, catatan jujur (hanya teknikal; berita/fundamental historis tidak tersedia).

### 9.7 Simulasi Monte Carlo — `simulasi.ts` (`GET /api/kantor/simulasi/:s`)
- `langkahDari(h,l,c)`: pergerakan relatif per batang (h/c₋₁, l/c₋₁, c/c₋₁).
- 10.000 jalur × N langkah dengan **bootstrap** acak (PRNG xorshift, seed dari harga & N → hasil stabil).
- Profil dari sebaran maks naik/turun: Konservatif masuk = harga × (1 − q30(maksTurun)×0,5), target q40 naik, stop q45 turun; Moderat masuk sekarang, target q55, stop q60; Agresif target q75, stop q75.
- Per profil: pMasuk, pTarget, pStop, pTidak, R:R, harapan %, median hari ke target; target & stop di langkah sama → stop; di langkah baru masuk, target belum dihitung. 70 contoh jalur untuk digambar.
- `ringkasJalur` juga dipakai untuk menilai jalur prediksi **Kronos**.

---

## 10. Analitik per saham & pasar

| Fitur | File | Isi & rumus |
|---|---|---|
| **Risk X-Ray** | `riskXray.ts`, `GET /api/kantor/risk-xray` | ±126 hari bursa: bobot per saham & sektor (+kas), beta tiap saham = kov(r, rSPY)/var(rSPY), volatilitas tahunan = sd×√252, korelasi antar pasangan, beta portofolio = Σ bobot×beta, skenario S&P −5/−10/−20% → dampak $ & % + 3 terberat. `risk-cek/:s` = cek dampak menambah satu saham. |
| **Short Pressure** | `shortPressure.ts`, `GET /api/kantor/short/:s`, `/short-squeeze` | short interest FINRA via Nasdaq; persen = short ÷ saham beredar (mcap/harga); tingkat ≥20 sangat tinggi, ≥10 tinggi, ≥5 sedang; potensi squeeze = (≥10% di-short **dan** days-to-cover ≥5) **dan** pemicu (berita ≥0,3 atau naik ≥8% sebulan). |
| **Head to Head** | `headToHead.ts`, `GET /api/kantor/head-to-head/:s` | 5–7 pesaing industri (≥3) atau sektor, terdekat ukuran |log(mcap/mcap0)|; kolom Ukuran, Harga 1 th, PER (kecil lebih baik), PBV, pertumbuhan penjualan, margin, ROE, DER; peringkat per kolom. |
| **Earnings Pulse** | `earningsPulse.ts`, `GET /api/kantor/earnings-pulse/:s` | tanggal rilis dari 8-K item 2.02 SEC (cadangan Nasdaq); reaksi = tutup H+1 vs tutup H−1; lanjut 5 hari; EPS vs perkiraan (earnings-surprise Nasdaq); ringkas: rata gerak absolut, rata arah, naik berapa kali, terbesar, beat rate. 8 kuartal. |
| **Fed Odds** | `fedOdds.ts`, `GET /api/kantor/fed-odds` | EFFR dari NY Fed; kontrak ZQ tiap bulan rapat FOMC; jika bulan depan tidak ada rapat: suku pasca = 100 − harga bulan depan, selain itu (rata·N − pra·d)/(N−d); sebaran langkah 0,25% (interpolasi dua langkah terdekat; "Tahan" selalu ditampilkan). 3 rapat ke depan. |
| **Acara** | `acara.ts`, `GET /api/kantor/acara` | jadwal FOMC, CPI, NFP (hard-coded, dicek 23 Nov 2026) dalam WIB + laporan laba saham watchlist/posisi dari kalender Nasdaq. |
| **Saham ekstra** | `sahamEkstra.ts` | `saham-ekstra/:s` (EPS, PEG, EBITDA, dividen, beta, rata volume, analis), `sentimen/:s` (7/14/30 hari Google News), `musiman/:s` (return per bulan 5–10 th dari Yahoo bulanan), `aksi-korporasi/:s` (dividen, split, laba akan datang, peristiwa SEC), `tren-fund/:s` (tren fundamental tahunan), `arus-kas/:s` (OCF, capex, FCF, TTM & tahunan). |
| **Supply Web** | `supplyWeb.ts`, `GET /api/kantor/supply/:s` | peta pemasok/pelanggan dari pengetahuan AI (ditandai "perkiraan AI"), antrean latar per 3 saham. |
| **Investigasi** | `investigasi.ts` | saham watchlist/posisi yang bergerak tajam → kumpulkan bukti (harga, berita, filing SEC) → AI menyusun Sumber → Mekanisme → Dampak + bukti penyangkal + "cek lagi setelah N sesi". Setiap angka/klaim wajib menunjuk ke id bukti (divalidasi kode). Jalan saat bursa tutup. |
| **Peta panas** | UI `PetaPanas.tsx` dari `/screener` | kotak per saham, ukuran = mcap, warna = chg1d; dikelompokkan sektor. |

---

## 11. Berita terkait (makro) — `beritaTerkait.ts`

1. Ambil judul berita **dunia** 3 hari dari Google News RSS: daftar `TOPIK` (pencarian per topik dengan `when:3d`, mis. "Ekonomi & bank sentral" = Federal Reserve OR inflation OR interest rates OR jobs report; topik lain lihat konstanta `TOPIK` di kode) + headline BUSINESS/WORLD, maks ±14 judul per topik, diberi id `B1…Bn`.
2. AI (LLM gratis, beberapa "otak" dicoba bergantian) menerima prompt `susunPrompt()`:
   - kelompokkan judul yang membahas info sama jadi satu **TEMA** (maks 8–12);
   - `dampak` hanya boleh memakai nama PERSIS dari daftar SEKTOR / INDUSTRI / SAHAM watchlist;
   - `arah` ∈ {2, 1, −1, −2}; `alasan` 1 kalimat rantai sebab-akibat; `bukti` = id judul.
   - Jawab JSON `{"tema":[{"judul","ringkas","bukti":[],"dampak":[{"jenis":"sektor|industri|saham","nama","arah","alasan"}]}]}`.
3. `ambilJson()` memperbaiki JSON rusak (```json, `<think>`, koma berlebih, terpotong); `validasi()` membuang nama/id yang tidak ada.
4. Tema digabung ke **riwayat** (judul mirip ≥0,6 dalam 4 hari = tema sama) → dipakai untuk peta 7/30 hari & daftar berhalaman.
5. **Skor per saham** (`skor(b)`, hanya jika data ≤4 hari): Σ arah × (saham 0,30 | industri 0,25 | sektor 0,18), clamp.
6. **Gabung dengan berita langsung** (`gabungBerita`, porsi p bawaan 0,35, bisa 0–0,7, bisa dimatikan):
   ```
   ada berita langsung: skor = (1−p)·langsung + p·terkait
   tidak ada        : skor = terkait × min(1, 1,5p)        // diredam, hanya dugaan
   ```
   Alasan menyebut "penilaian AI atas berita dunia, belum terbukti".
7. Otomatis tiap jam jika aktif & data > 30 jam; manual `POST /berita-terkait/perbarui`.

---

## 12. Laporan & kabar otomatis

| Fitur | Kapan | Isi |
|---|---|---|
| **Rencana pagi** (`rencanaPagi()`) | Selasa–Sabtu 06:35–11:00 WIB, sekali per tanggal; juga `GET /rencana-pagi` | posisi perlu perhatian (dari sinyal exit), alert harga ≤3% lagi kena, **3 kandidat "Layak masuk"** (putusan = masuk, bukan dipegang, urut skor), sektor terbaik/terburuk, kalimat Fed |
| **Laporan sinyal pagi** (`laporanPagi.ts`) | jadwal yang diatur pemilik (bawaan nyala, 07:00 WIB, hari `HARI_BAWAAN` = Sel–Sab) | tanpa AI: pasar semalam, Beli kuat (4 faktor lengkap), pantul, watchlist/portofolio, acara pekan ini, Kronos terbaik |
| **Pantauan watchlist per folder** (`pantauWatch.ts`) | jadwal per folder (bawaan: Senin–Jumat 19:30 WIB; nyala hanya untuk Watchlist Utama) | dahulukan yang **berubah** sejak laporan lalu (sinyal, tahap diskon, berita baru, whales/orang dalam, fundamental, laporan laba ≤7 hari), lalu 1 baris per saham; tanpa perubahan → 1 baris saja. Pembuka 2–3 kalimat dari AI (hanya fakta dari data). |
| **Daily Recap** (`rekap.ts`) | setiap sesi baru, ≥06:30 WIB (tiap 10 menit dicek; alasan tertunda ditampilkan) + edisi **Kilat** (±40 menit setelah FOMC/CPI/NFP, atau berita besar ≥3 media; maks 3/hari) | artikel santai: berita dunia, kabar orang penting, agenda, **Top 5** lintas gaya (lihat bawah). Angka dihitung kode; AI hanya menulis narasi dari blok DATA, dilarang mengarang. Disimpan per tanggal/id; UI menampilkan rapor Top 5 (harga sekarang vs saat terbit). |
| **Peluang pantul** | tiap 30 menit | saham watchlist yang naik tahap diskon |
| **Sinyal exit** | tiap 30 menit saat bursa buka | tanda exit baru (keluar/waspada) per posisi, sekali per kode |
| **Alert harga/sinyal/berita** | tiap 5 menit | bab 14 |
| **Posisi: target/stop/impas/durasi** | tiap 5 menit saat bursa buka | bab 8.3 |
| **Trailing stop** | Sel–Sab ≥05:00 WIB | bab 8.4 |

**Top 5 Daily Recap** (`pilihTop`): untuk H ∈ {1,5,20,60}: ambil saham dengan skor gabungan ≥0,15 dan tidak ditahan, tanpa laporan laba ≤5 hari, mcap ≥ $2 miliar, volX ≥0,3. Target realistis = harapan tertinggi di antara target berpeluang ≥25%; buang jika harapan ≤0. `dasar = skor + peluang×0,3 + (teknikal terbukti ? +0,15 : −0,15)` + bonus pantul (balik +0,15, zona +0,08), whales ≥0,15 (+0,1), berita ≥0,15 (+0,05). Tiap saham diambil rencana terbaiknya, lalu dibuat beragam (sektor).

**Saluran kabar** (`pusatKabar.ts`): semua kabar masuk ke **chat aplikasi** di thread AI pengirim (Dito = `trading`) → notifikasi push HP. Telegram hanya salinan kalau dinyalakan (`saluran-kabar.json`). Proses terpisah menulis ke `kabar-antre.jsonl`, diteruskan tiap 5 detik.

---

## 13. Chat konsultasi trading & AI lain

- `GET /api/kantor/trading-chat/anggota` → daftar AI tim trading. `GET/POST /api/kantor/trading-chat/:ai` (query `h, m, pt, pf, s`) → thread `trading-{ai}`.
- Server menyusun **blok DATA** teks (`konteksTrading.ts`): sesuai gaya/preset aktif, saham yang disebut (kode `$NVDA`, nama, atau kata kelompok Indonesia → sektor/industri via tabel `KELOMPOK`), skor 4 faktor + alasan, fundamental, berita, whales, proyeksi, Kronos, uji mundur, posisi & watchlist.
- Aturan prompt `ATURAN_TRADING` (index.ts): gaya analis yang ngobrol; buka dengan jawaban langsung 1–2 kalimat; jelaskan 3–5 hal terpenting; timbang yang bertentangan; tutup "Saran saya:" bersyarat (kapan masuk, porsi, batas rugi/target dari DATA, apa yang membatalkan). **Fakta & angka HANYA dari DATA**; tidak ada data → bilang terus terang; teknikal belum terbukti → sebut sekali. Maks ±250 kata.
- **Weekly Insight** per saham (`POST /api/kantor/insight/:s`, berjalan di latar, UI polling GET): server mengumpulkan JSON fakta besar (harga & perubahan vs S&P/sektor, teknikal, pembanding median industri, arus kas TTM & tahunan, whales + short interest, fundamental, skor 4 faktor, pantul, orang dalam, berita, sentimen, analis, katalis) → AI menulis analisis mingguan (`buatInsight`).
- **Profil perusahaan** (`GET /profil/:s`): profil Nasdaq + ringkasan 2–3 kalimat Indonesia (AI), cache 30 hari.
- **Alokasi simulasi oleh "Bima"** (AI pengawas anggaran): diminta JSON `{beliPerHari, porsiPersen, maksPosisi, alasan}`, dibatasi pagar (1–10/hari, 2–35%, porsi×maks ≤100%).
- **Ringkasan uji mundur** (`buatSaran`): 4–6 kalimat awam, "HANYA pakai angka yang ada di data… Akhiri dengan: Bukan saran keuangan."

---

## 14. Alert per saham — `alert.ts` (`data/alert.json`, maks 100 aktif)

| Jenis | Pemicu |
|---|---|
| `harga_atas` | harga ≥ nilai (dicek saat bursa buka; harga Yahoo 1d/5m) |
| `harga_bawah` | harga ≤ nilai |
| `gerak` | |% hari ini vs penutupan lalu| ≥ nilai (0,1–50) |
| `sinyal` | label gabungan BERUBAH menjadi arah yang dipilih (beli = Beli/Beli kuat, jual = Jual/Jual kuat) |
| `berita` | ada judul baru (belum pernah dilihat) dengan |sentimen| ≥0,5 |
Opsi `ulang` (maks 1× sehari) atau sekali bunyi lalu nonaktif; `catatan` ikut di pesan. Riwayat 100 terakhir. Tombol "Cek sekarang" = `POST /alert/cek` (paksa walau bursa tutup).

---

## 15. Kronos (model AI prediksi candlestick, lokal) — `kronos.ts`, `kronosAntre.ts`, `kronos/runner.py`

- Pasang sekali lewat tombol (`POST /kronos/pasang` → `kronos/pasang.sh`): venv Python ≥3.10, PyTorch CPU, numpy/pandas/einops/huggingface_hub, clone `github.com/shiyu-coder/Kronos`, unduh bobot `NeoQuasar/Kronos-small` + `NeoQuasar/Kronos-Tokenizer-base`.
- `runner.py` proses hidup lama (stdin/stdout JSON per baris). Permintaan `{id, bars:[{t,o,h,l,c,v}], y_t:[iso…], n, T=1, top_p=0,9}` → `predict_batch` n salinan (n jalur sampel terpisah), konteks maks 512. Dimatikan setelah 10 menit menganggur. Satu permintaan sekali jalan.
- `prediksiKronos()`: n jalur = clamp(round(24×40/max(40,P)), 8, `KRONOS_JALUR`=24); jalur → `ringkasJalur()` (profil K/M/A sama seperti Monte Carlo) + pita p10/p50/p90 tiap langkah + pNaik + median akhir.
- H=1 (scalping/day): batang menit CNBC 5D, P = min(batang per sesi, 48). H>1: batang harian, P = min(H, 120), tanggal ke depan = hari bursa berikutnya.
- **Cadangan** jika Kronos belum terpasang/gagal: Monte Carlo bootstrap (`simulasi()`), `mesin: 'acak'`.
- Cache: Kronos 6 jam (H>1), lainnya 20 menit; permintaan sama yang sedang berjalan ditunggu (tidak dihitung dua kali).
- **Antrean** (`kronos-antre.json`): satu saham sekali jalan, tahan restart; `POST /kronos/antre` (massal watchlist/daftar), `/kronos/antre/batal`, `GET /kronos/hasil` (ringkasan per saham per gaya: profil terbaik, R:R, harapan, pNaik), `/kronos/status`. **Jadwal otomatis** (`POST /kronos/malam`): nyala/mati + jam "HH:MM" + hari (bawaan 06:00, Sel–Sab, mati), jalan sekali dalam 30 menit setelah jamnya untuk Watchlist Utama.
- **Gaya posisi aktif** disimpan di server (`GET/POST /trading/gaya`) supaya HP & laptop sama; dipakai Kronos massal, laporan pagi, pantauan watchlist.

---

## 16. Daftar endpoint HTTP (semua `requireToken`, JSON `{ok:true,…}` atau `{ok:false,error}`)

Parameter gaya yang berulang: `?h=` (H 1–120, bawaan 20), `&m=` (mode, `scalping` atau kosong), `&pt=` (id preset teknikal), `&pf=` (id preset fundamental).

### Data pasar & sinyal
| Metode & path | Fungsi |
|---|---|
| `GET /api/kantor/screener?h&m&pt&pf` | Semua baris + skor ringkas per faktor + preset + diskon + ambilUntung, `pasar` (naik/turun/tetap, mcap, sektor tertimbang mcap, tape indeks), `ditahan`, `bobot`, `teknikalBukti`, status pembaruan (`sibuk, progres, teknikalAt, fundamentalAt, beritaAt, galat, sumber, status`), `diskonUji` |
| `POST /api/kantor/screener/perbarui` body `{jenis?: 'fundamental'|'berita'}` | Tombol ↻: perbarui teknikal (paksa) / fundamental / berita di latar |
| `POST /api/kantor/screener/tambah` `{simbol, watchlist?}` | Tambah & analisis satu saham, masuk Watchlist Utama |
| `GET /api/kantor/screener/:s` | Data grafik mini (spark) |
| `GET /api/kantor/saham-detail/:s?h&m&pt&pf` | Detail lengkap: baris, skor semua faktor + alasan, `buktiTeknikal` per alasan, preset (kepatuhan semua guru), berita, orang dalam, diskon, ambilUntung, bobot |
| `GET /api/kantor/saham/:s` | Saham di luar daftar: hitung teknikal saat diminta |
| `GET /api/kantor/candle/:s?r=` | Candle grafik. `r` ∈ 1D (5m, pre/post), 1W (15m), 1M (60m), 3M, YTD, 1Y (harian, dari 2y), 5Y (mingguan 10y) + nama lama 1H/5H/1B/3B/6B/1T/5T. Isi: candles {t,o,h,l,c,v,sesi}, prevClose, ext (harga pre/after-hours), ma20/50/200, tampil. Intraday waktu dalam WIB. Cache 1–3 menit. |
| `GET /api/kantor/saham-ekstra/:s`, `/sentimen/:s`, `/musiman/:s`, `/aksi-korporasi/:s`, `/tren-fund/:s`, `/arus-kas/:s`, `/profil/:s` | Tab halaman saham (bab 10) |
| `GET/POST /api/kantor/insight/:s` | Weekly Insight AI (POST mulai, GET polling `{insight, jalan, galat}`) |
| `GET /api/kantor/head-to-head/:s`, `/earnings-pulse/:s`, `/short/:s`, `/short-squeeze`, `/supply/:s`, `/supply-web`, `/risk-cek/:s` | Analitik (bab 10) |
| `GET /api/kantor/fed-odds`, `/acara` | Makro |
| `GET /api/kantor/peta-berita?hari=0|1|3|7|30` | Peta "tata surya" berita langsung ↔ saham + `related` |
| `GET /api/kantor/peta-related?hari=` | Peta berita terkait (tema → dampak → saham) |
| `GET /api/kantor/berita-terkait`, `/berita-terkait/daftar?hal&n&dari&sampai&topik&industri&q` | Data & daftar tema |
| `POST /api/kantor/berita-terkait/atur` `{aktif, porsi}` · `/berita-terkait/perbarui` | Pengaturan & perbarui |
| `GET /api/kantor/status-data` | Status tiap sumber luar + umur data |

### Backtest, preset, simulasi, history
| Metode & path | Fungsi |
|---|---|
| `GET /api/kantor/preset` | Info preset guru, `REKOMENDASI` per gaya, `rekomendasiUji`, `statusUji` (terbukti per H) |
| `GET /api/kantor/preset-ai` | Juara & penantang per H (teknikal/fundamental) + teks aturan + jadwal uji berikutnya |
| `GET /api/kantor/ujimundur` · `POST /ujimundur/jalankan` · `GET /ujimundur/saran` | Hasil lengkap, mulai uji, saran per gaya |
| `GET /api/kantor/sisi-jual` | Hasil uji sisi jual / short |
| `GET/POST /api/kantor/simulasi-arsip` | Simulasi dari sinyal tercatat (body: H, sinyal[], guru, modal, dari, keluarTarget/Stop/Jual, olehBima, beliPerHari, porsi%, maksPosisi) |
| `GET/POST /api/kantor/simulasi-sinyal` | Simulasi backdate (body: H, sinyal[], bulan 1–24, semesta 'watch'|'besar', guru, modal, porsi, maksPosisi, keluarJual, biaya) — hasil + penjelasan Dito |
| `GET /api/kantor/simulasi/:s?h&m&ulang=1` | Prediksi Kronos / Monte Carlo satu saham |
| `GET /api/kantor/history-sinyal?hal&n&H&profil&dari&sampai&status&urut&q` · `POST /history-sinyal/periksa` | History sinyal |
| `GET /api/kantor/rekor-sinyal?hari=30|90|180` | Rekor nyata vs S&P 500 (semua, kuat, per gaya) |
| `GET /api/kantor/kronos/status|hasil` · `POST /kronos/pasang|antre|antre/batal|malam` | Kronos |
| `GET/POST /api/kantor/trading/gaya` | Gaya posisi aktif (server) |

### Posisi, portofolio, watchlist, alert, laporan
| Metode & path | Fungsi |
|---|---|
| `GET /api/kantor/trading` | modal, risk, posisi (+harga kini & P/L, cache 2 menit), rencana, 30 riwayat, watchlist, laporan tim hari ini |
| `POST /api/kantor/trading/watchlist` `{simbol, aksi:'tambah'|'hapus'}` | tambah/hapus Watchlist Utama |
| `GET /api/kantor/watchlist-folder` · `POST` `{aksi:'buat'|'ubah'(nama/ikon)|'hapus'|'tambah'|'buang'(saham)|'urut', id, simbol, nama}` | Folder watchlist (folder "Utama" = watchlist Dito) |
| `GET /api/kantor/portofolio?res=harian|mingguan|bulanan` | Laporan portofolio (bab 8.5) |
| `POST /api/kantor/portofolio/:aksi` (`buka`, `ubah`, `tutup`, `hapus`, `dana`) | Catat transaksi |
| `GET /api/kantor/posisi-exit` | Sinyal exit posisi |
| `GET /api/kantor/risk-xray` | Risk X-Ray portofolio |
| `GET/POST /api/kantor/alert` · `POST /alert/cek` · `POST /alert/:id` · `POST /alert/:id/hapus` | Alert |
| `GET /api/kantor/rencana-pagi` | Rencana pagi |
| `GET/POST /api/kantor/laporan-pagi` · `POST /laporan-pagi/kirim` | Atur & kirim laporan pagi sekarang |
| `GET/POST /api/kantor/pantau-watch` · `POST /pantau-watch/kirim` | Jadwal & kirim pantauan per folder |
| `GET /api/kantor/rekap?id=` · `POST /rekap/buat` | Daily Recap |
| `GET /api/kantor/investigasi` · `POST /investigasi/selidiki` `{simbol}` · `POST /investigasi/:id/putuskan` · `POST /investigasi/:id/tanya` | Investigasi pergerakan |
| `GET/POST /api/kantor/trading-chat/:ai`, `/trading-chat/anggota` | Chat konsultasi |
| `GET/POST /api/kantor/saluran-kabar` `{telegram}` | Salinan kabar ke Telegram |

---

## 17. LLM gratis (FreeLLM) — hanya untuk narasi

`freeLlm.ts` kelas `FreeLlm`:
- Utama **OpenRouter** model `:free` (pilih otomatis atau daftar `id1,id2`), batas per menit & per hari (OpenRouter: 20/menit; 50 atau 1.000/hari), pemakaian disimpan di `kantor-usage.json`.
- Gagal → **penyedia cadangan** OpenAI-compatible, masing-masing dengan pola model pilihan & yang dihindari:
  Gemini (`generativelanguage.googleapis.com/v1beta/openai`, flash-lite/flash), Groq (llama-3.3-70b, llama-4, gpt-oss-120b, qwen), Cerebras, Mistral (mistral-small-latest), NVIDIA NIM (meta/llama-3.3-70b-instruct), Zhipu.
  Kunci dari env: `OPENROUTER_API_KEY, GEMINI_API_KEY, GROQ_API_KEY, CEREBRAS_API_KEY, MISTRAL_API_KEY, NVIDIA_API_KEY, ZHIPU_API_KEY` (+ `*_MODEL` opsional).
- Jeda per penyedia: 429 → 2–3 menit, 5xx → 5 menit, 401/403 → 6 jam, 400/404 model hilang → 1 jam.
- `complete(system, user, maxTokens=350, attempts=2, race=false, cek?)` → teks atau null. `cek` = validator isi (mis. harus JSON bertema).
- Router opsional **FreeLLMAPI** (MIT, `github.com/tashfeenahmed/freellmapi`) dijalankan sebagai proses anak, hanya `127.0.0.1`.
- Aturan pakai di trading: AI **tidak pernah** menghitung angka sinyal; prompt selalu: "HANYA pakai fakta/angka di data", "jangan menjanjikan untung", "Bukan saran keuangan".

Saat membangun ulang di luar ekosistem Hermes, cukup satu fungsi `llm.complete(system, user)` dengan rantai cadangan di atas.

---

## 18. Jadwal otomatis (ringkasan, WIB)

| Pekerjaan | Frekuensi / waktu | Syarat |
|---|---|---|
| Pemantau posisi (target/stop/impas/durasi) | tiap 5 menit | bursa buka |
| Alert | tiap 5 menit | harga: bursa buka |
| Sinyal exit | tiap 30 menit | bursa buka |
| Screener teknikal (+kapitalisasi, fundamental >7 h, berita, orang dalam) | 3 menit setelah start, lalu tiap 60 menit | bursa **tutup** & sesi baru |
| Arsip sinyal + rekam faktor | 5 menit setelah start, tiap 30 menit | sesi baru belum diarsip |
| History sinyal (ambil high/low) | 8 menit setelah start, tiap 60 menit | sesi berubah |
| Peluang pantul (naik tahap) | tiap 30 menit | — |
| Arsip berita langsung | tiap 60 menit | — |
| Berita terkait | tiap 60 menit | aktif & data >30 jam |
| Trailing stop | dicek tiap 30 menit | Sel–Sab ≥05:00, sekali/hari |
| Strategi klasik watchlist | tiap 10 menit | **mati** (jam −1); kalau dinyalakan: hari kerja ≥ jam strategi, sekali/hari |
| Daily Recap pagi | tiap 10 menit | ≥06:30 & sesi baru belum terbit |
| Daily Recap Kilat | berkala | 40 mnt–8 jam setelah FOMC/CPI/NFP, atau berita besar; maks 3/hari |
| Rencana pagi | tiap 10 menit | Sel–Sab 06:35–11:00, sekali/hari |
| Laporan pagi & pantauan folder | sesuai jadwal pengguna | nyala |
| Kronos terjadwal | sesuai jadwal | nyala & terpasang |
| Uji mundur + Preset by AI + kalibrasi | dicek tiap jam | Sab/Min & hasil ≥6 hari |
| Saran uji mundur (AI) | tiap jam jika teks AI belum ada (coba ulang tiap 6 jam) | — |
| Investigasi | berkala | bursa tutup |

---

## 19. UI — peta halaman & fungsi setiap tombol

### 19.1 Dasar teknis UI
- Klien API: `kantor/connection.ts` → `fetch(server + path, { headers: { Authorization: 'Bearer <token>' } })`; `apiPost(path, body)` untuk POST JSON. Hook `useApi<T>(path, refreshMs)` → `{data, error, loading, reload}` (polling opsional).
- Ingatan per perangkat via `localStorage` (selalu dibungkus try/catch): tab terakhir `kantor:trading-tab`, faktor `kantor:faktor`, gaya `kantor:horison`, preset `kantor:preset`, filter History, langkah News Radar, % risiko kalkulator, dsb. **Gaya posisi juga disinkronkan ke server** (`/trading/gaya`) supaya HP & laptop sama.
- Tab yang pernah dibuka **tetap hidup** (disembunyikan, tidak dibongkar) supaya pindah tab tidak memuat ulang dan filter tidak hilang. Posisi gulir diingat per tab dan saat membuka/menutup halaman saham.
- Event global `buka-saham` (eventBus) membuka halaman detail saham dari mana pun (chat, rekap, notifikasi).
- Ganti gaya/preset → daftar dimuat ulang dengan "skeleton" di atas isi lama, gulir tetap ("⏳ Menghitung ulang sinyal…").
- Saat server `sibuk` (pembaruan data), halaman polling `/screener` tiap 8 detik dan menampilkan progres ("teknikal 120/540").
- Teks label ditampilkan dengan nama halus (Sangat kuat/Kuat/Netral/Lemah/Sangat lemah). Semua kartu sinyal memuat "Prediksi statistik, bukan saran beli/jual".
- Ikon `ⓘ` (`InfoI.tsx`) di hampir semua angka: pop-up penjelasan dari `kamus.ts` (apa indikatornya, cara membaca, arti angka saham ini sekarang). Ketuk di HP, hover di laptop.
- Pencarian saham memakai `aliasSaham.ts` (nama populer → kode: "tsmc"→TSM, "google"→GOOGL…). Tidak ketemu → kartu `TambahSaham` ("Tambah & analisis X" → `POST /screener/tambah`).

### 19.2 Kerangka halaman Trading (`pages/TradingPage.tsx`)
```
[Pita berjalan: S&P 500 · Nasdaq 100 · Dow · Russell 2000 · VIX · saham watchlist]   ← ketuk saham = buka detail
[Navigasi grup] Home | Sinyal | Pasar | News Radar | Daily Recap | Portofolio | Riset      [↻ ambil data / ⏳ progres]
[Sub-tab grup]  mis. Sinyal → Trend Signal | Reversal Signal | Watchlist
[HorisonBar]    gaya posisi (+ bobot faktor + status bukti teknikal) — di Trend/Reversal/Pasar/Watchlist/Penyaring/detail
[Isi tab]
[Tombol chat mengambang → TradingChat]
```
| Grup | Sub-tab (komponen) |
|---|---|
| Home | `beranda` (BerandaTrading) |
| Sinyal | `pilihan` "Trend Signal" (PilihanView), `diskon` "Reversal Signal" (DiskonView), `watchlist` (WatchlistView) |
| Pasar | `pasar` (PasarView), `panas` "Peta panas" (PetaPanas), `penyaring` (ScreenerView + panel preset) |
| News Radar | `berita` (NewsRadar) |
| Daily Recap | `rekap` (DailyRecap) |
| Portofolio | `posisi` (Portofolio + Strategi terbaru + Tim Trading + Riwayat + Watchlist), `history` (HistorySinyal) |
| Riset | `investigasi` (InvestigasiView), `uji` "Uji & bukti" (UjiMundur + SaranUji + SisiJual + pola pantul & papan tanding), `status` (StatusData) |

Tombol **↻** (kanan atas) = `POST /screener/perbarui {jenis:'teknikal'}` lalu muat ulang 1,5 dtk & 6 dtk kemudian. Data kosong → kartu "Data pasar belum ada" + tombol "Ambil data sekarang" (sama). Galat sumber ditampilkan merah di atas isi.

### 19.3 HorisonBar & gaya posisi (`Horison.tsx`)
Tombol gaya: **Scalping** (menit–jam, H=1, mode scalping) · **Day trading** (tutup hari ini, H=1) · **Swing pendek** (2–5 hari, H=5, bawaan) · **Swing** (1–4 minggu, H=20) · **Posisi** (1–3 bulan, H=60) · **Investasi** (6 bulan+, H=120) · **Sampai tanggal** (pilih tanggal → H = jumlah hari bursa NYSE sampai tanggal itu, `hitungHari`, libur NYSE di-hardcode). Mengubah gaya → semua skor, bobot, proyeksi, target/stop dihitung ulang (`?h=&m=`). Bar juga menampilkan bobot faktor aktif dan `BuktiTeknikal` (terbukti / belum terbukti untuk horison ini, dengan periode latih/uji).

### 19.4 Home (`BerandaTrading.tsx`)
- (Pita rekor & pita acara juga tampil di Trend Signal; Rencana hari ini & pita rekor juga di Daily Recap; pita acara di Reversal Signal.)
- **Kartu sorotan** (carousel): Trend Signal ("N saham layak masuk" — hitung putusan = masuk), Reversal Signal ("N mulai berbalik / di zona beli"), Portofolio ("N posisi, N perlu dilihat — ada sinyal exit"), dll. Tombol CTA di tiap kartu pindah ke tab terkait.
- **Akses cepat**: Trend Signal (lencana jumlah layak), Reversal Signal, Watchlist & Alert, Portofolio, Heatmap, News Radar, Daily Recap, Penyaring.
- **Rencana hari ini** (`RencanaPagi.tsx` ← `/rencana-pagi`): posisi perlu perhatian, alert hampir kena, 3 kandidat layak masuk (ketuk = buka saham), sektor, kalimat Fed.
- **Pita rekor** (`PitaRekor.tsx` ← `/rekor-sinyal`): hasil nyata sinyal vs S&P; tombol 30/90/180 hari; ketuk → rincian per gaya.
- **Pita acara** (`Acara.tsx`): laporan laba ≤7 hari & FOMC/CPI/NFP 7 hari.

### 19.5 Trend Signal (`PilihanView.tsx`)
- **Preset guru** (lipatan "🎓 Preset guru (opsional)"): `PresetRekomendasi` (⭐ rekomendasi untuk gaya aktif + "Pakai rekomendasi"), pilihan preset teknikal & fundamental (`PresetPilih`), tombol **🧠 Preset by AI** (kosongkan pilihan guru → pakai juara kombinasi), `i` info tiap preset, "Riwayat pergantian (n)" juara Preset by AI. Preset aktif mengubah skor semua saham.
- **Saring label**: Sangat kuat / Kuat / Netral / Lemah / Sangat lemah (ketuk lagi = semua), jumlah per label.
- **Faktor** yang dipakai untuk skor & warna: Semua (gabungan) / Teknikal / Fundamental / Berita / Whales.
- **Sektor** chip; di HP: "☰ Filter".
- **Urutkan**: Putusan (bawaan: Layak masuk → Tunggu dulu → Hindari), Skor, Potensi naik, Peluang, Perubahan, RSI, Kode. "Atur ulang" mengembalikan filter.
- **Tampilan**: ▦ kartu / ☰ daftar; "Tampilkan lagi (n tersisa)" +24.
- Bagian **Sorotan**: watchlist + skor paling kuat + gerak terbesar.
- Tiap kartu/baris: kode, nama, harga, % hari ini, sparkline, label + skor (bar), **lencana putusan**, tanda "ditahan: data X belum siap", tanda pantul, tanda "Ambil untung sebagian" (`TandaUntung`, hanya jika terbukti), "Kandidat lemah · hindari" (`TandaLemah`, hanya jika sisi jual terbukti untuk H), lencana Kronos, lencana alert, laporan laba dekat. Ketuk = halaman saham.
- Ringkasan "N sinyal ditahan karena data belum lengkap" per faktor.

### 19.6 Reversal Signal (`DiskonView.tsx`)
Saham dengan tahap pantul: saring tahap (Semua / Pantau / Zona beli / Mulai berbalik) dan jenis (koreksi di tren naik / diskon dalam), chip sektor. Tiap baris: tahap, jenis, % dari puncak, alasan. Di atas: `RingkasUji` (hasil uji pola pantul untuk H aktif) dan `PapanTanding` (peringkat 4 pola + S&P 500). Tombol "Lihat hasil uji pola pantul di Riset → Uji mundur".

### 19.7 Watchlist (`WatchlistView.tsx`, `Bintang.tsx`, `PantauFolder.tsx`, `AlertSaham.tsx`, `Kronos.tsx`, `Acara.tsx`)
- Folder: "⭐ Utama" (= watchlist Dito, `/trading/watchlist`) + folder bebas (`/watchlist-folder`): "＋ Folder baru" → nama → Buat / Batal, "Ganti nama", ✕ buang saham, urut.
- Di halaman saham, tombol **bintang / "Simpan ke folder ▾"** (`Bintang`, `TombolFolder`): simpan ke Utama + centang folder lain, "+ Folder baru", "Selesai".
- **PantauFolder** per folder: nyala/mati, hari (Min–Sab) & jam WIB, isi laporan; tombol kirim sekarang (`/pantau-watch/kirim`).
- **Laporan sinyal pagi** (`LaporanPagiAtur`): nyala/mati, hari, jam, "Kirim sekarang". Bisa juga diatur lewat chat ("laporan pagi jam 06.30, Selasa sampai Jumat") — tersinkron dua arah.
- **Alert** (`DaftarAlert`): tab "Daftar alert" / "Riwayat kabar"; buat alert per saham (`TombolAlert` di halaman saham): jenis (Harga tembus ke atas / ke bawah / Gerak tajam harian / Sinyal berubah: "Naik jadi Beli"/"Turun jadi Jual" / Berita penting), nilai, berulang (maks 1×/hari) atau sekali, catatan; aktif/nonaktif, hapus. Posisi juga menampilkan target/stop sebagai alert bawaan.
- **Panel Kronos** (`PanelKronos`): "🔮 Kronos semua · n (perkiraan waktu)" (antre semua yang belum), "Hitung ulang semua", "Hentikan sisa antrean", jadwal otomatis (nyala, jam, hari), progres & sisa detik. Lencana Kronos per saham (profil terbaik, R:R, harapan). `PilihUrut` mengurutkan menurut hasil Kronos. Disegarkan tiap 5 dtk saat antrean berjalan, tiap menit selain itu.
- Saring "sembunyikan yang laporan labanya ≤5 hari".

### 19.8 Pasar (`PasarView.tsx`)
Ringkasan pasar (naik/turun/tetap), **FedOdds** di bagian atas, pengelompokan (sektor / label / dll.), faktor, chip sektor ("Semua" + per sektor dengan % tertimbang mcap), daftar saham ("Tampilkan lagi" +60).

### 19.9 Peta panas (`PetaPanas.tsx`)
Kotak per saham (treemap per sektor; pilih satu sektor → per industri). Tombol periode Harian / Mingguan / Bulanan / 3 bulan / 1 tahun (warna & daftar "Naik terbesar" / "Turun terbesar" per periode), **Ukuran**: Kapitalisasi / Nilai transaksi / Sama rata; **Lingkup**: Semua / Watchlist; zoom ＋ / － / ⟲ (1–6×, geser). Warna hijau naik / merah turun, makin pekat makin besar. Ketuk kotak = buka saham.

### 19.10 Penyaring (`ScreenerView.tsx`)
- HorisonBar + panel preset.
- **Paket cepat** (bisa digabung): Murah & berkualitas (ROE≥15, PBV≤3, DER≤1,5), Di bawah nilai buku (PBV≤1), PER murah (≤15), Utang rendah (DER≤0,5), Margin tinggi (≥20%), ROE tinggi (≥20%), Tumbuh cepat (rev≥15, npm≥10, di atas MA200), Perusahaan besar (≥$50 M), Tren naik, Momentum (golden cross 10 hari), Berbalik naik? (double bottom), Jenuh jual (RSI<30), Waspada turun (double top).
- Filter angka manual (ROE, PER, PBV, DER, NPM, revGrowth, mcap, …, tombol `?` penjelasan), sinyal teknikal centang, **minimal kepatuhan preset** (≥50/75/100%), sektor. "Hapus semua filter (n)".
- "↻ Perbarui", "Tampilkan 100 lagi". Kode tak ada di daftar → "Buka grafik & sinyal X" (`/saham/:s` dihitung saat itu).

### 19.11 Halaman saham (`SahamDetail.tsx` + `HalamanSaham.tsx`)
Header: "‹ Kembali", nama/kode, harga & % (+ harga pre/after-hours), bintang folder, **⇆ Bandingkan** (`Bandingkan.tsx`: 2–3 saham berdampingan dari saham-detail, earnings-pulse, short), **Pegang posisi** (`PegangPosisi.tsx`), **Kartu sinyal**, tombol alert, "Tanya tim trading" (membuka chat dengan pertanyaan siap kirim).

Grafik (`GrafikSaham.tsx` ← `/candle/:s?r=`): rentang 1D·1W·1M·3M·YTD·1Y·5Y; ⚙ jenis grafik (garis gradasi / candlestick) & indikator (MA, EMA, Bollinger di utama; MACD & RSI panel bawah), volume; arsiran pre-market/after-hours di 1D; **Auto Signal** (`autoSignal.ts`) menandai di candle yang sudah tutup: bullish/bearish engulfing, hammer, shooting star, doji, golden/death cross, tembus/jatuh MA50, breakout/breakdown 20 hari, puncak/lembah ayunan, RSI masuk/keluar 70 & 30, RSI silang 50, MACD cross naik/turun, MACD silang 0 (jenis sama tidak diulang dalam 8 candle). `CandleChart.tsx`: candlestick geser/cubit-zoom/ketuk OHLC.

**Kartu Putusan** (`Putusan.tsx`): hasil `hitungPutusan` (Layak masuk / Tunggu dulu / Hindari) + rem yang aktif (laporan laba di masa pegang, RSI panas, harapan negatif, fundamental lemah untuk ≥20 hari, distribusi, pantul koreksi untuk ≥10 hari) + **target realistis** (peluang ≥35% & harapan >0, harapan terbesar; kalau tidak ada → target ★) + stop + R:R + catatan tren fundamental 5 th & potensi short squeeze. Tombol "Pegang posisi · hitung lembar".

Tab halaman saham:
| Tab | Isi / sumber |
|---|---|
| **Overview** | kartu Putusan, skor 4 faktor + gabungan (bar), kotak indikator dengan ⓘ, proyeksi target K/M/A + stop + peluang + harapan (★ terbaik), **"Lihat prediksi"** (`Simulasi.tsx`: Kronos/Monte Carlo — kipas jalur, pita p10–p90, profil K/M/A dengan pMasuk/pTarget/pStop/R:R/harapan/median hari; kartu "Pasang Kronos di VPS"; "Hitung ulang dengan data terbaru"; "Coba lagi"), lipatan "Statistik pasar" (kapitalisasi, volume, 52 minggu…), "Insight AI mingguan" (Weekly Insight: tombol buat → polling), pendapat analis ("What the experts say": konsensus, target rata-rata/tertinggi/terendah, rating bank, "Show more"), acara pasar mendatang, profil "Tentang" (`/profil`) |
| **Fundamentals** | `FundLengkap` (rasio + median industri), preset fundamental (`PresetCek` centang tiap kriteria), lipatan **Earnings Pulse**, **Head to Head**, **Arus kas perusahaan**, **Tren 5 tahun** (Tahunan/Kuartalan) |
| **Technical** | alasan teknikal dengan lencana **bukti** per alasan (terbukti naik/turun / belum), preset teknikal centang, bobot model/rumus |
| **News** | berita langsung 7 hari + skor, sentimen speedometer 7/14/30 hari (`NewsSentiment`), berita terkait (porsi) |
| **Whales** | CMF, OBV, volume, orang dalam Form 4, laporan Sari, **Short Pressure** (persen, days-to-cover, tren, squeeze) |
| **SPLC** | Supply chain (`Splc.tsx`): Bagan/Tabel pemasok & pelanggan (perkiraan AI), jejak penelusuran, "Buka X ›" |
| **Corporate actions** | dividen, split, laporan laba akan datang, peristiwa resmi |
| **Seasonality** | return rata-rata per bulan 5–10 tahun, pilihan rentang |

Saham belum ada di penyaring → tawarkan "Tambah & analisis". Tombol **Investigasi** (`POST /investigasi/selidiki`).

**Pegang posisi** (`PegangPosisi.tsx`): pilih profil target (Konservatif/Moderat/Agresif dari proyeksi, atau **Kustom** "atur sendiri"), harga beli, target, stop; ukuran: **Berdasarkan risiko** (0,5% / 1% / 2% / lainnya dari total dana: `lembar = floor((dana × risiko%) / (beli − stop) × 100)/100`) / **Modal (USD)** (`modal/beli`) / **Jumlah lembar**. Pratinjau **Risk X-Ray** sesudah beli (`/risk-cek/:s`: porsi sektor & saham, saham yang bergerak bareng). Simpan = `POST /portofolio/buka` beserta `ai` (label/skor/mode/H/preset saat itu).

**Kartu sinyal** (`KartuSinyal.tsx`): gambar 1920×1080 digambar di **canvas perangkat** (tanpa server/AI) berisi rencana posisi, fundamental, teknikal, whales/short, musiman, untuk "second opinion" ke AI lain. Tombol: Salin gambar, Teks untuk AI (versi teks), Bagikan (Web Share).

### 19.12 News Radar (`NewsRadar.tsx`) — 4 langkah
1. **Pulse** "Ada kejadian apa?" — kejadian dunia (tema berita terkait) & saham paling ramai diberitakan.
2. **Orbit** "Saham mana yang kena?" — `PetaBerita.tsx`: peta tata surya berita ↔ saham. Mode **News direct** / **News related** / **Direct + related**; rentang 1/3/7/30 hari; saring sentimen; **▶ Putar ulang** hari demi hari (↺, ✕, jeda); zoom ＋/－; pilih titik → "Kenapa X …?" membuka `FunnelBerita` (info → dampak → saham, dengan fokus & arah), "Buka X".
3. **Domino** "Merambat ke sektor mana?" — `BeritaTerkait.tsx` / `DaftarRelated.tsx`: tema → sektor/industri/saham + arah + alasan; pengaturan nyala/porsi; daftar berhalaman (filter tanggal, tema, industri, "Hapus filter", ‹ Sebelumnya / Berikutnya ›).
4. **SPLC** "Mitra bisnisnya ikut kena?" — supply web saham yang diikuti.
Ketuk saham di langkah mana pun = saham itu "diikuti" dan jadi pusat langkah lain (✕ berhenti mengikuti, "Buka halaman"). Kartu petunjuk pertama kali ("Mengerti").

### 19.13 Daily Recap (`DailyRecap.tsx`)
Artikel markdown kecil (**tebal**, *miring*, `$KODE` → tautan saham, `[B12]` → tautan sumber). Navigasi edisi ‹ › (pagi & kilat), tombol buat edisi manual (`/rekap/buat`), status tertunda, **Top 5** dengan rapor harga sekarang vs saat terbit. Ketuk saham = buka.

### 19.14 Portofolio (`Portofolio.tsx`, `SinyalExit.tsx`, `RiskXray.tsx`, `SimulasiSinyal.tsx`, `SimArsip.tsx`, `KurvaAksi.tsx`)
- Ringkasan nilai total, untung (terealisasi + berjalan), kas, vs "kalau di S&P 500".
- Tombol dana: **Atur modal awal** / **➕ Suntik dana** / **➖ Tarik dana** / **⚙ Modal awal** (lembar `aksi: dana`).
- Kurva nilai (Harian/Mingguan/Bulanan) vs S&P 500; tampilan (posisi/riwayat/statistik…).
- **Posisi terbuka**: tiap posisi harga, P/L, ke target/stop, masa pegang, **sinyal exit** (aman/waspada/keluar + tanda), tombol **💵 Jual / tutup** (harga, lembar sebagian, tanggal), **✏ Ubah target/stop**, **➕ Catat** (posisi baru), hapus (✕).
- **Statistik**: winrate, rata menang/kalah, profit factor, terbaik/terburuk, rata hari, drawdown, **hasil per label sinyal saat beli**.
- **Riwayat transaksi**, **Arus dana**.
- **Risk X-Ray**: porsi sektor (rampa biru, kas abu), saham bergerak bareng, beta portofolio, skenario S&P −5/−10/−20% (tombol pilih skenario).
- **Simulasi** (`SimulasiSinyal.tsx`): mode **Dari sinyal tercatat** (`SimArsip`, alokasi oleh Bima atau manual) / **Backdate**; pilihan gaya, label (Beli kuat/Beli), guru, bulan (backdate), semesta ("Watchlist & posisi n saham" / "50 saham terbesar — lebih lama"), modal, porsi, maks posisi, keluar saat target/stop/jual; hasil: kurva bola salju vs S&P dengan tanda beli ▲ jual ● (`KurvaAksi`), %, maxDD, winrate, transaksi ("Lihat semua n transaksi"), penjelasan Dito.
- Di bawahnya (TradingPage): Strategi terbaru dari Dito, Tim Trading (avatar + status) + tab laporan Nina/Raka/Sari, Riwayat lama, chip watchlist.

### 19.15 History (`History.tsx`)
Judul "History strategi sinyal". Filter: gaya (1/5/20/60), profil target K/M/A, status (kena target/kena stop/berjalan/lewat durasi), rentang tanggal (preset cepat), urut terbaru/cuan/rugi, cari kode, "Hapus filter". Ringkasan (winrate, %target, bersih $ per $1.000/strategi, profit factor, floating). Paginasi ‹ Sebelumnya / nomor / Berikutnya ›; di HP gulir tak berujung. Tombol periksa ulang (`/history-sinyal/periksa`). Filter diingat.

### 19.16 Riset
- **Investigasi** (`InvestigasiView.tsx`): daftar kasus ("Seperti punya teman riset"), tombol selidiki saham, detail kasus (Sumber → Mekanisme → Dampak, bukti, penyangkal), **Terima usulan** / **Tolak…** (alasan) → belajar, **Ajarkan** (catatan), **Tanya** lanjutan.
- **Uji & bukti** (`UjiMundur.tsx`): tombol "▶ Jalankan uji mundur" / "⏳ progres" / "↻ jalankan lagi"; pilihan horison; tabel "Rumus lama: apakah skor teknikal berguna?" (per label & kuintil), bobot dari data (lulus/tidak, ciri teratas/terbawah, periode latih/uji), "Preset guru (teknikal) — lolos ≥75%", **Bukti per indikator**, **Batas "Sangat kuat" dari bukti** (kalibrasi ambang), Preset by AI (juara/penantang), **Catatan kejujuran**. Disisipi: `SaranUji` (saran per gaya + "Pakai preset X"), `SisiJual` (kelompok lemah, short, keranjang long-short, uji kertas), pola pantul + papan tanding.
- **Status data** (`StatusData.tsx`): tiap sumber luar (OK/gagal terakhir + pesan) → fitur yang terdampak; umur data kantor (teknikal, fundamental, berita, history, Fed).

### 19.17 Chat konsultasi (`TradingChat.tsx`)
Tombol mengambang di semua tab Trading. Pilih anggota tim (`/trading-chat/anggota`), kirim pertanyaan → `POST /trading-chat/:ai?h&m&pt&pf&s=<saham terbuka>`; polling 2,5 dtk saat panel terbuka/AI menulis, 20 dtk selain itu (tanda balasan baru). Jawaban hanya dari blok DATA halaman.

---

## 20. Berkas data di server (`config.dataDir`)

| Berkas / folder | Isi |
|---|---|
| `trading.json` | TradingState: modal, risiko, watchlist utama, rencana, posisi, riwayat, arus dana |
| `watchlist-folder.json` | folder watchlist |
| `screener/data.json` | semua baris saham + berita + orang dalam + tape + status langkah |
| `screener/spark/{S}.json`, `{S}.hlc.json` | grafik mini & 270 batang h/l/c/o |
| `ujimundur.json`, `ujimundur-saran.json` | hasil uji mundur & saran |
| `bobot-teknikal.json` | model ridge per H |
| `preset-ai.json` | juara/penantang Preset by AI |
| `fund-relatif.json` | hasil banding fundamental lama vs relatif |
| `sec-frames/` | cache XBRL frames (periode lama permanen, ≤15 bulan diambil ulang tiap 7 hari) |
| `arsip-sinyal/YYYY-MM-DD.json` | arsip sinyal harian (tidak dihapus) |
| `rekam-faktor/YYYY-MM-DD.json.gz` | komponen faktor mentah |
| `history-ohlc.json`, `history-sinyal.json` | bahan & hasil History |
| `uji-kertas.json` | forward test |
| `alert.json` | alert + riwayat |
| `diskon-tahap.json` | tahap pantul terakhir per saham (untuk deteksi naik tahap) |
| `berita-direct-arsip.json` | arsip berita langsung 45 hari |
| `berita-terkait.json`, `berita-terkait-atur.json` | tema berita dunia + pengaturan |
| `kronos/`, `kronos-antre.json` | instalasi Kronos & antrean/hasil |
| `portofolio-harga/` | cache harga harian per saham (portofolio, Kronos harian, risk) |
| `profil/`, `insight/`, `earnings-pulse/`, `short-interest/`, `short-squeeze.json`, `supply-web.json`, `fed-odds.json` | cache analitik |
| `rekap/`, `rekap-kilat.json`, `rekap-llm/` | edisi Daily Recap |
| `laporan-pagi.json`, `pantau-watch.json` | jadwal laporan |
| `posisi-exit-kabar.json`, `rencana-pagi-kabar.json` | penanda kabar sudah terkirim |
| `investigasi/` | kasus investigasi |
| `status-sumber.json` | status sumber luar |
| `saluran-kabar.json`, `kabar-antre.jsonl` | saluran notifikasi |
| `papan-kerja.json` | papan kerja AI (setiap pekerjaan latar dicatat atas nama Dito) |
| `kantor-usage.json` | pemakaian LLM |
| `~/trader-desk/trader/portfolio.json`, `~/trader-desk/laporan/*.md` | berbagi data dengan agen Hermes |

## 21. Variabel lingkungan yang relevan (nama saja — nilainya rahasia, isi sendiri)
`OPENROUTER_API_KEY`, `GEMINI_API_KEY`, `GROQ_API_KEY`, `CEREBRAS_API_KEY`, `MISTRAL_API_KEY`, `NVIDIA_API_KEY`, `ZHIPU_API_KEY` (+ `*_MODEL`), `KRONOS_JALUR` (8–48, bawaan 24), `KRONOS_MODEL`, `KRONOS_TOKENIZER`, `KRONOS_MAX_CONTEXT` (512), `KRONOS_THREADS`, `KANTOR_FREELLM_PRIVAT`, `KANTOR_FREELLM_ANONIM`, `HERMES_HOME`. Pasar & SEC tidak butuh kunci.

---

## 22. Urutan membangun ulang (disarankan untuk Gemini)

Bangun dari bawah ke atas; setiap langkah bisa diuji sendiri.

1. **Kerangka**: server Express + TypeScript, middleware token, folder data JSON (tulis `.tmp` → rename), UI React + Vite dengan `useApi`/`apiPost`.
2. **Harga** (`harga.ts`): `yahooChart`, `hargaHarian` dengan 5 sumber + pemutus 20 menit, `hargaPanjang`, `cnbcChart`, status sumber. Uji: `--cek-harga AAPL` menampilkan semua sumber.
3. **Kalender bursa** (`marketOpen`, `easternOffset`, `sessionWib`, libur NYSE).
4. **Indikator**: `analisis`, `ekstra`, `hitungInd`, `polaGanda`, `rsi`, `ema/sma`, ADX, Bollinger, stoch, MFI.
5. **Screener**: semesta (CSV S&P 500 + EKSTRA + watchlist), siklus teknikal 3 pekerja, spark, tape, kapitalisasi Nasdaq, fundamental Nasdaq → cadangan SEC, berita RSS + sentimen kamus, Form 4.
6. **Skor**: 4 faktor + `proyeksi` + `bobot`/`gabung` + `gerbang` + `labelGabung` + `cekDiskon`/`cekAmbilUntung` + preset guru + `hitungPutusan` (server & UI identik).
7. **Endpoint data**: `/screener`, `/saham-detail`, `/candle`, `/screener/perbarui`, `/screener/tambah`.
8. **UI inti**: TradingPage (grup & tab), HorisonBar, Trend Signal, Reversal, Pasar, Peta panas, Penyaring, halaman saham (grafik + Putusan + tab).
9. **Trading desk & portofolio**: posisi, pemantau 5 menit, impas 70%, trailing ATR, portofolio & kurva vs SPY, sinyal exit, Risk X-Ray, PegangPosisi.
10. **Arsip sinyal → History → rekor → uji kertas**.
11. **Uji mundur** di worker thread: sampel per 5 hari, beta, ridge + validasi lambda, Preset by AI juara/penantang, banding fundamental, sisi jual, uji tanding, kalibrasi ambang, saran. Lalu sambungkan hasilnya ke skor (bobot, ambang, relatif, pantul).
12. **Simulasi**: Monte Carlo, simulasi arsip, simulasi backdate.
13. **Analitik**: short, head-to-head, earnings pulse, Fed odds, acara, saham ekstra, musiman, arus kas.
14. **Alert** + saluran kabar (chat/push).
15. **LLM**: FreeLLM dengan rantai cadangan → berita terkait, Daily Recap (+kilat), Weekly Insight, saran uji, chat konsultasi (blok DATA + aturan), investigasi, supply web, profil.
16. **Kronos** (opsional, berat): pasang.sh, runner.py, antrean & jadwal.
17. **Laporan otomatis**: rencana pagi, laporan sinyal pagi, pantauan folder.
18. **Status data** & papan kerja.

## 23. Checklist uji kebenaran (bandingkan dengan sistem asli)

Gunakan saham & tanggal yang sama di sistem asli dan sistem baru, lalu cocokkan:
- [ ] `analisis()` untuk AAPL: RSI-14, MA50, MA200, tren, golden/death cross, MACD (atas/hari), hi52/lo52 sama persis.
- [ ] `ekstra()`: ATR-14, CMF-20, OBV-20 ternormal sama (3 desimal).
- [ ] `proyeksi(H=20)`: tiga target (harga, %, peluang, harapan), stop (harga, %, peluang), peluangNaik, ★ terbaik sama.
- [ ] Skor teknikal manual, fundamental, berita, whales, gabungan untuk H = 1, 5, 20, 60 sama (± pembulatan 0,01).
- [ ] Gerbang: saham dengan fundamental < 3 rasio menjadi "Tahan" dengan `asli` & `kurang` benar.
- [ ] Pantul (tahap & jenis) dan Putusan (masuk/tunggu/hindari + rem) sama di server dan UI.
- [ ] Trailing stop: kasus uji (entry 100, ATR 2, puncak 106, harga 105, H=20) menghasilkan stop yang sama.
- [ ] Monte Carlo dengan seed sama (harga & N) menghasilkan profil yang sama.
- [ ] Uji mundur pada semesta kecil (mis. 20 saham, 6,5 th): `H[20].semua`, tabel label, model ridge `lulus`, dan `ambang` identik.
- [ ] History: satu arsip contoh → status target/stop/durasi/berjalan & % sama.
- [ ] Endpoint mengembalikan bentuk JSON yang sama (kunci & tipe) supaya UI asli bisa dipakai untuk menguji server baru (dan sebaliknya).

## 24. Hal yang sengaja TIDAK ada (jangan ditambahkan tanpa izin pemilik)
- Koneksi broker / order otomatis / short sungguhan.
- AI yang memutuskan beli/jual atau mengarang angka.
- Pengiriman pesan ke pihak lain selain notifikasi ke pemilik.
- Menyimpan kunci API di UI atau di repo.
- Fitur yang masih ditunda pemilik: skor "by data" penuh untuk semua faktor, Monte Carlo portofolio, filter rezim pasar, aplikasi trading komersial, backtest forex.

---

*Dokumen ini dibuat dari kode branch `kantor-rico` per 4 Desember 2026. Jika ada perbedaan, ikuti kode.*
