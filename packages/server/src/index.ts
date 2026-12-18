import { Worker } from 'worker_threads';
import crypto from 'crypto';
import { ClaudeLangganan } from './kantor/claudeLangganan';
import { pasangBrowserIdle } from './kantor/browserIdle';
import { bacaSaluran, simpanSaluran, kabarAntre, ambilAntre, pengamatCron } from './kantor/pusatKabar';
import ATUR_CRON_LOKAL from './kantor/skrip/atur-cron-lokal.sh';
import { teksAturan } from './kantor/presetAi';
import zlib from 'zlib';
import { MemoriTim } from './kantor/memoriTim';
import { mulaiRiwayatNotif, daftarNotif, tandaiNotifDibaca } from './kantor/riwayatNotif';
import fs from 'fs';
import path from 'path';
import { cekHargaCli } from './kantor/harga';
import express from 'express';
import { Server, matchMaker } from 'colyseus';
import { createServer } from 'http';
import { OfficeRoom } from './rooms/OfficeRoom';
import { envDipulihkan, loadConfig } from './kantor/config';
import { KantorAuth } from './kantor/auth';
import { KategoriAi } from './kantor/kategoriAi';
import { Rem } from './kantor/rem';
import { Pencatat, telegramNotifier, telegramRahasia, ringkasanKeuangan, telegramSebagai, sambilMengetik, kategoriOf, namaSendiri, topUpDompet, KAT_TRANSFER_MASUK, KAT_TRANSFER_KELUAR } from './kantor/pencatat';
import { TradingDesk, tradingCli, fetchPrice, marketOpen, masaPegang } from './kantor/trading';
import { Kalender } from './kantor/kalender';
import { Percakapan, Anggota, KuotaBerat, hermesSekali, jalankan as jalankanHermes } from './kantor/percakapan';
import { Pustaka } from './kantor/pustaka';
import { ProfilAi } from './kantor/profilAi';
import { pasangHermesPlus } from './kantor/hermesPlus';
import { Panggil, gambarPanggil } from './kantor/panggil';
import { PanggilTrading } from './kantor/panggilTrading';
import { SumberPembaruan } from './kantor/sumberPembaruan';
import { HargaPanggil } from './kantor/hargaPanggil';
import { GambarAi } from './kantor/gambarAi';
import { RadarX } from './kantor/radarX';
import { Investigasi } from './kantor/investigasi';
import { Screener, ambilCandle } from './kantor/screener';
import { WatchFolder } from './kantor/watchfolder';
import { Catatan } from './kantor/catatan';
import { Berkas } from './kantor/berkas';
import { AnggaranStore, bacaTransaksi } from './kantor/anggaran';
import { PocketStore } from './kantor/pocket';
import { AntreMutasi, deteksiBank } from './kantor/mutasiAntre';
import { bacaPdf, urai, cocokkan, polaAnonim } from './kantor/mutasi';
import { presetInfo, REKOMENDASI } from './kantor/preset';
import { profil as nasdaqProfil, fundamentalNasdaq } from './kantor/nasdaq';
import { simulasi, langkahDari, ringkasJalur } from './kantor/simulasi';
import { simulasiSinyal, type HasilSim } from './kantor/simSinyal';
import { ArsipSinyal, type HasilArsip } from './kantor/arsipSinyal';
import { Notifikasi } from './kantor/push';
import type { Lampiran } from './kantor/percakapan';
import { konteksTrading } from './kantor/konteksTrading';
import * as porto from './kantor/portofolio';
import { PERAN_AI } from './kantor/papan';
import { Papan, Kerja, bulanWib } from './kantor/papan';
import { Kronos, BarK, hariBursaBerikut } from './kantor/kronos';
import { KronosAntre, gayaDari, profilTerbaik } from './kantor/kronosAntre';
import { KalibrasiKronos, bobotJalur, pNaikBobot, sampelUlang } from './kantor/kronosGabung';
import { SimpananVerdict, jalankanKalibrasi } from './kantor/verdictJalan';
import { nilaiVerdict, type BahanVerdict } from './kantor/verdictLive';
import { gayaDariH, type Pasar as PasarV, type BarV } from './kantor/verdict';
import { KronosNew } from './kantor/kronosNew';
import { PantauWatch } from './kantor/pantauWatch';
import { LaporanPagi } from './kantor/laporanPagi';
import { makroMendatang, hariLagi, semuaMakro, waktuMakro } from './kantor/acara';
import { pilihTop, tulisEdisi, tulisKilat, deteksiUrgen, daftarEdisi, bacaEdisi, type Edisi } from './kantor/rekap';
import { bacaPerintah, ringkasHari } from './kantor/perintahJadwal';
import { UjiKertas } from './kantor/ujiKertas';
import { kalenderLaba } from './kantor/nasdaq';
import { BeritaTerkait, ambilJudulDunia, TOPIK_ORANG } from './kantor/beritaTerkait';
import ATUR_HR from './kantor/skrip/atur-hr.sh';
import ATUR_SOSMED from './kantor/skrip/atur-sosmed.sh';
import { pasangSosmed } from './kantor/sosmedRute';
import { pasangCrm } from './kantor/crmRute';
import { statusWa } from './kantor/crmWa';
import { pasangKr } from './kantor/krRute';
import { pasangRutin } from './kantor/rutin';
import { gantiNamaPenasihat } from './kantor/migrasi';
import ATUR_KURATOR from './kantor/skrip/atur-kurator.sh';
import { execFile as jalankanBerkas } from 'child_process';
import { Hr, statistik, kunciMinggu, ambilUsulanJson, ID_HR, ID_JONI, StatAi } from './kantor/hr';
import { ujiMundur, rekomendasiUji, fileUji, statusPreset, StatusUji, saranDariUji, fileSaran, namaH, ambangDariUji } from './kantor/ujimundur';
import { setAmbangBeliKuat } from './kantor/skor';
import { cnbcChart, hargaHarian, yahooChart, pasangSumberIdx, pasangCacheLaptop, simpanHargaLaptop, semuaSumberDiblokir, statusHarga } from './kantor/harga';
import { DataIdx } from './kantor/idxData';
import { muatAturanIdx, batasAR, fraksi, LOT, periodeDaftarIdx } from './kantor/idx';
import { AlertStore } from './kantor/alert';
import { hitungRisk } from './kantor/riskXray';
import { ambilEarningsPulse } from './kantor/earningsPulse';
import { hitungHeadToHead } from './kantor/headToHead';
import { ambilShort, bacaSqueeze, simpanSqueeze } from './kantor/shortPressure';
import { ambilFedOdds, kalimatFed } from './kantor/fedOdds';
import { SupplyWeb, rambatan } from './kantor/supplyWeb';
import { mulaiStatusSumber, daftarSumber } from './kantor/statusSumber';
import { nilaiExit, type ExitPosisi } from './kantor/sinyalExit';
import { hitungPutusan } from './kantor/putusan';
import { susunRencana, bacaDaftarBiaya, konsulRencana, angka as angkaRp } from './kantor/rencanaAnggaran';
import { HistorySinyal, type StatusH, type Profil } from './kantor/historySinyal';
import { telegramKirim } from './kantor/telegram';
import { HermesBridge } from './kantor/hermes';
import { slidesCli } from './kantor/slides';
import { WaJanji, WaReader, waLoginCli, waLogoutCli, waLinked, waNomor, akunCrm, AkunWa } from './kantor/wa';
import { FreeLlm } from './kantor/freeLlm';
import { ambilEkstra, ambilAnalis, ambilSentimen, ambilMusiman, bacaInsight, buatInsight, ambilArusKas, ambilTrenFund, ambilAksi, petaLaba } from './kantor/sahamEkstra';
import { spawn } from 'child_process';
import os from 'os';

const config = loadConfig();
mulaiRiwayatNotif(config.dataDir);
// Dua AI bernama Hana → penasihat keuangan jadi Laras (HR tetap Hana).
gantiNamaPenasihat(config.hermesHome, process.env.KANTOR_CONFIG || path.join(process.env.KANTOR_ROOT || process.cwd(), 'kantor.config.json'), config.agents as any);

// Daftar AI (nama & peran) dari profil Hermes + nama tampilan di kantor.config.json.
const hermesProfiles = new HermesBridge(config.hermesHome, config.kanbanDbPath, config.hermesBin);
let rosterCache: { at: number; list: Anggota[] } = { at: 0, list: [] };
const roster = (): Anggota[] => {
    if (Date.now() - rosterCache.at < 15_000) return rosterCache.list;
    const list = hermesProfiles.listProfiles().map((p) => {
        const o = config.agents[p.id] || {};
        return { id: p.id, nama: o.name || p.displayName || p.id, peran: o.title || PERAN_AI[p.id] || p.title || '', deskripsi: o.role || p.description || '' };
    });
    rosterCache = { at: Date.now(), list };
    return list;
};
const kuotaBerat = new KuotaBerat(config.dataDir, config.berat.model, config.berat.perHari);

// Mode uji: `node kantor-server.js --uji-pencatat` → tampilkan transaksi yang AKAN dicatat, tanpa menulis apa pun.
const tradingDeskDir = process.env.TRADER_DESK || path.join(os.homedir(), 'trader-desk');
const tradingArg = process.argv.indexOf('--trading');
if (process.argv.includes('--baca-mutasi')) {
    // Proses terpisah untuk membaca PDF mutasi: kalau pembaca PDF macet/crash, server utama tetap hidup.
    // PDF masuk lewat stdin (tidak ditulis ke disk), kata sandi lewat env. Hasil ditulis setelah penanda.
    const potong: Buffer[] = [];
    process.stdin.on('data', (c: Buffer) => potong.push(c));
    process.stdin.on('end', async () => {
        let out: any;
        try { const { halaman } = await bacaPdf(Buffer.concat(potong), process.env.MUTASI_SANDI || ''); out = { ok: true, halaman }; }
        catch (e: any) { out = { ok: false, error: String(e?.message || e), butuhSandi: !!e?.butuhSandi }; }
        process.stdout.write(`\n@@MUTASI@@${JSON.stringify(out)}`, () => process.exit(0));
    });
} else if (process.argv.includes('--cek-fundamental')) {
    // Diagnosa: node kantor-server.js --cek-fundamental AAPL
    const sy = (process.argv[process.argv.indexOf('--cek-fundamental') + 1] || 'AAPL').toUpperCase();
    (async () => {
        try { const { _cek, ...f } = await fundamentalNasdaq(sy, null); console.log(`✅ Fundamental ${sy} (Nasdaq):`, JSON.stringify(f)); console.log('   baris terbaca:', JSON.stringify(_cek)); } catch (e: any) { console.log(`❌ Fundamental ${sy}: ${e?.message || e}`); }
        try { const p = await nasdaqProfil(sy); console.log(`✅ Profil: ${p.nama} · ${p.situs} · ${p.deskripsi.slice(0, 120)}…`); } catch (e: any) { console.log(`❌ Profil: ${e?.message || e}`); }
        process.exit(0);
    })();
} else if (process.argv.includes('--cek-harga')) {
    const i = process.argv.indexOf('--cek-harga');
    cekHargaCli((process.argv[i + 1] || 'AAPL').toUpperCase()).then(() => process.exit(0));
} else if (tradingArg >= 0) {
    // Dipanggil oleh Hermes (AI) atau pemilik: node kantor-server.js --trading <perintah> ...
    const desk = new TradingDesk(config.dataDir, kabarAntre(config.dataDir, 'trading'), tradingDeskDir);
    tradingCli(desk, process.argv.slice(tradingArg + 1))
        .then((out) => { console.log(out); process.exit(0); })
        .catch((e) => { console.error('GAGAL:', e?.message || e); process.exit(1); });
} else if (process.argv.includes('--tanya')) {
    // Dipakai Joni (Telegram): anggota menjawab sebagai PESAN TERPISAH di Telegram, berlabel nama tebal.
    //   node kantor-server.js --tanya <profil|nama> [--berat] [--file <path>]... [--tanpa-kirim] "<pesan lengkap>"
    (async () => {
        const a = process.argv.slice(process.argv.indexOf('--tanya') + 1);
        const siapa = String(a.shift() || '');
        let berat = false; let kirim = true; const files: string[] = []; const teks: string[] = [];
        while (a.length) {
            const x = a.shift()!;
            if (x === '--berat') berat = true;
            else if (x === '--tanpa-kirim') kirim = false;
            else if (x === '--file' && a.length) files.push(a.shift()!);
            else teks.push(x);
        }
        const r = roster();
        const ai = r.find((x) => x.id === siapa || x.nama.toLowerCase() === siapa.toLowerCase());
        if (!ai || !teks.join(' ').trim()) {
            console.error(`Pakai: --tanya <profil|nama> [--berat] [--file path] "pesan". Anggota: ${r.map((x) => `${x.id}(${x.nama})`).join(', ')}`);
            process.exit(1);
        }
        let catatan = '';
        if (berat && !kuotaBerat.ambil()) { berat = false; catatan = `\n\n(kuota model berbayar hari ini habis: ${kuotaBerat.perHari}×, dikerjakan dengan model gratis)`; }
        const ada = files.filter((f) => fs.existsSync(f));
        const prompt = [
            `[Pesan dari ${config.ownerName} lewat Telegram, diteruskan oleh Joni (kepala kantor). Telegram dipakai seperti grup kantor.]`,
            teks.join(' '),
            ada.length ? `\nFile terlampir (bisa kamu baca di komputer ini):\n${ada.map((f) => `- ${path.resolve(f)}`).join('\n')}` : '',
            `\nBalas sebagai ${ai.nama} (${ai.peran}) dalam Bahasa Indonesia, singkat & jelas. Kalau diminta mengerjakan sesuatu, kerjakan dengan alat/skill-mu lalu laporkan hasilnya.`
        ].join('\n');
        const label = `${ai.nama} · ${ai.peran}${berat ? ' ⚡' : ''}`;
        let out: string; let ok = true;
        try {
            out = await sambilMengetik(config.hermesHome, () => hermesSekali(jalankanHermes, config.hermesBin, ai.id, prompt, berat ? config.berat.model : undefined));
            out = (out || '(tidak ada jawaban)') + catatan;
        } catch (e: any) { out = `⚠️ Gagal menjawab: ${String(e?.message || e).slice(0, 300)}`; ok = false; }
        const terkirim = kirim && await telegramSebagai(config.hermesHome, label, out);
        if (terkirim) console.log(`[SUDAH TERKIRIM ke ${config.ownerName} sebagai pesan ${ai.nama}. JANGAN diulang di balasanmu.]\nIsi jawaban ${ai.nama} (untuk konteks / diteruskan ke anggota lain):\n${out}`);
        else console.log(`**${label}**\n${out}`);
        process.exit(ok ? 0 : 1);
    })();
} else if (process.argv.includes('--catat')) {
    // Dipakai Uang: node kantor-server.js --catat --jenis Keluar --nominal 20000 --akun BCA --kategori "Makan & Minum" --pihak "Nasi goreng" [--ket ..] [--tanggal YYYY-MM-DD]
    const a = process.argv.slice(process.argv.indexOf('--catat') + 1);
    const opt = (k: string) => { const i = a.indexOf(`--${k}`); return i >= 0 ? a[i + 1] : undefined; };
    new Pencatat(config.pencatat, config.hermesHome, config.dataDir, async () => undefined)
        .tambahManual({ jenis: opt('jenis') || 'Keluar', nominal: Number(opt('nominal')), akun: opt('akun') || 'Cash', kategori: opt('kategori'), pihak: opt('pihak'), keterangan: opt('ket'), tanggal: opt('tanggal'), jam: opt('jam') })
        .then((t) => { console.log(`✅ Tercatat: ${t.jenis} Rp${t.n.toLocaleString('id-ID')} · ${t.bank} · ${t.kat}${t.pihak ? ` · ${t.pihak}` : ''} (${t.d} ${t.t})`); process.exit(0); })
        .catch((e) => { console.error('GAGAL:', e?.message || e); process.exit(1); });
} else if (process.argv.includes('--wa-login')) {
    // Tautkan WhatsApp (hanya-baca) dengan kode: node kantor-server.js --wa-login 628xxxx
    waLoginCli(config.dataDir, process.argv[process.argv.indexOf('--wa-login') + 1])
        .then((out) => { console.log(out); process.exit(0); })
        .catch((e) => { console.error('GAGAL:', e?.message || e); process.exit(1); });
} else if (process.argv.includes('--wa-pair')) {
    // Dipanggil server dari halaman CRM: node kantor-server.js --wa-pair nasabah 628xxxx → baris "KODE:xxxxxxxx" lalu "OK:…" / "GAGAL:…".
    const i = process.argv.indexOf('--wa-pair');
    const akun = (process.argv[i + 1] === 'nasabah' ? 'nasabah' : 'utama') as AkunWa;
    waLoginCli(config.dataDir, process.argv[i + 2], akun, (kode) => console.log(`KODE:${kode}`))
        .then((out) => { console.log(`OK:${out}`); process.exit(0); })
        .catch((e) => { console.log(`GAGAL:${e?.message || e}`); process.exit(1); });
} else if (process.argv.includes('--wa-reader')) {
    // Proses terpisah untuk WhatsApp: kalau modul WhatsApp crash, kantor tetap jalan. Kabarnya lewat antrean → chat aplikasi.
    const notify = kabarAntre(config.dataDir);
    const llm = new FreeLlm({
        apiKey: config.openRouterApiKey, baseUrl: config.openRouterBaseUrl, model: config.model,
        dailyLimit: 60, perMinuteLimit: 4, dataDir: path.join(config.dataDir, 'wa'), backups: config.llmBackups
    });
    fs.mkdirSync(path.join(config.dataDir, 'wa'), { recursive: true });
    const kal = new Kalender(config.hermesHome, config.dataDir, notify);
    const janji = new WaJanji(config.dataDir, () => (llm.enabled || config.llmBackups.length ? llm : null), kal, notify, { abaikan: config.whatsapp.abaikan.map((n) => n.replace(/^0/, '62')) });
    // Dua nomor dalam satu proses: nomor pegawai (catat janji ke Kalender) + nomor nasabah (CRM). Tanpa nomor nasabah, CRM memakai nomor utama.
    const crmAkun = akunCrm(config.dataDir);
    const abaikan = config.whatsapp.abaikan.map((n) => n.replace(/^0/, '62'));
    if (waLinked(config.dataDir, 'utama')) new WaReader(config.dataDir, janji, notify, { grup: config.whatsapp.grup, abaikan, akun: 'utama', crm: crmAkun === 'utama' }).start();
    if (crmAkun === 'nasabah') new WaReader(config.dataDir, janji, notify, { grup: false, abaikan, akun: 'nasabah', crm: true, catatJanji: false }).start();
} else if (process.argv.includes('--wa-logout')) {
    console.log(waLogoutCli(config.dataDir));
    process.exit(0);
} else if (process.argv.includes('--slides')) {
    // Dipakai Putri (Editor · Presentasi): node kantor-server.js --slides buat kerangka.md
    slidesCli(config.hermesHome, process.argv.slice(process.argv.indexOf('--slides') + 1))
        .then((out) => { console.log(out); process.exit(0); })
        .catch((e) => { console.error('GAGAL:', e?.message || e); process.exit(1); });
} else if (process.argv.includes('--keuangan')) {
    // Dipakai agen Keuangan: node kantor-server.js --keuangan ringkasan [YYYY-MM]
    (async () => {
        const i = process.argv.indexOf('--keuangan');
        const ym = /^\d{4}-\d{2}$/.test(process.argv[i + 2] || '') ? process.argv[i + 2] : new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 7);
        try {
            const p = new Pencatat({ ...config.pencatat, enabled: true }, config.hermesHome, config.dataDir, async () => undefined);
            const r = await p.report(true);
            console.log(ringkasanKeuangan(r.transaksi, ym));
            process.exit(0);
        } catch (e: any) { console.error('GAGAL:', e?.message || e); process.exit(1); }
    })();
} else if (process.argv.includes('--uji-pencatat')) {
    (async () => {
        const p = new Pencatat({ ...config.pencatat, enabled: true }, config.hermesHome, config.dataDir, async () => undefined);
        if (!config.pencatat.spreadsheetId) { console.log('pencatat.spreadsheetId belum diisi di kantor.config.json'); process.exit(1); }
        try {
            const { rows, skipped } = await p.collect(true);
            console.log(`\nAkan dicatat: ${rows.length} transaksi (diabaikan: ${skipped} email bukan transaksi/sudah tercatat)\n`);
            for (const r of rows) console.log(`${r.tanggal} ${r.jam.padEnd(5)} ${r.bank.padEnd(7)} ${r.jenis.padEnd(14)} ${String(r.nominal ?? '?').padStart(10)}  ${r.pihak.slice(0, 28).padEnd(28)} ${r.kategori.padEnd(20)} ${r.status}`);
            process.exit(0);
        } catch (e: any) { console.error('GAGAL:', e?.message || e); process.exit(1); }
    })();
} else {
    startServer();
}

/** Jalankan pembaca WhatsApp sebagai proses anak; hidupkan ulang kalau mati (jeda makin lama). */
let ulangWa: () => void = () => { if (config.whatsapp.enabled) startWaChild(); };
function startWaChild() {
    let fails = 0;
    let current: ReturnType<typeof spawn> | null = null;
    let jeda: NodeJS.Timeout | null = null;
    let sengaja = false;
    process.once('exit', () => current?.kill());
    // Dipakai halaman CRM setelah menautkan / melepas nomor: hidupkan ulang pembaca sekarang juga.
    ulangWa = () => { fails = 0; if (jeda) { clearTimeout(jeda); jeda = null; } if (current) { sengaja = true; current.kill(); } else run(); };
    const run = () => {
        if (!waLinked(config.dataDir, 'utama') && !waLinked(config.dataDir, 'nasabah')) { console.log('[WA] Belum ada nomor yang ditautkan. Pembaca WhatsApp mati.'); return; }
        const started = Date.now();
        const child = spawn(process.execPath, [process.argv[1], '--wa-reader'], { stdio: 'inherit', env: process.env });
        current = child;
        child.on('exit', (code, signal) => {
            current = null;
            if (sengaja) { sengaja = false; jeda = setTimeout(run, 1500); return; }
            if (Date.now() - started > 10 * 60_000) fails = 0;
            fails++;
            const wait = Math.min(30 * 60_000, 15_000 * 2 ** Math.min(fails, 7));
            console.warn(`[WA] Proses WhatsApp berhenti (${signal || code}). Dicoba lagi dalam ${Math.round(wait / 60_000) || 1} menit.`);
            jeda = setTimeout(run, wait);
        });
    };
    run();
}

function startServer() {
// Jaring pengaman: janji (promise) yang gagal tanpa ditangkap dicatat saja, jangan sampai mematikan seluruh kantor.
process.on('unhandledRejection', (e: any) => console.warn('[Kantor] unhandledRejection:', e?.stack || e?.message || e));
const auth = new KantorAuth(config.dataDir, config.password);
OfficeRoom.config = config;
OfficeRoom.auth = auth;

if (auth.generated) {
    console.warn(`[Kantor] KANTOR_PASSWORD belum diisi. Kata sandi dibuat otomatis, lihat: ${path.join(config.dataDir, 'kantor-password.txt')}`);
}

const app = express();
app.set('trust proxy', true);
// Catatan & berkas butuh batas lebih besar; route lain tetap 32 KB.
app.use(['/api/kantor/catatan', '/api/kantor/berkas'], express.json({ limit: '12mb' }));
app.use('/api/kantor/keuangan/mutasi/terapkan', express.json({ limit: '2mb' }));
app.use(['/api/kantor/keuangan/mutasi-json', '/api/kantor/keuangan/mutasi-antre-json'], express.json({ limit: '30mb' }));
app.use('/api/kantor/crm', express.json({ limit: '3mb' }));
app.use(['/api/kantor/studio-video', '/api/kantor/studio-agen'], express.json({ limit: '4mb' }));
app.use(express.json({ limit: '32kb' }));
// Kompres jawaban JSON besar (mis. data 500 saham ±1 MB → ±150 KB): jauh lebih cepat di jaringan HP.
app.use('/api', (req, res, next) => {
    if (!/\bgzip\b/.test(String(req.headers['accept-encoding'] || ''))) return next();
    const asli = res.json.bind(res);
    res.json = ((body: any) => {
        const teks = JSON.stringify(body);
        if (teks.length < 4096) return asli(body);
        const z = zlib.gzipSync(teks, { level: 5 });
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Content-Encoding', 'gzip');
        res.setHeader('Vary', 'Accept-Encoding');
        return res.end(z);
    }) as any;
    next();
});

// CORS: supaya tampilan di Vercel boleh memanggil server ini.
app.use('/api/kantor', (req, res, next) => {
    const origin = String(req.headers.origin || '');
    const allowAll = config.allowedOrigins.includes('*');
    if (origin && (allowAll || config.allowedOrigins.includes(origin))) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Vary', 'Origin');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Pdf-Sandi');
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    }
    if (req.method === 'OPTIONS') { res.status(204).end(); return; }
    next();
});

// Penanda bahwa ini server Kantor Virtual (tanpa data apa pun).
app.get('/api/kantor/ping', (_req, res) => {
    res.json({ ok: true, kantor: true, office: config.officeName });
});

app.post('/api/kantor/login', (req, res) => {
    const ip = String(req.ip || req.socket.remoteAddress || 'unknown');
    const result = auth.login(req.body?.password, ip);
    if (!result.ok) {
        setTimeout(() => res.status(401).json(result), 800);
        return;
    }
    res.json({ ok: true, token: result.token, office: config.officeName, owner: config.ownerName });
});

const requireToken: express.RequestHandler = (req, res, next) => {
    const header = String(req.headers.authorization || '');
    const token = header.startsWith('Bearer ') ? header.slice(7) : '';
    if (!auth.verify(token)) { res.status(401).json({ ok: false, error: 'Perlu login.' }); return; }
    next();
};

app.get('/api/kantor/status', requireToken, (_req, res) => {
    const room = OfficeRoom.getActiveRoom();
    if (!room) {
        res.status(503).json({ ok: false, error: 'Kantor belum siap.' });
        return;
    }
    res.json({ ok: true, ...room.statusPayload() });
});

// ── Pusat kabar: pemberitahuan masuk ke chat AI yang bersangkutan di aplikasi (notifikasi HP), Telegram hanya salinan opsional ──
const teleAsli = telegramNotifier(config.hermesHome);
/** AI pengirim ditebak dari nama di awal pesan ("💰 Uang: …"); kalau tidak ada nama, Joni. */
function tebakAi(teks: string) { const awal = teks.slice(0, 60).toLowerCase(); return roster().find((a) => a.id !== 'default' && awal.includes(a.nama.toLowerCase()))?.id || 'default'; }
function kabarDari(aiTetap?: string | (() => string)) {
    return async (teks: string) => {
        const id = typeof aiTetap === 'function' ? aiTetap() : aiTetap || tebakAi(teks);
        const r = roster(); const ai = r.find((a) => a.id === id) || r.find((a) => a.id === 'default') || r[0];
        let masuk = false;
        try { if (ai) { percakapan.pesan(ai.id, ai.id, ai.nama, teks); masuk = true; } } catch (e: any) { console.warn('[Pusat kabar]', e?.message || e); }
        if (!masuk || bacaSaluran(config.dataDir).telegram) await teleAsli(teks);
    };
}

// Laporan keuangan & trading untuk tampilan kantor (wajib login).
const pencatat = new Pencatat(config.pencatat, config.hermesHome, config.dataDir, kabarDari(() => AI_KEU()));
const tradingDesk = new TradingDesk(config.dataDir, kabarDari('trading'), tradingDeskDir);
app.get('/api/kantor/keuangan', requireToken, async (req, res) => {
    try {
        if (req.query.sync === '1') await pencatat.runOnce();
        res.json({ ok: true, ...(await pencatat.report(req.query.sync === '1')) });
    } catch (e: any) {
        res.status(502).json({ ok: false, error: String(e?.message || e) });
    }
});
// ── Catatan (Otak Kantor / Obsidian) ─────────────────────────────────
const catatan = new Catatan(path.resolve(process.env.OBSIDIAN_VAULT_PATH || path.join(os.homedir(), 'otak-kantor')));
const cat = (fn: (req: express.Request) => any): express.RequestHandler => async (req, res) => {
    if (!catatan.ada()) { res.status(404).json({ ok: false, error: 'Otak Kantor belum tersambung di VPS (jalankan atur-otak.sh).' }); return; }
    try { res.json({ ok: true, ...(await fn(req)) }); }
    catch (e: any) { res.status(e?.konflik ? 409 : 400).json({ ok: false, error: String(e?.message || e), konflik: Boolean(e?.konflik) }); }
};
app.get('/api/kantor/catatan/pohon', requireToken, cat(() => ({ pohon: catatan.pohon(), sinkron: catatan.status })));
app.get('/api/kantor/catatan/baca', requireToken, cat((req) => catatan.baca(String(req.query.p || ''))));
app.get('/api/kantor/catatan/cari', requireToken, cat((req) => ({ hasil: catatan.cari(String(req.query.q || '')) })));
app.get('/api/kantor/catatan/berkas', requireToken, (req, res) => {
    try {
        const { abs } = catatan.berkas(String(req.query.p || ''));
        res.setHeader('Cache-Control', 'private, max-age=60');
        res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'"); // SVG tidak boleh menjalankan skrip
        res.sendFile(abs);
    } catch (e: any) { res.status(400).json({ ok: false, error: String(e?.message || e) }); }
});
app.post('/api/kantor/catatan/tulis', requireToken, cat((req) => catatan.tulis(String(req.body?.p || ''), String(req.body?.isi ?? ''), Number(req.body?.mtime) || undefined)));
app.post('/api/kantor/catatan/unggah', requireToken, cat((req) => catatan.unggah(String(req.body?.folder || ''), String(req.body?.nama || ''), String(req.body?.base64 || ''))));
app.post('/api/kantor/catatan/folder', requireToken, cat((req) => catatan.buatFolder(String(req.body?.p || ''))));
app.post('/api/kantor/catatan/pindah', requireToken, cat((req) => catatan.pindah(String(req.body?.dari || ''), String(req.body?.ke || ''))));
app.post('/api/kantor/catatan/buang', requireToken, cat((req) => catatan.buang(String(req.body?.p || ''))));

// ── Berkas: cloud pribadi di VPS (bawaan 5 GB) ─────────────────────────
const berkasDir = path.resolve(process.env.KANTOR_BERKAS_DIR || path.join(os.homedir(), 'berkas-kantor'));
fs.mkdirSync(berkasDir, { recursive: true });
const berkas = new Berkas(berkasDir, Math.max(0.5, Number(process.env.KANTOR_BERKAS_GB || (config as any).berkasKuotaGB || 5)) * 1e9);
const brk = (fn: (req: express.Request) => any): express.RequestHandler => (req, res) => {
    try { res.json({ ok: true, ...fn(req) }); } catch (e: any) { res.status(400).json({ ok: false, error: String(e?.message || e) }); }
};
app.get('/api/kantor/berkas/daftar', requireToken, brk((req) => berkas.daftar(String(req.query.p || ''))));
app.get('/api/kantor/berkas/cari', requireToken, brk((req) => ({ items: berkas.cari(String(req.query.q || '')) })));
app.post('/api/kantor/berkas/folder', requireToken, brk((req) => berkas.buatFolder(String(req.body?.p || ''), String(req.body?.nama || ''))));
app.post('/api/kantor/berkas/pindah', requireToken, brk((req) => berkas.pindah(String(req.body?.dari || ''), String(req.body?.ke ?? ''), req.body?.nama ? String(req.body.nama) : undefined)));
app.post('/api/kantor/berkas/hapus', requireToken, brk((req) => berkas.hapus(String(req.body?.p || ''))));
app.post('/api/kantor/berkas/tautan', requireToken, brk((req) => berkas.tautan(String(req.body?.p || ''), Boolean(req.body?.unduh))));
app.post('/api/kantor/berkas/unggah', requireToken, (req, res) => { berkas.unggah(req, res); });
app.get('/api/kantor/berkas/f/:t/:nama', (req, res) => berkas.kirim(String(req.params.t), res)); // tautan sekali pakai, tanpa login

const anggaran = new AnggaranStore(config.dataDir);
/* Nama Pak Rico di rekening (pengaturan Keuangan) + ownerNames dari config → transfer ke/dari nama ini = pindah dana antar rekening. */
const namaAwalConfig = [...config.pencatat.ownerNames];
const sinkronNamaSendiri = () => { const a = anggaran.get(); config.pencatat.ownerNames = [...new Set([...namaAwalConfig, ...(a.namaSendiri || [])])]; config.pencatat.akunSendiri = a.akun; };
sinkronNamaSendiri();
/* Kategori = anggaran: kategori bawaan (kata kunci dari config) − yang disembunyikan + kategori buatan Pak Rico. Dipakai pencatat, struk, impor mutasi & AI. */
const kategoriAwal = { ...config.pencatat.kategori };
const sinkronKategori = () => {
    const a = anggaran.get(); const sembunyi = new Set(a.kategoriSembunyi || []);
    const baru: Record<string, string[]> = {};
    for (const [k, v] of Object.entries(kategoriAwal)) if (!sembunyi.has(k)) baru[k] = v;
    for (const k of a.kategoriSendiri || []) if (!baru[k] && k !== 'Lainnya' && k !== 'Pendapatan') baru[k] = [k.toLowerCase()];
    // Pos anggaran yang namanya belum jadi kategori tetap ikut jadi kategori, supaya tidak ada batas yang "hilang".
    for (const k of Object.keys(a.batas || {})) if (!baru[k] && k !== 'Lainnya' && k !== 'Pendapatan' && !Object.keys(baru).some((x) => x.toLowerCase() === k.toLowerCase())) baru[k] = [k.toLowerCase()];
    for (const [k, kk] of Object.entries(a.kataKunci || {})) if (baru[k]) baru[k] = [...new Set([...baru[k], ...kk])];
    config.pencatat.kategori = baru;
};
sinkronKategori();
app.get('/api/kantor/keuangan/anggaran', requireToken, (_req, res) => { res.json({ ok: true, ...anggaran.get(), kategori: daftarKategori(), kategoriBawaan: Object.keys(kategoriAwal) }); });
app.post('/api/kantor/keuangan/anggaran', requireToken, (req, res) => {
    const lama = JSON.stringify(anggaran.get().namaSendiri || []);
    const a = anggaran.set(req.body); sinkronNamaSendiri(); sinkronKategori();
    if (JSON.stringify(a.namaSendiri || []) !== lama) void rapikanTransfer();
    res.json({ ok: true, ...a, kategori: daftarKategori(), kategoriBawaan: Object.keys(kategoriAwal) });
});
// Konsultan anggaran: jawaban Pak Rico → rencana per kategori (AI + rumus 50/30/20). Belum mengubah apa pun sampai Pak Rico menekan Setujui.
app.post('/api/kantor/keuangan/rencana', requireToken, async (req, res) => {
    try {
        const b = req.body || {};
        const num = (v: any) => (typeof v === 'number' ? Math.round(v) : angkaRp(String(v ?? '')));
        const gaji = num(b.gaji);
        if (!(gaji >= 100_000)) return res.status(400).json({ ok: false, error: 'Gaji belum terbaca. Tulis misalnya 8,5jt.' });
        const tetap = Array.isArray(b.tetap) ? b.tetap.map((t: any) => ({ nama: String(t?.nama || '').slice(0, 40), nominal: num(t?.nominal) })).filter((t: any) => t.nama && t.nominal > 0).slice(0, 15) : bacaDaftarBiaya(String(b.tetapTeks || ''));
        const riwayat: Record<string, number> = {};
        for (const [k, v] of Object.entries(b.riwayat || {})) { const n = Math.round(Number(v)); if (n > 0) riwayat[String(k).slice(0, 40)] = n; }
        const hasil = await susunRencana({ gaji, tetap, cicilan: num(b.cicilan), targetTabung: b.targetTabung != null && String(b.targetTabung).trim() !== '' ? num(b.targetTabung) : null, danaDarurat: b.danaDarurat != null && String(b.danaDarurat).trim() !== '' ? num(b.danaDarurat) : null, riwayat, kategoriAda: daftarKategori() }, llmRekap());
        res.json({ ok: true, rencana: hasil, tetap });
    } catch (e: any) { res.status(500).json({ ok: false, error: String(e?.message || e) }); }
});
// Revisi lewat ketikan & konsultasi: hanya angka & nama pos yang dikirim ke AI. Tidak menyimpan apa pun (Setujui tetap di tangan Pak Rico).
app.post('/api/kantor/keuangan/rencana/konsul', requireToken, async (req, res) => {
    try {
        const b = req.body || {};
        const gaji = Math.round(Number(b.gaji)) || 0; const pesan = String(b.pesan || '').trim().slice(0, 500);
        if (!(gaji >= 100_000)) return res.status(400).json({ ok: false, error: 'Gaji belum ada di rencana.' });
        if (!pesan) return res.status(400).json({ ok: false, error: 'Tulis dulu perubahan atau pertanyaannya.' });
        const baris = (Array.isArray(b.baris) ? b.baris : []).slice(0, 16).map((x: any) => ({ kategori: String(x?.kategori || '').slice(0, 40), nominal: Math.round(Number(x?.nominal) || 0), jenis: ['kebutuhan', 'keinginan', 'tabungan'].includes(x?.jenis) ? x.jenis : 'keinginan', alasan: x?.alasan ? String(x.alasan).slice(0, 80) : undefined })).filter((x: any) => x.kategori);
        const riwayat: Record<string, number> = {};
        for (const [k, v] of Object.entries(b.riwayat || {})) { const n = Math.round(Number(v)); if (n > 0) riwayat[String(k).slice(0, 40)] = n; }
        const percakapan = (Array.isArray(b.percakapan) ? b.percakapan : []).slice(-6).map((p: any) => ({ dari: p?.dari === 'saya' ? 'saya' as const : 'ai' as const, teks: String(p?.teks || '').slice(0, 500) }));
        res.json({ ok: true, ...(await konsulRencana({ gaji, baris, pesan, riwayat, percakapan, kategoriAda: daftarKategori().filter((k) => k !== 'Lainnya') }, llmRekap())) });
    } catch (e: any) { res.status(500).json({ ok: false, error: String(e?.message || e) }); }
});
app.post('/api/kantor/keuangan/baca-biaya', requireToken, (req, res) => { res.json({ ok: true, tetap: bacaDaftarBiaya(String(req.body?.teks || '')), angka: angkaRp(String(req.body?.teks || '')) }); });
const pocket = new PocketStore(config.dataDir);
const pocketJawab = (res: express.Response, f: () => any) => { try { res.json({ ok: true, ...(f() || {}), pocket: pocket.daftar() }); } catch (e: any) { res.status(400).json({ ok: false, error: String(e?.message || e) }); } };
app.get('/api/kantor/keuangan/pocket', requireToken, (_req, res) => pocketJawab(res, () => ({})));
app.post('/api/kantor/keuangan/pocket', requireToken, (req, res) => pocketJawab(res, () => ({ simpan: pocket.simpan(req.body || {}) })));
app.post('/api/kantor/keuangan/pocket/:id/dana', requireToken, (req, res) => pocketJawab(res, () => ({ simpan: pocket.gerak(String(req.params.id), Number(req.body?.n), String(req.body?.ket || '')) })));
app.post('/api/kantor/keuangan/pocket/:id/hapus', requireToken, (req, res) => pocketJawab(res, () => { pocket.hapus(String(req.params.id)); }));
app.post('/api/kantor/keuangan/tambah', requireToken, async (req, res) => {
    try { res.json({ ok: true, tx: await pencatat.tambahManual(req.body || {}) }); }
    catch (e: any) { res.status(400).json({ ok: false, error: String(e?.message || e) }); }
});
const keuErr = (res: express.Response, e: any) => res.status(400).json({ ok: false, error: String(e?.message || e), butuhSandi: Boolean(e?.butuhSandi) });
app.post('/api/kantor/keuangan/ubah', requireToken, async (req, res) => {
    try {
        if (req.body?.kategori && req.body?.pihak && req.body?.jenis !== 'Masuk') kategoriAi.koreksi(String(req.body.pihak), String(req.body.kategori));
        res.json({ ok: true, ...(await pencatat.ubah(String(req.body?.id || ''), req.body || {})) });
    } catch (e) { keuErr(res, e); }
});
app.post('/api/kantor/keuangan/hapus', requireToken, async (req, res) => {
    try {
        const ids = (Array.isArray(req.body?.ids) ? req.body.ids : [req.body?.id]).map(String).filter(Boolean).slice(0, 500);
        res.json({ ok: true, ...(await pencatat.hapus(ids, path.join(config.dataDir, 'keuangan-terhapus.json'))) });
    } catch (e) { keuErr(res, e); }
});
// Impor PDF mutasi rekening: dibaca di VPS (tidak dikirim ke AI), dicocokkan dengan yang sudah tercatat, lalu ditinjau Pak Rico.
/** Baca PDF di proses anak (batas 60 dtk, memori dibatasi) supaya PDF yang aneh tidak bisa menjatuhkan server. */
function bacaPdfTerpisah(buf: Buffer, sandi: string): Promise<{ halaman: any[] }> {
    return new Promise((resolve, reject) => {
        const anak = spawn(process.execPath, ['--max-old-space-size=384', process.argv[1], '--baca-mutasi'], { env: { ...process.env, MUTASI_SANDI: sandi }, stdio: ['pipe', 'pipe', 'pipe'] });
        let keluar = '', galat = '';
        const batas = setTimeout(() => { anak.kill('SIGKILL'); reject(new Error('Membaca PDF terlalu lama (>60 detik). Coba PDF untuk periode yang lebih pendek.')); }, 60_000);
        anak.stdout.on('data', (c: Buffer) => { keluar += c.toString(); if (keluar.length > 20e6) anak.kill('SIGKILL'); });
        anak.stderr.on('data', (c: Buffer) => { galat = (galat + c.toString()).slice(-2000); });
        anak.on('error', (e) => { clearTimeout(batas); reject(e); });
        anak.on('close', (kode) => {
            clearTimeout(batas);
            const i = keluar.lastIndexOf('@@MUTASI@@');
            if (i < 0) { console.warn('[Mutasi] pembaca PDF berhenti', kode, galat.slice(-500)); reject(new Error('Pembaca PDF berhenti saat membaca berkas ini (format PDF tidak biasa). Coba unduh ulang e-statement-nya dari m-banking, lalu impor lagi.')); return; }
            try {
                const j = JSON.parse(keluar.slice(i + 10));
                if (j.ok) resolve({ halaman: j.halaman }); else { const e: any = new Error(j.error); e.butuhSandi = j.butuhSandi; reject(e); }
            } catch { reject(new Error('Hasil pembaca PDF tidak terbaca.')); }
        });
        anak.stdin.on('error', () => undefined);
        anak.stdin.end(buf);
    });
}
async function prosesMutasi(buf: Buffer, akunMinta: string, sandi: string) {
    if (!Buffer.isBuffer(buf) || buf.length < 100 || buf.subarray(0, 5).toString() !== '%PDF-') throw new Error('Berkas bukan PDF.');
    const { halaman } = await bacaPdfTerpisah(buf, sandi);
    const pola = polaAnonim(halaman as any);
    const akun = String(akunMinta || '').trim().slice(0, 30) || deteksiBank(halaman as any, anggaran.get().akun);
    if (!akun) { const e: any = new Error('Bank PDF ini tidak terdeteksi otomatis. Pilih banknya.'); e.butuhAkun = true; e.pola = pola; throw e; }
    const hasil: any = urai(halaman, akun); hasil.pola = pola;
    let ada: any[] = [];
    try { ada = (await pencatat.report(true)).transaksi; } catch (e: any) { hasil.peringatan.push(`Belum bisa mengecek transaksi yang sudah tercatat (${e?.message || e}) — semua ditandai baru.`); }
    // Transfer dari/ke nama Pak Rico sendiri = pindah dana antar rekening, bukan pengeluaran/pemasukan.
    for (const t of hasil.transaksi as any[]) if (namaSendiri(`${t.pihak} ${t.ket}`, config.pencatat.ownerNames) && !(t.jenis === 'Keluar' && topUpDompet(`${t.pihak} ${t.ket}`, anggaran.get().akun))) t.arah = t.jenis;
    const c = cocokkan(akun, hasil.transaksi, ada, hasil.periode);
    const rules = config.pencatat.kategori;
    return {
        ok: true, ...hasil, akun,
        transaksi: await pencatat.lengkapiKategori(c.hasil.map((t: any) => t.arah
            ? { ...t, jenis: 'Antar Rekening', kategori: t.arah === 'Masuk' ? KAT_TRANSFER_MASUK : KAT_TRANSFER_KELUAR }
            : { ...t, kategori: t.jenis === 'Masuk' ? 'Pendapatan' : kategoriOf(`${t.pihak} ${t.ket}`, rules) })),
        lebih: c.lebih,
        saldoTercatat: anggaran.get().saldo?.[akun] || null
    };
}
app.post('/api/kantor/keuangan/mutasi', requireToken, express.raw({ type: () => true, limit: '20mb' }), async (req, res) => {
    try { res.json(await prosesMutasi(req.body as Buffer, String(req.query.akun || ''), String(req.headers['x-pdf-sandi'] || ''))); } catch (e) { keuErr(res, e); }
});
/* Antrean: banyak PDF sekaligus, dibaca di belakang layar, dikabari saat siap ditinjau. */
const antreMutasi = new AntreMutasi(config.dataDir, prosesMutasi, (t) => { void kabarDari(AI_KEU())(t).catch(() => undefined); });
const keuErrAntre = (res: express.Response, e: any) => res.status(400).json({ ok: false, error: String(e?.message || e) });
app.post('/api/kantor/keuangan/mutasi-antre', requireToken, express.raw({ type: () => true, limit: '20mb' }), (req, res) => {
    try { res.json({ ok: true, item: antreMutasi.tambah(req.body as Buffer, String(req.query.nama || ''), String(req.query.akun || ''), String(req.headers['x-pdf-sandi'] || '')) }); } catch (e) { keuErrAntre(res, e); }
});
app.post('/api/kantor/keuangan/mutasi-antre-json', requireToken, (req, res) => {
    try { res.json({ ok: true, item: antreMutasi.tambah(Buffer.from(String(req.body?.pdf || ''), 'base64'), String(req.body?.nama || ''), String(req.body?.akun || ''), String(req.body?.sandi || '')) }); } catch (e) { keuErrAntre(res, e); }
});
app.get('/api/kantor/keuangan/mutasi-antre', requireToken, (_req, res) => { res.json({ ok: true, items: antreMutasi.daftar() }); });
app.get('/api/kantor/keuangan/mutasi-antre/:id', requireToken, (req, res) => { try { res.json({ ok: true, item: antreMutasi.ambil(String(req.params.id)) }); } catch (e) { keuErrAntre(res, e); } });
app.post('/api/kantor/keuangan/mutasi-antre/:id/:aksi', requireToken, (req, res) => {
    try {
        const id = String(req.params.id), aksi = String(req.params.aksi);
        if (aksi === 'ulangi') res.json({ ok: true, item: antreMutasi.ulangi(id, { sandi: req.body?.sandi, akun: req.body?.akun }) });
        else if (aksi === 'selesai') { antreMutasi.tandaiDisimpan(id); res.json({ ok: true }); }
        else if (aksi === 'hapus') { antreMutasi.hapus(id); res.json({ ok: true }); }
        else throw new Error('Aksi tidak dikenal.');
    } catch (e) { keuErrAntre(res, e); }
});
/** Cadangan: PDF dikirim sebagai JSON base64 — untuk jaringan/proksi yang memutus unggahan berkas mentah. */
app.post('/api/kantor/keuangan/mutasi-json', requireToken, async (req, res) => {
    try { res.json(await prosesMutasi(Buffer.from(String(req.body?.pdf || ''), 'base64'), String(req.body?.akun || ''), String(req.body?.sandi || ''))); } catch (e) { keuErr(res, e); }
});
app.post('/api/kantor/keuangan/mutasi/terapkan', requireToken, async (req, res) => {
    try {
        const akun = String(req.body?.akun || '').trim().slice(0, 30);
        if (!akun) throw new Error('Akun kosong');
        const tambah = (Array.isArray(req.body?.tambah) ? req.body.tambah : []).slice(0, 2000).map((x: any) => ({
            id: String(x.id || ''), tanggal: x.tanggal, jam: '00:00', akun, jenis: x.jenis === 'Masuk' ? 'Masuk' : x.jenis === 'Antar Rekening' ? 'Antar Rekening' : 'Keluar',
            nominal: x.nominal, pihak: x.pihak, kategori: x.kategori, keterangan: x.keterangan
        })).filter((x: any) => /^mutasi-[0-9a-f]{14}$/.test(x.id));
        const out: any = { ditambah: 0, dihapus: 0 };
        if (tambah.length) Object.assign(out, await pencatat.tambahBanyak(tambah, 'Mutasi'));
        const hapus = (Array.isArray(req.body?.hapus) ? req.body.hapus : []).map(String).filter(Boolean).slice(0, 500);
        if (hapus.length) Object.assign(out, await pencatat.hapus(hapus, path.join(config.dataDir, 'keuangan-terhapus.json')));
        // Catatan salah ketik → diganti versi mutasi (mutasi dianggap benar).
        const ganti = (Array.isArray(req.body?.ganti) ? req.body.ganti : []).slice(0, 500).map((x: any) => ({
            id: String(x?.id || ''), tanggal: String(x?.tanggal || ''), akun, jenis: ['Masuk', 'Keluar', 'Antar Rekening'].includes(x?.jenis) ? x.jenis : 'Keluar',
            nominal: Number(x?.nominal), pihak: String(x?.pihak || ''), kategori: String(x?.kategori || 'Lainnya'), keterangan: String(x?.keterangan || '')
        })).filter((x: any) => x.id);
        if (ganti.length) Object.assign(out, await pencatat.gantiDariMutasi(ganti));
        // Tercatat di rekening ini tapi tidak ada di mutasi → dipindah ke rekening lain (mis. Cash).
        const pindah = (Array.isArray(req.body?.pindah) ? req.body.pindah : []).slice(0, 500).map((x: any) => ({ id: String(x?.id || ''), akun: String(x?.akun || '').trim() })).filter((x: any) => x.id && x.akun && x.akun !== akun);
        if (pindah.length) Object.assign(out, await pencatat.pindahAkun(pindah));
        // Pasangan transfer otomatis yang terbukti ada di mutasi → disahkan dengan tanggal dari mutasi.
        const sahkan = (Array.isArray(req.body?.sahkan) ? req.body.sahkan : []).slice(0, 500).map((x: any) => ({ id: String(x?.id || ''), tanggal: String(x?.tanggal || '') }));
        if (sahkan.length) Object.assign(out, await pencatat.sahkan(sahkan));
        setTimeout(() => void rapikanTransfer(), 5_000);
        const sd = req.body?.saldo;
        if (sd && Number.isFinite(Number(sd.nilai)) && /^\d{4}-\d{2}-\d{2}$/.test(String(sd.tanggal || ''))) { anggaran.setSaldo(akun, Number(sd.nilai), String(sd.tanggal)); out.saldo = true; }
        res.json({ ok: true, ...out });
    } catch (e) { keuErr(res, e); }
});
app.post('/api/kantor/keuangan/baca', requireToken, async (req, res) => {
    try {
        const a = anggaran.get();
        const r = await bacaTransaksi(OfficeRoom.sharedLlm(), String(req.body?.teks || ''), a.akun, Object.keys(config.pencatat.kategori).concat(['Lainnya']));
        res.json({ ok: true, draf: r });
    } catch (e: any) { res.status(400).json({ ok: false, error: String(e?.message || e) }); }
});
const kalender = new Kalender(config.hermesHome, config.dataDir, kabarDari(() => (roster().some((a) => a.id === 'sekretaris') ? 'sekretaris' : 'default')));
const priceCache = new Map<string, { at: number; p: number }>();
app.get('/api/kantor/trading', requireToken, async (_req, res) => {
    const st = tradingDesk.load();
    // Harga terkini posisi terbuka (cache 2 menit, gagal = dilewati)
    const positions = await Promise.all(st.positions.map(async (p) => {
        let price: number | null = null;
        const c = priceCache.get(p.symbol);
        if (c && Date.now() - c.at < 120_000) price = c.p;
        else { try { price = await fetchPrice(p.symbol); priceCache.set(p.symbol, { at: Date.now(), p: price }); } catch { /* */ } }
        return { ...p, price, pnl: price && p.shares ? Math.round((price - p.entry) * p.shares * 100) / 100 : null };
    }));
    // Laporan tim hari ini (Nina, Raka, Sari)
    const laporanDir = path.join(tradingDeskDir, 'laporan');
    let laporan: Array<{ nama: string; tanggal: string; isi: string }> = [];
    try {
        const files = fs.readdirSync(laporanDir).filter((f) => f.endsWith('.md')).sort().reverse();
        const latest = files[0]?.slice(0, 10);
        laporan = files.filter((f) => f.startsWith(latest)).map((f) => ({
            nama: f.slice(11, -3), tanggal: latest, isi: fs.readFileSync(path.join(laporanDir, f), 'utf8').slice(0, 4000)
        }));
    } catch { /* belum ada */ }
    res.json({ ok: true, capital: st.capital, riskPct: st.riskPct, positions, plans: st.plans, history: st.history.slice(-30), watchlist: st.watchlist, laporan });
});
// ── Chat ala WhatsApp dengan AI Hermes (pribadi & grup) ─────────────
const papan = new Papan(config.dataDir);
papan.namaAi = (id) => roster().find((a) => a.id === id)?.nama;
const percakapan = new Percakapan(config.dataDir, config.hermesBin, config.ownerName, roster, () => OfficeRoom.sharedLlm(), kuotaBerat);
// Otak berat dari langganan Claude Pak Rico (claude -p resmi, Pak Rico login sendiri di VPS). Hanya untuk tugas berat.
pasangBrowserIdle({ app, requireToken, dataDir: config.dataDir });
const claudeLangganan = new ClaudeLangganan(config.dataDir, config.hermesHome);
percakapan.claude = claudeLangganan;
app.get('/api/kantor/claude-langganan', requireToken, (_req, res) => { res.json({ ok: true, ...claudeLangganan.status() }); });
app.post('/api/kantor/claude-langganan/mode', requireToken, express.json(), (req, res) => { try { claudeLangganan.aturMode(String(req.body?.mode || '') as any); res.json({ ok: true, ...claudeLangganan.status() }); } catch (e: any) { res.status(400).json({ ok: false, error: String(e?.message || e) }); } });
const memoriTim = new MemoriTim(config.hermesHome, () => roster().map((a) => ({ id: a.id, nama: a.nama })), () => percakapan.router?.lindungi() ?? false);
percakapan.ingatanRekan = (ai, teks) => memoriTim.rekan(ai, teks);
percakapan.papan = papan;
app.get('/api/kantor/chat', requireToken, (_req, res) => { res.json({ ok: true, thread: percakapan.daftar() }); });
app.get('/api/kantor/chat/:id', requireToken, (req, res) => { res.json({ ok: true, ...percakapan.thread(String(req.params.id), Number(req.query.v) || undefined) }); });
percakapan.berkasRoot = berkas.root;
// ── Chat ala Hermes: pustaka berkas bersama, profil AI (instruksi, skill, otak), Stop, sesi baru, cari ──
const pustaka = new Pustaka(config.dataDir, berkas.root);
const profilAi = new ProfilAi(config.dataDir, config.hermesHome);
percakapan.pustaka = pustaka; percakapan.profil = profilAi;
setInterval(() => pustaka.pindai(), 6 * 3600_000).unref();
const aiAda = (id: string) => roster().some((a) => a.id === id);
app.post('/api/kantor/chat/:id/stop', requireToken, (req, res) => { res.json({ ok: true, dihentikan: percakapan.hentikan(String(req.params.id)) }); });
app.post('/api/kantor/chat/:id/sesi-baru', requireToken, (req, res) => { try { percakapan.sesiBaru(String(req.params.id)); res.json({ ok: true }); } catch (e: any) { res.status(400).json({ ok: false, error: String(e?.message || e) }); } });
app.get('/api/kantor/chat-cari', requireToken, (req, res) => { const q = String(req.query.q || '').slice(0, 100); res.json({ ok: true, hasil: percakapan.cariSemua(q), sesi: hermesPlus.sesi.cari(q, 8) }); });
app.get('/api/kantor/pustaka', requireToken, (req, res) => {
    const nama = (id: string) => roster().find((a) => a.id === id)?.nama || id;
    res.json({ ok: true, total: pustaka.jumlah(), item: pustaka.cari(String(req.query.q || '').slice(0, 100), 80).map((x) => ({ ...x, dariNama: x.dari === 'owner' ? config.ownerName : nama(x.dari) })) });
});
app.get('/api/kantor/ai/:id/profil', requireToken, (req, res) => {
    const id = String(req.params.id); const a = roster().find((x) => x.id === id);
    if (!a) { res.status(404).json({ ok: false, error: 'AI tidak ditemukan.' }); return; }
    const kerja = (papan.daftar() as any[]).filter((k) => k.ai === id).sort((x, y) => (y.selesai || y.mulai || y.dibuat) - (x.selesai || x.mulai || x.dibuat)).slice(0, 8).map((k) => ({ judul: k.judul, status: k.status, at: k.selesai || k.mulai || k.dibuat }));
    const r = percakapan.router;
    res.json({
        ok: true, id, nama: a.nama, peran: a.peran, deskripsi: a.deskripsi, ...profilAi.info(id), atur: profilAi.atur(id), skill: profilAi.skill(id),
        claudeAda: !!claudeLangganan.boleh(), modelTeks: r?.opsiAi(id) || null,
        opsiTeks: (r?.opsi() || []).map((o) => ({ id: o.id, label: o.label, biaya: o.biaya, ada: o.ada, ket: o.ket })),
        rem: rem.ringkas(id), kerja
    });
});
app.post('/api/kantor/ai/:id/atur', requireToken, (req, res) => {
    const id = String(req.params.id); if (!aiAda(id)) { res.status(404).json({ ok: false, error: 'AI tidak ditemukan.' }); return; }
    const x: any = {}; if (typeof req.body?.instruksi === 'string') x.instruksi = req.body.instruksi; if (req.body?.otak === 'claude' || req.body?.otak === 'hermes') x.otak = req.body.otak;
    res.json({ ok: true, atur: profilAi.simpan(id, x) });
});
app.post('/api/kantor/ai/:id/skill', requireToken, (req, res) => {
    const id = String(req.params.id); if (!aiAda(id)) { res.status(404).json({ ok: false, error: 'AI tidak ditemukan.' }); return; }
    try { res.json({ ok: true, skill: profilAi.simpanSkill(id, { slug: req.body?.slug ? String(req.body.slug) : undefined, nama: String(req.body?.nama || ''), deskripsi: String(req.body?.deskripsi || ''), isi: String(req.body?.isi || '') }) }); }
    catch (e: any) { res.status(400).json({ ok: false, error: String(e?.message || e) }); }
});
app.post('/api/kantor/ai/:id/skill/:slug/hapus', requireToken, (req, res) => {
    const id = String(req.params.id); if (!aiAda(id)) { res.status(404).json({ ok: false, error: 'AI tidak ditemukan.' }); return; }
    try { profilAi.hapusSkill(id, String(req.params.slug)); res.json({ ok: true }); } catch (e: any) { res.status(400).json({ ok: false, error: String(e?.message || e) }); }
});
// ── Fitur ala Hermes: belajar sendiri (usulan skill), ingatan & ringkasan sesi, jadwal, target, perintah /, suara, cadangan berkas ──
const hermesPlus = pasangHermesPlus({ app, requireToken, dataDir: config.dataDir, berkasRoot: berkas.root, ownerName: config.ownerName, percakapan, profil: profilAi, roster, router: () => percakapan.router });
// ── Rem otonomi per AI (pemutus sirkuit + anggaran token) ──
const rem = new Rem(config.dataDir, { jam5: Number(process.env.KANTOR_REM_5JAM) || 200_000, hari: Number(process.env.KANTOR_REM_HARI) || 600_000, minggu: Number(process.env.KANTOR_REM_MINGGU) || 3_000_000 });
percakapan.rem = rem;
rem.onUbah = (ai, lama, baru, sebab) => {
    const nama = roster().find((a) => a.id === ai)?.nama || ai;
    papan.catat({ ai, nama, judul: `Rem otonomi: ${lama} → ${baru}`, detail: sebab, sumber: 'tugas', status: baru === 'henti' ? 'gagal' : 'selesai' });
    if (baru === 'henti' || (baru === 'batasi' && lama !== 'henti')) kabariTelegram(`🛑 Rem otonomi: ${nama} ${baru === 'henti' ? 'DIHENTIKAN sementara' : 'dibatasi'} (${sebab}). Buka Kantor → Tim AI untuk melanjutkan.`).catch(() => undefined);
};
/** R4 · Kartu status AI satu baris (ATM Munder Difflin): sedang apa, model, rem/kuota, galat terakhir, bertanya ke Bapak. */
app.get('/api/kantor/tim-status', requireToken, (_req, res) => {
    const kerja = papan.daftar();
    const keputusan = new Set(hr.st.usulan.filter((u) => u.status === 'menunggu').map(() => ID_JONI));
    res.json({ ok: true, ai: roster().map((a) => {
        const milik = kerja.filter((k) => k.ai === a.id);
        const jalan = milik.filter((k) => k.status === 'proses').sort((x, y) => (y.mulai || y.dibuat) - (x.mulai || x.dibuat))[0];
        const antre = milik.filter((k) => k.status === 'todo').length;
        const akhir = milik.filter((k) => k.status === 'selesai' || k.status === 'gagal').sort((x, y) => (y.selesai || 0) - (x.selesai || 0))[0];
        const r = rem.ringkas(a.id);
        return {
            id: a.id, nama: a.nama, peran: a.peran,
            sedang: jalan ? { judul: jalan.judul, sejak: jalan.mulai || jalan.dibuat } : null, antre,
            terakhir: akhir ? { judul: akhir.judul, status: akhir.status, at: akhir.selesai || akhir.dibuat, galat: akhir.status === 'gagal' ? String(akhir.hasil || '').slice(0, 140) : undefined } : null,
            model: percakapan.router?.opsiAi(a.id) || null, rem: { status: r.status, sebab: r.sebab, hari: r.persen.hari },
            bertanya: keputusan.has(a.id)
        };
    }) });
});
/** R5 · Ingatan tim yang bisa dicari: memories/*.md + SOUL.md semua profil Hermes (hanya dibaca). */
app.get('/api/kantor/memori/cari', requireToken, (req, res) => { res.json({ ok: true, hasil: memoriTim.cari(String(req.query.q || '')) }); });
app.get('/api/kantor/serah', requireToken, (req, res) => { const sejak = Number(req.query.sejak) || 0; res.json({ ok: true, serah: percakapan.serah.filter((x) => x.id > sejak), akhir: percakapan.serah[percakapan.serah.length - 1]?.id || 0 }); });
app.get('/api/kantor/rem', requireToken, (_req, res) => { res.json({ ok: true, ai: roster().map((a) => ({ id: a.id, nama: a.nama, peran: a.peran, ...rem.ringkas(a.id) })) }); });
app.post('/api/kantor/rem/:ai/lanjutkan', requireToken, (req, res) => { rem.lanjutkan(String(req.params.ai)); res.json({ ok: true }); });
app.post('/api/kantor/rem/:ai/anggaran', requireToken, (req, res) => { res.json({ ok: true, anggaran: rem.setAnggaran(String(req.params.ai), req.body || {}) }); });

// ── Keuangan × AI (gotong royong: dikerjakan Uang, Kepala Keuangan) ──
const AI_KEU = () => (roster().some((a) => a.id === 'keuangan') ? 'keuangan' : 'default');
const namaAiKeu = () => roster().find((a) => a.id === AI_KEU())?.nama || 'Uang';
const daftarKategori = () => Object.keys(config.pencatat.kategori).concat(['Lainnya']);
/** Kategori dari nama tenant (QRIS dll.). Yang dikirim ke AI hanya nama tenant. */
const kategoriAi = new KategoriAi(config.dataDir, (prompt, judul, detail) => percakapan.tugas(AI_KEU(), judul, prompt, detail));
pencatat.ingatan = (p) => kategoriAi.dariIngatan(p);
pencatat.tebakKategori = (ps) => kategoriAi.tebak(ps, daftarKategori());
let rapikanJalan = false;
async function rapikanKategori() {
    if (rapikanJalan || !config.pencatat.spreadsheetId) return null;
    rapikanJalan = true;
    try {
        return await papan.jalankan({ ai: AI_KEU(), nama: namaAiKeu(), judul: 'Merapikan kategori transaksi "Lainnya"', detail: 'Menebak kategori dari nama tenant (QRIS/transfer) dan mengingat koreksi Pak Rico.', sumber: 'tugas' },
            () => pencatat.rapikanKategori(), (r) => `${r.diubah} dari ${r.dicek} transaksi dipindah dari "Lainnya".`);
    } catch (e: any) { console.warn('[Kategori AI]', e?.message || e); return null; } finally { rapikanJalan = false; }
}
setTimeout(() => void rapikanKategori(), 6 * 60_000); setInterval(() => void rapikanKategori(), 3 * 3600_000);
let transferJalan = false;
/** Tandai pindah dana antar rekening sendiri pada transaksi yang sudah tercatat (tanpa AI). */
async function rapikanTransfer() {
    if (transferJalan || !config.pencatat.spreadsheetId) return null;
    transferJalan = true;
    try {
        return await papan.jalankan({ ai: AI_KEU(), nama: namaAiKeu(), judul: 'Merapikan transfer antar rekening sendiri', detail: 'Transfer ke/dari nama Pak Rico ditandai sebagai pindah dana, bukan pengeluaran.', sumber: 'tugas' },
            () => pencatat.rapikanTransfer(config.pencatat.ownerNames, anggaran.get().akun), (r) => `${r.diubah} transaksi ditandai sebagai pindah dana antar rekening.`);
    } catch (e: any) { console.warn('[Transfer sendiri]', e?.message || e); return null; } finally { transferJalan = false; }
}
setTimeout(() => void rapikanTransfer(), 4 * 60_000); setInterval(() => void rapikanTransfer(), 30 * 60_000);
app.post('/api/kantor/keuangan/rapikan-kategori', requireToken, async (_req, res) => {
    const r = await rapikanKategori(); res.json({ ok: true, hasil: r, ingatan: kategoriAi.jumlah() });
});
/** Baca struk: foto → draf transaksi (Uang memakai model visi). Foto disimpan di Berkas/Keuangan/Struk/. */
app.post('/api/kantor/keuangan/struk', requireToken, express.raw({ type: () => true, limit: '10mb' }), async (req, res) => {
    try {
        const buf = req.body as Buffer;
        const mime = String(req.headers['content-type'] || '').split(';')[0].trim();
        if (!Buffer.isBuffer(buf) || buf.length < 500 || !/^image\/(jpeg|png|webp)$/.test(mime)) throw new Error('Kirim foto struk (JPG/PNG/WebP).');
        if (!percakapan.router?.visiAda()) throw new Error('Belum ada model yang bisa membaca gambar. Isi GEMINI_API_KEY atau GROQ_API_KEY di server.');
        const a = anggaran.get();
        const bulan = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 7);
        const dir = path.join(berkas.root, 'Keuangan', 'Struk', bulan); fs.mkdirSync(dir, { recursive: true });
        const nama = `struk-${new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 19).replace(/[:T]/g, '-')}.${mime.split('/')[1].replace('jpeg', 'jpg')}`;
        fs.writeFileSync(path.join(dir, nama), buf);
        const ai = AI_KEU(), aiNama = namaAiKeu();
        const hasil = await papan.jalankan({ ai, nama: aiNama, judul: 'Membaca struk belanja', detail: nama, sumber: 'tugas' }, async () => {
            const hariIni = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
            const r = await percakapan.router!.lihat(ai, aiNama, [
                'Ini foto struk/nota belanja. Baca dan jawab HANYA JSON:',
                `{"struk":true/false,"pihak":"nama toko/tenant","tanggal":"YYYY-MM-DD","jam":"HH:MM","total":angka rupiah yang dibayar,"metode":"tunai/QRIS/debit/kartu kredit/e-wallet/tidak tahu","item":[{"nama":"...","jumlah":1,"harga":angka}],"kategori":"salah satu: ${daftarKategori().join(', ')}"}`,
                `Total = jumlah akhir yang dibayar (setelah diskon & pajak). Angka tanpa titik/koma. Tanggal tidak terbaca → ${hariIni}. Bukan struk → {"struk":false}.`
            ].join('\n'), [{ mime, data: buf }], 1200);
            const m = r.teks.match(/\{[\s\S]*\}/); if (!m) throw new Error('Struk tidak terbaca. Coba foto lebih terang dan lurus.');
            const j = JSON.parse(m[0]);
            if (j.struk === false) throw new Error('Foto ini sepertinya bukan struk.');
            const total = Math.round(Number(String(j.total ?? '').replace(/[^\d.]/g, '')) || 0);
            if (!(total > 0)) throw new Error('Total belanja tidak terbaca. Isi nominalnya manual.');
            const pihak = String(j.pihak || '').slice(0, 80);
            let kategori = daftarKategori().find((k) => k.toLowerCase() === String(j.kategori || '').toLowerCase()) || 'Lainnya';
            const ing = kategoriAi.dariIngatan(pihak); if (ing) kategori = ing;
            const metode = String(j.metode || '');
            const akun = /qris|debit|e-?wallet|kartu/i.test(metode) ? (a.akun.find((x: string) => x !== 'Cash') || 'Cash') : 'Cash';
            const item = (Array.isArray(j.item) ? j.item : []).slice(0, 30).map((x: any) => ({ nama: String(x?.nama || '').slice(0, 60), jumlah: Number(x?.jumlah) || 1, harga: Math.round(Number(x?.harga) || 0) }));
            return {
                jenis: 'Keluar', nominal: total, pihak, kategori, akun,
                tanggal: /^\d{4}-\d{2}-\d{2}$/.test(String(j.tanggal || '')) ? j.tanggal : hariIni, jam: /^\d{2}:\d{2}$/.test(String(j.jam || '')) ? j.jam : '',
                keterangan: [metode && metode !== 'tidak tahu' ? metode : '', item.length ? item.slice(0, 4).map((x: any) => x.nama).join(', ') : ''].filter(Boolean).join(' · ').slice(0, 200),
                item, berkas: `Keuangan/Struk/${bulan}/${nama}`, model: r.model
            };
        }, (d: any) => `${d.pihak || 'Struk'} · Rp${d.nominal.toLocaleString('id-ID')} · ${d.kategori}`);
        res.json({ ok: true, draf: hasil, oleh: aiNama });
    } catch (e: any) { res.status(400).json({ ok: false, error: String(e?.message || e) }); }
});
/** Lampiran yang dikirim harus benar-benar berkas di Berkas (cloud pribadi). */
const lampiranValid = (x: any): Lampiran[] => (Array.isArray(x) ? x : []).slice(0, 10).map((l: any) => {
    try { const abs = berkas.lokasi(String(l?.rel || '')); const st = fs.statSync(abs); return { rel: path.relative(berkas.root, abs).split(path.sep).join('/'), nama: path.basename(abs), ukuran: st.size, jenis: /\.(png|jpe?g|gif|webp)$/i.test(abs) ? 'gambar' : 'berkas' } as Lampiran; } catch { return null; }
}).filter(Boolean) as Lampiran[];
app.post('/api/kantor/chat/:id', requireToken, (req, res) => {
    try { res.json({ ok: true, pesan: percakapan.kirim(String(req.params.id), String(req.body?.teks || ''), lampiranValid(req.body?.lampiran), req.body?.mode === 'antre' ? 'antre' : 'alih') }); }
    catch (e: any) { res.status(400).json({ ok: false, error: String(e?.message || e) }); }
});
// Unggah lampiran chat → disimpan di Berkas: "Chat/<nama chat>/".
app.post('/api/kantor/chat/:id/unggah', requireToken, (req, res) => {
    try {
        const nama = percakapan.infoThread(String(req.params.id)).nama.replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 60) || 'Chat';
        fs.mkdirSync(path.join(berkas.root, 'Chat', nama), { recursive: true });
        (req.query as any).p = `Chat/${nama}`;
        berkas.unggah(req, res);
    } catch (e: any) { res.status(400).json({ ok: false, error: String(e?.message || e) }); }
});
// Grup buatan sendiri.
app.post('/api/kantor/chat-grup', requireToken, (req, res) => {
    try { res.json({ ok: true, grup: percakapan.grupSimpanSatu({ id: req.body?.id ? String(req.body.id) : undefined, nama: String(req.body?.nama || ''), ikon: String(req.body?.ikon || '👥'), anggota: Array.isArray(req.body?.anggota) ? req.body.anggota : [] }) }); }
    catch (e: any) { res.status(400).json({ ok: false, error: String(e?.message || e) }); }
});
app.post('/api/kantor/chat-grup/:id/hapus', requireToken, (req, res) => { percakapan.grupHapus(String(req.params.id)); res.json({ ok: true }); });

// ── Notifikasi HP ala WhatsApp (Web Push) ──
const notif = (() => { try { return new Notifikasi(config.dataDir); } catch (e: any) { console.warn('[Push] mati:', e?.message || e); return null; } })();
percakapan.onPesan = (thread, p) => {
    if (!notif || !notif.jumlah()) return;
    const info = percakapan.infoThread(thread);
    const pribadi = roster().find((a) => a.id === thread);
    if (!info.grup && !pribadi) return; // thread kerja/konsultasi tidak dinotifikasi
    const peran = roster().find((a) => a.id === p.dari)?.peran;
    const isi = `${p.teks || ''}${p.lampiran?.length ? `${p.teks ? ' ' : ''}📎 ${p.lampiran.map((l) => l.nama).join(', ')}` : ''}`.replace(/\s+/g, ' ').trim().slice(0, 180) || 'Pesan baru';
    const judul = info.grup ? `${info.ikon} ${info.nama}` : `${p.nama}${peran ? ` - ${peran}` : ''}`;
    notif.kirim(thread, judul, info.grup ? `${p.nama}: ${isi}` : isi).catch((e) => console.warn('[Push]', e?.message || e));
};
app.get('/api/kantor/notifikasi', requireToken, (req, res) => { res.json({ ok: true, ...daftarNotif(Math.min(400, Number(req.query.n) || 100), String(req.query.jenis || '')) }); });
app.post('/api/kantor/notifikasi/baca', requireToken, (_req, res) => { tandaiNotifDibaca(); res.json({ ok: true }); });
app.get('/api/kantor/push/kunci', requireToken, (_req, res) => { res.json({ ok: !!notif, kunci: notif?.kunciPublik() || null, langganan: notif?.jumlah() || 0 }); });
app.post('/api/kantor/push/langgan', requireToken, (req, res) => {
    try { if (!notif) throw new Error('Notifikasi belum tersedia di server.'); notif.langgan(req.body?.langganan, String(req.headers['user-agent'] || '')); res.json({ ok: true }); }
    catch (e: any) { res.status(400).json({ ok: false, error: String(e?.message || e) }); }
});
app.post('/api/kantor/push/berhenti', requireToken, (req, res) => { notif?.berhenti(String(req.body?.endpoint || '')); res.json({ ok: true }); });
app.post('/api/kantor/push/lihat', requireToken, (req, res) => { notif?.lihat(req.body?.thread ? String(req.body.thread) : null); res.json({ ok: true, belum: notif?.totalBelum() || 0 }); });
app.post('/api/kantor/push/uji', requireToken, (_req, res) => { notif?.uji().catch(() => undefined); res.json({ ok: !!notif }); });

// ── Penyaring saham (fundamental SEC + teknikal) ─────────────────────
// Semesta tambahan penyaring: posisi, Watchlist Utama, DAN semua folder watchlist (supaya saham di luar S&P 500 di folder mana pun ikut dianalisis).
mulaiStatusSumber(config.dataDir);
const semuaPantau = () => { const st = tradingDesk.load(); let fol: string[] = []; try { fol = watchFolder.list().flatMap((f) => f.simbol); } catch { /* belum siap */ } return Array.from(new Set([...st.positions.map((p) => p.symbol), ...st.watchlist, ...fol])); };
const screener = new Screener(config.dataDir, () => semuaPantau().filter((s) => !/\.JK$/i.test(s)), tradingDeskDir);
// ── Saham IDX: data dikumpulkan Agen Studio di laptop (server diblokir Yahoo & situs IDX), dihitung dengan mesin skor yang sama ──
muatAturanIdx(config.dataDir);
const dataIdx = new DataIdx(config.dataDir);
pasangSumberIdx((s) => ({ rows: dataIdx.harga(s), nama: dataIdx.nama(s) }));
const screenerIdx = new Screener(config.dataDir, () => semuaPantau().filter((s) => /\.JK$/i.test(s)), tradingDeskDir, { pasar: 'idx', dataIdx });
dataIdx.onBaru = () => { screenerIdx.perbaruiTeknikal(true).catch((e) => console.warn('[Screener IDX]', e?.message || e)); };
/** Penyaring yang memegang simbol ini (BBCA.JK → IDX, lainnya → AS). */
const pilihScreener = (s: string) => (/\.JK$/i.test(String(s || '')) ? screenerIdx : screener);
// Alert per saham (harga tembus, gerak tajam, sinyal berubah, berita penting) → kabar dari AI tim Trading (chat + push).
const alertSaham = new AlertStore(config.dataDir, {
    harga: async (sym) => {
        try { const r = await yahooChart(sym, '1d', '5m'); const h = Number(r?.meta?.regularMarketPrice); const t = Number(r?.meta?.chartPreviousClose ?? r?.meta?.previousClose); if (h > 0) return { harga: h, tutupLalu: t > 0 ? t : null }; } catch { /* cadangan */ }
        return { harga: await fetchPrice(sym), tutupLalu: null };
    },
    sinyal: (sym) => { try { const d: any = screener.detail(sym); const g = d?.skor?.semua; return g ? { label: String(g.label), skor: Number(g.skor) || 0 } : null; } catch { return null; } },
    berita: (sym) => { try { const d: any = screener.detail(sym); return (d?.berita?.judul || []).map((j: any) => ({ t: j.t, s: Number(j.s) || 0, url: j.url, tgl: j.tgl })); } catch { return []; } },
    pasarBuka: () => marketOpen(),
    kabar: (t) => kabarDari('trading')(t),
});
alertSaham.start();
const posisiAlert = () => { try { return tradingDesk.load().positions.map((p) => ({ s: p.symbol, target: p.target, stop: p.stop })); } catch { return []; } };
const alertJawab = (res: express.Response, f: () => any) => { try { res.json({ ok: true, ...(f() || {}), ...alertSaham.daftar(), posisi: posisiAlert() }); } catch (e: any) { res.status(400).json({ ok: false, error: String(e?.message || e) }); } };
app.get('/api/kantor/alert', requireToken, (_req, res) => alertJawab(res, () => ({})));
app.post('/api/kantor/alert', requireToken, (req, res) => alertJawab(res, () => ({ baru: alertSaham.buat(req.body || {}) })));
app.post('/api/kantor/alert/cek', requireToken, async (_req, res) => { try { const n = await alertSaham.cek(true); res.json({ ok: true, terkirim: n, ...alertSaham.daftar(), posisi: posisiAlert() }); } catch (e: any) { res.status(500).json({ ok: false, error: String(e?.message || e) }); } });
app.post('/api/kantor/alert/:id', requireToken, (req, res) => alertJawab(res, () => { alertSaham.ubah(String(req.params.id), req.body || {}); }));
app.post('/api/kantor/alert/:id/hapus', requireToken, (req, res) => alertJawab(res, () => { alertSaham.hapus(String(req.params.id)); }));
const qH = (req: express.Request) => [Math.max(1, Math.min(120, Number(req.query.h) || 20)), String(req.query.m || ''), String(req.query.pt || ''), String(req.query.pf || '')] as const;
// Tambah & analisis satu saham sekarang (mis. TSM): masuk Watchlist Utama supaya ikut pembaruan rutin, lalu dianalisis ±1 menit.
app.post('/api/kantor/screener/tambah', requireToken, async (req, res) => {
    try {
        const s = String(req.body?.simbol || '').toUpperCase().trim();
        const b = await pilihScreener(s).tambahSatu(s);
        if (req.body?.watchlist !== false && !tradingDesk.load().watchlist.includes(b.s)) tradingDesk.watchlist('tambah', [b.s]);
        res.json({ ok: true, simbol: b.s, nama: b.nama });
    } catch (e: any) { res.status(400).json({ ok: false, error: String(e?.message || e) }); }
});
app.get('/api/kantor/screener', requireToken, (req, res) => {
    if (req.query.pasar === 'idx') { res.json({ ok: true, ...screenerIdx.data(...qH(req)), pasarKode: 'idx', idx: { ...dataIdx.status(semuaPantau()), periode: periodeDaftarIdx(), ...agenIdx() } }); return; }
    res.json({ ok: true, ...screener.data(...qH(req)), diskonUji: diskonUji() });
});
/** Laptop Agen Studio yang tersambung + tugas pengumpulan IDX terakhir (untuk tab Data IDX). */
function agenIdx() {
    try {
        const sv: any = (sosmedTim as any).studioVideo;
        const t = (sv.st.tugas || []).filter((x: any) => x.jenis === 'idx-kumpul').at(-1);
        return { agen: (sv.pekerjaPc() as any[]).map((w) => ({ nama: w.nama, online: w.online, versi: w.versi, sibuk: w.sibuk })), versiAgen: sv.versiAgen?.() || '', tugasIdx: t ? { status: t.status, galat: t.galat || '', dibuat: t.dibuat, selesai: t.selesai || 0, langkah: t.langkah || '' } : null };
    } catch { return {}; }
}
/** Aturan bursa IDX untuk satu harga acuan: lot, fraksi, ARA/ARB hari ini. */
app.get('/api/kantor/idx/aturan', requireToken, (req, res) => {
    const h = Number(req.query.harga) || 0;
    res.json({ ok: true, lot: LOT, fraksi: h ? fraksi(h) : null, ...(h ? batasAR(h) : {}), status: dataIdx.status(semuaPantau()), periode: periodeDaftarIdx() });
});
/** Hasil uji mundur "Peluang pantul" (per jenis & tahap) + uji tanding 4 kuadran. */
function diskonUji() { try { const h = JSON.parse(fs.readFileSync(fileUji(config.dataDir), 'utf8')); return h.diskon ? { at: h.at, H: h.diskon, tanding: h.tanding || null, fundInfo: h.fundInfo || null } : null; } catch { return null; } }
/**
 * Pemberitahuan watchlist: saham di Watchlist Utama atau folder mana pun yang naik tahap diskon
 * (Pantau → Zona beli → Mulai berbalik) dikabarkan lewat Dito. Pertama kali hanya mencatat, tidak mengabari.
 */
const fileTahap = path.join(config.dataDir, 'diskon-tahap.json');
function cekTahapDiskon() {
    try {
        const pantau = Array.from(new Set([...tradingDesk.load().watchlist, ...watchFolder.list().flatMap((f) => f.simbol)]));
        if (!pantau.length) return;
        const kini = screener.diskonUntuk(pantau);
        let lama: Record<string, string> | null = null; try { lama = JSON.parse(fs.readFileSync(fileTahap, 'utf8')); } catch { /* pertama kali */ }
        const urut = ['pantau', 'zona', 'balik'], nama: Record<string, string> = { pantau: 'Pantau', zona: 'Zona beli', balik: 'Mulai berbalik' };
        const baru: Record<string, string> = {}, kabar: string[] = [];
        for (const [s, d] of Object.entries(kini)) {
            if (!d) continue; baru[s] = d.tahap;
            const sebelum = lama?.[s];
            if (lama && d.tahap !== 'pantau' && urut.indexOf(d.tahap) > urut.indexOf(sebelum || '')) kabar.push(`- **${s}** → **${nama[d.tahap]}** · ${d.jenis === 'koreksi' ? 'koreksi di tren naik' : 'diskon dalam'}${sebelum ? ` (sebelumnya ${nama[sebelum]})` : ''} · ${d.alasan.slice(0, 2).join(', ')}`);
        }
        fs.writeFileSync(fileTahap, JSON.stringify(baru));
        if (kabar.length) kabarDari('trading')(`🏷️ **Peluang pantul** — naik tahap di watchlist Bapak:\n${kabar.join('\n')}\n\nDetail di Trading → Sinyal → Pantul. Harga masih bisa turun lagi: pakai posisi kecil & batas rugi. Prediksi statistik, bukan saran beli/jual.`).catch(() => {});
    } catch (e: any) { console.warn('[Diskon]', e?.message || e); }
}
setInterval(cekTahapDiskon, 30 * 60_000);
setTimeout(cekTahapDiskon, 3 * 60_000);
app.get('/api/kantor/candle/:s', requireToken, async (req, res) => {
    try { res.json({ ok: true, ...(await ambilCandle(String(req.params.s), String(req.query.r || '6B'))) }); }
    catch (e: any) { res.status(400).json({ ok: false, error: String(e?.message || e) }); }
});
app.get('/api/kantor/saham/:s', requireToken, async (req, res) => {
    try { const sc = pilihScreener(String(req.params.s)); const b = await sc.satu(String(req.params.s)); res.json({ ok: true, baris: b, skor: sc.skor(b) }); }
    catch (e: any) { res.status(400).json({ ok: false, error: String(e?.message || e) }); }
});
const watchFolder = new WatchFolder(config.dataDir);
app.get('/api/kantor/watchlist-folder', requireToken, (_req, res) => { res.json({ ok: true, folders: watchFolder.list(), utama: tradingDesk.load().watchlist }); });
app.post('/api/kantor/watchlist-folder', requireToken, (req, res) => {
    try { res.json({ ok: true, folders: watchFolder.aksi(req.body), utama: tradingDesk.load().watchlist }); }
    catch (e: any) { res.status(400).json({ ok: false, error: String(e?.message || e) }); }
});
// Arsip news direct terisi walau peta tidak dibuka.
setInterval(() => { try { if (screener.daftarSimbol().length) screener.petaBerita(); } catch { /* */ } }, 3600_000);
app.get('/api/kantor/peta-related', requireToken, (req, res) => {
    const hari = Math.min(90, Math.max(1, +(req.query.hari as string) || 7));
    const st = tradingDesk.load(); const pantau = Array.from(new Set([...st.positions.map((p) => p.symbol), ...st.watchlist]));
    res.json({ ok: true, related: beritaTerkait.atur.aktif ? screener.petaRelated(pantau, hari) : null, pantau, hari });
});
app.get('/api/kantor/peta-berita', requireToken, (req, res) => {
    const st = tradingDesk.load(); const pantau = Array.from(new Set([...st.positions.map((p) => p.symbol), ...st.watchlist]));
    // hari: 0 = terbaru (bawaan lama), 1/3/7/30 = rentang. News related: 3 hari = peta terbaru, lainnya dari arsip.
    const hari = [1, 3, 7, 30].includes(+(req.query.hari as string)) ? +(req.query.hari as string) : 0;
    res.json({ ok: true, ...screener.petaBerita(hari), related: beritaTerkait.atur.aktif ? screener.petaRelated(pantau, hari === 3 || hari === 0 ? 0 : hari) : null, pantau });
});
app.get('/api/kantor/saham-detail/:s', requireToken, (req, res) => {
    const d = pilihScreener(String(req.params.s)).detail(String(req.params.s).toUpperCase(), ...qH(req));
    if (!d) { res.status(404).json({ ok: false, error: 'Belum ada di data penyaring' }); return; }
    res.json({ ok: true, ...d });
});
// Halaman saham: statistik tambahan + pendapat analis, sentimen berita 7/14/30 hari, musiman, Weekly Insight (AI, manual).
const kodeOk = (x: string) => String(x || '').toUpperCase().replace(/[^A-Z0-9.^-]/g, '').slice(0, 12);
app.get('/api/kantor/saham-ekstra/:s', requireToken, async (req, res) => {
    const s = kodeOk(req.params.s), b: any = screener.detail(s)?.baris;
    const [e, a] = await Promise.allSettled([ambilEkstra(s, { per: b?.f?.per, epsCagr3: b?.f?.epsCagr3, revGrowth: b?.f?.revGrowth }), ambilAnalis(s, b?.nama || '')]);
    res.json({ ok: true, ekstra: e.status === 'fulfilled' ? e.value : null, ekstraGalat: e.status === 'rejected' ? String(e.reason?.message || e.reason) : '', analis: a.status === 'fulfilled' ? a.value : null, analisGalat: a.status === 'rejected' ? String(a.reason?.message || a.reason) : '' });
});
app.get('/api/kantor/sentimen/:s', requireToken, async (req, res) => {
    try { res.json({ ok: true, ...(await ambilSentimen(kodeOk(req.params.s))) }); } catch (e: any) { res.status(400).json({ ok: false, error: String(e?.message || e) }); }
});
app.get('/api/kantor/musiman/:s', requireToken, async (req, res) => {
    try { res.json({ ok: true, ...(await ambilMusiman(kodeOk(req.params.s))) }); } catch (e: any) { res.status(400).json({ ok: false, error: String(e?.message || e) }); }
});
app.get('/api/kantor/aksi-korporasi/:s', requireToken, async (req, res) => {
    const s = kodeOk(req.params.s);
    try { res.json({ ok: true, ...(await ambilAksi(s, (screener.detail(s)?.baris as any)?.harga ?? null)) }); } catch (e: any) { res.status(400).json({ ok: false, error: String(e?.message || e) }); }
});
app.get('/api/kantor/tren-fund/:s', requireToken, async (req, res) => {
    try { res.json({ ok: true, ...(await ambilTrenFund(kodeOk(req.params.s))) }); } catch (e: any) { res.status(400).json({ ok: false, error: String(e?.message || e) }); }
});
app.get('/api/kantor/arus-kas/:s', requireToken, async (req, res) => {
    try { res.json({ ok: true, ...(await ambilArusKas(kodeOk(req.params.s))) }); } catch (e: any) { res.status(400).json({ ok: false, error: String(e?.message || e) }); }
});
// Weekly Insight dibuat di latar (AI bisa butuh 1–2 menit); halaman memantau lewat GET sampai jadi.
const insightJalan = new Map<string, { mulai: number }>(), insightGalat = new Map<string, string>();
app.get('/api/kantor/insight/:s', requireToken, (req, res) => {
    const s = kodeOk(req.params.s);
    res.json({ ok: true, insight: bacaInsight(config.dataDir, s), jalan: insightJalan.has(s), galat: insightGalat.get(s) || '' });
});
app.post('/api/kantor/insight/:s', requireToken, (req, res) => {
    const s = kodeOk(req.params.s);
    if (!insightJalan.has(s)) {
        insightJalan.set(s, { mulai: Date.now() }); insightGalat.delete(s);
        (async () => {
        const d: any = screener.detail(s);
        if (!d) throw new Error('Saham belum ada di data penyaring');
        const b = d.baris, f = b.f || {};
        const [ek, an, se, ak, cs, cspy, kas] = await Promise.allSettled([ambilEkstra(s, { per: f.per, epsCagr3: f.epsCagr3, revGrowth: f.revGrowth }), ambilAnalis(s, b.nama), ambilSentimen(s), ambilAksi(s, b.harga), ambilCandle(s, '3M'), ambilCandle('SPY', '3M'), ambilArusKas(s)]);
        const v = <T,>(x: PromiseSettledResult<T>) => (x.status === 'fulfilled' ? x.value : null);
        const bulat = (_k: string, x: any) => (typeof x === 'number' && !Number.isInteger(x) ? +x.toFixed(2) : x);
        const pct = (a: number | null | undefined, b: number | null | undefined) => (a != null && b ? +((a / b - 1) * 100).toFixed(2) : null);
        // Gerak harga minggu ini (5 sesi) + penyangga/hambatan 20 hari, dibanding S&P 500.
        const cc: any[] = (v(cs) as any)?.candles || [], cp: any[] = (v(cspy) as any)?.candles || [];
        const tutup = (k: any[], mundur: number) => k[k.length - 1 - mundur]?.c ?? null;
        const k20 = cc.slice(-20);
        const minggu = pct(tutup(cc, 0), tutup(cc, 5)), mingguSpy = pct(tutup(cp, 0), tutup(cp, 5));
        // Sektor: rata-rata gerak saham satu sektor di penyaring.
        const sek = (screener.data(20) as any).baris.filter((x: any) => x.sektor && x.sektor === b.sektor && x.s !== s);
        const rata = (xs: number[]) => (xs.length ? +(xs.reduce((a2, c) => a2 + c, 0) / xs.length).toFixed(2) : null);
        const an0 = v(an), se0 = v(se), ak0 = v(ak), sk: any = d.skor || {};
        // Pembanding: median rasio saham satu industri (cadangan: satu sektor) di data kantor — dasar AI menilai "wajar di industrinya".
        const semuaB: any[] = (screener.data(20) as any).baris;
        const sejenisI = semuaB.filter((x) => x.f && x.s !== s && b.industri && x.industri === b.industri);
        const sejenis = sejenisI.length >= 5 ? sejenisI : semuaB.filter((x) => x.f && x.s !== s && x.sektor && x.sektor === b.sektor);
        const median = (k: string) => { const xs = sejenis.map((x) => x.f?.[k]).filter((y: any) => typeof y === 'number' && Number.isFinite(y)).sort((p1: number, p2: number) => p1 - p2); return xs.length >= 3 ? +xs[Math.floor(xs.length / 2)].toFixed(2) : null; };
        const pembanding = sejenis.length >= 3 ? { kelompok: sejenis === sejenisI ? `industri ${b.industri}` : `sektor ${b.sektor}`, jumlahSaham: sejenis.length, median_per: median('per'), median_pbv: median('pbv'), median_roe_persen: median('roe'), median_marginBersih_persen: median('npm'), median_der: median('der'), median_pertumbuhanPendapatan_persen: median('revGrowth'), contohSaham: sejenis.slice(0, 8).map((x) => x.s) } : null;
        const kas0 = v(kas) as any;
        const jt = (x: number | null | undefined) => (x == null ? null : Math.round(x / 1e6));
        const arusKas = kas0 ? {
            satuan: 'juta USD', ttm: kas0.ttm ? { dasar: kas0.ttm.dari, arusKasOperasi: jt(kas0.ttm.ocf), belanjaModal: jt(kas0.ttm.capex), arusKasBebas: jt(kas0.ttm.fcf), labaBersih: jt(kas0.ttm.ni), pendapatan: jt(kas0.ttm.rev), arusKasOperasiPerLaba: kas0.ttm.ni ? +(kas0.ttm.ocf / kas0.ttm.ni).toFixed(2) : null, marginArusKasBebas_persen: kas0.ttm.rev && kas0.ttm.fcf != null ? +((kas0.ttm.fcf / kas0.ttm.rev) * 100).toFixed(1) : null } : null,
            tahunan: kas0.tahunan.map((x: any) => ({ tahun: x.label, operasi: jt(x.ocf), investasi: jt(x.inv), pendanaan: jt(x.fin), arusKasBebas: jt(x.fcf), labaBersih: jt(x.ni) }))
        } : null;
        const labaBerikut = ((v(ak) as any)?.akanDatang || []).find((x: any) => x.jenis === 'laba')?.tgl || '';
        const sp = await ambilShortUntuk(s).catch(() => null);
        const fakta = JSON.stringify({
            saham: `${b.nama} (${s})`, sektor: b.sektor, industri: b.industri, tanggalData: new Date().toISOString().slice(0, 10),
            harga_usd: b.harga,
            perubahan_persen: { hariIni: b.chg1d, mingguIni_5sesi: minggu, sebulan: b.chg1m, tigaBulan: b.chg3m, setahun: b.chg1y },
            pembanding_persen: { sp500_mingguIni: mingguSpy, sp500_sebulan: (screener.data(20) as any).baris.find((x: any) => x.s === 'SPY')?.chg1m ?? null, rataSektor_sebulan: rata(sek.map((x: any) => x.chg1m)), rataSektor_hariIni: rata(sek.map((x: any) => x.chg1d)), jumlahSahamSektor: sek.length },
            teknikal: {
                ma50_usd: b.ma50, ma200_usd: b.ma200, hargaVsMa50_persen: pct(b.harga, b.ma50), hargaVsMa200_persen: pct(b.harga, b.ma200),
                silang: b.ma50 != null && b.ma200 != null ? (b.ma50 > b.ma200 ? 'golden cross (MA50 di atas MA200)' : 'death cross (MA50 di bawah MA200)') : null,
                rsi14: b.rsi, macd: b.sinyal?.macdAtas == null ? null : `${b.sinyal.macdAtas ? 'di atas' : 'di bawah'} garis sinyal sejak ${b.sinyal.macdHari} hari`, volumeVsRata2: b.volX,
                tertinggi20hari_usd: k20.length ? Math.max(...k20.map((x) => x.h)) : null, terendah20hari_usd: k20.length ? Math.min(...k20.map((x) => x.l)) : null,
                tertinggi52minggu_usd: b.sinyal?.hi52, terendah52minggu_usd: b.sinyal?.lo52, dariPuncak52_persen: pct(b.harga, b.sinyal?.hi52)
            },
            pembandingIndustri: pembanding, arusKas,
            whales: { cmf20: b.x?.cmf ?? null, obv20_relatif: b.x?.obv ?? null, volumeVsRata2: b.volX, shortInterest: sp && sp.short ? { persenDariSahamBeredar: sp.persen, hariUntukMenutup: sp.hariTutup, tingkat: sp.tingkat, berubahDariLaporanSebelumnya_persen: sp.ubah, tanggalLaporan: sp.tgl, potensiShortSqueeze: sp.squeeze } : null },
            fundamental: { per: f.per, forwardPer: v(ek)?.fwdPe, peg: v(ek)?.peg, pbv: f.pbv, roe_persen: f.roe, marginBersih_persen: f.npm, marginKotor_persen: f.gm, pertumbuhanPendapatan_persen: f.revGrowth, pertumbuhanLaba3th_persen: f.epsCagr3, der: f.der, eps_usd: v(ek)?.eps, dividendYield_persen: v(ek)?.yieldDiv, beta: v(ek)?.beta, kapitalisasi_jutaUsd: b.mcap ?? f.mcap },
            sinyalKantor4Faktor: Object.fromEntries(Object.entries(sk).filter(([, x]) => x).map(([k, x]: any) => [k, { label: x.asli || x.label, skor: x.skorAsli ?? x.skor, alasan: (x.alasan || []).slice(0, 4) }])),
            pantul: d.diskon ? { tahap: d.diskon.tahap === 'balik' ? 'Mulai berbalik' : d.diskon.tahap === 'zona' ? 'Zona beli' : 'Pantau', jenis: d.diskon.jenis === 'koreksi' ? 'koreksi di tren naik' : 'diskon dalam', alasan: d.diskon.alasan } : null,
            ambilUntungSebagian: d.ambilUntung ? { tahap: d.ambilUntung.tahap, alasan: d.ambilUntung.alasan } : null,
            orangDalam_SEC: d.orang ? { beliTransaksi: d.orang.beli, jualTransaksi: d.orang.jual, netUsd: d.orang.net } : null,
            beritaTerbaru: [...(se0?.judul || []).map((x) => `${x.tgl} · ${x.media || 'berita'} · ${x.t}`), ...(d.berita?.judul || []).map((x: any) => `${x.tgl} · ${x.t}`)].filter((x, i2, arr) => arr.findIndex((y) => y.slice(13).toLowerCase() === x.slice(13).toLowerCase()) === i2).slice(0, 20),
            sentimenBerita7hari: se0?.jendela?.['7'] || null,
            analis: an0 ? { konsensus: an0.konsensus, buy: an0.buy, hold: an0.hold, sell: an0.sell, targetRata2_usd: an0.target, targetTertinggi_usd: an0.tinggi, targetTerendah_usd: an0.rendah, ruangKeTarget_persen: pct(an0.target, b.harga), ratingTerbaru: an0.bank.slice(0, 6).map((x) => `${x.tgl} ${x.nama}: ${x.rating}${x.target ? `, target $${x.target}` : ''}`) } : null,
            katalisAkanDatang: (ak0?.akanDatang || []).map((x) => `${x.tgl}: ${x.judul} (${x.detail})`),
            peristiwaResmi30hari: (ak0?.lampau || []).filter((x) => x.tgl >= new Date(Date.now() - 30 * 86400_000).toISOString().slice(0, 10)).map((x) => `${x.tgl}: ${x.judul}`)
        }, bulat);
            await buatInsight(config.dataDir, s, fakta, OfficeRoom.sharedLlm(), (p) => percakapan.sekali(roster().some((a) => a.id === 'trading') ? 'trading' : 'default', p), labaBerikut);
        })().catch((e: any) => { insightGalat.set(s, String(e?.message || e)); }).finally(() => { insightJalan.delete(s); });
    }
    res.json({ ok: true, jalan: true });
});
app.get('/api/kantor/preset', requireToken, (_req, res) => { res.json({ ok: true, preset: presetInfo(), rekomendasi: REKOMENDASI, rekomendasiUji: rekomendasiUji(fileUji(config.dataDir)), statusUji: statusPreset(fileUji(config.dataDir)) }); });
// Uji mundur (backtest) — berjalan di latar belakang ±20–40 menit untuk ±500 saham.
const statusUji: StatusUji = { jalan: false, progres: '', mulai: 0, selesai: 0, galat: '' };
const UJI_HARI = 7; // uji mundur otomatis tiap minggu (akhir pekan WIB) — sekaligus memperbarui Preset by AI
function umurUji() { try { return JSON.parse(fs.readFileSync(fileUji(config.dataDir), 'utf8')).at as number; } catch { return 0; } }
function bacaSaran() { try { return JSON.parse(fs.readFileSync(fileSaran(config.dataDir), 'utf8')); } catch { return null; } }
/** Setelah uji selesai: rekomendasi per horison (dihitung dari angka) + penjelasan bahasa awam oleh AI gratis. */
async function buatSaran() {
    const s = saranDariUji(config.dataDir); if (!s) return;
    const fakta = Object.values(s.H).map((x) => `${namaH(x.H)}: ${x.teknikalKet} Preset terbukti: ${x.preset.length ? x.preset.map((p) => `${p.guru} ${p.nama} (${p.rataEx}% vs S&P 500, disesuaikan risiko)`).join(', ') : 'tidak ada'}. Saran: ${x.saran}`).join('\n');
    let teks: string | null | undefined = null;
    try {
        teks = await OfficeRoom.sharedLlm()?.complete(
            'Kamu analis di kantor Pak Rico. Tulis ringkasan hasil uji mundur (backtest) saham AS berikut dalam bahasa Indonesia sederhana untuk orang awam, 4–6 kalimat: apa yang terbukti, apa yang tidak, dan cara memakainya per rencana pegang posisi. HANYA pakai angka yang ada di data, jangan menambah angka atau saham. Jangan menjanjikan untung. Akhiri dengan: "Bukan saran keuangan." Tanpa judul, tanpa poin-poin.',
            fakta, 450, 2);
    } catch { /* AI tidak tersedia */ }
    fs.writeFileSync(fileSaran(config.dataDir), JSON.stringify({ ...s, teks: teks?.trim() || null, dibuat: Date.now() }));
}
/**
 * Jalankan uji mundur di thread terpisah (kantor-uji-worker.js di samping server) supaya halaman lain tidak tersendat.
 * Kalau berkas thread tidak ada (mode pengembangan), jalan di thread utama seperti dulu.
 */
function ujiDiThread(daftar: string[]): Promise<void> {
    const berkas = path.join(__dirname, 'kantor-uji-worker.js');
    const kelompok = screener.kelompokSaham();
    if (!fs.existsSync(berkas)) return ujiMundur(daftar, fileUji(config.dataDir), statusUji, undefined, undefined, kelompok).then(() => undefined);
    Object.assign(statusUji, { jalan: true, progres: 'memulai…', mulai: Date.now(), galat: '' });
    return new Promise<void>((ok, gagal) => {
        let beres = false;
        const w = new Worker(berkas, { workerData: { daftar, file: fileUji(config.dataDir), kelompok }, resourceLimits: { maxOldGenerationSizeMb: 1536 } });
        w.on('message', (m: any) => {
            if (m?.st) Object.assign(statusUji, m.st);
            if (m?.akhir) { beres = true; statusUji.jalan = false; if (m.akhir.ok) ok(); else { statusUji.galat = m.akhir.galat || 'gagal'; gagal(new Error(statusUji.galat)); } }
        });
        w.on('error', (e: any) => { if (beres) return; beres = true; statusUji.jalan = false; statusUji.galat = String(e?.message || e); gagal(e); });
        w.on('exit', (kode) => { if (beres) return; beres = true; statusUji.jalan = false; statusUji.galat = `thread uji berhenti (kode ${kode})`; gagal(new Error(statusUji.galat)); });
    });
}
setAmbangBeliKuat(ambangDariUji(fileUji(config.dataDir))); // batas Beli kuat dari uji mundur terakhir
function jalankanUji(sebab: string) {
    if (statusUji.jalan) return false;
    const daftar = screener.simbolUji(); // S&P 500 + pilihan + watchlist (semesta luas tidak ikut: uji tetap selesai di akhir pekan)
    if (!daftar.length) throw new Error('Ambil data pasar dulu (↻ di Trading).');
    console.log(`[Uji mundur] mulai (${sebab}), ${daftar.length} saham`);
    papan.jalankan({ ai: 'trading', judul: `Uji mundur ${daftar.length} saham (${sebab})`, detail: 'Menguji skor teknikal & preset di data ±5 tahun, lalu memperbarui bobot dan rekomendasi.', sumber: 'trading' },
        () => ujiDiThread(daftar).then(() => { setAmbangBeliKuat(ambangDariUji(fileUji(config.dataDir))); return buatSaran(); }), () => 'Bobot & rekomendasi di halaman Trading diperbarui.').catch((e) => console.warn('[Uji mundur]', e?.message || e));
    return true;
}
// Otomatis: dicek tiap jam; jalan saat hasil terakhir ≥6 hari (atau belum ada) dan di akhir pekan WIB (bursa AS tutup).
setInterval(() => {
    try {
        const hari = new Date(Date.now() + 7 * 3600_000).getUTCDay();
        if ((hari === 6 || hari === 0) && Date.now() - umurUji() > (UJI_HARI - 1) * 86400_000 && screener.daftarSimbol().length) jalankanUji('otomatis mingguan');
        else if (umurUji() && (!bacaSaran() || (!bacaSaran().teks && Date.now() - (bacaSaran().dibuat || 0) > 6 * 3600_000))) buatSaran().catch(() => {}); // AI gagal → coba lagi tiap 6 jam
    } catch { /* coba lagi jam berikutnya */ }
}, 3600_000);
setTimeout(() => { if (umurUji() && !bacaSaran()) buatSaran().catch(() => {}); }, 60_000);
// Preset by AI: juara & penantang per gaya posisi (teknikal) dan per 20/60 hari (fundamental).
app.get('/api/kantor/preset-ai', requireToken, (_req, res) => {
    const st = screener.presetAi.status();
    const isi = (jenis: 'teknikal' | 'fundamental') => Object.fromEntries(Object.entries(st[jenis] || {}).map(([H, x]) => [H, {
        ...x,
        juara: { ...x.juara, teks: x.juara.aturan ? teksAturan(jenis, x.juara.aturan) : null },
        penantang: x.penantang ? { ...x.penantang, teks: teksAturan(jenis, x.penantang.aturan) } : null
    }]));
    res.json({ ok: true, teknikal: isi('teknikal'), fundamental: isi('fundamental'), ujiTerakhir: umurUji(), berikutnya: umurUji() ? umurUji() + UJI_HARI * 86400_000 : 0, jalan: statusUji.jalan, progres: statusUji.progres });
});
app.get('/api/kantor/ujimundur', requireToken, (_req, res) => {
    let hasil = null; try { hasil = JSON.parse(fs.readFileSync(fileUji(config.dataDir), 'utf8')); } catch { /* belum ada */ }
    const at = hasil?.at || 0;
    res.json({ ok: true, status: statusUji, hasil, saran: bacaSaran(), berikutnya: at ? at + UJI_HARI * 86400_000 : 0 });
});
app.get('/api/kantor/ujimundur/saran', requireToken, (_req, res) => {
    const at = umurUji();
    // Bagian angka selalu dihitung segar dari hasil uji; penjelasan AI diambil dari simpanan.
    const segar = saranDariUji(config.dataDir), simpan = bacaSaran();
    res.json({ ok: true, saran: segar ? { ...segar, teks: simpan?.teks || null, dibuat: simpan?.dibuat || 0 } : null, berikutnya: at ? at + UJI_HARI * 86400_000 : 0, jalan: statusUji.jalan, progres: statusUji.progres });
});
// ── Arsip sinyal harian (tidak pernah dibuang) + simulasi dari sinyal tercatat — alokasi modal diatur Bima (Pengawas Anggaran) ──
const arsipSinyal = new ArsipSinyal(config.dataDir);
function arsipkanSinyal() {
    const sesi = screener.sesi();
    if (!sesi || arsipSinyal.ada(sesi) || !screener.daftarSimbol().length) return;
    papan.jalankan({ ai: 'trading', judul: `Mengarsipkan sinyal sesi ${sesi}`, detail: 'Sinyal lengkap (teknikal, fundamental, berita, whales) disimpan untuk simulasi.', sumber: 'trading' },
        async () => {
            const p: any = screener.potretSinyal();
            // Rekaman komponen faktor harian (dipadatkan gzip, ±50 MB/tahun) — terpisah dari arsip supaya simulasi arsip tetap ringan.
            try {
                const dir = path.join(config.dataDir, 'rekam-faktor'); fs.mkdirSync(dir, { recursive: true });
                const isi = JSON.stringify({ tgl: p.tgl, at: p.at, spy: p.spy, baris: p.baris.map((b: any) => ({ s: b.s, c: b.c, k: b.k })) });
                fs.writeFileSync(path.join(dir, `${p.tgl}.json.gz`), zlib.gzipSync(isi, { level: 9 }));
            } catch (e: any) { console.warn('[Rekam faktor]', e?.message || e); }
            for (const b of p.baris) delete b.k;
            return arsipSinyal.simpan(p);
        }, () => `${arsipSinyal.info().hari} hari bursa tercatat.`).catch((e) => console.warn('[Arsip sinyal]', e?.message || e));
}
setTimeout(arsipkanSinyal, 5 * 60_000); setInterval(arsipkanSinyal, 30 * 60_000);
// ── History sinyal (tab Trading → History): Dito memeriksa hasil tiap strategi beli (kena target / stop / berjalan / lewat durasi) ──
const historyS = new HistorySinyal(config.dataDir);
let historyJalan = false, historyCekSesi = '';
const hargaKiniH = (s: string) => screener.hargaTerakhir(s)?.harga ?? null;
async function periksaHistory(paksa = false) {
    const sesi = screener.sesi();
    if (historyJalan || !arsipSinyal.daftar().length || (!paksa && sesi === historyCekSesi)) return;
    historyJalan = true;
    const simbol = historyS.simbolArsip(arsipSinyal), dari = arsipSinyal.daftar()[0];
    await papan.jalankan({ ai: 'trading', judul: 'Memeriksa hasil sinyal (History)', detail: `Mengambil harga tertinggi/terendah harian ${simbol.length} saham untuk mengecek target & stop tiap strategi.`, sumber: 'trading' }, async () => {
        let ok = 0;
        for (const s of simbol) {
            const ada = historyS.ohlc[s];
            if (ada && Date.now() - ada.at < 6 * 3600_000) { ok++; continue; }
            try { const d = await hargaHarian(s); historyS.simpanOhlc(s, d.rows.map((b) => ({ t: b.t, h: b.h, l: b.l, c: b.c })), dari); ok++; } catch { /* pakai harga penutupan arsip */ }
            await new Promise((r) => setTimeout(r, 250));
        }
        historyS.tulisOhlc();
        const h = historyS.hitung(arsipSinyal, hargaKiniH);
        historyCekSesi = sesi;
        return { ok, n: h.item.length };
    }, (r) => `${r.n} strategi dinilai (harga tertinggi/terendah ${r.ok}/${simbol.length} saham).`).catch((e) => console.warn('[History sinyal]', e?.message || e)).finally(() => { historyJalan = false; });
}
setTimeout(() => periksaHistory(), 8 * 60_000); setInterval(() => periksaHistory(), 60 * 60_000);
app.get('/api/kantor/history-sinyal', requireToken, (req, res) => {
    if (Date.now() - historyS.data.at > 10 * 60_000 && arsipSinyal.daftar().length) { try { historyS.hitung(arsipSinyal, hargaKiniH); } catch (e: any) { console.warn('[History sinyal]', e?.message || e); } }
    const q = req.query as Record<string, string>;
    const tgl = (v: string) => (/^\d{4}-\d{2}-\d{2}$/.test(v || '') ? v : null);
    const H = [1, 5, 20, 60].includes(+q.H) ? +q.H : null;
    const status = (['target', 'stop', 'berjalan', 'durasi'] as StatusH[]).find((x) => x === q.status) || null;
    const urut = q.urut === 'cuan' || q.urut === 'rugi' ? q.urut : 'terbaru';
    res.json({ ok: true, jalan: historyJalan, arsip: arsipSinyal.info(), ...historyS.daftar({ hal: +q.hal || 1, n: +q.n || 20, H, profil: (['K', 'M', 'A'] as Profil[]).find((x) => x === q.profil) || 'M', dari: tgl(q.dari), sampai: tgl(q.sampai), status, urut, q: String(q.q || '').replace(/[^A-Za-z0-9.-]/g, '').slice(0, 10) }) });
});
// Rekor sinyal: hasil nyata strategi Beli kantor (History sinyal, profil Moderat) dibanding S&P 500 di periode yang sama.
app.get('/api/kantor/rekor-sinyal', requireToken, async (req, res) => {
    try {
        const hari = [30, 90, 180].includes(+String(req.query.hari)) ? +String(req.query.hari) : 90;
        const batas = new Date(Date.now() - hari * 86400_000).toISOString().slice(0, 10);
        const spy = await porto.harian(path.join(config.dataDir, 'portofolio-harga'), 'SPY').catch(() => []);
        const tutup = (t: string) => { let v: number | null = null; for (const b of spy) { if (b.t <= t) v = b.c; else break; } return v; };
        const semua = historyS.data.item.filter((x) => (x.profil || 'M') === 'M' && x.tgl >= batas);
        const ringkas = (xs: typeof semua) => {
            const sel = xs.filter((x) => x.status !== 'berjalan');
            const spyPct = sel.map((x) => { const a = tutup(x.tgl), b = tutup(x.tglSelesai || x.tgl); return a && b ? (b / a - 1) * 100 : null; }).filter((v): v is number => v != null);
            const rata = (v: number[]) => (v.length ? Math.round((v.reduce((p, q) => p + q, 0) / v.length) * 100) / 100 : null);
            const urut = [...sel].sort((p, q) => q.pct - p.pct);
            return { n: sel.length, berjalan: xs.length - sel.length, menang: sel.length ? Math.round((sel.filter((x) => x.pct > 0).length / sel.length) * 100) : null, rata: rata(sel.map((x) => x.pct)), rataSpy: rata(spyPct),
                target: sel.filter((x) => x.status === 'target').length, stop: sel.filter((x) => x.status === 'stop').length, durasi: sel.filter((x) => x.status === 'durasi').length,
                terbaik: urut[0] ? { s: urut[0].s, pct: urut[0].pct, tgl: urut[0].tgl } : null, terburuk: urut[urut.length - 1] ? { s: urut[urut.length - 1].s, pct: urut[urut.length - 1].pct, tgl: urut[urut.length - 1].tgl } : null };
        };
        res.json({ ok: true, hari, semua: ringkas(semua), kuat: ringkas(semua.filter((x) => /kuat/i.test(x.label))), perGaya: [1, 5, 20, 60].map((H) => ({ H, ...ringkas(semua.filter((x) => x.H === H)) })), at: historyS.data.at });
    } catch (e: any) { res.status(500).json({ ok: false, error: String(e?.message || e) }); }
});
app.post('/api/kantor/history-sinyal/periksa', requireToken, (_req, res) => { void periksaHistory(true); res.json({ ok: true, jalan: true }); });
const fileSimArsip = path.join(config.dataDir, 'simulasi-arsip.json');
const simA: { jalan: boolean; galat: string; hasil: (HasilArsip & { komentar?: string; oleh?: string; atur?: string; at: number }) | null } =
    (() => { try { return { jalan: false, galat: '', ...JSON.parse(fs.readFileSync(fileSimArsip, 'utf8')) }; } catch { return { jalan: false, galat: '', hasil: null }; } })();
simA.jalan = false;
app.get('/api/kantor/simulasi-arsip', requireToken, (_req, res) => { res.json({ ok: true, ...simA, arsip: arsipSinyal.info() }); });
app.post('/api/kantor/simulasi-arsip', requireToken, (req, res) => {
    if (simA.jalan) { res.status(400).json({ ok: false, error: 'Simulasi sedang berjalan.' }); return; }
    const b = req.body || {};
    const H = [1, 5, 20, 60].includes(+b.H) ? +b.H : 20;
    const sinyal = (Array.isArray(b.sinyal) ? b.sinyal : ['Beli kuat']).filter((x: any) => ['Beli kuat', 'Beli'].includes(x));
    if (!sinyal.length) { res.status(400).json({ ok: false, error: 'Pilih minimal satu sinyal.' }); return; }
    const guru = typeof b.guru === 'string' && presetInfo().some((p) => p.id === b.guru) ? b.guru : null;
    const modal = Math.max(100, Math.min(10_000_000, +b.modal || 10_000));
    const dari = typeof b.dari === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(b.dari) ? b.dari : null;
    const keluar = { target: b.keluarTarget !== false, stop: b.keluarStop !== false, jual: b.keluarJual !== false };
    simA.jalan = true; simA.galat = '';
    const bima = roster().find((a) => a.id === 'keuangan-budget');
    const namaBima = bima?.nama || 'Bima';
    papan.jalankan({ ai: 'keuangan-budget', judul: `Simulasi trading dari sinyal tercatat (${namaH(H)}, modal $${modal.toLocaleString('en-US')})`, detail: 'Mengatur alokasi modal & memutar ulang sinyal yang dikirim kantor.', sumber: 'trading' }, async () => {
        // 1) Alokasi: Bima yang menentukan (kalau diminta), dibatasi pagar aman; kalau tidak, pakai angka Pak Rico.
        let beliPerHari = Math.max(1, Math.min(10, Math.round(+b.beliPerHari || 3))), porsi = Math.max(0.02, Math.min(0.5, (+b.porsi || 10) / 100)), maksPosisi = Math.max(1, Math.min(25, Math.round(+b.maksPosisi || 10)));
        let atur = 'Diatur Pak Rico.';
        const tanya = async (prompt: string) => {
            if (bima) { try { return await percakapan.tugas('keuangan-budget', 'Mengatur alokasi modal simulasi trading', prompt, `Gaya ${namaH(H)}`, 'trading'); } catch { /* cadangan */ } }
            return String(await OfficeRoom.sharedLlm()?.complete(`Kamu ${namaBima}, pengawas anggaran. Jawab sesuai format.`, prompt, 400, 2) || '');
        };
        if (b.olehBima !== false) {
            const info = arsipSinyal.info();
            const raw = await tanya(`Kamu ${namaBima}, pengawas anggaran kantor. Atur alokasi modal untuk simulasi trading saham AS dari sinyal AI.\nGaya posisi: ${namaH(H)} (pegang ±${H} hari bursa). Modal: $${modal}. Sinyal yang dieksekusi: ${sinyal.join(' + ')}${guru ? ` dan harus lolos kriteria guru ${guru}` : ''}. Arsip: ${info.hari} hari bursa.\nTentukan: berapa saham maksimal dibeli per hari, berapa % nilai portofolio per posisi, dan maksimal posisi terbuka bersamaan. Prinsip: jangan taruh semua modal di satu saham, sisakan kas, makin pendek gayanya makin kecil porsinya. Untung diputar lagi (bola salju).\nJawab HANYA JSON: {"beliPerHari":3,"porsiPersen":10,"maksPosisi":8,"alasan":"1-2 kalimat"}`);
            const j = (() => { const a = raw.indexOf('{'), z = raw.lastIndexOf('}'); try { return JSON.parse(raw.slice(a, z + 1)); } catch { return null; } })();
            if (j) {
                beliPerHari = Math.max(1, Math.min(10, Math.round(+j.beliPerHari || beliPerHari)));
                porsi = Math.max(0.02, Math.min(0.35, (+j.porsiPersen || porsi * 100) / 100));
                maksPosisi = Math.max(1, Math.min(25, Math.round(+j.maksPosisi || maksPosisi)));
                if (porsi * maksPosisi > 1) maksPosisi = Math.max(1, Math.floor(1 / porsi));
                atur = `${namaBima}: maks ${beliPerHari} saham/hari, ${Math.round(porsi * 100)}% per posisi, maks ${maksPosisi} posisi. ${String(j.alasan || '').slice(0, 240)}`;
            } else atur = `${namaBima} tidak menjawab — pakai bawaan: maks ${beliPerHari} saham/hari, ${Math.round(porsi * 100)}% per posisi, maks ${maksPosisi} posisi.`;
        }
        const h = arsipSinyal.simulasi({ H, guru, sinyal, dari, modal, porsi, beliPerHari, maksPosisi, keluar, biaya: 0.001 });
        // 2) Penjelasan singkat dari Bima.
        const komentar = await tanya(`Jelaskan hasil simulasi trading dari sinyal tercatat ini untuk Pak Rico, 3–5 kalimat bahasa awam: hasil vs S&P 500, risiko (turun terdalam), dan apakah alokasinya perlu diubah. HANYA angka yang ada. Akhiri "Bukan saran keuangan."\n${atur}\nPeriode ${h.dari}–${h.sampai} (${h.hari} hari bursa). Modal $${modal} → $${h.akhir} (${h.pct}%). SPY ${h.spyPct ?? '–'}%. Turun terdalam ${h.maxDD}%. ${h.trade} transaksi selesai, ${h.menang}% untung, total untung terealisasi $${h.untungTotal}. Posisi masih terbuka: ${h.terbuka.length}.`).catch(() => '');
        simA.hasil = { ...h, komentar: komentar.trim(), oleh: namaBima, atur, at: Date.now() };
        fs.writeFileSync(fileSimArsip, JSON.stringify({ hasil: simA.hasil }));
        return h;
    }, (h) => `Modal $${modal} → $${h.akhir} (${h.pct}%).`).catch((e) => { simA.galat = String(e?.message || e); }).finally(() => { simA.jalan = false; });
    res.json({ ok: true, jalan: true });
});
// ── Simulasi sinyal (backdate) di Portofolio: dikerjakan Dito (Kepala Trading), lalu dijelaskan Dito dengan bahasa awam ──
const fileSimSinyal = path.join(config.dataDir, 'simulasi-sinyal.json');
const simSt: { jalan: boolean; progres: string; galat: string; hasil: (HasilSim & { komentar?: string; oleh?: string; at: number }) | null; riwayat: Array<{ at: number; ringkas: string; pct: number; spyPct: number; trade: number }> } =
    (() => { try { return { jalan: false, progres: '', galat: '', ...JSON.parse(fs.readFileSync(fileSimSinyal, 'utf8')) }; } catch { return { jalan: false, progres: '', galat: '', hasil: null, riwayat: [] }; } })();
simSt.jalan = false;
const LABEL_OK = ['Beli kuat', 'Beli', 'Tahan', 'Jual', 'Jual kuat'];
app.get('/api/kantor/simulasi-sinyal', requireToken, (_req, res) => {
    const st = tradingDesk.load();
    res.json({ ok: true, ...simSt, guru: presetInfo().filter((p) => p.jenis === 'teknikal').map((p) => ({ id: p.id, guru: p.guru, nama: p.nama, ringkas: p.ringkas })), watchlist: Array.from(new Set([...st.positions.map((p) => p.symbol), ...st.watchlist])).length, semesta: screener.daftarSimbol().length });
});
app.post('/api/kantor/simulasi-sinyal', requireToken, (req, res) => {
    if (simSt.jalan) { res.status(400).json({ ok: false, error: 'Simulasi lain sedang berjalan.' }); return; }
    const b = req.body || {};
    const H = [1, 5, 20, 60].includes(+b.H) ? +b.H : 20;
    const sinyal = (Array.isArray(b.sinyal) ? b.sinyal : ['Beli kuat']).filter((x: any) => LABEL_OK.includes(x));
    if (!sinyal.length) { res.status(400).json({ ok: false, error: 'Pilih minimal satu sinyal.' }); return; }
    const bulan = Math.max(1, Math.min(24, Math.round(+b.bulan || 3)));
    const st = tradingDesk.load();
    let semesta = Array.from(new Set([...st.positions.map((p) => p.symbol), ...st.watchlist]));
    if (b.semesta === 'besar' || !semesta.length) semesta = screener.daftarSimbol().map((x) => screener.hargaTerakhir(x)).filter(Boolean).sort((x: any, y: any) => (y.mcap || 0) - (x.mcap || 0)).slice(0, 50).map((x: any) => x.s);
    semesta = semesta.slice(0, 60);
    if (!semesta.length) { res.status(400).json({ ok: false, error: 'Watchlist kosong dan data pasar belum ada.' }); return; }
    const guru = typeof b.guru === 'string' && presetInfo().some((p) => p.id === b.guru && p.jenis === 'teknikal') ? b.guru : null;
    const opsi = { H, guru, sinyal, bulan, modal: Math.max(100, Math.min(10_000_000, +b.modal || 10_000)), porsi: Math.max(0.02, Math.min(1, +b.porsi || 0.1)), maksPosisi: Math.max(1, Math.min(20, Math.round(+b.maksPosisi || 8))), keluarJual: b.keluarJual !== false, biaya: Math.max(0, Math.min(0.01, +b.biaya || 0.001)), semesta };
    const guruNama = guru ? presetInfo().find((p) => p.id === guru)?.guru : 'tanpa guru';
    const ringkasOpsi = `${namaH(H)} · ${guruNama} · ${sinyal.join(' + ')} · ${bulan} bulan · ${semesta.length} saham`;
    simSt.jalan = true; simSt.galat = ''; simSt.progres = 'mulai…';
    const dito = roster().find((a) => a.id === 'trading');
    papan.jalankan({ ai: 'trading', judul: `Simulasi sinyal backdate: ${ringkasOpsi}`, detail: 'Menjalankan ulang sinyal AI di masa lalu untuk Portofolio.', sumber: 'trading' }, async () => {
        const h = await simulasiSinyal(opsi, (t) => { simSt.progres = t; });
        simSt.progres = 'Dito menulis penjelasan…';
        const fakta = [`Pengaturan: ${ringkasOpsi}; modal $${opsi.modal}; ${Math.round(opsi.porsi * 100)}% per posisi; maks ${opsi.maksPosisi} posisi; keluar saat sinyal jual: ${opsi.keluarJual ? 'ya' : 'tidak'}.`,
            `Periode ${h.dari} s.d. ${h.sampai}. Hasil: ${h.pct}% (SPY ${h.spyPct}%), drawdown terdalam ${h.maxDD}%, ${h.trade} transaksi, ${h.menang}% untung, rata-rata ${h.rataTrade}% per transaksi.`,
            h.terbaik ? `Terbaik: ${h.terbaik.s} ${h.terbaik.pct}% (${h.terbaik.masuk}→${h.terbaik.keluar}). Terburuk: ${h.terburuk!.s} ${h.terburuk!.pct}%.` : 'Tidak ada transaksi.'].join('\n');
        const prompt = `Jelaskan hasil simulasi backdate sinyal AI berikut untuk Pak Rico dengan bahasa awam, 4–6 kalimat: apakah strategi ini mengalahkan S&P 500, seberapa berisiko (drawdown), apa yang bisa dicoba diubah (gaya, guru, jenis sinyal). HANYA pakai angka yang ada. Jangan menjanjikan untung. Akhiri dengan "Bukan saran keuangan." Tanpa judul.\n\n${fakta}`;
        let komentar = '', oleh = dito?.nama || 'Dito';
        try {
            if (dito) komentar = await percakapan.tugas('trading', 'Menjelaskan hasil simulasi sinyal', prompt, ringkasOpsi, 'trading');
            else komentar = String(await OfficeRoom.sharedLlm()?.complete('Kamu Dito, kepala trading. Jujur dan hati-hati.', prompt, 500, 2) || '');
        } catch { oleh = `${oleh} (otak cadangan)`; komentar = String(await OfficeRoom.sharedLlm()?.complete('Kamu Dito, kepala trading. Jujur dan hati-hati.', prompt, 500, 2).catch(() => '') || ''); }
        simSt.hasil = { ...h, komentar: komentar.trim(), oleh, at: Date.now() };
        simSt.riwayat = [{ at: Date.now(), ringkas: ringkasOpsi, pct: h.pct, spyPct: h.spyPct, trade: h.trade }, ...simSt.riwayat].slice(0, 10);
        fs.writeFileSync(fileSimSinyal, JSON.stringify({ hasil: simSt.hasil, riwayat: simSt.riwayat }));
        return h;
    }, (h) => `Hasil ${h.pct}% vs SPY ${h.spyPct}% (${h.trade} transaksi).`)
        .catch((e) => { simSt.galat = String(e?.message || e); })
        .finally(() => { simSt.jalan = false; simSt.progres = ''; });
    res.json({ ok: true, jalan: true });
});
app.post('/api/kantor/ujimundur/jalankan', requireToken, (_req, res) => {
    try { jalankanUji('manual'); res.json({ ok: true, status: statusUji }); } catch (e: any) { res.status(400).json({ ok: false, error: String(e?.message || e) }); }
});
// ── Berita terkait (global / tidak langsung): dipetakan Nina, dipisah dari berita langsung ──
const beritaTerkait = new BeritaTerkait(config.dataDir);
screener.terkait = beritaTerkait;
const ID_NINA = 'trading-berita';
async function perbaruiBeritaTerkait(sebab: string) {
    if (beritaTerkait.sibuk) return;
    const { sektor, industri: indSemua } = screener.kelompok();
    if (!sektor.length) throw new Error('Ambil data pasar dulu (↻ di Trading).');
    const industri = indSemua.slice(0, 35); // industri terbanyak saja — prompt ringkas supaya muat di AI gratis
    const st = tradingDesk.load();
    const pantau = Array.from(new Set([...st.positions.map((p) => p.symbol), ...st.watchlist])).slice(0, 40);
    const nina = roster().find((a) => a.id === ID_NINA);
    const kerjaCadangan = (prompt: string) => papan.jalankan({ ai: ID_NINA, nama: `${nina?.nama || 'Nina'} · otak cadangan`, judul: 'Memetakan berita dunia ke saham (berita terkait)', detail: `Mencari efek domino dari berita global (${sebab}).`, sumber: 'trading' },
        async () => { const llm: any = OfficeRoom.sharedLlm(); const o = await llm?.complete('Kamu analis berita pasar saham. Jawab hanya JSON valid, tanpa teks lain dan tanpa ```.', prompt, 1800, 3, false, (t: string) => /"tema"\s*:\s*\[\s*\{/.test(t)); if (!o) throw new Error(`AI gratis tidak menjawab${llm?.snapshot?.()?.lastError ? ` (${String(llm.snapshot().lastError).slice(0, 90)})` : ''}.`); return o; });
    await beritaTerkait.perbarui(sektor, industri, pantau, [
        // Utama: Nina (profil Hermes pembaca berita). Kalau jawabannya tidak bisa dibaca / gagal → otak AI gratis kantor.
        ...(nina ? [async (prompt: string) => ({ teks: await percakapan.tugas(ID_NINA, 'Memetakan berita dunia ke saham (berita terkait)', `${prompt}\n\nPENTING: balas dengan JSON SAJA, dimulai { dan diakhiri }, tanpa penjelasan, tanpa \`\`\`.`, `Mencari efek domino dari berita global (${sebab}).`, 'trading'), oleh: nina.nama })] : []),
        async (prompt: string) => ({ teks: String(await kerjaCadangan(prompt)), oleh: `${nina?.nama || 'Nina'} (otak cadangan)` }),
        // Terakhir: kepala kantor (Hermes) — lebih lambat, tapi tidak bergantung kuota AI gratis.
        ...(roster().some((a) => a.id === 'default') ? [async (prompt: string) => ({ teks: await percakapan.tugas('default', 'Membantu memetakan berita dunia ke saham', `${prompt}\n\nPENTING: balas dengan JSON SAJA, dimulai { dan diakhiri }, tanpa penjelasan, tanpa \`\`\`.`, `Cadangan terakhir pemetaan berita terkait (${sebab}).`, 'trading'), oleh: 'Joni (cadangan)' })] : [])
    ]);
    screener.bersihkanCache();
}
// Tiap jam: kalau peta berita terkait sudah basi (>30 jam) dan fitur aktif → perbarui.
setInterval(() => { if (beritaTerkait.atur.aktif && !beritaTerkait.segar && screener.daftarSimbol().length) perbaruiBeritaTerkait('otomatis harian').catch((e) => console.warn('[Berita terkait]', e?.message || e)); }, 3600_000);
setTimeout(() => { if (beritaTerkait.atur.aktif && !beritaTerkait.segar && screener.daftarSimbol().length) perbaruiBeritaTerkait('otomatis').catch((e) => console.warn('[Berita terkait]', e?.message || e)); }, 120_000);
app.get('/api/kantor/berita-terkait', requireToken, (_req, res) => { res.json({ ok: true, data: beritaTerkait.data, atur: beritaTerkait.atur, sibuk: beritaTerkait.sibuk }); });
app.get('/api/kantor/berita-terkait/daftar', requireToken, (req, res) => {
    const q = req.query as Record<string, string>;
    const tgl = (x?: string) => (x && /^\d{4}-\d{2}-\d{2}$/.test(x) ? x : undefined);
    res.json({ ok: true, ...beritaTerkait.daftar({ hal: +q.hal || 1, n: +q.n || 10, dari: tgl(q.dari), sampai: tgl(q.sampai), topik: q.topik || undefined, industri: q.industri || undefined, q: (q.q || '').slice(0, 80) || undefined }) });
});
app.post('/api/kantor/berita-terkait/atur', requireToken, (req, res) => { beritaTerkait.setAtur(req.body || {}); screener.bersihkanCache(); res.json({ ok: true, atur: beritaTerkait.atur }); });
app.post('/api/kantor/berita-terkait/perbarui', requireToken, (_req, res) => {
    perbaruiBeritaTerkait('diminta Pak Rico').catch((e) => console.warn('[Berita terkait]', e?.message || e));
    res.json({ ok: true, sibuk: true });
});

// ── Papan kerja AI (To do / Proses / Selesai), dibersihkan tiap ganti bulan ──
for (const [m, judul, ai] of [['perbaruiTeknikal', 'Memperbarui harga & sinyal teknikal ±500 saham', 'trading'], ['perbaruiFundamental', 'Memperbarui data fundamental (laporan keuangan)', 'trading-fundamental'], ['perbaruiBerita', 'Membaca & menilai berita saham', 'trading-berita']] as const) {
    const asli = (screener as any)[m].bind(screener);
    (screener as any)[m] = (...a: any[]) => papan.jalankanLama({ ai, judul, sumber: 'trading' }, () => asli(...a));
}
/** Semua pekerjaan AI satu bulan: catatan kantor + tugas papan Kanban Hermes (hanya-baca). */
async function semuaKerja(bulan?: string): Promise<{ bulan: string; kini: string; items: Kerja[] }> {
    const kini = papan.bulanIni();
    const bln = bulan && /^\d{4}-\d{2}$/.test(bulan) ? bulan : kini;
    const nama = new Map(roster().map((a) => [a.id, a.nama]));
    const sendiri: Kerja[] = papan.daftar(bln);
    const kanban = await hermesProfiles.recentTasks(70 * 86400, 600).catch(() => []);
    const dariKanban: Kerja[] = kanban.map((t) => {
        const status = t.status === 'done' ? 'selesai' : ['running', 'review'].includes(t.status) ? 'proses' : 'todo';
        const ai = t.assignee || 'default';
        return { id: `h${t.id}`, ai, nama: nama.get(ai) || ai, judul: t.title, detail: t.status === 'blocked' ? 'Terhenti — menunggu sesuatu.' : t.status === 'review' ? 'Menunggu diperiksa.' : undefined, hasil: t.result ? String(t.result).replace(/\s+/g, ' ').slice(0, 300) : undefined,
            sumber: 'tugas' as const, status: status as Kerja['status'], dibuat: t.createdAt * 1000, mulai: t.startedAt ? t.startedAt * 1000 : undefined, selesai: t.completedAt ? t.completedAt * 1000 : undefined };
    }).filter((k) => (bln === kini && k.status !== 'selesai') || bulanWib(k.selesai || k.mulai || k.dibuat) === bln);
    const items = [...sendiri, ...dariKanban].sort((x, y) => (y.selesai || y.mulai || y.dibuat) - (x.selesai || x.mulai || x.dibuat));
    return { bulan: bln, kini, items };
}
app.get('/api/kantor/papan', requireToken, async (req, res) => {
    try {
        const r = await semuaKerja(String(req.query.bulan || ''));
        res.json({ ok: true, bulan: r.bulan, bulanIni: r.kini, daftarBulan: papan.daftarBulan(), items: r.items, anggota: [...roster().map((a) => ({ id: a.id, nama: a.nama }))], menunggu: hr.menunggu.length });
    } catch (e: any) { res.status(500).json({ ok: false, error: String(e?.message || e) }); }
});

// ── HR: review kinerja berkala, tidak boleh ada AI menganggur, delegasi lewat persetujuan Pak Rico ──
const hr = new Hr(config.dataDir);
if (!hr.st.reviewAt) { hr.st.reviewAt = Date.now() - (hr.hariReview - 7) * 86400_000; hr.simpan(); } // review pertama ±seminggu setelah dipasang (butuh data dulu)
const kabariTelegram = kabarDari(); // nama lama dipertahankan: sekarang masuk chat aplikasi (lihat Pusat kabar)

// ── Panggil (panggil.net) + Radar X & Copywriting ──
const panggil = new Panggil(config.dataDir);
GambarAi.panggilAda = () => panggil.ada();
hermesPlus.aturPanggil(panggil); // AI boleh minta data lewat Panggil, selalu dengan kartu persetujuan Bapak
// Data trading mingguan dari Panggil (IDX80 gratis + kalender earnings AS murah), batas per tarikan Rp2.000.
const panggilTrading = new PanggilTrading(config.dataDir, panggil, berkas.root, (t) => { void kabariTelegram(t).catch(() => undefined); });
// Cadangan harga harian lewat Panggil, 2x seminggu (IDX Sel & Jum 17.00, AS Rab & Sab 06.00 WIB), hanya saat sumber gratis/laptop tidak memberi data.
const hitungUlang: Record<string, NodeJS.Timeout | undefined> = {};
const hargaPanggil = new HargaPanggil(config.dataDir, {
    panggil,
    simbol: async (p) => (p === 'idx' ? screenerIdx : screener).simbolInti(),
    perlu: (p) => p === 'idx' ? !!dataIdx.butuh(semuaPantau()) : (!!statusHarga.galat || semuaSumberDiblokir()),
    simpan: (p, h) => {
        if (p === 'idx') dataIdx.terima({ harga: h }); else { simpanHargaLaptop(h, 'Panggil (2x seminggu)'); statusHarga.galat = ''; }
        clearTimeout(hitungUlang[p]);
        hitungUlang[p] = setTimeout(() => { void (p === 'idx' ? screenerIdx : screener).perbaruiTeknikal(true).catch((e: any) => console.warn('[Harga Panggil] hitung ulang:', e?.message || e)); }, 90_000);
    },
    kabari: (t) => { void kabariTelegram(t).catch(() => undefined); }
});
app.get('/api/kantor/trading/harga-panggil', requireToken, (_req, res) => { res.json({ ok: true, ...hargaPanggil.status() }); });
app.post('/api/kantor/trading/harga-panggil', requireToken, (req, res) => { res.json({ ok: true, ...hargaPanggil.atur({ aktif: req.body?.aktif, batasRun: req.body?.batasRun }) }); });
app.post('/api/kantor/trading/harga-panggil/tarik', requireToken, (req, res) => {
    const p = req.body?.pasar === 'idx' ? 'idx' : 'us';
    if (!panggil.ada()) { res.status(400).json({ ok: false, error: 'Isi kunci Panggil dulu (Konten → X & Copywriting → Panggil).' }); return; }
    if (hargaPanggil.status()[p].berjalan) { res.status(400).json({ ok: false, error: 'Tarikan sedang berjalan.' }); return; }
    void hargaPanggil.tarik(p, 'manual').catch((e) => console.warn('[Harga Panggil]', e?.message || e));
    res.json({ ok: true });
});
// Sumber pembaruan otomatis (repo GitHub private + token baca-saja).
const sumberPembaruan = new SumberPembaruan((t) => { void kabariTelegram(t).catch(() => undefined); });
app.get('/api/kantor/pembaruan', requireToken, (_req, res) => { res.json({ ok: true, ...sumberPembaruan.status() }); });
app.post('/api/kantor/pembaruan/cek', requireToken, async (req, res) => {
    try { res.json(await sumberPembaruan.cek(String(req.body?.repo || '').trim(), String(req.body?.token || '').trim(), req.body?.simpan === true)); }
    catch (e: any) { res.status(400).json({ ok: false, error: String(e?.message || e) }); }
});
app.post('/api/kantor/pembaruan/kembali', requireToken, (_req, res) => { sumberPembaruan.kembali(); res.json({ ok: true }); });
// Fitur bagian Trading (memakai kunci Panggil yang sama).
app.get('/api/kantor/trading/panggil', requireToken, (_req, res) => { res.json({ ok: true, ...panggilTrading.status(), kunci: panggil.ada() }); });
app.post('/api/kantor/trading/panggil', requireToken, (req, res) => { res.json({ ok: true, ...panggilTrading.atur({ aktif: req.body?.aktif, batasRun: req.body?.batasRun }) }); });
app.get('/api/kantor/trading/panggil/data', requireToken, (_req, res) => { res.json({ ok: true, ...panggilTrading.daftar() }); });
app.get('/api/kantor/trading/panggil/idx/:kode', requireToken, (req, res) => { res.json({ ok: true, data: panggilTrading.idx(String(req.params.kode).replace(/\.JK$/i, '').slice(0, 6)) }); });
app.post('/api/kantor/trading/panggil/tarik', requireToken, (_req, res) => {
    if (!panggil.ada()) { res.status(400).json({ ok: false, error: 'Isi kunci Panggil dulu.' }); return; }
    if (panggilTrading.status().berjalan) { res.status(400).json({ ok: false, error: 'Tarikan sedang berjalan.' }); return; }
    void panggilTrading.tarik('manual').catch((e) => console.warn('[Panggil trading]', e?.message || e));
    res.json({ ok: true });
});
GambarAi.panggilGambar = (o) => gambarPanggil(panggil, o);
const aiAdaId = (id: string) => roster().some((a) => a.id === id);
const radarX = new RadarX(config.dataDir, {
    panggil, owner: config.ownerName,
    ai: (peran, judul, prompt) => { const id = peran === 'riset' ? (aiAdaId('sosmed-riset') ? 'sosmed-riset' : 'default') : (aiAdaId('sosmed-penulis') ? 'sosmed-penulis' : 'default'); return percakapan.tugas(id, judul, prompt, 'Konten → X & Copywriting'); },
    kabari: (t) => { void kabariTelegram(t).catch(() => undefined); },
    konteksIde: () => {
        const out: string[] = [];
        for (const p of ['us', 'idx'] as const) {
            const b = kronosNew.terakhir(p);
            if (b?.lolos?.length) out.push(`Sinyal Kronos New ${p === 'idx' ? 'IDX' : 'AS'} (${b.tgl}, prediksi statistik bukan saran): ${b.lolos.slice(0, 6).map((x) => `${x.s} ${x.gaya} masuk ${x.harga} target ${x.target.harga} (${x.target.pct}%) stop ${x.stop.harga}, peluang naik ${Math.round(x.kronos.pNaik)}%, verdict ${x.verdict.skor}/100`).join('; ')}`);
        }
        for (const [nama, sc] of [['AS', screener], ['IDX', screenerIdx]] as const) {
            try {
                const d: any = sc.data(20, '');
                const kuat = (d.baris || []).filter((b: any) => (b.skor?.semua?.asli || b.skor?.semua?.label) === 'Beli kuat').slice(0, 6).map((b: any) => `${b.s} (${b.nama || ''}, ${b.chg1d != null ? `${b.chg1d > 0 ? '+' : ''}${Number(b.chg1d).toFixed(1)}% hari ini` : ''})`);
                if (kuat.length) out.push(`Saham ${nama} berlabel "Beli kuat" di screener kantor: ${kuat.join(', ')}`);
                const tape = (d.pasar?.tape || d.tape || []).slice(0, 6).map((t: any) => `${t.nama || t.s} ${t.chg != null ? `${t.chg > 0 ? '+' : ''}${Number(t.chg).toFixed(2)}%` : ''}`).filter(Boolean);
                if (tape.length) out.push(`Indeks ${nama}: ${tape.join(', ')}`);
            } catch { /* data belum ada */ }
        }
        return out.join('\n') || '(Belum ada data pasar terbaru dari kantor.)';
    }
});
setInterval(() => { void radarX.detak(); }, 10 * 60_000).unref();
const rX = (fn: (req: any) => any) => async (req: any, res: any) => { try { res.json({ ok: true, ...(await fn(req)) }); } catch (e: any) { res.status(400).json({ ok: false, error: String(e?.message || e) }); } };
app.get('/api/kantor/x', requireToken, rX(() => ({ ...radarX.data(), panggil: panggil.status() })));
app.get('/api/kantor/x/saldo', requireToken, rX(async () => ({ saldo: (await panggil.saldo()).idr })));
app.get('/api/kantor/x/diagnosa', requireToken, rX(async () => ({ mentah: panggil.mentah(), alat: await panggil.daftarAlat().then((t: any[]) => t.map((x) => ({ name: x.name, description: String(x.description || '').slice(0, 300), input: x.inputSchema }))).catch((e) => String(e?.message || e)) })));
app.post('/api/kantor/x/kunci', requireToken, rX((req) => { panggil.setKunci(String(req.body?.kunci || '')); papan.catat({ ai: 'default', nama: '', judul: 'Kunci Panggil (panggil.net) dipasang', sumber: 'sistem', status: 'selesai' } as any); return {}; }));
app.post('/api/kantor/x/kunci/hapus', requireToken, rX(() => { panggil.hapusKunci(); return {}; }));
app.post('/api/kantor/x/batas', requireToken, rX((req) => { panggil.aturBatas({ batasHari: req.body?.batasHari != null ? Number(req.body.batasHari) : undefined, maksPanggil: req.body?.maksPanggil != null ? Number(req.body.maksPanggil) : undefined }); return { panggil: panggil.status() }; }));
const jalankanX = (judul: string, fn: () => Promise<any>, ok: (r: any) => string) => papan.jalankan({ ai: aiAdaId('sosmed-riset') ? 'sosmed-riset' : 'default', judul, sumber: 'tugas' } as any, fn, ok);
app.post('/api/kantor/x/pindai', requireToken, rX(() => { if (radarX.jalan) throw new Error('Radar X sedang berjalan.'); if (!panggil.ada()) throw new Error('Isi kunci Panggil dulu.'); void jalankanX('Radar X: memindai post viral', () => radarX.pindaiSemua('manual'), () => 'Selesai.').catch(() => undefined); return {}; }));
app.post('/api/kantor/x/follower', requireToken, rX(() => { if (!panggil.ada()) throw new Error('Isi kunci Panggil dulu.'); void jalankanX('Radar X: mencatat follower akun', () => radarX.catatFollower(), (n: number) => `${n} akun dicatat.`).catch(() => undefined); return {}; }));
app.post('/api/kantor/x/niche', requireToken, rX((req) => { radarX.aturNiche(Array.isArray(req.body?.niche) ? req.body.niche : []); return {}; }));
app.post('/api/kantor/x/akun', requireToken, rX((req) => ({ user: radarX.tambahAkun(String(req.body?.user || ''), String(req.body?.niche || '')) })));
app.post('/api/kantor/x/akun/:u/hapus', requireToken, rX((req) => { radarX.hapusAkun(String(req.params.u)); return {}; }));
app.post('/api/kantor/x/gaya/pelajari', requireToken, rX(async (req) => ({ gaya: await radarX.pelajariGaya(String(req.body?.user || '').replace(/^@/, ''), req.body?.niche ? String(req.body.niche) : undefined) })));
app.post('/api/kantor/x/gaya/:id/hapus', requireToken, rX((req) => { radarX.hapusGaya(String(req.params.id)); return {}; }));
app.post('/api/kantor/x/ide', requireToken, rX(async (req) => ({ ide: await radarX.ide(String(req.body?.fokus || '').slice(0, 200)) })));
app.post('/api/kantor/x/tulis', requireToken, rX(async (req) => {
    const jenis = ['post', 'thread', 'artikel', 'quote', 'challenge'].includes(req.body?.jenis) ? req.body.jenis : 'post';
    const topik = String(req.body?.topik || '').trim(); if (!topik && jenis !== 'challenge') throw new Error('Isi topiknya dulu.');
    return { draf: await radarX.tulis({ jenis, topik: topik || 'Update challenge', gaya: req.body?.gaya ? String(req.body.gaya) : undefined, quoteUrl: req.body?.quoteUrl ? String(req.body.quoteUrl) : undefined, catatan: req.body?.catatan ? String(req.body.catatan).slice(0, 1000) : undefined }) };
}));
app.post('/api/kantor/x/draf/:id', requireToken, rX((req) => ({ draf: radarX.ubahDraf(String(req.params.id), String(req.body?.isi || '')) })));
app.post('/api/kantor/x/draf/:id/hapus', requireToken, rX((req) => { radarX.hapusDraf(String(req.params.id)); return {}; }));
app.post('/api/kantor/x/challenge', requireToken, rX((req) => ({ challenge: radarX.aturChallenge(req.body || {}) })));
// Pesan dari proses lain (pembaca WhatsApp, perintah CLI) & hasil pekerjaan terjadwal Hermes → chat aplikasi.
setInterval(() => { for (const x of ambilAntre(config.dataDir)) void kabarDari(x.ai || undefined)(x.teks).catch(() => undefined); }, 5_000).unref();
pengamatCron({ hermesHome: config.hermesHome, dataDir: config.dataDir, kirim: (aiId, judul, isi) => { void kabarDari(roster().some((a) => a.id === aiId) ? aiId : 'default')(`⏰ ${judul}\n\n${isi}`); } });
const aturCronLokal = () => {
    const f = path.join(config.dataDir, 'atur-cron-lokal.sh');
    try { fs.writeFileSync(f, ATUR_CRON_LOKAL); } catch { return; }
    jalankanBerkas('bash', [f], { timeout: 60_000, env: { ...process.env, HERMES_HOME: config.hermesHome } }, (err, stdout) => {
        const n = /JUMLAH (\d+)/.exec(String(stdout || ''))?.[1];
        if (err) console.warn('[Pusat kabar] cron lokal:', String(stdout || err.message).slice(-200));
        else if (n && n !== '0') papan.catat({ ai: ID_JONI, nama: '', judul: `Memindahkan ${n} pengingat/jadwal AI dari Telegram ke chat aplikasi`, sumber: 'sistem', status: 'selesai' });
    });
};
setTimeout(aturCronLokal, 20_000); setInterval(aturCronLokal, 30 * 60_000).unref();
app.get('/api/kantor/saluran-kabar', requireToken, (_req, res) => { res.json({ ok: true, ...bacaSaluran(config.dataDir) }); });
app.post('/api/kantor/saluran-kabar', requireToken, (req, res) => { res.json({ ok: true, ...simpanSaluran(config.dataDir, { telegram: !!req.body?.telegram }) }); });
// Pemulihan tanpa membuka VPS: kalau .env sempat tertimpa, kabari Pak Rico (nama kunci saja), dan kirim kata sandi sementara SEKALI ke Telegram.
setTimeout(() => {
    if (envDipulihkan.length) void kabariTelegram(`🛡️ Kantor: file .env sempat kehilangan ${envDipulihkan.length} pengaturan (${envDipulihkan.join(', ')}). Sudah dipulihkan otomatis dari cadangan.`).catch(() => undefined);
    const sementara = auth.kataSandiSementara();
    if (!sementara) return;
    const tanda = path.join(config.dataDir, 'kantor-password-dikabari');
    const sidik = crypto.createHash('sha256').update(sementara).digest('hex');
    try { if (fs.readFileSync(tanda, 'utf8').trim() === sidik) return; } catch { /* belum pernah */ }
    void telegramRahasia(config.hermesHome, [
        '🔑 Kantor Virtual: KANTOR_PASSWORD tidak ada di .env, jadi kantor memakai kata sandi sementara:',
        sementara,
        'Masuk dengan itu, lalu (kalau mau) isi lagi KANTOR_PASSWORD di ~/kantor-virtual/.env dan mulai ulang layanan. Hapus pesan ini setelah dipakai.'
    ].join('\n')).then((r) => { if (r === true) try { fs.writeFileSync(tanda, sidik, { mode: 0o600 }); } catch { /* */ } }).catch(() => undefined);
}, 20_000);
const namaJoni = () => roster().find((a) => a.id === ID_JONI)?.nama || 'Joni';
/** Statistik N hari: gabungan bulan ini + bulan lalu (supaya awal bulan tidak terlihat kosong). */
async function statHr(hari: number): Promise<StatAi[]> {
    const kini = papan.bulanIni();
    const lalu = bulanWib(Date.now() - 31 * 86400_000);
    const a = (await semuaKerja(kini)).items, b = lalu !== kini ? papan.daftar(lalu) : [];
    return statistik([...a, ...b], roster().filter((x) => x.id !== ID_HR).map((x) => ({ id: x.id, nama: x.nama, peran: x.peran })), hari);
}
const TERLARANG = /\b(beli|membeli|jual|menjual|transfer|kirim(kan)?\s+(email|pesan|uang)|posting|unggah|hapus|menghapus|bayar|membayar)\b/i;
/** Joni menyusun usulan tugas untuk AI yang menganggur lalu MEMINTA PERSETUJUAN Pak Rico lewat chat pribadi. */
async function usulkanTugas(ngg: StatAi[], pembuka: string, tanyaPerintah: boolean) {
    const desk = new Map(roster().map((a) => [a.id, a.deskripsi]));
    let dariAi = new Map<string, { judul: string; isi: string }>();
    if (ngg.length) {
        try { dariAi = ambilUsulanJson(await percakapan.tugas(ID_JONI, 'Menyusun usulan tugas untuk anggota yang menganggur', hr.promptUsulan(ngg, desk), `${ngg.length} anggota belum punya pekerjaan minggu ini: ${ngg.map((s) => s.nama).join(', ')}`), new Set(ngg.map((s) => s.id))); }
        catch (e: any) { console.warn('[HR] Joni gagal menyusun usulan, pakai cadangan:', e?.message || e); }
    }
    const baru = hr.tambahUsulan(ngg.map((s) => {
        const u = dariAi.get(s.id); const aman = u && !TERLARANG.test(`${u.judul} ${u.isi}`) ? u : hr.usulanPolos(s);
        return { s, judul: aman.judul, isi: aman.isi, alasan: `Tidak ada pekerjaan selesai maupun berjalan dalam 7 hari terakhir.` };
    }));
    const baris: string[] = [pembuka];
    if (baru.length) {
        baris.push('', 'Saya usul mendelegasikan tugas berikut — mohon persetujuan Bapak:');
        baru.forEach((u, i) => baris.push(`${i + 1}. **${u.nama}** — ${u.judul}\n   ${u.isi}`));
        baris.push('', 'Setujui / tolak / ubah di **Kantor → Papan kerja → Persetujuan**. Tugas baru saya kirim setelah Bapak setuju.');
    }
    if (tanyaPerintah) baris.push('', 'Minggu ini Bapak belum memberi perintah apa pun ke tim. Ada yang ingin dikerjakan? Tulis saja di sini, nanti saya bagi ke orang yang tepat.');
    if (baris.length > 1) {
        percakapan.pesan(ID_JONI, ID_JONI, namaJoni(), baris.join('\n'));
        kabariTelegram(`🧑‍💼 ${namaJoni()}: ${baru.length ? `${baru.length} usulan tugas menunggu persetujuan Bapak` : 'minggu ini belum ada perintah dari Bapak'} — buka Chat ${namaJoni()} / Kantor → Papan kerja.`).catch(() => undefined);
    }
    return baru;
}
/** Cek mingguan (Senin): siapa menganggur → usulan tugas; belum ada perintah → Joni bertanya. */
async function cekMingguan(sebab: string) {
    if (hr.sibuk) return; hr.sibuk = 'cek';
    try {
        const stat = await statHr(7);
        const ngg = stat.filter((s) => s.menganggur && s.id !== ID_JONI && !hr.menunggu.some((u) => u.ai === s.id)); // Joni kepala tim: tidak mengusulkan tugas untuk dirinya sendiri
        const diam = Date.now() - percakapan.terakhirOwner() > 7 * 86400_000;
        await usulkanTugas(ngg, ngg.length ? `Pak Rico, hasil cek mingguan (${sebab}): ${ngg.map((s) => s.nama).join(', ')} belum punya pekerjaan dalam 7 hari terakhir.` : `Pak Rico, cek mingguan (${sebab}): semua anggota tim punya pekerjaan minggu ini.`, diam);
        hr.st.mingguKe = kunciMinggu(); hr.simpan();
    } finally { hr.sibuk = ''; }
}
/** Review HR berkala: bandingkan kinerja semua AI, laporkan ke Grup Kantor, teruskan yang menganggur ke Joni. */
async function reviewHr(sebab: string) {
    if (hr.sibuk) return; hr.sibuk = 'review';
    try {
        const stat = await statHr(hr.hariReview);
        const adaHr = roster().find((a) => a.id === ID_HR);
        let teks = '', oleh = adaHr?.nama || 'HR Officer';
        try {
            if (adaHr) teks = await percakapan.tugas(ID_HR, `Review kinerja tim AI (${hr.hariReview} hari)`, hr.promptReview(stat), `Membandingkan ${stat.length} anggota (${sebab}).`);
            else { teks = (await papan.jalankan({ ai: ID_HR, nama: 'HR Officer', judul: `Review kinerja tim AI (${hr.hariReview} hari)`, detail: `Membandingkan ${stat.length} anggota (${sebab}).`, sumber: 'tugas' }, async () => (await OfficeRoom.sharedLlm()?.complete('Kamu HR Officer yang adil dan lugas.', hr.promptReview(stat), 500, 2)) || '')) || ''; }
        } catch (e: any) { console.warn('[HR] review AI gagal:', e?.message || e); }
        if (!teks.trim()) { teks = hr.reviewPolos(stat); oleh = `${oleh} (ringkasan otomatis)`; }
        hr.st.review.push({ at: Date.now(), oleh, hari: hr.hariReview, teks: teks.trim().slice(0, 2500), stat }); hr.st.reviewAt = Date.now(); hr.simpan();
        const papanTeks = stat.map((s) => `${s.peringkat}. ${s.nama}: ${s.selesai} selesai, ${s.gagal} gagal${s.menganggur ? ' ⚠️ menganggur' : ''}`).join('\n');
        percakapan.pesan('grup', ID_HR, oleh, `📋 **Review kinerja ${hr.hariReview} hari**\n${teks.trim()}\n\n${papanTeks}`);
        const ngg = stat.filter((s) => s.menganggur && s.id !== ID_JONI && !hr.menunggu.some((u) => u.ai === s.id)); // Joni kepala tim: tidak mengusulkan tugas untuk dirinya sendiri
        if (ngg.length) await usulkanTugas(ngg, `Pak Rico, ${oleh} melaporkan ke saya: ${ngg.map((s) => s.nama).join(', ')} menganggur.`, false);
    } finally { hr.sibuk = ''; }
}
setInterval(() => {
    const w = new Date(Date.now() + 7 * 3600_000), jam = w.getUTCHours();
    if (jam < 9 || jam > 20 || !roster().length) return;
    if (Date.now() >= hr.reviewBerikut()) reviewHr('terjadwal').catch((e) => console.warn('[HR]', e?.message || e));
    else if (w.getUTCDay() === 1 && hr.st.mingguKe !== kunciMinggu()) cekMingguan('Senin').catch((e) => console.warn('[HR]', e?.message || e));
}, 3600_000);
app.get('/api/kantor/hr', requireToken, async (_req, res) => {
    try { res.json({ ok: true, hari: hr.hariReview, stat: await statHr(hr.hariReview), review: hr.st.review.slice(-3).reverse(), usulan: hr.st.usulan.slice(-30).reverse(), reviewBerikut: hr.reviewBerikut(), sibuk: hr.sibuk, adaHr: roster().some((a) => a.id === ID_HR) }); }
    catch (e: any) { res.status(500).json({ ok: false, error: String(e?.message || e) }); }
});
/** Buat profil Hermes "HR Officer" (Hana) di VPS — sekali saja, lewat tombol di Papan kerja. */
app.post('/api/kantor/hr/pasang', requireToken, (_req, res) => {
    const f = path.join(config.dataDir, 'atur-hr.sh');
    try { fs.writeFileSync(f, ATUR_HR); } catch (e: any) { res.status(500).json({ ok: false, error: String(e?.message || e) }); return; }
    jalankanBerkas('bash', [f], { timeout: 60_000, env: { ...process.env, HERMES_HOME: config.hermesHome } }, (err, stdout, stderr) => {
        rosterCache.at = 0;
        if (err) { res.status(400).json({ ok: false, error: String(stdout || stderr || err.message).trim().split('\n').slice(-2).join(' ').slice(0, 300) }); return; }
        papan.catat({ ai: 'default', nama: '', judul: 'Merekrut AI baru: Hana (HR Officer)', sumber: 'sistem', status: 'selesai' });
        res.json({ ok: true, pesan: String(stdout).trim().split('\n').slice(-2).join(' ') });
    });
});
app.post('/api/kantor/hr/jalankan', requireToken, (req, res) => {
    const p = req.body?.jenis === 'cek' ? cekMingguan('diminta Pak Rico') : reviewHr('diminta Pak Rico');
    p.catch((e) => console.warn('[HR]', e?.message || e));
    res.json({ ok: true });
});
app.post('/api/kantor/hr/usulan/:id', requireToken, async (req, res) => {
    try {
        const u = hr.st.usulan.find((x) => x.id === String(req.params.id));
        if (!u || u.status !== 'menunggu') throw new Error('Usulan tidak ditemukan atau sudah diputus.');
        if (req.body?.aksi === 'tolak') {
            u.status = 'ditolak'; u.diputus = Date.now(); hr.simpan();
            percakapan.pesan(ID_JONI, ID_JONI, namaJoni(), `Baik Pak, usulan tugas untuk ${u.nama} ("${u.judul}") saya batalkan.`);
        } else {
            const judul = String(req.body?.judul || u.judul).trim().slice(0, 120), isi = String(req.body?.isi || u.isi).trim().slice(0, 600);
            if (!judul) throw new Error('Judul tugas kosong.');
            const r = await hermesProfiles.createTask({ title: judul, assignee: u.ai, body: `${isi}\n\n(Didelegasikan ${namaJoni()} setelah disetujui ${config.ownerName}. Hanya riset/laporan — jangan membeli/menjual, mengirim pesan keluar, memposting, atau menghapus data.)`, createdBy: 'kantor:joni', idempotencyKey: `usulan-${u.id}` });
            if (!r.ok) throw new Error(`Tugas gagal dikirim ke ${u.nama}: ${r.error || 'Hermes tidak menjawab'}`);
            u.status = 'disetujui'; u.diputus = Date.now(); u.judul = judul; u.isi = isi; u.tugasId = r.id; hr.simpan();
            percakapan.pesan(ID_JONI, ID_JONI, namaJoni(), `✅ Disetujui. Tugas "${judul}" sudah saya delegasikan ke ${u.nama}. Perkembangannya bisa dilihat di Papan kerja.`);
        }
        res.json({ ok: true, usulan: u });
    } catch (e: any) { res.status(400).json({ ok: false, error: String(e?.message || e) }); }
});

// ── CRM (nasabah, chat WA + usulan AI, pipeline, proses, jadwal): lihat kantor/crmRute.ts. AI hanya jalur privat (Hermes). ──
pasangCrm({ app, requireToken, dataDir: config.dataDir, tanya: (p) => percakapan.sekali(roster().some((a) => a.id === 'crm') ? 'crm' : 'default', p), kabari: kabarDari(() => 'default'), waStatus: () => statusWa(config.dataDir), kalender, akunCrm: () => akunCrm(config.dataDir) });

/* ── CRM · nomor WhatsApp: tautkan nomor nasabah dari halaman Pengaturan (kode 8 huruf, tanpa perintah di VPS) ── */
let pairWa: { akun: AkunWa; nomor: string; status: 'minta' | 'kode' | 'ok' | 'gagal'; kode?: string; pesan?: string; at: number; proc?: ReturnType<typeof spawn> } | null = null;
const statusAkunWa = (akun: AkunWa) => {
    try { const s = JSON.parse(fs.readFileSync(path.join(config.dataDir, 'wa', `status-${akun}.json`), 'utf8')); return Date.now() - s.at < 120_000 ? String(s.status) : 'mati'; } catch { return 'mati'; }
};
app.get('/api/kantor/crm/wa', requireToken, (_req, res) => {
    res.json({
        ok: true, crm: akunCrm(config.dataDir),
        akun: (['utama', 'nasabah'] as AkunWa[]).map((a) => ({ akun: a, tertaut: waLinked(config.dataDir, a), nomor: waNomor(config.dataDir, a), status: waLinked(config.dataDir, a) ? statusAkunWa(a) : 'belum' })),
        pair: pairWa && Date.now() - pairWa.at < 20 * 60_000 ? { akun: pairWa.akun, nomor: pairWa.nomor, status: pairWa.status, kode: pairWa.kode, pesan: pairWa.pesan } : null,
    });
});
app.post('/api/kantor/crm/wa/tautkan', requireToken, express.json(), (req, res) => {
    try {
        const akun: AkunWa = 'nasabah';
        const nomor = String(req.body?.nomor || '').replace(/\D/g, '').replace(/^0/, '62');
        if (!/^62\d{8,13}$/.test(nomor)) throw new Error('Nomor tidak valid. Tulis seperti 0812xxxx.');
        if (waLinked(config.dataDir, akun)) throw new Error('Nomor nasabah sudah tertaut. Lepas dulu kalau ingin mengganti.');
        if (nomor === waNomor(config.dataDir, 'utama')) throw new Error('Itu nomor pegawai yang sudah tertaut. Pakai nomor lain untuk nasabah.');
        if (pairWa?.proc && pairWa.status !== 'ok' && pairWa.status !== 'gagal') pairWa.proc.kill();
        const proc = spawn(process.execPath, [process.argv[1], '--wa-pair', akun, nomor], { env: process.env, stdio: ['ignore', 'pipe', 'pipe'] });
        const st = { akun, nomor, status: 'minta' as const, at: Date.now(), proc } as NonNullable<typeof pairWa>; pairWa = st;
        let sisa = '';
        proc.stdout!.on('data', (b: Buffer) => {
            sisa += b.toString(); const baris = sisa.split('\n'); sisa = baris.pop() || '';
            for (const l of baris) {
                if (l.startsWith('KODE:')) { st.kode = l.slice(5).trim(); st.status = 'kode'; st.at = Date.now(); }
                else if (l.startsWith('OK:')) { st.status = 'ok'; st.pesan = 'WhatsApp nasabah tersambung.'; setTimeout(() => ulangWa(), 2000); }
                else if (l.startsWith('GAGAL:')) { st.status = 'gagal'; st.pesan = l.slice(6).trim(); }
            }
        });
        proc.on('exit', () => { if (st.status !== 'ok' && st.status !== 'gagal') { st.status = 'gagal'; st.pesan = st.pesan || 'Proses tautan berhenti. Coba lagi.'; } });
        res.json({ ok: true });
    } catch (e: any) { res.status(400).json({ ok: false, error: String(e?.message || e) }); }
});
app.post('/api/kantor/crm/wa/batal', requireToken, (_req, res) => { if (pairWa?.proc && pairWa.status !== 'ok') pairWa.proc.kill(); pairWa = null; res.json({ ok: true }); });
app.post('/api/kantor/crm/wa/lepas', requireToken, (_req, res) => {
    waLogoutCli(config.dataDir, 'nasabah');
    try { fs.unlinkSync(path.join(config.dataDir, 'wa', 'status-nasabah.json')); } catch { /* */ }
    pairWa = null; ulangWa();
    res.json({ ok: true });
});
// ── Divisi Social Media (banyak akun & platform): lihat kantor/sosmedRute.ts ──
const sosmedTim = pasangSosmed({
    app, requireToken, dataDir: config.dataDir, hermesHome: config.hermesHome, skillDir: path.join(__dirname, 'hermes-skills'),
    roster, resetRoster: () => { rosterCache.at = 0; }, papan, percakapan, llm: () => OfficeRoom.sharedLlm() as any,
    berkas, kabari: kabarDari('sosmed'), idJoni: ID_JONI, namaJoni, aturSosmed: ATUR_SOSMED, jalankanBerkas, router: () => percakapan.router, claude: claudeLangganan, portLokal: config.port
});
// Pengumpul data IDX: kalau ada laptop Agen Studio yang menyala dan data IDX belum lengkap → beri tugas 'idx-kumpul'.
let mintaIdxSekarang: () => { ok: boolean; pesan: string } = () => ({ ok: false, pesan: 'Belum siap.' });
{
    const studioIdx: any = (sosmedTim as any).studioVideo;
    const cekIdx = () => {
        try {
            const butuh = dataIdx.butuh(semuaPantau()); if (!butuh) return;
            const pc = (studioIdx.pekerjaPc() as any[]).find((w) => w.online && w.versi && w.versi >= '1.3.0');
            if (!pc) return;
            const ada = (studioIdx.st.tugas || []).find((t: any) => t.jenis === 'idx-kumpul' && ['antre', 'jalan'].includes(t.status));
            if (ada) return;
            const terakhir = (studioIdx.st.tugas || []).filter((t: any) => t.jenis === 'idx-kumpul').at(-1);
            if (terakhir && Date.now() - (terakhir.selesai || terakhir.dibuat) < (terakhir.status === 'gagal' ? 30 : 10) * 60_000) return;
            studioIdx.antreTugas('idx-kumpul', pc.id, 'idx', butuh);
        } catch (e: any) { console.warn('[Data IDX]', e?.message || e); }
    };
    studioIdx.daftarPenangan('idx-kumpul', async (t: any) => {
        const f = path.join(studioIdx.dirTugas(t.id), 'idx.json');
        try { const ringkas = dataIdx.terima(JSON.parse(fs.readFileSync(f, 'utf8'))); console.log('[Data IDX] diterima:', ringkas); }
        finally { try { fs.rmSync(studioIdx.dirTugas(t.id), { recursive: true, force: true }); } catch { /* */ } }
    });
    setInterval(cekIdx, 5 * 60_000).unref();
    setTimeout(cekIdx, 60_000).unref();
    // ── Harga saham AS lewat laptop: hanya saat SEMUA sumber harga di server sedang diblokir (Yahoo 429, CNBC/Stooq 403, …). ──
    pasangCacheLaptop(path.join(config.dataDir, 'harga-laptop'));
    const cekHargaUs = async () => {
        try {
            if (!statusHarga.galat || !semuaSumberDiblokir()) return;
            const pc = (studioIdx.pekerjaPc() as any[]).find((w) => w.online && w.versi && w.versi >= '1.4.0');
            if (!pc) return;
            const semua = (studioIdx.st.tugas || []) as any[];
            if (semua.some((t) => t.jenis === 'harga-us' && ['antre', 'jalan'].includes(t.status))) return;
            const terakhir = semua.filter((t) => t.jenis === 'harga-us').at(-1);
            if (terakhir && Date.now() - (terakhir.selesai || terakhir.dibuat) < (terakhir.status === 'gagal' ? 30 : 180) * 60_000) return;
            const simbol = Array.from(new Set([...(await screener.simbolSemesta()), ...semuaPantau().filter((x) => !/\.JK$/i.test(x))]));
            studioIdx.antreTugas('harga-us', pc.id, 'us', { simbol, rentang: '1y' });
            console.log(`[Harga AS] server diblokir sumber harga — ${simbol.length} saham diambil lewat laptop ${pc.nama || pc.id}`);
        } catch (e: any) { console.warn('[Harga AS] laptop:', e?.message || e); }
    };
    studioIdx.daftarPenangan('harga-us', async (t: any) => {
        const f = path.join(studioIdx.dirTugas(t.id), 'harga.json');
        try {
            const j = JSON.parse(fs.readFileSync(f, 'utf8')); const n = simpanHargaLaptop(j.harga || {});
            console.log(`[Harga AS] dari laptop: ${n} saham${j.galat?.length ? ` (${j.galat.length} gagal)` : ''}`);
            if (n) { statusHarga.galat = ''; void screener.perbaruiTeknikal(true).catch((e: any) => console.warn('[Harga AS] hitung ulang:', e?.message || e)); }
        } finally { try { fs.rmSync(studioIdx.dirTugas(t.id), { recursive: true, force: true }); } catch { /* */ } }
    });
    setInterval(() => { void cekHargaUs(); }, 10 * 60_000).unref();
    setTimeout(() => { void cekHargaUs(); }, 3 * 60_000).unref();
    /** Tombol "Ambil data IDX sekarang": kirim tugas langsung (tanpa menunggu jadwal 5 menit) dan jelaskan kenapa kalau tidak bisa. */
    mintaIdxSekarang = () => {
        const butuh = dataIdx.butuh(semuaPantau());
        if (!butuh) return { ok: true, pesan: 'Data IDX sudah lengkap untuk hari bursa terakhir.' };
        const pcs = studioIdx.pekerjaPc() as any[], baru = studioIdx.versiAgen?.() || '1.3.0';
        const ada = (studioIdx.st.tugas || []).find((t: any) => t.jenis === 'idx-kumpul' && ['antre', 'jalan'].includes(t.status));
        if (ada) return { ok: true, pesan: `Laptop sedang mengumpulkan data IDX (${ada.status === 'antre' ? 'menunggu laptop mengambil tugas' : 'berjalan'}). Pengambilan pertama ±15–30 menit.` };
        const pc = pcs.find((w) => w.online && w.versi && w.versi >= '1.3.0');
        if (!pc) {
            const lama = pcs.find((w) => w.online);
            if (lama) return { ok: false, pesan: `${lama.nama} menyala, tapi Agen Studio-nya versi ${lama.versi || 'lama'}. Agen Studio sedang memperbarui diri ke ${baru} — coba tekan lagi ±3–5 menit lagi. Kalau tetap begini, tutup lalu buka lagi Agen Studio (atau pasang ulang dari tab Data IDX).` };
            if (pcs.length) return { ok: false, pesan: `Agen Studio di ${pcs.map((w) => w.nama).join(', ')} tidak sedang berjalan. Nyalakan laptop; kalau sudah menyala, pasang ulang Agen Studio dari tab Data IDX.` };
            return { ok: false, pesan: 'Belum ada laptop dengan Agen Studio yang tersambung ke kantor. Pasang dulu dari tab Data IDX (tombol "Pasang Agen Studio di laptop ini").' };
        }
        studioIdx.antreTugas('idx-kumpul', pc.id, 'idx', butuh);
        return { ok: true, pesan: `Tugas dikirim ke ${pc.nama}. Pengambilan pertama ±15–30 menit; halaman terisi sendiri sesudahnya.` };
    };
}
app.post('/api/kantor/idx/kumpul', requireToken, (_req, res) => { try { const r = mintaIdxSekarang(); res.json(r.ok ? r : { ...r, error: r.pesan }); } catch (e: any) { res.status(500).json({ ok: false, pesan: String(e?.message || e) }); } });


// ── Kotak "Perlu keputusan Bapak" (ATM Munder Difflin: satu antrean persetujuan, tiap item bertiket) ──
const fileKode = path.join(config.dataDir, 'keputusan-kode.json');
let kodeSt: { n: Record<string, number>; peta: Record<string, string> } = { n: {}, peta: {} };
try { kodeSt = { ...kodeSt, ...JSON.parse(fs.readFileSync(fileKode, 'utf8')) }; } catch { /* baru */ }
const kodeUntuk = (awalan: string, kunci: string) => {
    const k = `${awalan}:${kunci}`;
    if (!kodeSt.peta[k]) { kodeSt.n[awalan] = (kodeSt.n[awalan] || 0) + 1; kodeSt.peta[k] = `${awalan}-${kodeSt.n[awalan]}`; try { fs.writeFileSync(fileKode, JSON.stringify(kodeSt)); } catch { /* */ } }
    return kodeSt.peta[k];
};
interface Keputusan { kode: string; jenis: 'tugas' | 'posting' | 'balasan' | 'rem'; judul: string; detail: string; dari: string; at: number; buka?: { halaman: string }; setuju?: { url: string; body?: any; label: string }; tolak?: { url: string; body?: any; label: string } }
app.get('/api/kantor/keputusan', requireToken, (_req, res) => {
    const out: Keputusan[] = [];
    const nm = (id: string) => roster().find((a) => a.id === id)?.nama || id;
    for (const u of hr.st.usulan.filter((x) => x.status === 'menunggu')) out.push({ kode: kodeUntuk('TGS', u.id), jenis: 'tugas', judul: `Tugas untuk ${u.nama}: ${u.judul}`, detail: [u.isi, u.alasan && `Alasan: ${u.alasan}`].filter(Boolean).join('\n'), dari: namaJoni(), at: (u as any).dibuat || Date.now(), setuju: { url: `/api/kantor/hr/usulan/${u.id}`, body: { aksi: 'setuju' }, label: 'Setujui & kirim' }, tolak: { url: `/api/kantor/hr/usulan/${u.id}`, body: { aksi: 'tolak' }, label: 'Tolak' } });
    for (const c of sosmedTim.semua()) {
        const ap = sosmedTim.autopilot(c.a.id), akun = encodeURIComponent(c.a.id);
        if (!ap.aktif) for (const k of c.s.st.konten.filter((x) => x.status === 'aset' && !x.disetujui)) out.push({ kode: kodeUntuk('KON', `${c.a.id}/${k.id}`), jenis: 'posting', judul: `Unggah "${k.judul}"`, detail: `${c.a.nama} · ${k.format} · jadwal ${k.tgl} ${k.jam || ''}`.trim(), dari: 'Vino', at: k.diubah || Date.now(), buka: { halaman: 'sosmed' }, setuju: { url: `/api/kantor/sosmed/konten/${k.id}/setujui?akun=${akun}`, label: 'Setujui unggah' } });
        if (!ap.aktif || !ap.balas) for (const m of c.s.st.komentar.filter((x) => x.status === 'draf' && x.draf).slice(0, 30)) out.push({ kode: kodeUntuk('KOM', `${c.a.id}/${m.id}`), jenis: 'balasan', judul: `Balas @${m.user}`, detail: `Komentar: ${m.teks}\nDraf: ${m.draf}`, dari: 'Dea', at: m.at, setuju: { url: `/api/kantor/sosmed/komentar/${m.id}/kirim?akun=${akun}`, body: {}, label: 'Kirim balasan' }, tolak: { url: `/api/kantor/sosmed/komentar/${m.id}/abaikan?akun=${akun}`, body: {}, label: 'Abaikan' } });
    }
    for (const a of roster()) { const r = rem.ringkas(a.id); if (r.status === 'henti') out.push({ kode: kodeUntuk('REM', `${a.id}/${r.sejak}`), jenis: 'rem', judul: `${a.nama} dihentikan rem otonomi`, detail: r.sebab, dari: 'Rem otonomi', at: r.sejak, setuju: { url: `/api/kantor/rem/${a.id}/lanjutkan`, body: {}, label: 'Lanjutkan' } }); }
    void nm;
    res.json({ ok: true, item: out.sort((a, b) => b.at - a.at) });
});

// ── Knowledge Reels (Kirana + tim, gotong royong): lihat kantor/krRute.ts ──
const knowledgeReels = pasangKr({
    app, requireToken, dataDir: config.dataDir, hermesHome: config.hermesHome, roster, resetRoster: () => { rosterCache.at = 0; }, papan, percakapan,
    llm: () => OfficeRoom.sharedLlm() as any, catatan: { tulis: (rel, isi) => catatan.tulis(rel, isi) },
    saham: () => { const st = tradingDesk.load(); return { simbol: screener.daftarSimbol(), watchlist: Array.from(new Set([...st.positions.map((p) => p.symbol), ...st.watchlist])), detail: (s) => screener.detail(s) }; },
    kabari: kabariTelegram, aturKurator: ATUR_KURATOR, jalankanBerkas
});

// ── Rutin tambahan (keuangan mingguan) + pengatur model hemat token yang ditata HR: lihat kantor/rutin.ts ──
pasangRutin({
    app, requireToken, dataDir: config.dataDir, hermesHome: config.hermesHome, roster, papan, percakapan, llm: () => OfficeRoom.sharedLlm() as any,
    transaksi: async () => (await pencatat.report()).transaksi, batas: () => anggaran.get().batas || {}, kabari: kabariTelegram, idHr: ID_HR,
    catatan: { tulis: (rel, isi) => catatan.tulis(rel, isi) },
    saham: () => { const st = tradingDesk.load(); return { watchlist: Array.from(new Set([...st.positions.map((p) => p.symbol), ...st.watchlist])), detail: (s) => screener.detail(s) }; },
    agenda: (h) => kalender.agenda(h), berkas: { root: berkas.root, kuota: berkas.kuota },
    kr: () => ({ post: knowledgeReels.st.post, catatan: knowledgeReels.st.catatan, judulPost: (id) => knowledgeReels.st.post.find((p) => p.id === id)?.judul || '' }),
    sosmed: () => sosmedTim.semua().map((c) => ({ id: c.a.id, nama: c.a.nama, platform: c.a.platform, niche: c.s.st.strategi?.niche || c.s.st.profil.topik || '' })),
    sosmedIde: (t) => sosmedTim.setIdeBerita(t),
    berat: () => ({ model: config.berat.model, perHari: config.berat.perHari, terpakai: kuotaBerat.terpakai() })
});

// ── Chat konsultasi Trading: AI menjawab HANYA dari data halaman Trading ──
const RE_TRADING = /trad|saham|invest|analis|pasar|market|stock|portofolio|bursa/i;
const anggotaTrading = () => { const r = roster(); const c = r.filter((a) => RE_TRADING.test(`${a.id} ${a.peran} ${a.deskripsi}`)); return (c.length ? c : r).map((a) => ({ id: a.id, nama: a.nama, peran: a.peran })); };
const ATURAN_TRADING = [
    `[Konsultasi di halaman Trading aplikasi Kantor Virtual dengan ${config.ownerName}.]`,
    'Kamu analis yang sedang ngobrol dengan Pak Rico, bukan mesin pembaca data. Pak Rico bisa membaca angka sendiri — yang dia butuhkan adalah ARTINYA dan PENDAPATMU.',
    'GAYA JAWABAN:',
    '- Buka dengan jawaban langsung atas pertanyaannya dalam 1–2 kalimat (mis. "Menurut saya belum saatnya beli NVDA sekarang, lebih baik tunggu tanda berbalik dulu.").',
    '- Lalu jelaskan alasannya seperti orang bicara: "Kalau saya lihat, RSI-nya 15 — itu jenuh jual ekstrem, artinya harga sudah turun sangat cepat dan biasanya sempat memantul. Tapi ..., jadi artinya ...". Pilih 3–5 hal TERPENTING saja, jangan semua angka. Tiap angka WAJIB diikuti artinya bagi keputusan.',
    '- Timbang yang bertentangan (mis. fundamental bagus vs berita & whales buruk) dan katakan mana yang lebih berat menurutmu dan kenapa.',
    '- Tutup dengan "Saran saya:" berisi langkah konkret bersyarat: kapan layak masuk (tanda apa yang ditunggu), kalau tetap mau masuk berapa porsi & di mana batas rugi/target (pakai angka target/stop/Kronos dari DATA bila ada), dan apa yang membatalkan rencana.',
    '- Bahasa Indonesia santai-sopan, paragraf pendek, boleh 2–4 poin bila membantu. Tanpa daftar panjang "Teknis: … Fundamental: … Berita: …". Maksimal ±250 kata kecuali diminta rinci.',
    'BATAS:',
    '1. Fakta & angka tentang saham HANYA dari blok DATA (skor, fundamental, berita, whales, uji mundur, Kronos, posisi). Jangan mengarang angka atau berita. Penjelasan umum cara membaca indikator (RSI, PBV, MACD, dll.) boleh dari pengetahuanmu.',
    '2. Kalau datanya tidak ada, katakan terus terang dan sebut data apa yang ada.',
    '3. Kalau sinyal/teknikal horison ini belum terbukti di uji mundur, sebut singkat dengan bahasa biasa ("sinyal teknikal di kantor ini belum terbukti ampuh, jadi jangan terlalu diandalkan") — cukup sekali.',
    '4. Boleh berpendapat dan memberi saran bersyarat, tapi jangan menjanjikan hasil. Kantor tidak terhubung ke broker. Akhiri dengan satu baris pendek: "Bukan saran keuangan."'
].join('\n');
// Chat biasa (grup & pribadi): pertanyaan soal saham ikut diberi data Sinyal terbaru — Joni & tim trading tidak lagi menjawab dari ingatan/skrip lama.
const RE_SOAL_SAHAM = /saham|pantul|sinyal|signal|\bbeli\b|\bjual\b|watchlist|portofolio|bursa|sektor|emiten|ticker|kronos|rebound|diskon|cuan|\bshort\b|nasdaq|s&p|\bstock/i;
let kodeSaham: { at: number; set: Set<string> } = { at: 0, set: new Set() };
const adaKode = (teks: string) => {
    if (Date.now() - kodeSaham.at > 600_000) { try { kodeSaham = { at: Date.now(), set: new Set((screener.data(20) as any).baris.map((b: any) => b.s)) }; } catch { /* penyaring belum siap */ } }
    return (teks.match(/\b[A-Z]{2,5}\b/g) || []).some((k) => !['OK', 'AI', 'ATM', 'CEO', 'USD', 'IDR', 'WIB', 'PDF', 'API'].includes(k) && kodeSaham.set.has(k));
};
percakapan.ahliSaham = roster().some((a) => a.id === 'trading') ? 'trading' : undefined;
percakapan.dataSaham = (aiId, teks) => {
    if (!teks || !(aiId === 'default' || anggotaTrading().some((a) => a.id === aiId))) return null;
    if (!RE_SOAL_SAHAM.test(teks) && !adaKode(teks)) return null;
    try {
        const st = tradingDesk.load();
        return { data: konteksTrading({ screener, dataDir: config.dataDir, H: 20, mode: '', pt: '', pf: '', teks, watch: st.watchlist, posisi: st.positions }), aturan: ATURAN_TRADING.replace('[Konsultasi di halaman Trading', '[Chat') };
    } catch { return null; }
};
app.get('/api/kantor/trading-chat/anggota', requireToken, (_req, res) => { res.json({ ok: true, anggota: anggotaTrading() }); });
app.get('/api/kantor/trading-chat/:ai', requireToken, (req, res) => { res.json({ ok: true, ...percakapan.thread(`trading-${String(req.params.ai)}`) }); });
app.post('/api/kantor/trading-chat/:ai', requireToken, (req, res) => {
    try {
        const ai = String(req.params.ai), teks = String(req.body?.teks || '');
        if (!anggotaTrading().some((a) => a.id === ai)) throw new Error('AI ini bukan anggota tim trading.');
        const [H, mode, pt, pf] = qH(req);
        const st = tradingDesk.load();
        const data = konteksTrading({ screener, dataDir: config.dataDir, H, mode, pt, pf, saham: String(req.query.s || '').toUpperCase() || undefined, teks, watch: st.watchlist, posisi: st.positions });
        res.json({ ok: true, pesan: percakapan.kirimDenganData(`trading-${ai}`, ai, teks, data, ATURAN_TRADING) });
    } catch (e: any) { res.status(400).json({ ok: false, error: String(e?.message || e) }); }
});
// Profil perusahaan (Nasdaq) + ringkasan singkat berbahasa Indonesia (AI gratis), disimpan 30 hari.
const profilDir = path.join(config.dataDir, 'profil'); fs.mkdirSync(profilDir, { recursive: true });
app.get('/api/kantor/profil/:s', requireToken, async (req, res) => {
    const s = String(req.params.s).toUpperCase().replace(/[^A-Z0-9.\-^]/g, '').slice(0, 12);
    const file = path.join(profilDir, `${s.replace(/\^/g, '_')}.json`);
    try {
        try { const c = JSON.parse(fs.readFileSync(file, 'utf8')); if (Date.now() - c.at < 30 * 86400_000) { res.json({ ok: true, ...c }); return; } } catch { /* belum ada */ }
        const p = await nasdaqProfil(s);
        let ringkas = '';
        const llm = OfficeRoom.sharedLlm();
        if (llm && p.deskripsi) {
            const out = await llm.complete('Ringkas profil perusahaan berikut dalam 2–3 kalimat bahasa Indonesia yang mudah dipahami awam: apa bisnisnya, produk/sumber pendapatan utamanya, dan posisinya di pasar. Tanpa pembuka, tanpa poin-poin.', p.deskripsi.slice(0, 3000), 300, 2).catch(() => null);
            ringkas = String(out || '').trim().slice(0, 700);
        }
        if (!ringkas) ringkas = p.deskripsi.split(/(?<=\.)\s+/).slice(0, 2).join(' ').slice(0, 500);
        const out = { ...p, ringkas, at: Date.now() };
        fs.writeFileSync(file, JSON.stringify(out));
        res.json({ ok: true, ...out });
    } catch (e: any) { res.status(400).json({ ok: false, error: String(e?.message || e) }); }
});
// Simulasi 10.000 jalur (bootstrap dari pergerakan historis saham itu sendiri).
const simCache = new Map<string, { at: number; v: any }>();
// ── Prediksi harga: Kronos (model dasar candlestick) — cadangan: simulasi acak dari riwayat ──
const kronos = new Kronos(config.dataDir);
const JALUR_KRONOS = Math.max(8, Math.min(48, Number(process.env.KRONOS_JALUR) || 24));
app.get('/api/kantor/kronos/status', requireToken, (_req, res) => { res.json({ ok: true, ...kronos.status(), jalur: JALUR_KRONOS }); });
app.post('/api/kantor/kronos/pasang', requireToken, (_req, res) => {
    if (kronos.pasang()) papan.catat({ ai: 'trading', nama: '', judul: 'Memasang Kronos (model prediksi candlestick) di VPS', sumber: 'trading', status: 'selesai' });
    res.json({ ok: true, ...kronos.status() });
});
/** Jalur prediksi Kronos → ringkasan profil target/stop + pita sebaran untuk grafik. */
const kalKronos = new KalibrasiKronos(config.dataDir);
/** Skor gabungan kantor (−1…1) untuk saham pada horison H — memakai skor asli bila sinyal ditahan karena data belum lengkap. */
function skorKantor(s: string, H: number, mode: string): { skor: number; label: string; ditahan: boolean } | null {
    try { const g: any = pilihScreener(s).detail(s.toUpperCase(), H, mode)?.skor?.semua; if (!g) return null; return { skor: Number(g.skorAsli ?? g.skor) || 0, label: String(g.asli || g.label), ditahan: !!g.asli }; } catch { return null; }
}
async function prediksiKronos(s: string, H: number, harga: number, batang: BarK[], yT: string[], satuan: 'hari' | 'batang', sk: ReturnType<typeof skorKantor> = null) {
    const P = yT.length;
    const n = Math.max(8, Math.min(JALUR_KRONOS, Math.round((JALUR_KRONOS * 40) / Math.max(40, P)))); // horison panjang → jalur lebih sedikit supaya CPU VPS kuat
    const r = await papan.jalankanLama({ ai: 'trading', judul: `Prediksi Kronos ${s} (${P} ${satuan === 'hari' ? 'hari bursa' : 'batang'} ke depan)`, sumber: 'trading' }, () => kronos.prediksi(batang.slice(-Math.min(kronos.maksKonteks - P, P <= 20 ? 400 : 256)), yT, n)); // horison panjang → konteks lebih pendek supaya CPU kuat
    const jalur = new Float64Array(n * P * 3);
    const tutup: number[][] = [];
    r.paths.forEach((p, i) => {
        const cs: number[] = [];
        p.forEach(([o, h, l, c], t) => {
            const hi = Math.max(o, h, l, c), lo = Math.max(0.0001, Math.min(o, h, l, c)), k = (i * P + t) * 3;
            jalur[k] = hi; jalur[k + 1] = lo; jalur[k + 2] = Math.max(0.0001, c); cs.push(Math.max(0.0001, c));
        });
        tutup.push(cs);
    });
    const kuantil = (a: number[], q: number) => { const x = [...a].sort((u, v) => u - v); return x[Math.min(x.length - 1, Math.max(0, Math.round(q * (x.length - 1))))]; };
    const pita = Array.from({ length: P }, (_, t) => { const a = tutup.map((c) => c[t]); return { p10: +kuantil(a, 0.1).toFixed(2), p50: +kuantil(a, 0.5).toFixed(2), p90: +kuantil(a, 0.9).toFixed(2) }; });
    const akhir = tutup.map((c) => c[P - 1]);
    // Kronos + skor kantor: jalur diberi bobot sesuai skor gabungan, lalu peluang dihitung ulang (lihat kronosGabung.ts).
    let gabung: any = null;
    if (sk) {
        const ret = akhir.map((c) => Math.log(c / harga)), k = kalKronos.k(), w = bobotJalur(ret, sk.skor, k);
        const jalur2 = sampelUlang(jalur, n, P, w, 96);
        const urut = akhir.map((c, i) => ({ c, w: w[i] })).sort((a, b) => a.c - b.c);
        let acc = 0, med = urut[urut.length - 1]?.c ?? harga; for (const x of urut) { acc += x.w; if (acc >= 0.5) { med = x.c; break; } }
        gabung = {
            ...ringkasJalur(harga, jalur2, 96, P, { profil: ['konservatif', 'moderat', 'agresif'], jalur: n, satuan }),
            pNaik: Math.round(pNaikBobot(ret, w) * 100), medianPct: +((med / harga - 1) * 100).toFixed(2),
            skor: sk.skor, labelSkor: sk.label, ditahan: sk.ditahan, k, teruji: kalKronos.teruji(), kalibrasi: kalKronos.status()
        };
    }
    return {
        gabung,
        ...ringkasJalur(harga, jalur, n, P, { profil: ['konservatif', 'moderat', 'agresif'], jalur: n, satuan }),
        mesin: 'kronos', model: kronos.status().model, simulasi: n, pita, waktu: yT,
        riwayat: batang.slice(-90).map((b) => ({ t: b.t, c: b.c })),
        pNaik: Math.round((akhir.filter((x) => x > harga).length / n) * 100), medianAkhir: +kuantil(akhir, 0.5).toFixed(2), medianPct: +((kuantil(akhir, 0.5) / harga - 1) * 100).toFixed(2), detik: r.detik
    };
}
/** Prediksi satu saham (Kronos bila terpasang; cadangan simulasi acak). Dipakai halaman detail & antrean Kronos. */
const simJalan = new Map<string, Promise<any>>();
/** Permintaan yang sama selagi masih dihitung (mis. halaman ditinggal lalu dibuka lagi) menunggu hitungan yang sudah berjalan — tidak menghitung dua kali. */
function hitungSim(s: string, H: number, mode: string): Promise<any> {
    const kunci = `${s}|${H}|${mode}|${kronos.terpasang ? 'k' : 's'}`;
    const ada = simJalan.get(kunci); if (ada) return ada;
    const p = hitungSimInti(s, H, mode, kunci).finally(() => simJalan.delete(kunci));
    simJalan.set(kunci, p); return p;
}
async function hitungSimInti(s: string, H: number, mode: string, kunci: string): Promise<any> {
    const c = simCache.get(kunci);
    if (c && Date.now() - c.at < (c.v.mesin === 'kronos' && H > 1 ? 6 * 3600_000 : 20 * 60_000)) return c.v;
    const sc = pilihScreener(s), b = sc.hargaTerakhir(s), idxS = /\.JK$/i.test(s);
    const sk = skorKantor(s, H, mode);
    let out: any, catatan = '';
    if (H === 1 && idxS) throw new Error('Prediksi day trading saham IDX belum tersedia (data per menit IDX tidak bisa diambil). Pilih gaya Swing pendek atau lebih panjang.');
    if (H === 1) {
        // Scalping / day trading: batang menit (CNBC 5 hari).
        const r = await cnbcChart(s, '5D');
        const q0 = r.indicators.quote[0];
        const ts: number[] = r.timestamp;
        const step = ts.length > 2 ? Math.round(Math.min(...ts.slice(1).map((t, i) => t - ts[i]).filter((x) => x > 0)) / 60) : 5;
        const hari = new Map<string, number>(); for (const t of ts) { const k = new Date((t - 4 * 3600) * 1000).toISOString().slice(0, 10); hari.set(k, (hari.get(k) || 0) + 1); }
        const perSesi = Math.max(...hari.values());
        const harga = Number(q0.close[q0.close.length - 1]) || b?.harga || 0;
        if (kronos.terpasang) {
            try {
                const batang: BarK[] = ts.map((t, i) => ({ t: new Date(t * 1000).toISOString(), o: +q0.open[i], h: +q0.high[i], l: +q0.low[i], c: +q0.close[i], v: +(q0.volume?.[i] || 0) })).filter((x) => x.c > 0 && x.h >= x.l && x.o > 0);
                const P = Math.min(perSesi, 48);
                const t0 = ts[ts.length - 1];
                out = { ...(await prediksiKronos(s, H, harga, batang, Array.from({ length: P }, (_, i) => new Date((t0 + (i + 1) * step * 60) * 1000).toISOString()), 'batang', sk)), menitPerBatang: step, sumber: `CNBC (batang ${step} menit)` };
            } catch (e: any) { catatan = String(e?.message || e); }
        }
        if (!out) {
            const langkah = langkahDari(q0.high, q0.low, q0.close).filter((x) => Math.abs(x.c - 1) < 0.08);
            out = { ...simulasi(harga, langkah, Math.min(perSesi, 400), { profil: ['konservatif', 'moderat', 'agresif'], satuan: 'batang' }), mesin: 'acak', menitPerBatang: step, sumber: 'CNBC (menit)' };
        }
    } else {
        const seri = sc.seriHarian(s);
        if (!seri || !b) throw new Error('Data harga harian belum ada. Tekan ↻ di Trading dulu.');
        if (kronos.terpasang) {
            try {
                const rows = idxS ? (await hargaHarian(s)).rows : await porto.harian(path.join(config.dataDir, 'portofolio-harga'), s);
                if (rows.length < 60) throw new Error('Riwayat harga bertanggal kurang dari 60 hari.');
                const batang: BarK[] = rows.filter((x) => x.c > 0 && x.h >= x.l).map((x) => ({ t: x.t, o: x.o || x.c, h: x.h, l: x.l, c: x.c, v: x.v }));
                const P = Math.min(H, 120);
                out = { ...(await prediksiKronos(s, H, batang[batang.length - 1].c, batang, hariBursaBerikut(batang[batang.length - 1].t, P), 'hari', sk)), sumber: `harga harian ${batang.length} hari` };
            } catch (e: any) { catatan = String(e?.message || e); }
        }
        if (!out) out = { ...simulasi(b.harga, langkahDari(seri.h, seri.l, seri.c), H, { profil: ['konservatif', 'moderat', 'agresif'], satuan: 'hari' }), mesin: 'acak', sumber: 'harga harian 1 tahun' };
    }
    out.horizon = H; out.mode = mode; out.kronos = { terpasang: kronos.terpasang, memasang: kronos.status().memasang, catatan };
    if (!catatan) simCache.set(kunci, { at: Date.now(), v: out });
    if (simCache.size > 100) simCache.delete(simCache.keys().next().value as string);
    return out;
}
app.get('/api/kantor/simulasi/:s', requireToken, async (req, res) => {
    const s = String(req.params.s).toUpperCase().slice(0, 12);
    const [H, mode] = qH(req);
    try {
        // Hasil Kronos tersimpan (dari antrean/hitungan sebelumnya) → tampil langsung, kecuali diminta hitung ulang.
        if (req.query.ulang !== '1') {
            const lama = kronosAntre.lengkap(s, mode, H);
            if (lama && !KronosAntre.basi(lama.at, H)) { res.json({ ok: true, ...lama.out, tersimpan: { at: lama.at } }); return; }
        }
        const out = await hitungSim(s, H, mode);
        kronosAntre.catat(s, mode, H, out);
        res.json({ ok: true, ...out, tersimpan: out.mesin === 'kronos' ? { at: Date.now(), baru: true } : undefined });
    } catch (e: any) { res.status(400).json({ ok: false, error: String(e?.message || e) }); }
});
// ── Kalibrasi Kronos + skor kantor: mengumpulkan prediksi untuk tanggal lampau (dari arsip sinyal) saat Kronos menganggur ──
app.get('/api/kantor/kronos/kalibrasi', requireToken, (_req, res) => { res.json({ ok: true, ...kalKronos.status() }); });
let kalJalan = false;
async function kalibrasiSatu() {
    if (kalJalan || !kronos.terpasang || kalKronos.jumlah() >= 300) return;
    const st = kronosAntre.status(); if (st.jalan || st.antre.length) return;
    kalJalan = true;
    try {
        const dir = path.join(config.dataDir, 'arsip-sinyal');
        const hari = fs.readdirSync(dir).filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort();
        if (hari.length < 30) return;
        for (let coba = 0; coba < 6; coba++) {
            const H = Math.random() < 0.5 ? 5 : 20;
            const f = hari[Math.floor(Math.random() * Math.max(1, hari.length - Math.ceil(H * 1.5) - 2))];
            const tgl = f.slice(0, 10), arsip = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
            const kandidat = (arsip.baris || []).filter((x: any) => x?.L?.[H] && Number.isFinite(x.L[H][0]));
            if (!kandidat.length) continue;
            const pilih = kandidat[Math.floor(Math.random() * kandidat.length)];
            if (kalKronos.sudah(pilih.s, tgl, H)) continue;
            const rows = /\.JK$/i.test(pilih.s) ? (await hargaHarian(pilih.s)).rows : await porto.harian(path.join(config.dataDir, 'portofolio-harga'), pilih.s);
            const i = rows.findIndex((r: any) => r.t > tgl) - 1;
            if (i < 120 || i + H >= rows.length) continue;
            const batang: BarK[] = rows.slice(Math.max(0, i - 399), i + 1).filter((x: any) => x.c > 0 && x.h >= x.l).map((x: any) => ({ t: x.t, o: x.o || x.c, h: x.h, l: x.l, c: x.c, v: x.v }));
            const c0 = batang[batang.length - 1].c;
            const r = await kronos.prediksi(batang, hariBursaBerikut(batang[batang.length - 1].t, H), 16);
            const ret = r.paths.map((p) => Math.log(Math.max(0.0001, p[p.length - 1][3]) / c0));
            kalKronos.tambah({ s: pilih.s, tgl, H, skor: Number(pilih.L[H][0]), ret, nyata: Math.log(rows[i + H].c / c0) });
            console.log(`[Kronos kalibrasi] ${pilih.s} ${tgl} H${H} → ${kalKronos.jumlah()} sampel, k=${kalKronos.k()}`);
            return;
        }
    } catch (e: any) { console.warn('[Kronos kalibrasi]', e?.message || e); }
    finally { kalJalan = false; }
}
setInterval(() => { kalibrasiSatu().catch(() => {}); }, 20 * 60_000).unref();

// ── Verdict per industri: kalibrasi mingguan (thread uji) + penilaian langsung per saham ──
const simpVerdict = new SimpananVerdict(config.dataDir);
const statusVerdict: Record<PasarV, { jalan: boolean; progres: string; mulai: number; selesai: number; galat: string; hasil?: string }> = {
    us: { jalan: false, progres: '', mulai: 0, selesai: 0, galat: '' }, idx: { jalan: false, progres: '', mulai: 0, selesai: 0, galat: '' }
};
const pasarDari = (s: string): PasarV => (/\.JK$/i.test(s) ? 'idx' : 'us');
async function barisHarian(s: string): Promise<BarV[]> {
    const idxS = /\.JK$/i.test(s) || /^\^JK/i.test(s);
    const rows: any[] = idxS ? (await hargaHarian(s)).rows : await porto.harian(path.join(config.dataDir, 'portofolio-harga'), s);
    const peta = new Map<string, BarV>();
    // Saham AS: riwayat panjang dari cache kalibrasi verdict (6,5 tahun) + data harian terbaru.
    if (!idxS) { try { for (const x of JSON.parse(fs.readFileSync(path.join(config.dataDir, 'verdict', 'harga-us', `${s.replace(/[^A-Z0-9^.-]/gi, '_')}.json`), 'utf8')).rows || []) peta.set(x.t, x); } catch { /* belum ada */ } }
    for (const x of rows) peta.set(x.t, x);
    return [...peta.values()].filter((x: any) => x.c > 0 && x.h >= x.l).sort((a, b) => (a.t < b.t ? -1 : 1)).map((x: any) => ({ t: x.t, o: x.o || x.c, h: x.h, l: x.l, c: x.c, v: x.v || 0 }));
}
function simbolVerdictAs() { const k = screener.kelompokSaham(); return screener.simbolUji().map((s) => ({ s, grup: k[s]?.s || 'Lainnya' })); }
function kalibrasiVerdictThread(pasar: PasarV): Promise<any> {
    const st = statusVerdict[pasar];
    if (st.jalan) return Promise.reject(new Error('Kalibrasi verdict sedang berjalan.'));
    Object.assign(st, { jalan: true, progres: 'memulai…', mulai: Date.now(), galat: '' });
    const simbol = pasar === 'us' ? simbolVerdictAs() : [];
    const berkas = path.join(__dirname, 'kantor-uji-worker.js');
    const selesai = (info: any) => { Object.assign(st, { jalan: false, selesai: Date.now(), hasil: info?.alasan || '' }); console.log(`[Verdict ${pasar}]`, info?.alasan || 'selesai'); return info; };
    const gagal = (e: any) => { Object.assign(st, { jalan: false, selesai: Date.now(), galat: String(e?.message || e) }); console.warn(`[Verdict ${pasar}]`, st.galat); throw e; };
    if (!fs.existsSync(berkas)) return jalankanKalibrasi(config.dataDir, pasar, simbol, (p) => { st.progres = p; }).then((h) => selesai({ alasan: h.alasan, diterima: h.diterima })).catch(gagal);
    return new Promise((ok, tolak) => {
        let beres = false;
        const w = new Worker(berkas, { workerData: { jenis: 'verdict', pasar, dataDir: config.dataDir, simbol }, resourceLimits: { maxOldGenerationSizeMb: 1536 } });
        w.on('message', (m: any) => { if (m?.st?.progres) st.progres = m.st.progres; if (m?.akhir) { beres = true; if (m.akhir.ok) ok(selesai(m.akhir.info)); else { try { gagal(new Error(m.akhir.galat || 'gagal')); } catch (e) { tolak(e); } } } });
        w.on('error', (e: any) => { if (beres) return; beres = true; try { gagal(e); } catch (x) { tolak(x); } });
        w.on('exit', (kode) => { if (beres) return; beres = true; try { gagal(new Error(`thread verdict berhenti (kode ${kode})`)); } catch (x) { tolak(x); } });
    });
}
function jalankanVerdict(pasar: PasarV, sebab: string) {
    return papan.jalankan({ ai: 'trading', judul: `Kalibrasi verdict ${pasar === 'idx' ? 'IDX' : 'AS'} (${sebab})`, detail: 'Menguji tiap indikator per sektor & gaya posisi di data lampau, memilih indikator teratas, lalu membandingkan dengan versi aktif di data uji.', sumber: 'trading' },
        () => kalibrasiVerdictThread(pasar), (r: any) => r?.alasan || 'Selesai.');
}
const umurVerdict = (p: PasarV) => { const v = simpVerdict.aktif(p); const r = simpVerdict.riwayat(p).daftar[0]; return Math.max(v?.at || 0, r?.at || 0); };
const dataIdxCukup = () => { try { return dataIdx.status([]).adaHarga >= 40; } catch { return false; } };
setInterval(() => {
    try {
        if (statusUji.jalan || statusVerdict.us.jalan || statusVerdict.idx.jalan) return;
        const hari = new Date(Date.now() + 7 * 3600_000).getUTCDay(), akhirPekan = hari === 6 || hari === 0;
        for (const p of ['us', 'idx'] as PasarV[]) {
            const siap = p === 'us' ? screener.daftarSimbol().length > 50 : dataIdxCukup();
            if (!siap) continue;
            const umur = umurVerdict(p), gagalBaru = statusVerdict[p].galat && Date.now() - statusVerdict[p].selesai < 12 * 3600_000;
            if (gagalBaru) continue;
            if (!simpVerdict.aktif(p) || (akhirPekan && Date.now() - umur > 6 * 86400_000)) { void jalankanVerdict(p, simpVerdict.aktif(p) ? 'otomatis mingguan' : 'pertama').catch(() => undefined); return; }
        }
    } catch { /* coba lagi */ }
}, 20 * 60_000).unref();
async function verdictUntuk(s: string, gaya: ReturnType<typeof gayaDariH>) {
    const p = pasarDari(s), v = simpVerdict.aktif(p);
    if (!v) throw new Error(statusVerdict[p].jalan ? `Verdict ${p === 'idx' ? 'IDX' : 'AS'} sedang dikalibrasi pertama kali (${statusVerdict[p].progres}). Coba lagi nanti.` : `Verdict ${p === 'idx' ? 'IDX' : 'AS'} belum dikalibrasi.`);
    const sc = pilihScreener(s), b = sc.bahanVerdict(s);
    if (!b) throw new Error('Saham belum ada di daftar screener.');
    const [rows, acuan] = await Promise.all([barisHarian(s), barisHarian(p === 'idx' ? '^JKSE' : 'SPY')]);
    if (rows.length < 210) throw new Error('Riwayat harga kurang dari 210 hari.');
    let analis: BahanVerdict['analis'] = null;
    if (p === 'us') { try { const a = await Promise.race([ambilAnalis(s, b.nama), new Promise<null>((ok) => setTimeout(() => ok(null), 8000))]); if (a) analis = { buy: a.buy, hold: a.hold, sell: a.sell, n: a.n, target: a.target }; } catch { /* tanpa analis */ } }
    const bahan: BahanVerdict = { pasar: p, s, nama: b.nama, grup: b.grup, rows, acuan, f: b.f, med: b.med, insider: b.insider, berita: b.berita, asing: b.asing, analis };
    const rw = simpVerdict.riwayat(p);
    return nilaiVerdict(bahan, { ...v, ujiTotal: Math.max(v.ujiTotal, rw.ujiTotal) }, gaya, { daftar: rw.daftar, ambil: (n) => simpVerdict.versi(p, n) });
}
app.get('/api/kantor/verdict/:s', requireToken, async (req, res) => {
    const s = String(req.params.s).toUpperCase().slice(0, 14);
    const g = String(req.query.gaya || '');
    const gaya = (['scalping', 'pendek', 'swing', 'posisi', 'investasi'].includes(g) ? g : gayaDariH(Number(req.query.H) || 20)) as ReturnType<typeof gayaDariH>;
    try { res.json(await verdictUntuk(s, gaya)); } catch (e: any) { res.status(400).json({ ok: false, error: String(e?.message || e), status: statusVerdict[pasarDari(s)] }); }
});
app.get('/api/kantor/verdict-status', requireToken, (req, res) => {
    const p: PasarV = req.query.pasar === 'idx' ? 'idx' : 'us'; const v = simpVerdict.aktif(p);
    res.json({ ok: true, pasar: p, status: statusVerdict[p], aktif: v ? { v: v.v, at: v.at, dari: v.dari, sampai: v.sampai, nSaham: v.nSaham, nSampel: v.nSampel, ringkas: v.ringkas, ujiTotal: v.ujiTotal, batasT: v.batasT } : null, riwayat: simpVerdict.riwayat(p) });
});
app.post('/api/kantor/verdict/kalibrasi', requireToken, (req, res) => {
    const p: PasarV = req.body?.pasar === 'idx' ? 'idx' : 'us';
    if (statusVerdict[p].jalan || statusUji.jalan) { res.status(409).json({ ok: false, error: 'Masih ada uji yang berjalan.' }); return; }
    void jalankanVerdict(p, 'manual').catch(() => undefined); res.json({ ok: true });
});

// ── Kronos New: sinyal tiap 3 hari dari Trend + Reversal, disaring Kronos yang dibobot verdict ──
async function kronosVerdict(s: string, H: number, skor01: number) {
    const rows = await barisHarian(s);
    if (rows.length < 120) throw new Error('Riwayat harga kurang dari 120 hari.');
    const batang: BarK[] = rows.slice(-400).map((x) => ({ t: x.t, o: x.o, h: x.h, l: x.l, c: x.c, v: x.v }));
    const harga = batang[batang.length - 1].c, yT = hariBursaBerikut(batang[batang.length - 1].t, H), P = yT.length, n = JALUR_KRONOS;
    const r = await kronos.prediksi(batang, yT, n);
    const jalur = new Float64Array(r.paths.length * P * 3); const ret: number[] = [];
    r.paths.forEach((p, i) => { p.forEach(([o, h, l, c], t) => { const k = (i * P + t) * 3; jalur[k] = Math.max(o, h, l, c); jalur[k + 1] = Math.max(0.0001, Math.min(o, h, l, c)); jalur[k + 2] = Math.max(0.0001, c); }); ret.push(Math.log(Math.max(0.0001, p[p.length - 1][3]) / harga)); });
    const k = kalKronos.k(), w = bobotJalur(ret, skor01, k);
    const jalur2 = sampelUlang(jalur, r.paths.length, P, w, 96);
    const profil = ringkasJalur(harga, jalur2, 96, P, { profil: ['moderat'], jalur: r.paths.length, satuan: 'hari' });
    return { harga, tgl: batang[batang.length - 1].t, tutup: yT[P - 1], ret, w, profil, jalur: r.paths.length, k, teruji: kalKronos.teruji() };
}
const kronosNew = new KronosNew(config.dataDir, {
    kandidat: (p) => {
        const sc = p === 'idx' ? screenerIdx : screener; const out = new Map<string, string[]>();
        const tambah = (s: string, a: string) => { const x = out.get(s) || []; if (!x.includes(a)) x.push(a); out.set(s, x); };
        try {
            const d: any = sc.data(20, '');
            for (const b of d.baris || []) {
                const g = b.skor?.semua; const lab = g?.asli || g?.label;
                if (lab === 'Beli' || lab === 'Beli kuat') tambah(b.s, 'Trend Signal');
                if (b.diskon && (b.diskon.tahap === 'zona' || b.diskon.tahap === 'balik')) tambah(b.s, 'Reversal Signal');
            }
        } catch { /* data belum ada */ }
        return Array.from(out.entries()).map(([s, asal]) => ({ s, asal })).slice(0, 80);
    },
    verdict: async (s) => { const v: any = await verdictUntuk(s, 'swing'); return { nama: v.nama, sektor: v.standar.sektor, v: v.versi.v, gaya: v.gaya }; },
    kronos: kronosVerdict,
    harga: (s) => barisHarian(s),
    acuan: (p) => barisHarian(p === 'idx' ? '^JKSE' : 'SPY'),
    fraksi: (h, p) => (p === 'idx' ? fraksi(h) : 0.01),
    siap: () => kronos.terpasang,
    papan: (judul, fn) => papan.jalankan({ ai: 'trading', judul, sumber: 'trading' }, fn)
});
function jalankanKronosNew(p: PasarV, sebab: string) {
    return papan.jalankan({ ai: 'trading', judul: `Kronos New ${p === 'idx' ? 'IDX' : 'AS'} (${sebab})`, detail: 'Kandidat Trend + Reversal → verdict per industri → Kronos dibobot verdict → edge setelah biaya → 10 teratas.', sumber: 'trading' },
        () => kronosNew.jalankan(p, sebab), (b: any) => (b?.galat ? `Gagal: ${b.galat}` : `${b?.lolos?.length || 0} sinyal lolos dari ${b?.kandidat || 0} kandidat.`));
}
setInterval(() => {
    try {
        const jam = new Date(Date.now() + 7 * 3600_000).getUTCHours();
        for (const p of ['us', 'idx'] as PasarV[]) {
            const jendela = p === 'us' ? jam >= 5 && jam < 11 : jam >= 17 && jam < 23; // sesudah bursa tutup (WIB)
            if (!jendela || kronosNew.jalan[p] || !kronosNew.perluJalan(p) || !simpVerdict.aktif(p) || !kronos.terpasang) continue;
            void jalankanKronosNew(p, 'otomatis 3 hari').catch(() => undefined); return;
        }
        for (const p of ['us', 'idx'] as PasarV[]) void kronosNew.nilaiRekor(p).catch(() => undefined);
    } catch { /* */ }
}, 30 * 60_000).unref();
app.get('/api/kantor/kronos-new', requireToken, (req, res) => {
    const p: PasarV = req.query.pasar === 'idx' ? 'idx' : 'us';
    res.json({ ok: true, pasar: p, ...kronosNew.status(p), verdict: simpVerdict.aktif(p) ? { v: simpVerdict.aktif(p)!.v } : null, verdictStatus: statusVerdict[p], kronosTerpasang: kronos.terpasang });
});
app.post('/api/kantor/kronos-new/jalankan', requireToken, (req, res) => {
    const p: PasarV = req.body?.pasar === 'idx' ? 'idx' : 'us';
    if (kronosNew.jalan[p]) { res.status(409).json({ ok: false, error: 'Sedang berjalan.' }); return; }
    if (!simpVerdict.aktif(p)) { res.status(400).json({ ok: false, error: 'Verdict belum dikalibrasi untuk bursa ini.' }); return; }
    void jalankanKronosNew(p, 'manual').catch(() => undefined); res.json({ ok: true });
});

// ── Antrean Kronos (banyak saham di latar belakang) + gaya posisi aktif yang sama di semua perangkat ──
const kronosAntre = new KronosAntre(config.dataDir, {
    hitung: (s, H, mode) => hitungSim(s, H, mode === 'scalping' ? 'scalping' : ''),
    terpasang: () => kronos.terpasang,
    watchlist: () => tradingDesk.load().watchlist,
    kabar: (t) => { void kabarDari('trading')(t); },
    papan: (judul, detail, fn) => papan.jalankan({ ai: 'trading', judul, detail, sumber: 'trading' }, fn)
});
// ── Pantauan AI per folder watchlist (termasuk Utama) dengan jadwal & isi pilihan Pak Rico ──
const pantauWatch = new PantauWatch(config.dataDir, {
    folders: () => [{ id: 'utama', nama: 'Watchlist Utama', simbol: tradingDesk.load().watchlist }, ...watchFolder.list().map((f) => ({ id: f.id, nama: f.nama, simbol: f.simbol }))],
    detail: (s) => { const g = kronosAntre.gaya(); return screener.detail(s.toUpperCase(), g.H, g.mode); },
    kronos: (s) => { const g = kronosAntre.gaya(); const r = kronosAntre.daftar(g.mode, g.H).aktif[s]; const p = r ? profilTerbaik(r) : null; return p ? { id: p.id, rr: p.rr, harapan: p.harapan } : r ? { id: 'm', rr: r.rr, harapan: r.harapan } : null; },
    kalender: () => kalenderLaba(8),
    kirim: (t) => kabarDari('trading')(t),
    ringkas: async (data) => (await OfficeRoom.sharedLlm()?.complete(
        'Kamu Dito, analis trading di kantor Pak Rico. Dari daftar perubahan watchlist berikut, tulis 2–3 kalimat bahasa Indonesia sederhana: mana yang paling perlu diperhatikan dan kenapa. HANYA pakai fakta di data, jangan menambah angka. Jangan menyuruh beli/jual dengan pasti. Tanpa judul, tanpa poin.',
        data, 220, 2)) || null
});
// ── Laporan sinyal pagi (Selasa–Sabtu, ke chat Dito) & penanda acara besar (laporan laba, FOMC, CPI, NFP) ──
const laporanPagi = new LaporanPagi(config.dataDir, {
    baris: () => { const g = kronosAntre.gaya(); return (screener.data(g.H, g.mode) as any).baris; },
    spy: () => screener.spyHarga() as any,
    simbolPantau: () => { const st = tradingDesk.load(); return { watch: [...new Set([...(st.watchlist || []), ...watchFolder.list().flatMap((f) => f.simbol)])], pegang: (st.positions || []).map((p: any) => String(p.symbol || p.s || '').toUpperCase()).filter(Boolean) }; },
    kronos: (s) => { const g = kronosAntre.gaya(); const r = kronosAntre.daftar(g.mode, g.H).aktif[s]; const p = r ? profilTerbaik(r) : null; return p ? { id: p.id, rr: p.rr, harapan: p.harapan } : null; },
    laba: () => petaLaba(),
    kirim: (t) => kabarDari('trading')(t)
});
// Perintah jadwal lewat chat → pengaturan yang sama dengan tombol di Trading → Watchlist (tersinkron dua arah).
percakapan.perintahJadwal = (teks) => {
    const folder = watchFolder.list().map((f) => ({ id: f.id, nama: f.nama }));
    const p = bacaPerintah(teks, folder);
    if (!p) return null;
    const baris = () => {
        const a = laporanPagi.atur();
        const L = [`• Laporan sinyal pagi: ${a.nyala ? `${ringkasHari(a.hari)} · ${a.jam} WIB` : 'mati'}`];
        for (const f of pantauWatch.semua()) L.push(`• Pantauan ${f.id === 'utama' ? 'Watchlist Utama' : `folder ${f.nama}`}: ${f.atur.nyala ? `${ringkasHari(f.atur.hari)} · ${f.atur.jam} WIB` : 'mati'}`);
        return L.join('\n');
    };
    if (p.aksi === 'daftar') return `Jadwal laporan yang aktif sekarang:\n${baris()}\n\nBisa diubah lewat chat (mis. "laporan pagi jam 06.30, Selasa sampai Jumat") atau di Trading → Watchlist.`;
    if (p.aksi === 'tanya') return p.pesan;
    try {
        const u = p.ubah;
        const hasil = p.target.jenis === 'pagi' ? laporanPagi.ubah(u) : pantauWatch.ubah(p.target.id!, u as any);
        const nama = p.target.nama;
        if (!hasil.nyala) return `Siap, ${nama} dimatikan. Nyalakan lagi kapan saja dengan "nyalakan ${p.target.jenis === 'pagi' ? 'laporan pagi' : nama}" atau lewat tombol di Trading → Watchlist.`;
        return `Siap, ${nama} sekarang ${ringkasHari(hasil.hari)} · ${hasil.jam} WIB. Pengaturan di Trading → Watchlist ikut berubah.`;
    } catch (e: any) { return `Jadwal belum bisa diubah: ${String(e?.message || e)}`; }
};
app.get('/api/kantor/laporan-pagi', requireToken, (_req, res) => { res.json({ ok: true, atur: laporanPagi.atur() }); });
app.post('/api/kantor/laporan-pagi', requireToken, (req, res) => { res.json({ ok: true, atur: laporanPagi.ubah(req.body || {}) }); });
app.post('/api/kantor/laporan-pagi/kirim', requireToken, async (_req, res) => {
    try { res.json({ ok: true, teks: await laporanPagi.kirimSekarang() }); } catch (e: any) { res.status(400).json({ ok: false, error: String(e?.message || e) }); }
});
app.get('/api/kantor/acara', requireToken, async (_req, res) => {
    const m = await petaLaba().catch(() => new Map());
    res.json({ ok: true, makro: makroMendatang(14), laba: Object.fromEntries(m) });
});
/** AI gratis untuk Daily Recap: pakai otak kantor kalau ruang kantor aktif, kalau tidak buat sendiri (OpenRouter + cadangan Gemini/Groq/dll). */
let llmRekapSendiri: FreeLlm | null = null;
const llmRekap = () => OfficeRoom.sharedLlm() || (llmRekapSendiri ||= new FreeLlm({ apiKey: config.openRouterApiKey, baseUrl: config.openRouterBaseUrl, model: config.model, dailyLimit: 80, perMinuteLimit: 6, dataDir: path.join(config.dataDir, 'rekap-llm'), backups: config.llmBackups }));
// ── Daily Recap: artikel harian + Top 5 sinyal lintas rencana posisi. Terbit sekali per sesi bursa AS (≥ 06.30 WIB). ──
const rekapSt = { jalan: false, galat: '', mulai: 0, tunda: '' };
async function buatRekap(sebab: string): Promise<Edisi> {
    if (rekapSt.jalan) throw new Error('Daily Recap sedang disusun.');
    Object.assign(rekapSt, { jalan: true, galat: '', mulai: Date.now() });
    try {
        const tgl = screener.sesiTeknikal();
        if (!tgl) throw new Error('Data pasar belum ada. Ambil data di Trading dulu.');
        const laba = await petaLaba().catch(() => new Map<string, { tgl: string; waktu: string }>());
        const labaDalam = (s: string) => { const x = laba.get(s); return x ? hariLagi(x.tgl) : null; };
        const { top, catatan } = pilihTop((H) => screener.data(H), labaDalam);
        const d20: any = screener.data(20);
        const besar = (d20.baris as any[]).filter((b) => (b.mcap ?? b.f?.mcap ?? 0) >= 10_000);
        const pasar = {
            spy: d20.baris.find((b: any) => b.s === 'SPY')?.chg1d ?? null, naik: d20.pasar.naik, turun: d20.pasar.turun,
            sektorAtas: d20.pasar.sektor.slice(0, 3).map((x: any) => ({ nama: x.nama, chg: x.chg })), sektorBawah: d20.pasar.sektor.slice(-3).reverse().map((x: any) => ({ nama: x.nama, chg: x.chg })),
            naikTerbesar: [...besar].sort((a, b) => b.chg1d - a.chg1d).slice(0, 5).map((b) => ({ s: b.s, nama: b.nama, chg: +b.chg1d.toFixed(2) })),
            turunTerbesar: [...besar].sort((a, b) => a.chg1d - b.chg1d).slice(0, 5).map((b) => ({ s: b.s, nama: b.nama, chg: +b.chg1d.toFixed(2) }))
        };
        const [dunia, orang] = await Promise.all([ambilJudulDunia(6).catch(() => []), ambilJudulDunia(10, TOPIK_ORANG).catch(() => [])]);
        const kap = new Map((d20.baris as any[]).map((b) => [b.s, b]));
        const fedTeks = await ambilFedOdds(config.dataDir).then(kalimatFed).catch(() => '');
        const agenda = [
            ...(fedTeks ? [`Peluang suku bunga (Fed Odds, dari pasar berjangka): ${fedTeks}`] : []),
            ...makroMendatang(7).map((m) => `${m.tgl} ${m.jamWib} WIB · ${m.judul}${m.catatan ? ` (${m.catatan})` : ''}`),
            ...[...laba.entries()].filter(([s, x]) => { const h = hariLagi(x.tgl); const b: any = kap.get(s); return h >= 0 && h <= 7 && (b?.mcap ?? b?.f?.mcap ?? 0) >= 50_000; })
                .sort((a, b) => a[1].tgl.localeCompare(b[1].tgl)).slice(0, 15).map(([s, x]) => `${x.tgl} · laporan laba ${s} (${(kap.get(s) as any)?.nama || s})${x.waktu ? `, ${x.waktu}` : ''}`)
        ];
        // Kata analis (expert say) untuk Top 5 & saham yang paling bergerak.
        const kodeAnalis = [...new Set([...top.map((c) => c.s), ...pasar.naikTerbesar.slice(0, 3).map((x) => x.s), ...pasar.turunTerbesar.slice(0, 3).map((x) => x.s)])].slice(0, 16);
        const analisHasil = await Promise.allSettled(kodeAnalis.map((s) => ambilAnalis(s, (kap.get(s) as any)?.nama || s)));
        const analis: Record<string, any> = {};
        analisHasil.forEach((r, i) => { if (r.status !== 'fulfilled' || !r.value) return; const a: any = r.value, h = (kap.get(kodeAnalis[i]) as any)?.harga; analis[kodeAnalis[i]] = { konsensus: a.konsensus, buy: a.buy, hold: a.hold, sell: a.sell, targetRata2_usd: a.target, hargaSekarang_usd: h, ruangKeTarget_persen: a.target && h ? +((a.target / h - 1) * 100).toFixed(1) : null, ratingTerbaru: (a.bank || []).slice(0, 4).map((x: any) => `${x.tgl} ${x.nama}: ${x.rating}${x.target ? `, target $${x.target}` : ''}`) }; });
        // Alasan dari data untuk tiap saham Top 5 (bahasa awam) — dasar penjelasan AI & selalu tampil di kartu.
        const bersihAlasan = (x: string) => x.replace(/^[+−-]\s*/, '').replace(/\s*·\s*belum terbukti.*$/, '').trim();
        for (const c of top) {
            const dt: any = screener.detail(c.s, c.H); if (!dt) continue;
            const pos = (k: string) => ((dt.skor?.[k]?.alasan || []) as string[]).filter((x) => x.startsWith('+')).map(bersihAlasan).slice(0, 2);
            const a: Array<{ jenis: string; teks: string }> = [];
            const br = ((dt.berita?.judul || []) as any[]).filter((j) => j.s > 0).slice(0, 2);
            if (br.length) a.push({ jenis: 'Berita', teks: br.map((j) => `“${j.t}”`).join(' · ') });
            const wh = pos('whales'); if (wh.length) a.push({ jenis: 'Whales', teks: wh.join('; ') });
            if (dt.orang && dt.orang.net > 0) a.push({ jenis: 'Orang dalam', teks: `membeli bersih $${Math.round(dt.orang.net).toLocaleString('en-US')} dalam 30 hari (laporan SEC)` });
            if (dt.diskon && dt.diskon.tahap !== 'pantau') a.push({ jenis: 'Pantulan', teks: `${dt.diskon.tahap === 'balik' ? 'mulai berbalik naik' : 'di zona beli'}: ${(dt.diskon.alasan || []).slice(0, 2).join(', ')}` });
            const an = analis[c.s]; if (an?.konsensus) a.push({ jenis: 'Analis', teks: `konsensus ${an.konsensus === 'BUY' ? 'Beli' : an.konsensus === 'SELL' ? 'Jual' : 'Tahan'}${an.targetRata2_usd ? `, target rata-rata $${an.targetRata2_usd}${an.ruangKeTarget_persen != null ? ` (${an.ruangKeTarget_persen >= 0 ? '+' : ''}${an.ruangKeTarget_persen}%)` : ''}` : ''}` });
            const fu = pos('fundamental'); if (fu.length) a.push({ jenis: 'Fundamental', teks: fu.join('; ') });
            const tk = pos('teknikal'); if (tk.length) a.push({ jenis: 'Teknikal', teks: tk.join('; ') });
            c.alasanData = a.slice(0, 6);
        }
        const orangDalam = screener.orangDalamTop(8).map((o) => `${o.s} (${o.nama}): orang dalam membeli bersih $${o.net.toLocaleString('en-US')} dalam 30 hari (${o.n} transaksi)`);
        fs.mkdirSync(path.join(config.dataDir, 'rekap-llm'), { recursive: true });
        const e = await tulisEdisi({ tgl, dataDir: config.dataDir, llm: llmRekap(), cadangan: (p) => percakapan.sekali(roster().some((a) => a.id === 'trading') ? 'trading' : 'default', p), pasar, top, catatanTop: catatan, dunia, orang, tema: (beritaTerkait.data?.tema || []) as any, agenda, orangDalam, analis, kodeSah: Object.fromEntries((d20.baris as any[]).map((b) => [b.s, b.nama])) });
        console.log(`[Daily Recap] ${tgl} terbit (${sebab}), top ${top.length}`);
        void kabarDari('trading-berita')(`📰 Daily Recap pagi ini sudah terbit: "${e.judul}". Buka Trading → Daily Recap.`).catch(() => undefined);
        return e;
    } catch (e: any) { rekapSt.galat = String(e?.message || e); throw e; }
    finally { rekapSt.jalan = false; }
}
app.get('/api/kantor/rekap', requireToken, (req, res) => {
    const daftar = daftarEdisi(config.dataDir);
    // Default: edisi pagi terbaru (edisi Kilat tetap bisa dipilih), supaya artikel utama tidak tertimbun kabar kilat.
    const pagiTerbaru = daftar.find((x) => x.jenis === 'pagi');
    const id = String(req.query.id || req.query.tgl || pagiTerbaru?.id || daftar[0]?.id || '');
    const e = id ? bacaEdisi(config.dataDir, id) : null;
    // Rapor Top 5: harga sekarang vs harga saat terbit.
    const kini = e ? Object.fromEntries(e.top.map((c) => [c.s, (screener.hargaTerakhir(c.s) as any)?.harga ?? null])) : {};
    res.json({ ok: true, daftar, edisi: e, kini, jalan: rekapSt.jalan, galat: rekapSt.galat, tunda: rekapSt.tunda, sesi: screener.sesiTeknikal() });
});
app.post('/api/kantor/rekap/buat', requireToken, (_req, res) => {
    if (!rekapSt.jalan) buatRekap('manual').catch((e) => console.warn('[Daily Recap]', e?.message || e));
    res.json({ ok: true, jalan: true });
});
// Tiap 10 menit: kalau sudah ≥ 06.30 WIB dan sesi bursa terbaru belum punya edisi → terbitkan.
setInterval(() => {
    const wib = new Date(Date.now() + 7 * 3600_000); const menit = wib.getUTCHours() * 60 + wib.getUTCMinutes();
    const sesi = screener.sesiTeknikal();
    if (sesi && bacaEdisi(config.dataDir, sesi)) { rekapSt.tunda = ''; return; }
    if (menit < 6 * 60 + 30 || rekapSt.jalan) return;
    // Alasan tertunda dicatat supaya terlihat di halaman Daily Recap (bukan diam-diam tidak terbit).
    if (!sesi) { rekapSt.tunda = 'Edisi pagi tertunda: data harga pasar belum ada. Tekan ↻ di Trading.'; return; }
    if (screener.sibuk) { rekapSt.tunda = 'Edisi pagi menunggu pembaruan data pasar selesai…'; return; }
    if (Date.now() - Date.parse(`${sesi}T20:00:00Z`) > 4 * 86400_000) { rekapSt.tunda = `Edisi pagi tertunda: data harga terakhir masih sesi ${sesi} (pembaruan data pasar macet). Tekan ↻ di Trading untuk mengambil data terbaru.`; return; } // data basi: jangan terbitkan edisi lama
    rekapSt.tunda = '';
    if (rekapSt.galat && Date.now() - rekapSt.mulai < 3600_000) return; // gagal → coba lagi sejam kemudian
    buatRekap('otomatis pagi').catch((e) => console.warn('[Daily Recap]', e?.message || e));
}, 10 * 60_000);
// Edisi kilat: (1) ±40 menit setelah FOMC/CPI/NFP diumumkan, (2) berita mendadak yang diliput ≥3 media & bertopik besar. Maks 3 per hari.
const fileKilat = path.join(config.dataDir, 'rekap-kilat.json');
const bacaKilat = (): { makro: string[]; kunci: Array<{ k: string; at: number }>; hari: Record<string, number> } => { try { return JSON.parse(fs.readFileSync(fileKilat, 'utf8')); } catch { return { makro: [], kunci: [], hari: {} }; } };
const simpanKilat = (x: ReturnType<typeof bacaKilat>) => fs.writeFileSync(fileKilat, JSON.stringify({ makro: x.makro.slice(-60), kunci: x.kunci.filter((k) => Date.now() - k.at < 48 * 3600_000), hari: Object.fromEntries(Object.entries(x.hari).slice(-10)) }));
const kilatSt = { jalan: false };
async function terbitKilat(topik: string, berita: any[], wajib: boolean) {
    const w = new Date(Date.now() + 7 * 3600_000), tgl = w.toISOString().slice(0, 10);
    const id = `${tgl}_k${String(w.getUTCHours()).padStart(2, '0')}${String(w.getUTCMinutes()).padStart(2, '0')}`;
    const d20: any = screener.data(20);
    const fedTeks = await ambilFedOdds(config.dataDir, /fomc|fed|suku bunga/i.test(topik)).then(kalimatFed).catch(() => '');
    const konteks = { fedOdds: fedTeks || null, sektorKemarin: d20.pasar?.sektor?.slice(0, 11), sp500Kemarin_persen: d20.baris.find((b: any) => b.s === 'SPY')?.chg1d ?? null, sesiDataHarga: screener.sesiTeknikal() };
    fs.mkdirSync(path.join(config.dataDir, 'rekap-llm'), { recursive: true });
    const e = await tulisKilat({ id, tgl, topik, dataDir: config.dataDir, llm: llmRekap(), cadangan: (p) => percakapan.sekali(roster().some((a) => a.id === 'trading') ? 'trading' : 'default', p), berita, kodeSah: Object.fromEntries((d20.baris as any[]).map((b) => [b.s, b.nama])), konteks, wajib });
    if (!e) return null;
    const st = bacaKilat(); st.hari[tgl] = (st.hari[tgl] || 0) + 1; simpanKilat(st);
    console.log(`[Daily Recap] kilat terbit: ${e.judul}`);
    void kabarDari('trading-berita')(`⚡ Daily Recap Kilat: "${e.judul}". Buka Trading → Daily Recap.`).catch(() => undefined);
    return e;
}
setInterval(async () => {
    if (kilatSt.jalan || rekapSt.jalan) return;
    const st = bacaKilat(); const tglWib = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
    if ((st.hari[tglWib] || 0) >= 3) return;
    kilatSt.jalan = true;
    try {
        // (1) Terjadwal: acara makro yang baru diumumkan 40 menit – 8 jam lalu.
        const a = semuaMakro().find((x) => { const t = waktuMakro(x); return Date.now() > t + 40 * 60_000 && Date.now() < t + 8 * 3600_000 && !st.makro.includes(`${x.jenis}:${x.tgl}`); });
        if (a) {
            st.makro.push(`${a.jenis}:${a.tgl}`); simpanKilat(st);
            const berita = await ambilJudulDunia(8).catch(() => []);
            await terbitKilat(`${a.judul} baru diumumkan (${a.tgl}, ${a.jamWib})`, berita.filter((b: any) => b.topik === 'Ekonomi & bank sentral').concat(berita.filter((b: any) => b.topik !== 'Ekonomi & bank sentral')), true);
            return;
        }
        // (2) Mendadak: dicek tiap 30 menit. Pagi hari, edisi pagi didahulukan (kilat mendadak menunggu sampai edisi pagi terbit / lewat 12.00 WIB).
        const menitWib = new Date(Date.now() + 7 * 3600_000).getUTCHours() * 60 + new Date(Date.now() + 7 * 3600_000).getUTCMinutes();
        const sesiK = screener.sesiTeknikal();
        if (menitWib >= 6 * 60 && menitWib < 12 * 60 && sesiK && !bacaEdisi(config.dataDir, sesiK)) return;
        if (Date.now() - ((kilatSt as any).cekAt || 0) < 30 * 60_000) return;
        (kilatSt as any).cekAt = Date.now();
        const judul = [...await ambilJudulDunia(10).catch(() => []), ...await ambilJudulDunia(10, TOPIK_ORANG).catch(() => [])];
        const kandidat = deteksiUrgen(judul as any, new Set(st.kunci.map((k) => k.k)));
        if (!kandidat.length) return;
        const g = kandidat.sort((x, y) => y.judul.length - x.judul.length)[0];
        st.kunci.push({ k: g.kunci, at: Date.now() }); simpanKilat(st); // dicatat walau AI menilai tidak urgen, supaya tidak diulang
        await terbitKilat(`Berita mendadak: ${g.judul[0].t}`, [...g.judul, ...judul.filter((j: any) => !g.judul.includes(j)).slice(0, 10)], false);
    } catch (e: any) { console.warn('[Daily Recap] kilat:', e?.message || e); }
    finally { kilatSt.jalan = false; }
}, 10 * 60_000);
// ── Uji kertas & sisi jual: bukti apakah sinyal terkuat/terlemah benar-benar mengalahkan/kalah dari pasar ──
const ujiKertas = new UjiKertas(config.dataDir, { sesi: () => screener.sesiTeknikal(), spy: () => screener.spyHarga(), baris: () => screener.data(20).baris as any });
app.get('/api/kantor/sisi-jual', requireToken, (_req, res) => {
    let uji: any = null; try { const h = JSON.parse(fs.readFileSync(fileUji(config.dataDir), 'utf8')); uji = h.sisiJual ? { at: h.at, ...h.sisiJual } : null; } catch { /* belum ada */ }
    res.json({ ok: true, uji, kertas: ujiKertas.ringkas() });
});
app.get('/api/kantor/pantau-watch', requireToken, (_req, res) => { res.json({ ok: true, folder: pantauWatch.semua() }); });
app.post('/api/kantor/pantau-watch', requireToken, (req, res) => {
    try { res.json({ ok: true, atur: pantauWatch.ubah(String(req.body?.id || ''), req.body || {}), folder: pantauWatch.semua() }); }
    catch (e: any) { res.status(400).json({ ok: false, error: String(e?.message || e) }); }
});
app.post('/api/kantor/pantau-watch/kirim', requireToken, async (req, res) => {
    try { const teks = await pantauWatch.laporan(String(req.body?.id || '')); res.json({ ok: true, teks }); }
    catch (e: any) { res.status(400).json({ ok: false, error: String(e?.message || e) }); }
});
app.get('/api/kantor/trading/gaya', requireToken, (_req, res) => { res.json({ ok: true, gaya: kronosAntre.gaya(), tersimpan: kronosAntre.adaGaya() }); });
app.post('/api/kantor/trading/gaya', requireToken, (req, res) => {
    try { res.json({ ok: true, gaya: kronosAntre.aturGaya(String(req.body?.mode || ''), req.body?.tanggal ? String(req.body.tanggal) : undefined, Number(req.body?.H) || undefined) }); }
    catch (e: any) { res.status(400).json({ ok: false, error: String(e?.message || e) }); }
});
app.get('/api/kantor/kronos/hasil', requireToken, (req, res) => {
    const g = req.query.m ? gayaDari(String(req.query.m), req.query.tgl ? String(req.query.tgl) : undefined) : kronosAntre.gaya();
    res.json({ ok: true, gaya: g, ...kronosAntre.daftar(g.mode, g.H), antre: kronosAntre.status() });
});
app.post('/api/kantor/kronos/antre', requireToken, (req, res) => {
    try {
        const g = req.body?.mode ? gayaDari(String(req.body.mode), req.body?.tanggal ? String(req.body.tanggal) : undefined) : kronosAntre.gaya();
        const simbol: string[] = Array.isArray(req.body?.simbol) ? req.body.simbol : [];
        const n = kronosAntre.tambah(simbol, g, simbol.length > 1 ? 'massal' : 'satu');
        res.json({ ok: true, ditambah: n, antre: kronosAntre.status() });
    } catch (e: any) { res.status(400).json({ ok: false, error: String(e?.message || e) }); }
});
app.post('/api/kantor/kronos/antre/batal', requireToken, (_req, res) => { res.json({ ok: true, dibatalkan: kronosAntre.batal(), antre: kronosAntre.status() }); });
app.post('/api/kantor/kronos/malam', requireToken, (req, res) => {
    try { res.json({ ok: true, malam: kronosAntre.aturMalam(!!req.body?.nyala, req.body?.jadwal), antre: kronosAntre.status() }); }
    catch (e: any) { res.status(400).json({ ok: false, error: String(e?.message || e) }); }
});
app.get('/api/kantor/screener/:s', requireToken, (req, res) => { res.json({ ok: true, spark: pilihScreener(String(req.params.s)).spark(String(req.params.s).toUpperCase()) }); });
app.post('/api/kantor/screener/perbarui', requireToken, (req, res) => {
    const sc = req.body?.pasar === 'idx' ? screenerIdx : screener;
    if (sc.sibuk) { res.json({ ok: true, sibuk: sc.sibuk }); return; }
    const p = req.body?.jenis === 'fundamental' ? sc.perbaruiFundamental() : req.body?.jenis === 'berita' ? sc.perbaruiBerita() : sc.perbaruiTeknikal(true);
    p.catch((e) => console.warn('[Screener]', e?.message || e));
    res.json({ ok: true, mulai: true });
});
// ── Portofolio (pencatatan; eksekusi tetap di broker Pak Rico) ──
async function hargaKiniPorto(sym: string): Promise<number | null> {
    const c = priceCache.get(sym);
    if (c && Date.now() - c.at < 120_000) return c.p;
    try { const p = await fetchPrice(sym); priceCache.set(sym, { at: Date.now(), p }); return p; } catch { return screener.hargaTerakhir(sym)?.harga ?? null; }
}
app.get('/api/kantor/portofolio', requireToken, async (req, res) => {
    try {
        const r = String(req.query.res || 'harian');
        res.json({ ok: true, ...(await porto.laporan(tradingDesk, config.dataDir, hargaKiniPorto, (['harian', 'mingguan', 'bulanan'].includes(r) ? r : 'harian') as porto.Resolusi)) });
    } catch (e: any) { res.status(500).json({ ok: false, error: String(e?.message || e) }); }
});
app.get('/api/kantor/earnings-pulse/:s', requireToken, async (req, res) => {
    try { res.json({ ok: true, pulse: await ambilEarningsPulse(config.dataDir, String(req.params.s).toUpperCase().replace(/[^A-Z0-9.\-]/g, '')) }); }
    catch (e: any) { res.status(500).json({ ok: false, error: String(e?.message || e) }); }
});
app.get('/api/kantor/head-to-head/:s', requireToken, (req, res) => {
    try { res.json({ ok: true, h2h: hitungHeadToHead(String(req.params.s).toUpperCase(), (screener.data(20) as any).baris || []) }); }
    catch (e: any) { res.status(500).json({ ok: false, error: String(e?.message || e) }); }
});
// Short Pressure: short interest (FINRA via Nasdaq) + tanda potensi short squeeze.
function konteksShort(sym: string) {
    try { const d: any = screener.detail(sym); const b = d?.baris; const mcapJ = b?.mcap ?? (b?.f?.mcap ? b.f.mcap / 1e6 : null);
        return { beredar: mcapJ && b?.harga ? (mcapJ * 1e6) / b.harga : null, skorBerita: d?.skor?.berita?.skor ?? null, chg1m: b?.chg1m ?? null }; } catch { return { beredar: null, skorBerita: null, chg1m: null }; }
}
async function ambilShortUntuk(sym: string, paksa = false) {
    const k = konteksShort(sym);
    const r = await ambilShort(config.dataDir, sym, k.beredar, { skorBerita: k.skorBerita, chg1m: k.chg1m }, paksa);
    const peta = bacaSqueeze(config.dataDir);
    if (r.squeeze) peta[sym] = r.alasanSqueeze; else delete peta[sym];
    simpanSqueeze(config.dataDir, peta);
    return r;
}
app.get('/api/kantor/short/:s', requireToken, async (req, res) => {
    try { res.json({ ok: true, short: await ambilShortUntuk(String(req.params.s).toUpperCase().replace(/[^A-Z0-9.\-]/g, '')) }); }
    catch (e: any) { res.status(500).json({ ok: false, error: String(e?.message || e) }); }
});
app.get('/api/kantor/short-squeeze', requireToken, (_req, res) => res.json({ ok: true, saham: bacaSqueeze(config.dataDir) }));
// Tiap 6 jam: perbarui short interest watchlist, posisi, dan 30 sinyal teratas (cache 12 jam, jadi ±2 putaran/hari benar-benar mengambil).
let shortJalan = false;
setInterval(async () => {
    if (shortJalan) return; shortJalan = true;
    try {
        const top = ((screener.data(20) as any).baris || []).filter((x: any) => x.skor?.semua).sort((a: any, b: any) => (b.skor.semua.skor || 0) - (a.skor.semua.skor || 0)).slice(0, 30).map((x: any) => x.s);
        const st = tradingDesk.load(); let fol: string[] = []; try { fol = watchFolder.list().flatMap((f) => f.simbol); } catch { /* */ }
        for (const sym of Array.from(new Set([...st.positions.map((p) => p.symbol), ...st.watchlist, ...fol, ...top])).slice(0, 120)) { await ambilShortUntuk(sym).catch(() => {}); await new Promise((r) => setTimeout(r, 1500)); }
    } catch (e: any) { console.warn('[Short]', e?.message || e); } finally { shortJalan = false; }
}, 6 * 3600_000);
app.get('/api/kantor/fed-odds', requireToken, async (req, res) => {
    try { res.json({ ok: true, fed: await ambilFedOdds(config.dataDir, req.query.paksa === '1') }); }
    catch (e: any) { res.status(500).json({ ok: false, error: String(e?.message || e) }); }
});
// Supply Web: pemasok & pelanggan (perkiraan AI, disimpan 30 hari) + rambatan berita ke mitra bisnis.
const namaSaham = (sym: string) => { try { return (screener.detail(sym) as any)?.baris?.nama || ''; } catch { return ''; } };
const kodeKantor = () => new Set<string>(screener.daftarSimbol());
const supplyWeb = new SupplyWeb(config.dataDir, () => llmRekap(), namaSaham, kodeKantor, (p) => percakapan.sekali(roster().some((x) => x.id === 'trading') ? 'trading' : 'default', p));
app.get('/api/kantor/supply/:s', requireToken, async (req, res) => {
    try {
        const sym = String(req.params.s).toUpperCase().replace(/[^A-Z0-9.\-]/g, '');
        let r = supplyWeb.ada(sym);
        if (!r) supplyWeb.mintaSegera(sym, req.query.ulang === '1');
        const kode = kodeKantor();
        const isi = r || supplyWeb.lama(sym);
        // Ukuran untuk mewarnai kotak (gaya Bloomberg "Analyze"): gerak harga, nada berita, skor sinyal.
        const metrik = (k: string | null) => { if (!k || !kode.has(k)) return null; try { const d: any = screener.detail(k); const b = d?.baris; return b ? { chg1d: b.chg1d ?? null, chg1m: b.chg1m ?? null, berita: d?.skor?.berita?.skor ?? null, sinyal: d?.skor?.semua?.skor ?? null, label: d?.skor?.semua?.label ?? null } : null; } catch { return null; } };
        const info = (m: any) => ({ ...m, dikenal: !!m.kode && kode.has(m.kode), nama: m.nama || (m.kode ? namaSaham(m.kode) : ''), m: metrik(m.kode) });
        let pesaing: any[] = [];
        try { const h = hitungHeadToHead(sym, (screener.data(20) as any).baris || []); pesaing = (h?.baris || []).filter((x: any) => !x.utama).map((x: any) => ({ kode: x.s, nama: x.nama, apa: '', dikenal: true, m: metrik(x.s) })); } catch { /* */ }
        const st = supplyWeb.status(sym);
        res.json({ ok: true, rantai: isi ? { ...isi, pemasok: isi.pemasok.map(info), pelanggan: isi.pelanggan.map(info) } : null, pesaing, pusat: metrik(sym), menyusun: !r && st.antre, sejak: st.sejak, galat: !r ? st.galat : null, nama: namaSaham(sym) });
    } catch (e: any) { res.status(500).json({ ok: false, error: String(e?.message || e) }); }
});
app.get('/api/kantor/supply-web', requireToken, (req, res) => {
    try {
        const hari = Math.max(0, Math.min(30, Number(req.query.hari) || 7));
        const p: any = screener.petaBerita(hari);
        const per = new Map<string, { s: string; pos: number; neg: number; n: number }>();
        for (const b of p?.berita || []) for (const sym of b.saham || []) { const e = per.get(sym) || { s: sym, pos: 0, neg: 0, n: 0 }; e.n++; if (b.sent > 0) e.pos++; else if (b.sent < 0) e.neg++; per.set(sym, e); }
        const hit = [...per.values()].sort((a, b) => b.n - a.n).slice(0, 14);
        supplyWeb.minta(hit.map((h) => h.s));
        const kode = kodeKantor();
        const g = rambatan(hit, (sym) => supplyWeb.lama(sym), kode);
        const nama: Record<string, string> = {};
        for (const n of g.simpul) if (!n.s.startsWith('~')) nama[n.s] = namaSaham(n.s);
        res.json({ ok: true, hit, ...g, nama, menyusun: supplyWeb.sedangDisusun(), tanpaData: hit.filter((h) => !supplyWeb.lama(h.s)).map((h) => h.s) });
    } catch (e: any) { res.status(500).json({ ok: false, error: String(e?.message || e) }); }
});
// Cek risiko sebelum membuka posisi: total portofolio, porsi sektor saham ini, & korelasi dengan posisi yang ada.
app.get('/api/kantor/risk-cek/:s', requireToken, async (req, res) => {
    try {
        const sym = String(req.params.s).toUpperCase().replace(/[^A-Z0-9.\-]/g, '');
        const lap: any = await porto.laporan(tradingDesk, config.dataDir, hargaKiniPorto, 'harian');
        const pos = ((lap.posisi || []) as Array<{ symbol: string; nilai: number | null }>).filter((p) => (p.nilai || 0) > 0);
        const kas = Math.max(0, lap.ringkasan?.kas || 0);
        const total = pos.reduce((a, p) => a + (p.nilai || 0), 0) + kas;
        const sektorDari = (x: string) => { try { return (screener.detail(x) as any)?.baris?.sektor || ''; } catch { return ''; } };
        const sek = sektorDari(sym);
        const dir = path.join(config.dataDir, 'portofolio-harga');
        const lain = pos.filter((p) => p.symbol !== sym);
        const [ini, ...seri] = await Promise.all([porto.harian(dir, sym), ...lain.map((p) => porto.harian(dir, p.symbol))]);
        const ret = (rows: Array<{ t: string; c: number }>) => { const m = new Map<string, number>(); for (let i = 1; i < rows.length; i++) if (rows[i - 1].c > 0) m.set(rows[i].t, rows[i].c / rows[i - 1].c - 1); return m; };
        const rIni = ret(ini);
        const korelasi = lain.map((p, i) => {
            const r = ret(seri[i]); const tgl = [...rIni.keys()].filter((t) => r.has(t)).sort().slice(-126);
            if (tgl.length < 40) return null;
            const a = tgl.map((t) => rIni.get(t)!), b = tgl.map((t) => r.get(t)!);
            const ma = a.reduce((x, y) => x + y, 0) / a.length, mb = b.reduce((x, y) => x + y, 0) / b.length;
            let sab = 0, saa = 0, sbb = 0; for (let k = 0; k < a.length; k++) { sab += (a[k] - ma) * (b[k] - mb); saa += (a[k] - ma) ** 2; sbb += (b[k] - mb) ** 2; }
            return { s: p.symbol, kor: Math.round((sab / Math.sqrt(saa * sbb || 1)) * 100) / 100 };
        }).filter((x): x is { s: string; kor: number } => !!x).sort((x, y) => y.kor - x.kor);
        res.json({ ok: true, total: Math.round(total * 100) / 100, kas: Math.round(kas * 100) / 100, sektor: sek || null,
            nilaiSektor: Math.round(pos.filter((p) => sek && sektorDari(p.symbol) === sek).reduce((a, p) => a + (p.nilai || 0), 0) * 100) / 100,
            nilaiSaham: Math.round((pos.find((p) => p.symbol === sym)?.nilai || 0) * 100) / 100, korelasi: korelasi.slice(0, 5) });
    } catch (e: any) { res.status(500).json({ ok: false, error: String(e?.message || e) }); }
});
// Status data: sumber luar (berhasil/gagal terakhir) + umur data utama kantor.
app.get('/api/kantor/status-data', requireToken, async (_req, res) => {
    try {
        const d: any = screener.data(20);
        let fed: any = null; try { fed = JSON.parse(fs.readFileSync(path.join(config.dataDir, 'fed-odds.json'), 'utf8')); } catch { /* */ }
        res.json({ ok: true, sekarang: Date.now(), sumber: daftarSumber(),
            data: [
                { nama: 'Harga & teknikal (penyaring)', at: d.teknikalAt || null, galat: d.galat || null },
                { nama: 'Fundamental', at: d.fundamentalAt || null },
                { nama: 'Berita (news direct)', at: d.beritaAt || null },
                { nama: 'History sinyal', at: historyS.data.at || null },
                { nama: 'Fed Odds', at: fed?.at || null, galat: fed?.galat || null },
            ], sibuk: d.sibuk || null });
    } catch (e: any) { res.status(500).json({ ok: false, error: String(e?.message || e) }); }
});
// Sinyal exit untuk posisi yang dipegang (+ kabar sekali saat tanda keluar/waspada baru muncul).
async function hitungExit(): Promise<ExitPosisi[]> {
    const pos = tradingDesk.load().positions;
    const laba = await petaLaba().catch(() => new Map<string, { tgl: string }>());
    const hariKe = (t: string) => Math.round((Date.parse(`${t}T00:00:00Z`) - Date.parse(`${new Date(Date.now() - 5 * 3600_000).toISOString().slice(0, 10)}T00:00:00Z`)) / 86400_000);
    const out: ExitPosisi[] = [];
    for (const p of pos) {
        let d: any = null; try { d = screener.detail(p.symbol); } catch { /* di luar penyaring */ }
        const harga = await hargaKiniPorto(p.symbol).catch(() => null);
        const l: any = (laba as any).get?.(p.symbol);
        out.push(nilaiExit(p as any, { harga, labelKini: d?.skor?.semua?.label ?? null, skorKini: d?.skor?.semua?.skor ?? null, rsi: d?.baris?.rsi ?? null, labaHari: l?.tgl ? hariKe(l.tgl) : null, ambilUntung: !!d?.baris?.ambilUntung && d.baris.ambilUntung.tahap !== 'pantau', masa: masaPegang(p as any) }));
    }
    return out;
}
app.get('/api/kantor/posisi-exit', requireToken, async (_req, res) => {
    try { res.json({ ok: true, posisi: await hitungExit() }); } catch (e: any) { res.status(500).json({ ok: false, error: String(e?.message || e) }); }
});
{
    const fileExit = path.join(config.dataDir, 'posisi-exit-kabar.json');
    let terkirim: Record<string, string> = {}; try { terkirim = JSON.parse(fs.readFileSync(fileExit, 'utf8')); } catch { /* */ }
    setInterval(async () => {
        if (!marketOpen()) return;
        try {
            for (const e of await hitungExit()) for (const t of e.tanda) {
                if (t.tingkat === 'aman' || t.kode === 'dekatStop' || t.kode === 'durasi') continue; // dekat stop & durasi sudah dikabari mesin posisi
                const kunci = `${e.symbol}|${e.openedAt}|${t.kode}`; if (terkirim[kunci]) continue;
                terkirim[kunci] = new Date().toISOString();
                await kabarDari('trading')(`${t.tingkat === 'keluar' ? '🔴' : '🟡'} **Sinyal exit ${e.symbol}**: ${t.judul}\n${t.teks}\nHarga $${e.harga?.toFixed(2) ?? '—'}${e.pnlPct != null ? ` (${e.pnlPct >= 0 ? '+' : ''}${e.pnlPct}% dari harga beli)` : ''}. Bukan saran jual — keputusan tetap di Bapak.`).catch(() => {});
            }
            fs.writeFileSync(fileExit, JSON.stringify(terkirim));
        } catch (er: any) { console.warn('[Sinyal exit]', er?.message || er); }
    }, 30 * 60_000);
}
// Rencana pagi: satu layar untuk mulai hari — posisi perlu perhatian, alert hampir kena, kandidat Layak masuk, pasar & Fed.
async function rencanaPagi() {
    const exit = await hitungExit().catch(() => [] as ExitPosisi[]);
    const laba = await petaLaba().catch(() => new Map<string, { tgl: string }>());
    const hariKe = (t: string) => Math.round((Date.parse(`${t}T00:00:00Z`) - Date.parse(`${new Date(Date.now() - 5 * 3600_000).toISOString().slice(0, 10)}T00:00:00Z`)) / 86400_000);
    const d: any = screener.data(20);
    const dipegang = new Set(tradingDesk.load().positions.map((p) => p.symbol));
    const alertDekat = alertSaham.daftar().alert.filter((a) => a.aktif && (a.jenis === 'harga_atas' || a.jenis === 'harga_bawah') && a.nilai).map((a) => {
        const h = screener.hargaTerakhir(a.s)?.harga; if (!h) return null;
        const jarak = ((a.nilai! - h) / h) * 100;
        return Math.abs(jarak) <= 3 ? { s: a.s, jenis: a.jenis, nilai: a.nilai!, harga: h, jarak: Math.round(jarak * 10) / 10 } : null;
    }).filter(Boolean);
    const kandidat = ((d.baris || []) as any[]).filter((b) => !dipegang.has(b.s) && b.skor?.semua).map((b) => {
        const pr = b.x?.proyeksi, best = pr?.target?.find((t: any) => t.nama === pr.terbaik);
        const l: any = (laba as any).get?.(b.s);
        const h = hitungPutusan({ label: b.skor.semua.label, labelFund: b.skor.fundamental?.label, rsi: b.rsi, peluang: best?.peluang ?? null, harapan: best?.harapan ?? null, stopPct: pr?.stop?.pct ?? null, labaHari: l?.tgl ? hariKe(l.tgl) : null, pantul: b.diskon?.tahap || null, H: pr?.horizon ?? 20, cmf: b.x?.cmf ?? null, obv: b.x?.obv ?? null, pantulJenis: b.diskon?.jenis ?? null });
        return { s: b.s, nama: b.nama, putus: h.putus, pantul: h.pantul, label: b.skor.semua.label, skor: b.skor.semua.skor, harga: b.harga, target: best?.harga ?? null, peluang: best?.peluang ?? null, rr: best?.rr ?? null };
    }).filter((x) => x.putus === 'masuk').sort((a, b) => b.skor - a.skor).slice(0, 3);
    const fed = await ambilFedOdds(config.dataDir).then(kalimatFed).catch(() => '');
    const p = d.pasar || {};
    return { at: Date.now(), posisi: exit.filter((e) => e.tingkat !== 'aman').map((e) => ({ s: e.symbol, tingkat: e.tingkat, ringkas: e.ringkas, pnl: e.pnlPct })), jumlahPosisi: exit.length,
        alert: alertDekat, kandidat, pasar: { naik: p.naik ?? null, turun: p.turun ?? null, sektor: (p.sektor || []).slice().sort((a: any, b: any) => b.chg - a.chg).slice(0, 1).concat((p.sektor || []).slice().sort((a: any, b: any) => a.chg - b.chg).slice(0, 1)) }, fed };
}
app.get('/api/kantor/rencana-pagi', requireToken, async (_req, res) => {
    try { res.json({ ok: true, ...(await rencanaPagi()) }); } catch (e: any) { res.status(500).json({ ok: false, error: String(e?.message || e) }); }
});
{
    const fileRp = path.join(config.dataDir, 'rencana-pagi-kabar.json');
    setInterval(async () => {
        const wib = new Date(Date.now() + 7 * 3600_000), tgl = wib.toISOString().slice(0, 10), menit = wib.getUTCHours() * 60 + wib.getUTCMinutes();
        const hari = wib.getUTCDay(); if (hari === 0 || hari === 1 || menit < 6 * 60 + 35 || menit > 11 * 60) return; // pagi sesudah sesi AS (Sel–Sab WIB)
        let terakhir = ''; try { terakhir = fs.readFileSync(fileRp, 'utf8').trim(); } catch { /* */ }
        if (terakhir === tgl) return;
        try {
            fs.writeFileSync(fileRp, tgl);
            const r = await rencanaPagi();
            const baris = ['☀️ **Rencana hari ini**'];
            baris.push(r.posisi.length ? `Posisi perlu perhatian: ${r.posisi.map((x) => `${x.s} (${x.ringkas})`).join('; ')}.` : `Posisi: ${r.jumlahPosisi ? `semua ${r.jumlahPosisi} aman` : 'belum ada'}.`);
            if (r.alert.length) baris.push(`Alert hampir kena: ${r.alert.map((a: any) => `${a.s} ${a.jarak > 0 ? '+' : ''}${a.jarak}% lagi ke $${a.nilai}`).join('; ')}.`);
            baris.push(r.kandidat.length ? `Kandidat Layak masuk: ${r.kandidat.map((k) => `${k.s}${k.pantul ? ' (pantul)' : ''}`).join(', ')}.` : 'Belum ada kandidat baru yang Layak masuk.');
            if (r.fed) baris.push(r.fed);
            baris.push('Rincian di Trading → Daily Recap. Prediksi statistik, bukan saran beli/jual.');
            await kabarDari('trading')(baris.join('\n'));
        } catch (e: any) { console.warn('[Rencana pagi]', e?.message || e); }
    }, 10 * 60_000);
}
app.get('/api/kantor/risk-xray', requireToken, async (_req, res) => {
    try {
        const lap: any = await porto.laporan(tradingDesk, config.dataDir, hargaKiniPorto, 'harian');
        const dir = path.join(config.dataDir, 'portofolio-harga');
        const pos = (lap.posisi || []) as Array<{ symbol: string; nilai: number | null; harga: number | null; shares: number }>;
        const [spy, ...seri] = await Promise.all([porto.harian(dir, 'SPY'), ...pos.map((p) => porto.harian(dir, p.symbol))]);
        const sektor = (s: string) => { try { return (screener.detail(s) as any)?.baris?.sektor || ''; } catch { return ''; } };
        res.json({ ok: true, xray: hitungRisk(pos, lap.ringkasan?.kas || 0, sektor, new Map(pos.map((p, i) => [p.symbol, seri[i]])), spy) });
    } catch (e: any) { res.status(500).json({ ok: false, error: String(e?.message || e) }); }
});
app.post('/api/kantor/portofolio/:aksi', requireToken, (req, res) => {
    try {
        const b = req.body || {}, a = String(req.params.aksi);
        let hasil: any = null;
        if (a === 'buka') hasil = porto.buka(tradingDesk, b);
        else if (a === 'ubah') hasil = porto.ubah(tradingDesk, String(b.symbol || ''), b);
        else if (a === 'tutup') hasil = porto.tutup(tradingDesk, String(b.symbol || ''), +b.harga, b.shares ? +b.shares : undefined, b.tgl);
        else if (a === 'hapus') porto.hapus(tradingDesk, b.jenis === 'riwayat' ? 'riwayat' : 'posisi', String(b.symbol || ''), String(b.openedAt || ''), b.closedAt);
        else if (a === 'dana') porto.aturDana(tradingDesk, b);
        else throw new Error('Aksi tidak dikenal.');
        res.json({ ok: true, hasil });
    } catch (e: any) { res.status(400).json({ ok: false, error: String(e?.message || e) }); }
});
app.post('/api/kantor/trading/watchlist', requireToken, (req, res) => {
    const simbol = String(req.body?.simbol || '').toUpperCase().replace(/[^A-Z0-9.-]/g, '').slice(0, 12);
    if (!simbol) { res.status(400).json({ ok: false, error: 'Simbol tidak valid' }); return; }
    tradingDesk.watchlist(req.body?.aksi === 'hapus' ? 'hapus' : 'tambah', [simbol]);
    res.json({ ok: true, watchlist: tradingDesk.load().watchlist });
});

// ── Investigasi pergerakan saham ─────────────────────────────────────
const investigasi = new Investigasi(config.dataDir, () => OfficeRoom.sharedLlm(), kabarDari(), () => {
    const st = tradingDesk.load();
    return Array.from(new Set([...st.positions.map((p) => p.symbol), ...st.watchlist]));
});
investigasi.papan = papan;
const jalankan = (fn: () => Promise<any>): express.RequestHandler => async (_req, res) => {
    try { res.json({ ok: true, ...(await fn()) }); } catch (e: any) { res.status(400).json({ ok: false, error: String(e?.message || e) }); }
};
app.get('/api/kantor/investigasi', requireToken, (_req, res) => { res.json({ ok: true, ...investigasi.data() }); });
app.post('/api/kantor/investigasi/selidiki', requireToken, (req, res, next) => jalankan(async () => ({ kasus: await investigasi.selidiki(String(req.body?.simbol || ''), 'manual') }))(req, res, next));
app.post('/api/kantor/investigasi/:id/putuskan', requireToken, (req, res, next) => jalankan(async () => ({ kasus: investigasi.putuskan(String(req.params.id), req.body?.status === 'diterima' ? 'diterima' : 'ditolak', String(req.body?.alasan || '')) }))(req, res, next));
app.post('/api/kantor/investigasi/:id/tanya', requireToken, (req, res, next) => jalankan(() => investigasi.tanya(String(req.params.id), String(req.body?.pertanyaan || ''), Array.isArray(req.body?.riwayat) ? req.body.riwayat : []))(req, res, next));
app.post('/api/kantor/investigasi/catatan', requireToken, (req, res, next) => jalankan(async () => {
    if (typeof req.body?.hapus === 'number') { investigasi.hapusCatatan(String(req.body?.simbol || ''), req.body.hapus); return { catatan: investigasi.data().catatan }; }
    investigasi.setCatatan(String(req.body?.simbol || ''), String(req.body?.teks || ''));
    return { catatan: investigasi.data().catatan };
})(req, res, next));

app.get('/api/kantor/jadwal', requireToken, async (req, res) => {
    try {
        const days = Math.min(60, Math.max(1, Number(req.query.hari) || 14));
        res.json({ ok: true, acara: await kalender.agenda(days, req.query.sync === '1') });
    } catch (e: any) {
        res.status(502).json({ ok: false, error: String(e?.message || e) });
    }
});

// Tampilan kantor (hasil build UI) disajikan dari server yang sama.
const uiCandidates = [config.uiDistDir, path.join(__dirname, 'ui'), path.resolve(__dirname, '../../ui/dist')];
const uiDir = uiCandidates.find((dir) => fs.existsSync(path.join(dir, 'index.html')));
if (uiDir) {
    app.use(express.static(uiDir));
    app.get('*', (req, res, next) => {
        if (req.path.startsWith('/api/') || req.path.startsWith('/matchmake')) return next();
        res.sendFile(path.join(uiDir, 'index.html'));
    });
    console.log(`[Kantor] Tampilan disajikan dari ${uiDir}`);
} else {
    console.warn('[Kantor] Folder tampilan (ui) tidak ditemukan. Hanya server yang berjalan.');
}

const httpServer = createServer(app);
const gameServer = new Server({ server: httpServer });
gameServer.define('office', OfficeRoom);

gameServer.listen(config.port, config.host).then(async () => {
    // Kantor langsung dibuka, walau belum ada yang menonton, supaya agen tetap "hidup".
    await matchMaker.createRoom('office', {});
    pencatat.start();
    // Kabar posisi (target, stop, trailing, impas, lewat durasi) masuk ke chat pribadi Dito lewat Pusat kabar (kabarDari('trading')).
    tradingDesk.bungkus = (judul, kerja) => papan.jalankan({ ai: 'trading', judul, detail: 'Stop dinaikkan mengikuti harga tertinggi sejak beli dikurangi kelipatan ATR; tidak pernah diturunkan.', sumber: 'trading' }, kerja);
    tradingDesk.start();
    kalender.start();
    investigasi.start(() => !marketOpen());
    screener.start(() => !marketOpen());
    screenerIdx.start(() => true);
    if (config.whatsapp.enabled) startWaChild();
    console.log(`[Kantor] Buka http://${config.host === '0.0.0.0' ? 'localhost' : config.host}:${config.port}`);
    if (config.host !== '127.0.0.1' && config.host !== 'localhost') {
        console.warn('[Kantor] PERINGATAN: server tidak hanya mendengarkan localhost. Pastikan port ini TIDAK terbuka ke internet.');
    }
});

const shutdown = async () => {
    console.log('[Kantor] Mematikan...');
    try { await gameServer.gracefullyShutdown(false); } catch { /* */ }
    process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
}
