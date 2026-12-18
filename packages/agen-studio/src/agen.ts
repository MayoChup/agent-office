/**
 * Agen Studio — pekerja render video Kantor Virtual.
 * Berjalan di PC/laptop Pak Rico (Windows/Mac/Linux) atau di VPS sebagai cadangan. Menghubungi server kantor
 * (bukan sebaliknya), mengambil tugas render, mengerjakan semuanya LOKAL tanpa API berbayar:
 *   suara (VoiceStudio di 127.0.0.1:3900 → cadangan Piper) · potong jeda (auto-editor → cadangan ffmpeg)
 *   · subtitle per kata (whisper.cpp) · efek suara (earshot → cadangan sintesis) · render (Remotion) · kerasnya suara (ffmpeg)
 * lalu mengunggah MP4 kembali ke server.
 *
 *   node agen.js sambung <alamat-server> <kode>    (sekali, kode 6 angka dari halaman Konten)
 *   node agen.js jalan                              (dijalankan otomatis saat komputer menyala)
 *   node agen.js cek                                (lihat alat yang tersedia)
 */
import { kumpulIdx, kumpulHargaUs } from './idx';
import fs from 'fs';
import os from 'os';
import path from 'path';
import http from 'http';
import https from 'https';
import crypto from 'crypto';
import { execFile, spawn } from 'child_process';
import { igMasuk, radar, statusIg, type AlatRiset } from './riset';

const VERSI: string = (() => { try { return JSON.parse(fs.readFileSync(path.join(__dirname, 'package.json'), 'utf8')).version; } catch { return '0'; } })();
const arg = (n: string) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : undefined; };
const ada = (n: string) => process.argv.includes(`--${n}`);
const DASAR = process.env.AGEN_DIR || path.join(os.homedir(), '.agen-studio');
fs.mkdirSync(DASAR, { recursive: true });
const CONFIG = path.join(DASAR, 'config.json');
const tidur = (ms: number) => new Promise((r) => setTimeout(r, ms));
const log = (...x: any[]) => console.log(new Date().toLocaleTimeString('id-ID'), ...x);
const WIN = process.platform === 'win32', MAC = process.platform === 'darwin';

interface Config { server: string; token: string; id?: string; nama?: string }
const bacaConfig = (): Config | null => { try { return JSON.parse(fs.readFileSync(CONFIG, 'utf8')); } catch { return null; } };

/* ── HTTP kecil ke server kantor ── */
async function api(c: Config, metode: 'GET' | 'POST', p: string, body?: any): Promise<any> {
    const r = await fetch(c.server.replace(/\/+$/, '') + p, { method: metode, headers: { 'X-Agen': c.token, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(60_000) });
    const j: any = await r.json().catch(() => ({ ok: false, error: `HTTP ${r.status}` }));
    if (!r.ok || j.ok === false) throw new Error(j.error || `HTTP ${r.status}`);
    return j;
}
async function unduh(url: string, ke: string, header: Record<string, string> = {}) {
    const r = await fetch(url, { headers: { 'User-Agent': 'AgenStudio', ...header }, redirect: 'follow', signal: AbortSignal.timeout(15 * 60_000) });
    if (!r.ok || !r.body) throw new Error(`Unduh gagal (HTTP ${r.status}): ${url.split('?')[0].slice(0, 120)}`);
    await new Promise<void>((ok, gagal) => {
        const out = fs.createWriteStream(ke);
        const { Readable } = require('stream');
        Readable.fromWeb(r.body as any).pipe(out).on('finish', () => ok()).on('error', gagal);
    });
    return ke;
}
/** Unggah berkas besar sebagai stream (Content-Length diketahui). */
function unggah(c: Config, p: string, file: string): Promise<any> {
    const u = new URL(c.server.replace(/\/+$/, '') + p), mod = u.protocol === 'https:' ? https : http, size = fs.statSync(file).size;
    return new Promise((ok, gagal) => {
        const req = mod.request(u, { method: 'POST', headers: { 'X-Agen': c.token, 'Content-Type': 'video/mp4', 'Content-Length': size }, timeout: 30 * 60_000 }, (res) => {
            let s = ''; res.on('data', (x) => (s += x)); res.on('end', () => { try { const j = JSON.parse(s); if (j.ok) ok(j); else gagal(new Error(j.error || `HTTP ${res.statusCode}`)); } catch { gagal(new Error(`HTTP ${res.statusCode}`)); } });
        });
        req.on('error', gagal); req.on('timeout', () => req.destroy(new Error('Unggah terlalu lama')));
        fs.createReadStream(file).pipe(req);
    });
}

/* ── Jalankan program ── */
function jalan(bin: string, args: string[], opsi: { env?: NodeJS.ProcessEnv; cwd?: string; input?: string; timeout?: number } = {}): Promise<{ out: string; err: string }> {
    return new Promise((ok, gagal) => {
        const p = spawn(bin, args, { cwd: opsi.cwd, env: { ...process.env, ...(opsi.env || {}) }, windowsHide: true });
        let out = '', err = '';
        const t = opsi.timeout ? setTimeout(() => { p.kill(); gagal(new Error(`${path.basename(bin)} terlalu lama`)); }, opsi.timeout) : null;
        p.stdout.on('data', (x) => (out += x)); p.stderr.on('data', (x) => (err += x));
        p.on('error', (e) => { if (t) clearTimeout(t); gagal(e); });
        p.on('close', (kode) => { if (t) clearTimeout(t); if (kode === 0) ok({ out, err }); else gagal(new Error(`${path.basename(bin)} gagal (${kode}): ${(err || out).slice(-600)}`)); });
        if (opsi.input != null) { p.stdin.write(opsi.input); p.stdin.end(); }
    });
}
const diPath = (n: string): Promise<string | null> => new Promise((ok) => execFile(WIN ? 'where' : 'which', [n], (e, o) => ok(e ? null : String(o).split(/\r?\n/)[0].trim() || null)));

/* ── ffmpeg: pakai yang ikut Remotion (tidak perlu dipasang sendiri) ── */
let ffCache: { ffmpeg: string; ffprobe: string; env: NodeJS.ProcessEnv } | null = null;
async function ff() {
    if (ffCache) return ffCache;
    const calon = [`compositor-${process.platform}-${process.arch}`, `compositor-${process.platform}-${process.arch}-gnu`, `compositor-${process.platform}-${process.arch}-msvc`, `compositor-${process.platform}-${process.arch}-musl`];
    for (const c of calon) {
        try {
            const dir = path.dirname(require.resolve(`@remotion/${c}/package.json`));
            const f = path.join(dir, WIN ? 'ffmpeg.exe' : 'ffmpeg');
            if (fs.existsSync(f)) return (ffCache = { ffmpeg: f, ffprobe: path.join(dir, WIN ? 'ffprobe.exe' : 'ffprobe'), env: { LD_LIBRARY_PATH: dir, DYLD_LIBRARY_PATH: dir } });
        } catch { /* coba berikutnya */ }
    }
    const s = await diPath('ffmpeg'), p = await diPath('ffprobe');
    if (s && p) return (ffCache = { ffmpeg: s, ffprobe: p, env: {} });
    throw new Error('ffmpeg tidak ditemukan (paket Remotion belum terpasang lengkap).');
}
const ffmpeg = async (args: string[], timeout = 30 * 60_000) => { const f = await ff(); return jalan(f.ffmpeg, ['-hide_banner', '-loglevel', 'error', '-y', ...args], { env: f.env, timeout }); };
async function durasi(file: string): Promise<number> {
    const f = await ff();
    const { out } = await jalan(f.ffprobe, ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', file], { env: f.env, timeout: 60_000 });
    const d = parseFloat(out.trim()); if (!Number.isFinite(d)) throw new Error('Durasi tidak terbaca'); return d;
}

/* ── WAV mentah (24 kHz mono 16-bit) ── */
const SR = 24000;
function bacaPcm(file: string): Int16Array {
    const b = fs.readFileSync(file); let i = 12;
    while (i < b.length - 8) { const id = b.toString('ascii', i, i + 4), n = b.readUInt32LE(i + 4); if (id === 'data') return new Int16Array(b.buffer.slice(b.byteOffset + i + 8, b.byteOffset + i + 8 + Math.min(n, b.length - i - 8))); i += 8 + n + (n % 2); }
    throw new Error('WAV tanpa data');
}
function tulisWav(file: string, pcm: Int16Array, sr = SR) {
    const h = Buffer.alloc(44), n = pcm.length * 2;
    h.write('RIFF', 0); h.writeUInt32LE(36 + n, 4); h.write('WAVE', 8); h.write('fmt ', 12); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22);
    h.writeUInt32LE(sr, 24); h.writeUInt32LE(sr * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(n, 40);
    fs.writeFileSync(file, Buffer.concat([h, Buffer.from(pcm.buffer, pcm.byteOffset, n)]));
}
const keWav24 = (dari: string, ke: string) => ffmpeg(['-i', dari, '-ac', '1', '-ar', String(SR), '-c:a', 'pcm_s16le', ke]);

/* ── Efek suara cadangan (disintesis, tanpa berkas) ── */
function sfxSintesis(nama: string, ke: string) {
    const d = nama === 'dentum' ? 1.2 : nama === 'ketik' ? 0.6 : nama === 'transisi' ? 0.9 : 0.5, n = Math.round(SR * d), x = new Int16Array(n);
    let acak = 12345; const rnd = () => ((acak = (acak * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff) * 2 - 1;
    let lp = 0;
    for (let i = 0; i < n; i++) {
        const t = i / SR, p = i / n;
        let v = 0;
        if (nama === 'pop' || nama === 'klik') v = Math.sin(2 * Math.PI * (nama === 'klik' ? 2400 : 600 - 400 * p) * t) * Math.exp(-t * (nama === 'klik' ? 120 : 30));
        else if (nama === 'ding' || nama === 'notifikasi' || nama === 'kaching') v = (Math.sin(2 * Math.PI * 1318 * t) + 0.5 * Math.sin(2 * Math.PI * 1976 * t) + (nama === 'kaching' ? 0.4 * Math.sin(2 * Math.PI * 2637 * t) : 0)) * Math.exp(-t * 6) * 0.6;
        else if (nama === 'dentum') v = Math.sin(2 * Math.PI * (60 - 25 * p) * t) * Math.exp(-t * 3.5) + rnd() * 0.15 * Math.exp(-t * 20);
        else if (nama === 'ketik') v = (Math.floor(t * 14) % 2 === 0 ? rnd() * Math.exp(-((t * 14) % 1) * 30) : 0) * 0.6;
        else { const a = 0.02 + 0.5 * Math.sin(Math.PI * p); lp = lp + a * (rnd() - lp); v = lp * Math.sin(Math.PI * p) * 1.4; } // whoosh/swoosh/transisi
        x[i] = Math.max(-32767, Math.min(32767, Math.round(v * 0.7 * 32767)));
    }
    tulisWav(ke, x);
}
const SFX_INGGRIS: Record<string, string> = { whoosh: 'fast whoosh transition', swoosh: 'soft swoosh', pop: 'soft pop', ding: 'bright ding', klik: 'mouse click', dentum: 'deep cinematic boom impact', kaching: 'cash register cha-ching', notifikasi: 'phone notification chime', ketik: 'short keyboard typing', transisi: 'short riser transition' };

/* ── Alat lokal (dicek berkala, dilaporkan ke halaman Konten) ── */
const ALAT_DIR = path.join(DASAR, 'alat');
fs.mkdirSync(ALAT_DIR, { recursive: true });
const WHISPER_DIR = path.join(ALAT_DIR, 'whisper.cpp'), WHISPER_VERSI = '1.5.5';
const PIPER_DIR = path.join(ALAT_DIR, 'piper');
const gagalPasang: Record<string, number> = {};
async function voiceStudio(): Promise<boolean> {
    try { const r = await fetch('http://127.0.0.1:3900/v1/models', { headers: { Authorization: `Bearer ${process.env.OMNIVOICE_API_KEY || 'lokal'}` }, signal: AbortSignal.timeout(2500) }); return r.ok; } catch { return false; }
}
const piperBin = () => { for (const p of [path.join(PIPER_DIR, 'piper', WIN ? 'piper.exe' : 'piper'), path.join(PIPER_DIR, WIN ? 'piper.exe' : 'piper')]) if (fs.existsSync(p)) return p; return null; };
const PIPER_SUARA = path.join(PIPER_DIR, 'id_ID-news_tts-medium.onnx');
async function autoEditor(): Promise<string | null> { const p = path.join(ALAT_DIR, WIN ? 'auto-editor.exe' : 'auto-editor'); if (fs.existsSync(p)) return p; return diPath('auto-editor'); }
async function earshot(): Promise<string | null> { return diPath('earshot'); }
const whisperSiap = () => fs.existsSync(WHISPER_DIR) && fs.readdirSync(path.join(WHISPER_DIR)).some((f) => /^ggml-.*\.bin$/.test(f)) || fs.existsSync(path.join(WHISPER_DIR, 'models')) && fs.readdirSync(path.join(WHISPER_DIR, 'models')).some((f) => /^ggml-.*\.bin$/.test(f));
async function cekAlat() {
    return { ig: statusIg(DASAR), voicestudio: await voiceStudio(), piper: !!piperBin() && fs.existsSync(PIPER_SUARA), whisper: whisperSiap(), autoEditor: !!(await autoEditor()), earshot: !!(await earshot()), cpu: os.cpus().length, ram: `${Math.round(os.totalmem() / 1e9)} GB`, os: `${process.platform}-${process.arch}` };
}

async function pasangPiper(lapor: (t: string) => void) {
    if (piperBin() && fs.existsSync(PIPER_SUARA)) return true;
    if (Date.now() - (gagalPasang.piper || 0) < 6 * 3600_000) return false;
    try {
        fs.mkdirSync(PIPER_DIR, { recursive: true });
        if (!piperBin()) {
            const aset = WIN ? 'piper_windows_amd64.zip' : MAC ? (process.arch === 'arm64' ? 'piper_macos_aarch64.tar.gz' : 'piper_macos_x64.tar.gz') : process.arch === 'arm64' ? 'piper_linux_aarch64.tar.gz' : 'piper_linux_x86_64.tar.gz';
            lapor('Memasang Piper (suara cadangan)…');
            const f = await unduh(`https://github.com/rhasspy/piper/releases/download/2023.11.14-2/${aset}`, path.join(PIPER_DIR, aset));
            await jalan('tar', ['-xf', f, '-C', PIPER_DIR], { timeout: 5 * 60_000 });
            if (!WIN) try { fs.chmodSync(piperBin()!, 0o755); } catch { /* */ }
        }
        if (!fs.existsSync(PIPER_SUARA)) {
            lapor('Mengunduh suara Bahasa Indonesia untuk Piper…');
            const u = 'https://huggingface.co/rhasspy/piper-voices/resolve/v1.0.0/id/id_ID/news_tts/medium/id_ID-news_tts-medium.onnx';
            await unduh(`${u}.json`, `${PIPER_SUARA}.json`); await unduh(u, PIPER_SUARA);
        }
        return !!piperBin();
    } catch (e: any) { gagalPasang.piper = Date.now(); log('Piper gagal dipasang:', e?.message || e); return false; }
}
async function pasangWhisper(model: string, lapor: (t: string) => void): Promise<boolean> {
    if (Date.now() - (gagalPasang.whisper || 0) < 6 * 3600_000) return false;
    try {
        const w = require('@remotion/install-whisper-cpp');
        if (!fs.existsSync(WHISPER_DIR)) lapor('Memasang whisper.cpp (subtitle)…');
        await w.installWhisperCpp({ to: WHISPER_DIR, version: WHISPER_VERSI, printOutput: false });
        lapor(`Menyiapkan model subtitle (${model})…`);
        await w.downloadWhisperModel({ model, folder: WHISPER_DIR, printOutput: false });
        return true;
    } catch (e: any) { gagalPasang.whisper = Date.now(); log('whisper.cpp gagal dipasang:', e?.message || e); return false; }
}
async function pasangAutoEditor(lapor: (t: string) => void): Promise<string | null> {
    const ada0 = await autoEditor(); if (ada0) return ada0;
    if (Date.now() - (gagalPasang.ae || 0) < 6 * 3600_000) return null;
    try {
        lapor('Memasang auto-editor (potong jeda)…');
        const r = await fetch('https://api.github.com/repos/WyattBlue/auto-editor/releases/latest', { headers: { 'User-Agent': 'AgenStudio', Accept: 'application/vnd.github+json' }, signal: AbortSignal.timeout(20_000) });
        const j: any = await r.json();
        const pola = WIN ? /windows.*\.exe$|win.*\.exe$/i : MAC ? (process.arch === 'arm64' ? /(macos|darwin).*(arm|aarch)/i : /(macos|darwin).*(x86|x64|intel)/i) : /linux.*(x86_64|amd64|x64)/i;
        const a = (j.assets || []).find((x: any) => pola.test(x.name) && !/\.(sha256|sig|txt)$/i.test(x.name));
        if (!a) throw new Error('aset rilis untuk sistem ini tidak ditemukan');
        const ke = path.join(ALAT_DIR, WIN ? 'auto-editor.exe' : 'auto-editor');
        await unduh(a.browser_download_url, ke); if (!WIN) fs.chmodSync(ke, 0o755);
        await jalan(ke, ['--version'], { timeout: 60_000 });
        return ke;
    } catch (e: any) { gagalPasang.ae = Date.now(); log('auto-editor tidak bisa dipasang, pakai cadangan ffmpeg:', e?.message || e); return null; }
}

/* ── Server berkas lokal untuk renderer (CORS + Range) ── */
function serverBerkas(dir: string): Promise<{ port: number; tutup: () => void }> {
    const srv = http.createServer((req, res) => {
        try {
            const nama = decodeURIComponent(String(req.url || '').split('?')[0].replace(/^\/f\//, ''));
            const f = path.join(dir, path.basename(nama));
            res.setHeader('Access-Control-Allow-Origin', '*');
            if (!fs.existsSync(f)) { res.writeHead(404); res.end(); return; }
            const size = fs.statSync(f).size, ext = path.extname(f).toLowerCase();
            const tipe: Record<string, string> = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.gif': 'image/gif', '.mp4': 'video/mp4', '.mov': 'video/quicktime', '.webm': 'video/webm', '.wav': 'audio/wav', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.ttf': 'font/ttf' };
            res.setHeader('Content-Type', tipe[ext] || 'application/octet-stream'); res.setHeader('Accept-Ranges', 'bytes');
            const m = /bytes=(\d*)-(\d*)/.exec(String(req.headers.range || ''));
            if (m) { const a = m[1] ? +m[1] : 0, b = m[2] ? +m[2] : size - 1; res.writeHead(206, { 'Content-Range': `bytes ${a}-${b}/${size}`, 'Content-Length': b - a + 1 }); fs.createReadStream(f, { start: a, end: b }).pipe(res); }
            else { res.writeHead(200, { 'Content-Length': size }); fs.createReadStream(f).pipe(res); }
        } catch { res.writeHead(500); res.end(); }
    });
    return new Promise((ok) => srv.listen(0, '127.0.0.1', () => ok({ port: (srv.address() as any).port, tutup: () => srv.close() })));
}

/* ── Potong jeda (rekaman wajah) ── */
async function potongJeda(masuk: string, keluar: string, lapor: (t: string) => void) {
    const ae = await pasangAutoEditor(lapor);
    if (ae) {
        try { await jalan(ae, [masuk, '--margin', '0.15sec', '--edit', 'audio:threshold=0.04', '-o', keluar, '--no-open'], { timeout: 60 * 60_000 }); if (fs.existsSync(keluar)) return 'auto-editor'; }
        catch (e: any) { log('auto-editor gagal, pakai cadangan:', e?.message || e); }
    }
    // Cadangan: ffmpeg silencedetect → simpan bagian bersuara (+0,15 dtk), sambung ulang.
    const f = await ff();
    const { err } = await new Promise<{ err: string }>((ok, gagal) => { const p = spawn(f.ffmpeg, ['-hide_banner', '-i', masuk, '-af', 'silencedetect=noise=-35dB:d=0.45', '-f', 'null', '-'], { env: { ...process.env, ...f.env }, windowsHide: true }); let e = ''; p.stderr.on('data', (x) => (e += x)); p.on('close', () => ok({ err: e })); p.on('error', gagal); });
    const total = await durasi(masuk), sunyi: Array<[number, number]> = [];
    let a: number | null = null;
    for (const l of err.split('\n')) { const s = /silence_start: ([\d.]+)/.exec(l), e = /silence_end: ([\d.]+)/.exec(l); if (s) a = +s[1]; if (e && a != null) { sunyi.push([a, +e[1]]); a = null; } }
    if (a != null) sunyi.push([a, total]);
    const simpan: Array<[number, number]> = []; let t = 0;
    for (const [s, e] of sunyi) { if (s - t > 0.05) simpan.push([Math.max(0, t - 0.15), Math.min(total, s + 0.15)]); t = e; }
    if (total - t > 0.05) simpan.push([Math.max(0, t - 0.15), total]);
    if (!simpan.length || (simpan.length === 1 && simpan[0][1] - simpan[0][0] > total - 0.3)) { fs.copyFileSync(masuk, keluar); return 'tanpa jeda'; }
    const fc = simpan.map(([s, e], i) => `[0:v]trim=${s.toFixed(3)}:${e.toFixed(3)},setpts=PTS-STARTPTS[v${i}];[0:a]atrim=${s.toFixed(3)}:${e.toFixed(3)},asetpts=PTS-STARTPTS[a${i}]`).join(';') + ';' + simpan.map((_, i) => `[v${i}][a${i}]`).join('') + `concat=n=${simpan.length}:v=1:a=1[v][a]`;
    const skrip = path.join(path.dirname(keluar), 'potong.txt'); fs.writeFileSync(skrip, fc);
    await ffmpeg(['-i', masuk, '-filter_complex_script', skrip, '-map', '[v]', '-map', '[a]', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-c:a', 'aac', '-b:a', '192k', keluar], 60 * 60_000);
    return `ffmpeg (${simpan.length} bagian)`;
}

/* ── Subtitle per kata ── */
async function transkrip(wav: string, model: string, lapor: (t: string) => void, bahasa = 'id'): Promise<Array<{ teks: string; dari: number; sampai: number }> | null> {
    if (!(await pasangWhisper(model, lapor))) return null;
    try {
        const w = require('@remotion/install-whisper-cpp');
        const w16 = wav.replace(/\.\w+$/, '') + '-16k.wav';
        await ffmpeg(['-i', wav, '-ac', '1', '-ar', '16000', '-c:a', 'pcm_s16le', w16]);
        const hasil = await w.transcribe({ inputPath: w16, whisperPath: WHISPER_DIR, whisperCppVersion: WHISPER_VERSI, model, modelFolder: WHISPER_DIR, tokenLevelTimestamps: true, language: bahasa as any, splitOnWord: true, printOutput: false });
        const { captions } = w.toCaptions({ whisperCppOutput: hasil });
        return (captions || []).map((c: any) => ({ teks: String(c.text || '').trim(), dari: c.startMs / 1000, sampai: c.endMs / 1000 })).filter((x: any) => x.teks);
    } catch (e: any) { log('whisper gagal:', e?.message || e); return null; }
}
/** Kata naskah (yang benar ejaannya) diberi waktu dari whisper di dalam jendela tiap adegan. */
function selaraskan(adegan: Array<{ narasi: string }>, waktu: Array<{ mulai: number; durasi: number }>, w: Array<{ teks: string; dari: number; sampai: number }> | null) {
    const out: Array<{ teks: string; dari: number; sampai: number }> = [];
    adegan.forEach((a, i) => {
        const kata = a.narasi.split(/\s+/).filter(Boolean), win = waktu[i]; if (!kata.length || !win) return;
        const dalam = (w || []).filter((x) => x.dari >= win.mulai - 0.1 && x.dari < win.mulai + win.durasi);
        if (dalam.length >= Math.max(2, kata.length * 0.5)) {
            kata.forEach((k, j) => {
                const idx = kata.length === 1 ? 0 : Math.round((j * (dalam.length - 1)) / (kata.length - 1));
                const dari = dalam[idx].dari, berikut = j + 1 < kata.length ? dalam[Math.round(((j + 1) * (dalam.length - 1)) / (kata.length - 1))].dari : Math.min(win.mulai + win.durasi, dalam[dalam.length - 1].sampai);
                out.push({ teks: k, dari, sampai: Math.max(dari + 0.08, berikut) });
            });
        } else {
            const bobot = kata.map((k) => 0.6 + Math.min(12, k.length) * 0.12), jumlah = bobot.reduce((x, y) => x + y, 0), pakai = Math.max(0.5, win.durasi - 0.3);
            let t = win.mulai + 0.1; kata.forEach((k, j) => { const dd = (bobot[j] / jumlah) * pakai; out.push({ teks: k, dari: t, sampai: t + dd }); t += dd; });
        }
    });
    return out;
}

/* ── Suara (voice over) per adegan ── */
async function suaraAdegan(teks: string, ke: string, opsi: { mesin: string; suara?: string; kecepatan: number }, vs: boolean, kerja: string, lapor: (t: string) => void): Promise<string> {
    const mesin = opsi.mesin === 'otomatis' ? (vs ? 'voicestudio' : 'piper') : opsi.mesin;
    if (mesin === 'voicestudio') {
        const r = await fetch('http://127.0.0.1:3900/v1/audio/speech', {
            method: 'POST', headers: { Authorization: `Bearer ${process.env.OMNIVOICE_API_KEY || 'lokal'}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ model: process.env.VOICESTUDIO_MODEL || 'tts-1', voice: opsi.suara || 'default', input: teks, response_format: 'wav', speed: opsi.kecepatan || 1 }), signal: AbortSignal.timeout(10 * 60_000)
        });
        if (!r.ok) throw new Error(`VoiceStudio menolak (HTTP ${r.status}): ${(await r.text()).slice(0, 200)}`);
        const mentah = path.join(kerja, `vs-${crypto.randomBytes(4).toString('hex')}.wav`); fs.writeFileSync(mentah, Buffer.from(await r.arrayBuffer()));
        await keWav24(mentah, ke); return 'VoiceStudio';
    }
    if (mesin === 'piper') {
        if (!(await pasangPiper(lapor))) throw new Error('Tidak ada mesin suara: VoiceStudio tidak menyala dan Piper tidak bisa dipasang.');
        const mentah = path.join(kerja, `pp-${crypto.randomBytes(4).toString('hex')}.wav`);
        await jalan(piperBin()!, ['--model', PIPER_SUARA, '--output_file', mentah, '--length_scale', String((1 / (opsi.kecepatan || 1)).toFixed(2))], { input: teks, timeout: 5 * 60_000, cwd: path.dirname(piperBin()!) });
        await keWav24(mentah, ke); return 'Piper';
    }
    throw new Error('tanpa suara');
}

/* ── Satu tugas render ── */
async function kerjakan(c: Config, rid: string) {
    const kerja = path.join(DASAR, 'kerja', rid); fs.rmSync(kerja, { recursive: true, force: true }); fs.mkdirSync(kerja, { recursive: true });
    let persen = 0, langkahKini = '', batal = false, terakhirKirim = 0;
    const kabar = async (p: number, langkah: string, catatan?: string, paksa = false) => {
        persen = Math.max(persen, Math.round(p)); langkahKini = langkah;
        if (!paksa && !catatan && Date.now() - terakhirKirim < 2000) return;
        terakhirKirim = Date.now();
        try { const j = await api(c, 'POST', `/api/kantor/studio-agen/tugas/${rid}/progres`, { persen, langkah, log: catatan }); if (j.batal) batal = true; } catch { /* lanjut */ }
        if (batal) throw new Error('DIBATALKAN');
    };
    const lapor = (t: string) => { log(t); kabar(persen, t, t).catch(() => {}); };
    let srv: { port: number; tutup: () => void } | null = null;
    try {
        await kabar(1, 'Mengambil bahan', undefined, true);
        const b = await api(c, 'GET', `/api/kantor/studio-agen/tugas/${rid}`);
        const P = b.props, O = b.opsi;
        srv = await serverBerkas(kerja);
        const lokal = (n: string) => `http://127.0.0.1:${srv!.port}/f/${encodeURIComponent(n)}`;
        // 1) Unduh semua media ke folder kerja (gambar, rekaman, musik, font)
        const daftar: Array<{ url: string; set: (u: string) => void; nama: string }> = [];
        const bahan = O.mode === 'bahan';
        if (!bahan) P.adegan.forEach((a: any, i: number) => a.gambar.forEach((g: any, j: number) => daftar.push({ url: g.media.url, nama: `g${i}_${j}${path.extname(new URL(g.media.url).pathname.split('/').pop() || '') || '.jpg'}`, set: (u) => (g.media.url = u) })));
        if (!bahan && P.musik?.url) daftar.push({ url: P.musik.url, nama: `musik${path.extname(new URL(P.musik.url).pathname) || '.mp3'}`, set: (u) => (P.musik.url = u) });
        if (P.rekaman?.url && !(bahan && P.rekamanBisu)) daftar.push({ url: P.rekaman.url, nama: `rekaman${path.extname(new URL(P.rekaman.url).pathname) || '.mp4'}`, set: (u) => (P.rekaman.url = u) });
        if (!bahan && P.tema?.fontUrl) daftar.push({ url: P.tema.fontUrl, nama: 'font.ttf', set: (u) => (P.tema.fontUrl = u) });
        for (let i = 0; i < daftar.length; i++) {
            const x = daftar[i]; await kabar(2 + (i / Math.max(1, daftar.length)) * 6, `Mengunduh bahan ${i + 1}/${daftar.length}`);
            try { await unduh(x.url, path.join(kerja, x.nama)); x.set(lokal(x.nama)); }
            catch (e: any) { if (x.nama.startsWith('rekaman')) throw e; lapor(`Bahan dilewati (${x.nama}): ${e?.message || e}`); x.set(''); }
        }
        if (!bahan) P.adegan.forEach((a: any) => (a.gambar = a.gambar.filter((g: any) => g.media.url)));
        if (!bahan && P.musik && !P.musik.url) P.musik = null;
        if (P.tema && !P.tema.fontUrl) delete P.tema.fontUrl;
        const model = process.env.WHISPER_MODEL || (P.gaya === 'wajah' ? 'small' : 'base');

        // 2) Suara & waktu
        let potongan = false;
        let waktu: Array<{ mulai: number; durasi: number }> = [], kata: Array<{ teks: string; dari: number; sampai: number }> | null = null;
        if (P.gaya === 'wajah' && !P.rekamanBisu) {
            const masuk = path.join(kerja, decodeURIComponent(P.rekaman.url.split('/f/')[1]));
            let rek = masuk;
            if (O.potongJeda) { await kabar(10, 'Memotong jeda & napas'); const k2 = path.join(kerja, 'rekaman-potong.mp4'); const cara = await potongJeda(masuk, k2, lapor); rek = k2; potongan = true; lapor(`Jeda dipotong (${cara}).`); P.rekaman.url = lokal('rekaman-potong.mp4'); }
            const total = await durasi(rek);
            await kabar(22, 'Membuat subtitle (whisper.cpp)');
            const wav = path.join(kerja, 'rekaman.wav'); await keWav24(rek, wav);
            const w = await transkrip(wav, model, lapor);
            // Batas adegan: dibagi menurut jumlah kata naskah (pakai urutan kata whisper bila ada).
            const jml = P.adegan.map((a: any) => Math.max(1, a.narasi.split(/\s+/).filter(Boolean).length)), sum = jml.reduce((x: number, y: number) => x + y, 0);
            let kum = 0;
            waktu = jml.map((n: number) => { const a0 = kum / sum; kum += n; const a1 = kum / sum; const t0 = w && w.length ? w[Math.min(w.length - 1, Math.floor(a0 * w.length))].dari * (a0 === 0 ? 0 : 1) : a0 * total; const t1 = w && w.length && a1 < 1 ? w[Math.min(w.length - 1, Math.floor(a1 * w.length))].dari : a1 * total; return { mulai: t0, durasi: Math.max(0.3, t1 - t0) }; });
            kata = w; // caption = ucapan asli
        } else if (O.suara?.mesin === 'tanpa' || P.bisu) {
            // Tanpa suara: lama adegan = waktu baca teks (sama rumusnya dengan studio-video/src/waktu.ts).
            let t = 0; const n = (x: string) => String(x || '').split(/\s+/).filter(Boolean).length;
            waktu = P.adegan.map((a: any) => { const d = Math.min(30, Math.max(2.5, (n(a.teksLayar) + n(a.narasi)) / 3.2 + 1.2)); const w = { mulai: t, durasi: d }; t += d; return w; });
        } else {
            const vs = await voiceStudio();
            const potong: Int16Array[] = []; let t = 0.15, mesin = '';
            const jeda = new Int16Array(Math.round(SR * 0.25));
            for (let i = 0; i < P.adegan.length; i++) {
                await kabar(10 + (i / P.adegan.length) * 15, `Membuat suara ${i + 1}/${P.adegan.length}`);
                const f = path.join(kerja, `suara-${i}.wav`);
                mesin = await suaraAdegan(P.adegan[i].narasi, f, O.suara, vs, kerja, lapor);
                const pcm = bacaPcm(f), d = pcm.length / SR;
                waktu.push({ mulai: t, durasi: d + 0.25 }); potong.push(pcm, jeda); t += d + 0.25;
            }
            const kepala = new Int16Array(Math.round(SR * 0.15)), semua = new Int16Array(kepala.length + potong.reduce((x, y) => x + y.length, 0));
            let o = kepala.length; for (const x of potong) { semua.set(x, o); o += x.length; }
            tulisWav(path.join(kerja, 'suara.wav'), semua);
            P.suara = { url: lokal('suara.wav') };
            lapor(`Suara dibuat dengan ${mesin}.`);
            await kabar(27, 'Membuat subtitle (whisper.cpp)');
            const w = await transkrip(path.join(kerja, 'suara.wav'), model, lapor);
            kata = selaraskan(P.adegan, waktu, w);
            if (!w) lapor('Subtitle memakai perkiraan waktu (whisper.cpp belum tersedia).');
        }
        if (waktu.length === P.adegan.length) { P.waktu = waktu; P.kata = kata; try { await api(c, 'POST', `/api/kantor/studio-agen/tugas/${rid}/meta`, { waktu, kata: kata || [] }); } catch { /* tidak penting */ } }

        // 3) Efek suara
        const sfx: Array<{ url: string; detik: number; volume: number }> = [];
        if (O.sfx?.length && P.waktu) {
            await kabar(32, 'Membuat efek suara');
            const es = await earshot();
            for (const s of O.sfx) {
                const f = `sfx-${s.adegan}.wav`, ke = path.join(kerja, f);
                try { if (es) await jalan(es, ['make', SFX_INGGRIS[s.nama] || s.nama, '-o', ke, '--dur', s.nama === 'dentum' ? '1.5' : '0.8', '--no-loop'], { timeout: 120_000 }); else throw new Error('earshot tidak ada'); }
                catch { sfxSintesis(s.nama, ke); }
                sfx.push({ url: lokal(f), detik: Math.max(0, P.waktu[s.adegan].mulai - 0.05), volume: 0.55 });
            }
        }
        P.sfx = sfx;

        // Mode "bahan": perangkat Bapak (browser) yang merakit videonya — di sini cukup kirim suara, subtitle & efek.
        if (bahan) {
            await kabar(36, 'Mengirim suara & subtitle', undefined, true);
            const kirim = async (f: string) => { await unggah(c, `/api/kantor/studio-agen/tugas/${rid}/bahan?nama=${encodeURIComponent(f)}`, path.join(kerja, f)); return f; };
            const hasil: any = { waktu: P.waktu || null, kata: P.kata || null, suara: null, rekaman: null, sfx: [] };
            if (P.suara?.url) hasil.suara = await kirim('suara.wav');
            if (potongan) hasil.rekaman = await kirim('rekaman-potong.mp4');
            for (const x of sfx) hasil.sfx.push({ nama: await kirim(decodeURIComponent(x.url.split('/f/')[1])), detik: x.detik, volume: x.volume });
            await api(c, 'POST', `/api/kantor/studio-agen/tugas/${rid}/bahan-selesai`, hasil);
            log('Bahan siap:', b.proyek?.judul);
            return;
        }

        // 4) Render (Remotion)
        await kabar(35, 'Menyiapkan perender', undefined, true);
        const R = require('@remotion/renderer');
        const serveUrl = path.join(__dirname, 'bundle');
        if (!fs.existsSync(path.join(serveUrl, 'index.html'))) throw new Error('Bundel komposisi tidak ada di paket Agen Studio.');
        const browserExecutable = process.env.CHROME_PATH || null;
        if (!browserExecutable) await R.ensureBrowser({ onBrowserDownload: () => { lapor('Mengunduh browser untuk render (sekali saja)…'); return { onProgress: () => {}, version: null }; } });
        const comp = await R.selectComposition({ serveUrl, id: 'Konten', inputProps: P, browserExecutable });
        const mentah = path.join(kerja, 'render.mp4');
        const { cancelSignal, cancel } = R.makeCancelSignal();
        const pantau = setInterval(() => { kabar(persen, langkahKini).catch(() => { if (batal) cancel(); }); }, 4000);
        try {
            await R.renderMedia({
                composition: comp, serveUrl, codec: 'h264', audioCodec: 'aac', outputLocation: mentah, inputProps: P, browserExecutable, cancelSignal,
                concurrency: Math.max(1, Math.min(8, Math.floor(os.cpus().length / (ada('vps') ? 2 : 1.5)))), crf: 20, x264Preset: 'veryfast',
                onProgress: ({ progress }: any) => { persen = Math.max(persen, Math.round(35 + progress * 55)); langkahKini = `Merender ${Math.round(progress * 100)}% (${comp.durationInFrames} frame)`; }
            });
        } finally { clearInterval(pantau); }
        if (batal) throw new Error('DIBATALKAN');

        // 5) Kerasnya suara standar media sosial (−14 LUFS)
        await kabar(92, 'Menyamakan kerasnya suara', undefined, true);
        const akhir = path.join(kerja, 'akhir.mp4');
        try { await ffmpeg(['-i', mentah, '-c:v', 'copy', '-af', 'loudnorm=I=-14:TP=-1.5:LRA=11', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', akhir]); } catch (e: any) { lapor(`Normalisasi suara dilewati: ${e?.message || e}`); fs.copyFileSync(mentah, akhir); }

        // 6) Kirim ke server
        await kabar(96, 'Mengunggah video ke kantor', undefined, true);
        await unggah(c, `/api/kantor/studio-agen/tugas/${rid}/hasil?nama=${encodeURIComponent(O.namaBerkas || 'video')}`, akhir);
        log('Selesai:', b.proyek?.judul);
    } catch (e: any) {
        const m = String(e?.message || e);
        if (m !== 'DIBATALKAN') { log('Gagal:', m); try { await api(c, 'POST', `/api/kantor/studio-agen/tugas/${rid}/gagal`, { galat: m.slice(0, 380) }); } catch { /* */ } }
        else log('Dibatalkan.');
    } finally {
        srv?.tutup();
        if (!process.env.AGEN_SIMPAN) fs.rmSync(kerja, { recursive: true, force: true });
    }
}

/* ── Perintah ── */
/** Tugas selain render: login akun IG riset & radar niche (hanya membaca Instagram). */
async function kerjakanLain(c: Config, t: { id: string; jenis: string }) {
    const dasar = `/api/kantor/studio-agen/kerja/${t.id}`;
    let batal = false;
    const alat: AlatRiset = {
        DASAR, log,
        kabar: async (persen, langkah) => { try { const j = await api(c, 'POST', `${dasar}/progres`, { persen, langkah }); if (j.batal) batal = true; } catch { /* lanjut */ } return batal; },
        unggahBerkas: async (nama, file) => { await unggah(c, `${dasar}/berkas?nama=${encodeURIComponent(nama)}`, file); },
        ffmpeg, transkrip
    };
    try {
        const b = await api(c, 'GET', dasar);
        let hasil: any;
        if (t.jenis === 'ig-masuk') hasil = await igMasuk(alat);
        else if (t.jenis === 'radar') hasil = await radar(alat, b.data || {});
        else if (t.jenis === 'idx-kumpul') hasil = await kumpulIdx(alat, b.data || {});
        else if (t.jenis === 'harga-us') hasil = await kumpulHargaUs(alat, b.data || {});
        else throw new Error('Jenis tugas belum dikenal — Agen Studio akan diperbarui otomatis.');
        await api(c, 'POST', `${dasar}/selesai`, { hasil });
        log('Tugas selesai:', t.jenis);
    } catch (e: any) {
        const m = String(e?.message || e); log('Tugas gagal:', t.jenis, m);
        try { await api(c, 'POST', `${dasar}/gagal`, { galat: m.slice(0, 280) }); } catch { /* */ }
    }
}
async function sambung(server: string, kode: string) {
    if (!server || !kode) throw new Error('Pakai: node agen.js sambung <alamat-server> <kode>');
    server = server.replace(/\/+$/, ''); if (!/^https?:\/\//.test(server)) server = `https://${server}`;
    const nama = process.env.AGEN_NAMA || os.hostname().replace(/\.local$/, '').slice(0, 40);
    const r = await fetch(`${server}/api/kantor/studio-agen/sambung`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kode, nama, os: `${process.platform === 'win32' ? 'Windows' : process.platform === 'darwin' ? 'Mac' : 'Linux'} ${os.arch()}`, versi: VERSI }) });
    const j: any = await r.json();
    if (!j.ok) throw new Error(j.error || 'Gagal menyambung');
    fs.writeFileSync(CONFIG, JSON.stringify({ server, token: j.token, id: j.id, nama: j.nama }, null, 1), { mode: 0o600 });
    console.log(`Tersambung sebagai "${j.nama}". Agen Studio siap menerima tugas render.`);
}
/** Penanda lokal: tampilan kantor di komputer yang sama bisa tahu Agen Studio menyala di sini (tanpa data apa pun). */
const PORT_HALO = 47321;
function halo(c: Config) {
    try {
        const srv = http.createServer((req, res) => {
            res.setHeader('Access-Control-Allow-Origin', '*'); res.setHeader('Access-Control-Allow-Private-Network', 'true'); res.setHeader('Access-Control-Allow-Headers', '*');
            if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return; }
            if (req.url === '/halo') { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify({ agen: 'studio', id: c.id || '', versi: VERSI })); return; }
            res.writeHead(404); res.end();
        });
        srv.on('error', () => { /* port terpakai: abaikan */ });
        srv.listen(PORT_HALO, '127.0.0.1');
    } catch { /* tidak penting */ }
}
async function loop(c: Config) {
    if (!ada('vps')) halo(c);
    log(`Agen Studio ${VERSI} — server ${c.server}${ada('vps') ? ' (VPS)' : ''}`);
    if (!ada('vps')) try { fs.writeFileSync(path.join(DASAR, 'agen.pid'), String(process.pid)); } catch { /* */ }
    let alat: any = await cekAlat(), alatAt = Date.now(), sibuk = '', diam = Date.now(), gagalBeruntun = 0;
    for (;;) {
        try {
            if (Date.now() - alatAt > 10 * 60_000) { alat = await cekAlat(); alatAt = Date.now(); }
            const j = await api(c, 'POST', '/api/kantor/studio-agen/detak', { alat, versi: VERSI, sibuk, siap: true });
            gagalBeruntun = 0;
            if (j.tugas) {
                sibuk = j.tugas.id; log('Tugas baru', j.tugas.id);
                const detak = setInterval(() => { api(c, 'POST', '/api/kantor/studio-agen/detak', { alat, versi: VERSI, sibuk, siap: false }).catch(() => {}); }, 10_000);
                try { if (j.tugas.jenis) await kerjakanLain(c, j.tugas); else await kerjakan(c, j.tugas.id); } finally { clearInterval(detak); sibuk = ''; diam = Date.now(); alat = await cekAlat(); alatAt = Date.now(); }
                continue;
            }
            if (!ada('vps') && j.versi && j.versi !== VERSI && !process.env.AGEN_TANPA_UPDATE) { log(`Versi baru ${j.versi} tersedia — memperbarui…`); await perbarui(c); process.exit(75); }
            if (ada('sekali') && Date.now() - diam > 120_000) { log('Tidak ada tugas lagi — berhenti.'); return; }
        } catch (e: any) {
            gagalBeruntun++;
            if (/401|tidak dikenal/i.test(String(e?.message))) { log('Token ditolak server. Sambungkan ulang dari halaman Konten.'); if (ada('vps')) return; await tidur(60_000); continue; }
            if (gagalBeruntun % 12 === 1) log('Server belum bisa dihubungi:', e?.message || e);
        }
        await tidur(5000);
    }
}
/** Pembaruan diri: unduh paket terbaru dari server, timpa berkas (node_modules dipertahankan), lalu peluncur menjalankan ulang. */
async function perbarui(c: Config) {
    const tgz = path.join(DASAR, 'paket-baru.tgz');
    await unduh(`${c.server}/api/kantor/studio-agen/paket.tgz`, tgz);
    await jalan('tar', ['-xzf', tgz, '-C', __dirname], { timeout: 5 * 60_000 });
    try { await jalan(WIN ? 'npm.cmd' : 'npm', ['install', '--omit=dev', '--no-audit', '--no-fund'], { cwd: __dirname, timeout: 20 * 60_000 }); } catch (e: any) { log('npm install setelah pembaruan:', e?.message || e); }
}

(async () => {
    const cmd = process.argv[2] || 'jalan';
    if (cmd === 'sambung') return sambung(process.argv[3], process.argv[4]);
    if (cmd === 'cek') { console.log(JSON.stringify(await cekAlat(), null, 1)); try { console.log('ffmpeg:', (await ff()).ffmpeg); } catch (e: any) { console.log('ffmpeg:', e.message); } return; }
    if (cmd === 'jalan') {
        const c: Config | null = arg('server') && arg('token') ? { server: arg('server')!, token: arg('token')! } : bacaConfig();
        if (!c) { console.log('Belum tersambung. Jalankan: node agen.js sambung <alamat-server> <kode>'); process.exit(2); }
        return loop(c);
    }
    console.log('Perintah: sambung | jalan | cek');
})().catch((e) => { console.error(String(e?.message || e)); process.exit(1); });
