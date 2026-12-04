/**
 * Riset Instagram di komputer Pak Rico (hanya MEMBACA).
 * - Profil browser khusus riset (~/.agen-studio/ig-profil): akun IG kedua login di sini, sesinya tidak pernah dikirim ke server/AI.
 * - Radar niche: kata kunci → kreator → reels (views, follower) → video viral (outlier).
 * - Bedah: video viral diunduh sementara, 6 frame + transkrip suara, lalu videonya dihapus.
 * Metode: niche-radar (anuragn091, MIT) & viral-outliers / metode Ava Yuergens (w-avw, MIT).
 */
import fs from 'fs';
import os from 'os';
import path from 'path';
import { spawn, type ChildProcess } from 'child_process';
import { BOOT_IG } from './ig-boot';

export interface AlatRiset {
    DASAR: string;
    log: (...x: any[]) => void;
    kabar: (persen: number, langkah: string) => Promise<boolean>; // true = dibatalkan
    unggahBerkas: (nama: string, file: string) => Promise<void>;
    ffmpeg: (args: string[], timeout?: number) => Promise<any>;
    transkrip: (wav: string, model: string, lapor: (t: string) => void, bahasa?: string) => Promise<Array<{ teks: string; dari: number; sampai: number }> | null>;
}

const WIN = process.platform === 'win32', MAC = process.platform === 'darwin';
const UA = WIN ? 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
    : MAC ? 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
        : 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const tidur = (ms: number) => new Promise((r) => setTimeout(r, ms));

function cariChrome(): string | null {
    if (process.env.RISET_CHROME && fs.existsSync(process.env.RISET_CHROME)) return process.env.RISET_CHROME;
    const pf = [process.env['PROGRAMFILES'], process.env['PROGRAMFILES(X86)'], process.env.LOCALAPPDATA].filter(Boolean) as string[];
    const calon = WIN ? pf.flatMap((d) => [path.join(d, 'Google/Chrome/Application/chrome.exe'), path.join(d, 'Microsoft/Edge/Application/msedge.exe'), path.join(d, 'BraveSoftware/Brave-Browser/Application/brave.exe')])
        : MAC ? ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge', '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser', '/Applications/Chromium.app/Contents/MacOS/Chromium']
            : ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/microsoft-edge'];
    return calon.find((x) => fs.existsSync(x)) || null;
}

/* ── Klien Chrome DevTools Protocol kecil (WebSocket bawaan Node 22, atau paket ws) ── */
class Cdp {
    private ws: any; private n = 0; private janji = new Map<number, { ok: (v: any) => void; gagal: (e: Error) => void }>();
    static async sambung(url: string): Promise<Cdp> {
        const c = new Cdp(); const WS: any = (globalThis as any).WebSocket || require('ws');
        c.ws = new WS(url);
        await new Promise<void>((ok, gagal) => { c.ws.onopen = () => ok(); c.ws.onerror = (e: any) => gagal(new Error(`CDP: ${e?.message || 'tidak tersambung'}`)); });
        c.ws.onmessage = (e: any) => { let j: any; try { j = JSON.parse(String(e.data)); } catch { return; } const p = j.id && c.janji.get(j.id); if (!p) return; c.janji.delete(j.id); j.error ? p.gagal(new Error(j.error.message)) : p.ok(j.result); };
        return c;
    }
    kirim(method: string, params: any = {}, waktu = 120_000): Promise<any> {
        const id = ++this.n;
        return new Promise((ok, gagal) => {
            const t = setTimeout(() => { this.janji.delete(id); gagal(new Error(`${method} terlalu lama`)); }, waktu);
            this.janji.set(id, { ok: (v) => { clearTimeout(t); ok(v); }, gagal: (e) => { clearTimeout(t); gagal(e); } });
            this.ws.send(JSON.stringify({ id, method, params }));
        });
    }
    async nilai<T = any>(expr: string, waktu = 120_000): Promise<T> {
        const r = await this.kirim('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }, waktu);
        if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description?.slice(0, 200) || 'galat di halaman');
        return r.result?.value as T;
    }
    tutup() { try { this.ws.close(); } catch { /* */ } }
}

/** Buka Chrome dengan profil riset. Tampak (login) atau tanpa jendela (riset). */
async function bukaChrome(dasar: string, tampak: boolean, url: string): Promise<{ cdp: Cdp; proses: ChildProcess; tutup: () => void }> {
    const bin = cariChrome(); if (!bin) throw new Error('Chrome/Edge tidak ditemukan di komputer ini. Pasang Google Chrome dulu.');
    const profil = path.join(dasar, 'ig-profil'); fs.mkdirSync(profil, { recursive: true });
    try { fs.rmSync(path.join(profil, 'DevToolsActivePort'), { force: true }); } catch { /* */ }
    const arg = [`--user-data-dir=${profil}`, '--remote-debugging-port=0', '--no-first-run', '--no-default-browser-check', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--window-size=480,900', `--user-agent=${UA}`, '--lang=id-ID'];
    if (process.platform === 'linux' && process.getuid?.() === 0) arg.push('--no-sandbox'); // Chrome menolak jalan sebagai root tanpa ini
    if (!tampak) arg.push('--headless=new', '--mute-audio');
    else arg.push('--new-window', '--app=' + url);
    if (!tampak) arg.push(url);
    const proses = spawn(bin, arg, { stdio: 'ignore', detached: false });
    let port = 0;
    for (let i = 0; i < 60 && !port; i++) { await tidur(500); try { port = Number(fs.readFileSync(path.join(profil, 'DevToolsActivePort'), 'utf8').split('\n')[0]); } catch { /* belum */ } }
    if (!port) { try { proses.kill(); } catch { /* */ } throw new Error('Chrome tidak bisa dibuka (profil riset sedang dipakai jendela lain? Tutup jendela riset lalu coba lagi).'); }
    let halaman: any = null;
    for (let i = 0; i < 30 && !halaman; i++) { await tidur(500); try { const l: any[] = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); halaman = l.find((x) => x.type === 'page'); } catch { /* */ } }
    if (!halaman) { try { proses.kill(); } catch { /* */ } throw new Error('Halaman Chrome tidak ditemukan.'); }
    const cdp = await Cdp.sambung(halaman.webSocketDebuggerUrl);
    await cdp.kirim('Runtime.enable'); await cdp.kirim('Network.enable');
    return { cdp, proses, tutup: () => { cdp.tutup(); try { proses.kill(); } catch { /* */ } } };
}
async function sudahMasuk(cdp: Cdp): Promise<{ masuk: boolean; id?: string }> {
    const r = await cdp.kirim('Network.getCookies', { urls: ['https://www.instagram.com/'] });
    const ck: any[] = r.cookies || [];
    // Hanya MEMERIKSA ada/tidaknya sesi; nilainya tidak dibaca, disimpan, atau dikirim ke mana pun.
    const masuk = ck.some((c) => c.name === 'sessionid' && c.value);
    return { masuk, id: masuk ? String(ck.find((c) => c.name === 'ds_user_id')?.value || '') : undefined };
}
const FILE_IG = (dasar: string) => path.join(dasar, 'ig-riset.json');
export function statusIg(dasar: string): string { try { const j = JSON.parse(fs.readFileSync(FILE_IG(dasar), 'utf8')); return String(j.user || ''); } catch { return ''; } }

/** Tugas "ig-masuk": buka jendela login Instagram, tunggu Pak Rico login sendiri (maks 10 menit). */
export async function igMasuk(a: AlatRiset): Promise<any> {
    await a.kabar(5, 'Membuka jendela Instagram di komputer — silakan login dengan akun IG riset');
    const c = await bukaChrome(a.DASAR, true, 'https://www.instagram.com/accounts/login/');
    try {
        const batas = Date.now() + 10 * 60_000;
        while (Date.now() < batas) {
            const s = await sudahMasuk(c.cdp).catch(() => ({ masuk: false } as { masuk: boolean; id?: string }));
            if (s.masuk) {
                await tidur(2500);
                let user = '';
                try { user = await c.cdp.nilai<string>(`fetch('/api/v1/users/${s.id}/info/',{headers:{'x-ig-app-id':'936619743392459'},credentials:'include'}).then(r=>r.json()).then(j=>j.user&&j.user.username||'').catch(()=>'')`, 20_000); } catch { /* lewati */ }
                fs.writeFileSync(FILE_IG(a.DASAR), JSON.stringify({ user: user || 'akun riset', at: Date.now() }));
                await a.kabar(100, 'Akun riset tersambung');
                return { user: user || 'akun riset' };
            }
            if (await a.kabar(20, 'Menunggu login di jendela Instagram…')) throw new Error('DIBATALKAN');
            await tidur(3000);
        }
        throw new Error('Belum login dalam 10 menit. Coba lagi dari halaman Bank pola.');
    } finally { await tidur(1500); c.tutup(); }
}

/* ── Radar & bedah ── */
const AB = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
function kodeKeWaktu(sc: string): number { let n = 0n; for (const ch of sc.slice(0, 11)) n = n * 64n + BigInt(Math.max(0, AB.indexOf(ch))); return Number((n >> 23n) + 1314220021721n); }
function kodeKePk(sc: string): string { let n = 0n; for (const ch of sc.slice(0, 11)) n = n * 64n + BigInt(Math.max(0, AB.indexOf(ch))); return n.toString(); }
const median = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : 0; };

export interface DataRadar { kataKunci: string[]; maksKreator?: number; bedah?: number; sudah?: string[]; kreatorTambahan?: string[] }

export async function radar(a: AlatRiset, d: DataRadar): Promise<any> {
    if (!statusIg(a.DASAR)) throw new Error('Akun IG riset belum login di komputer ini. Tekan "Sambungkan akun riset" di Bank pola.');
    const kerja = path.join(a.DASAR, 'riset-kerja'); fs.rmSync(kerja, { recursive: true, force: true }); fs.mkdirSync(kerja, { recursive: true });
    await a.kabar(2, 'Membuka Instagram (tanpa jendela)');
    const c = await bukaChrome(a.DASAR, false, 'https://www.instagram.com/');
    const batal = async (p: number, l: string) => { if (await a.kabar(p, l)) throw new Error('DIBATALKAN'); };
    try {
        await tidur(5000);
        if (!(await sudahMasuk(c.cdp)).masuk) { try { fs.rmSync(FILE_IG(a.DASAR), { force: true }); } catch { /* */ } throw new Error('Sesi IG riset sudah keluar. Sambungkan ulang akun riset.'); }
        const boot = async () => { await c.cdp.nilai(BOOT_IG, 30_000); await c.cdp.nilai(`['__nicheKW','__nicheGrid','__nicheProf'].forEach(k=>localStorage.removeItem(k)); window.__items={}; window.__grid={}; window.__prof={}; 1`); };
        await boot();
        const pastikan = async () => { if (!(await c.cdp.nilai<boolean>('!!window.__nicheBoot'))) await c.cdp.nilai(BOOT_IG, 30_000); };
        // 1) Kata kunci → postingan & pemiliknya
        const kk = d.kataKunci.slice(0, 24);
        for (let i = 0; i < kk.length; i++) {
            await batal(5 + (i / kk.length) * 25, `Mencari "${kk[i]}" (${i + 1}/${kk.length})`);
            try { await pastikan(); await c.cdp.nilai(`window.__kw(${JSON.stringify(kk[i])})`, 40_000); } catch (e: any) { a.log('kata kunci', kk[i], e?.message || e); }
            await tidur(1500 + Math.random() * 1500);
        }
        const items: any[] = (await c.cdp.nilai<any[]>('Object.values(window.__items||{})')) || [];
        // 2) Pilih kreator: aktif 75 hari terakhir, interaksi tertinggi
        const batasUmur = Date.now() / 1000 - 75 * 86400;
        const per = new Map<string, { n: number; interaksi: number; kw: Set<string> }>();
        for (const it of items) {
            if (!it.user || (it.ts && it.ts < batasUmur)) continue;
            const x = per.get(it.user) || { n: 0, interaksi: 0, kw: new Set<string>() };
            x.n++; x.interaksi += (it.likes || 0) + (it.comments || 0) * 3; (it.src || []).forEach((s: string) => x.kw.add(s.replace(/^kw:/, '')));
            per.set(it.user, x);
        }
        const kreator = [...new Set([...(d.kreatorTambahan || []), ...[...per.entries()].sort((x, y) => y[1].interaksi - x[1].interaksi).map(([u]) => u)])].slice(0, d.maksKreator || 35);
        // 3) Tab reels tiap kreator (views & follower)
        for (let i = 0; i < kreator.length; i++) {
            await batal(30 + (i / Math.max(1, kreator.length)) * 35, `Membaca reels @${kreator[i]} (${i + 1}/${kreator.length})`);
            try { await pastikan(); await c.cdp.nilai(`window.__creator(${JSON.stringify(kreator[i])})`, 40_000); } catch (e: any) { a.log('kreator', kreator[i], e?.message || e); }
            await tidur(1800 + Math.random() * 1700);
        }
        const grid: any[] = (await c.cdp.nilai<any[]>('Object.values(window.__grid||{})')) || [];
        const prof: Record<string, any> = (await c.cdp.nilai<any>('window.__prof||{}')) || {};
        const capt = new Map(items.map((x) => [x.code, x]));
        // 4) Hitung outlier (aturan: ≥700rb views & ≥5× follower; akun >500rb follower: ≥5× median sendiri)
        const reels: any[] = [], ringkasKreator: any[] = [];
        const batas120 = Date.now() - 120 * 86400_000;
        for (const u of kreator) {
            const rs = grid.filter((g) => g.user === u && typeof g.play === 'number');
            const fol = prof[u]?.fol || 0;
            const biasa = rs.filter((g) => !g.pinned).map((g) => g.play);
            const med = median(biasa);
            ringkasKreator.push({ user: u, follower: fol, reels: rs.length, median: Math.round(med), nama: prof[u]?.name || '' });
            for (const g of rs) {
                const ts = kodeKeWaktu(g.code); if (ts < batas120) continue;
                const kali = med > 0 ? g.play / med : 0, rasio = fol > 0 ? g.play / fol : 0;
                const viral = g.play >= 700_000 && (fol > 500_000 ? kali >= 5 : rasio >= 5);
                const naik = !viral && g.play >= 100_000 && kali >= 3;
                if (!viral && !naik) continue;
                const it = capt.get(g.code);
                reels.push({ code: g.code, user: u, views: g.play, likes: g.likes || 0, komentar: g.comments || 0, follower: fol, median: Math.round(med), kali: +kali.toFixed(1), rasio: +rasio.toFixed(1), kelas: viral ? 'viral' : 'naik', tgl: new Date(ts).toISOString().slice(0, 10), caption: String(it?.cap || '').slice(0, 400), audio: it?.audio || '' });
            }
        }
        reels.sort((x, y) => (y.kelas === 'viral' ? 1 : 0) - (x.kelas === 'viral' ? 1 : 0) || y.kali - x.kali);
        // 5) Bedah video viral teratas yang belum ada di Bank pola
        const sudah = new Set(d.sudah || []);
        const target = reels.filter((r) => !sudah.has(r.code)).slice(0, d.bedah ?? 8);
        const bedah: any[] = [];
        for (let i = 0; i < target.length; i++) {
            const r = target[i];
            await batal(66 + (i / Math.max(1, target.length)) * 32, `Menonton & mentranskrip video ${i + 1}/${target.length} (@${r.user})`);
            try { bedah.push(await bedahSatu(a, c.cdp, r, kerja)); } catch (e: any) { a.log('bedah', r.code, e?.message || e); }
            await tidur(1500);
        }
        return { kataKunci: kk, kreator: ringkasKreator, reels: reels.slice(0, 120), bedah, jumlahPostingan: items.length };
    } finally { c.tutup(); if (!process.env.AGEN_SIMPAN) fs.rmSync(kerja, { recursive: true, force: true }); }
}

async function bedahSatu(a: AlatRiset, cdp: Cdp, r: any, kerja: string) {
    const m: any = await cdp.nilai(`fetch('/api/v1/media/${kodeKePk(r.code)}/info/',{headers:{'x-ig-app-id':'936619743392459'},credentials:'include'}).then(x=>x.json()).then(d=>{const m=d.items&&d.items[0]; if(!m) return null; return {url:m.video_versions&&m.video_versions[0]&&m.video_versions[0].url, dur:m.video_duration, cap:(m.caption&&m.caption.text)||'', shares:m.media_repost_count, plays:m.play_count||m.ig_play_count};}).catch(()=>null)`, 30_000);
    if (!m?.url) throw new Error('video tidak bisa dibaca');
    const mp4 = path.join(kerja, `${r.code}.mp4`);
    const res = await fetch(m.url, { headers: { 'User-Agent': UA } }); if (!res.ok) throw new Error(`unduh HTTP ${res.status}`);
    fs.writeFileSync(mp4, Buffer.from(await res.arrayBuffer()));
    const dur = Number(m.dur) || 30;
    // 6 frame tersebar (frame pertama di 0,5 detik — hook visual)
    const ts = Array.from({ length: 6 }, (_, i) => (i === 0 ? Math.min(0.5, dur / 12) : +(dur * (i + 0.5) / 6).toFixed(2)));
    for (let i = 0; i < ts.length; i++) {
        const f = path.join(kerja, `${r.code}-${i}.jpg`);
        try { await a.ffmpeg(['-ss', String(ts[i]), '-i', mp4, '-frames:v', '1', '-vf', 'scale=360:-2', '-q:v', '4', f], 60_000); await a.unggahBerkas(`${r.code}-${i}.jpg`, f); } catch { /* frame dilewati */ }
    }
    // Transkrip: bahasa dideteksi otomatis (kreator lokal & luar negeri)
    let tr: Array<{ teks: string; dari: number; sampai: number }> | null = null;
    try { const wav = path.join(kerja, `${r.code}.wav`); await a.ffmpeg(['-i', mp4, '-vn', '-ac', '1', '-ar', '16000', '-c:a', 'pcm_s16le', wav], 120_000); tr = await a.transkrip(wav, process.env.WHISPER_MODEL || 'base', () => {}, 'auto'); } catch { /* tanpa transkrip */ }
    try { fs.rmSync(mp4, { force: true }); } catch { /* video tidak disimpan */ }
    // Gabung kata jadi baris ±2,5 detik supaya mudah dibaca
    const baris: Array<{ dari: number; teks: string }> = [];
    for (const w of tr || []) { const b = baris[baris.length - 1]; if (b && w.dari - b.dari < 2.5) b.teks += ` ${w.teks}`; else baris.push({ dari: +w.dari.toFixed(1), teks: w.teks }); }
    return { ...r, durasi: dur, captionLengkap: String(m.cap || '').slice(0, 2200), bagikan: m.shares ?? null, transkrip: baris, frame: ts.length, terpotong: baris.length ? baris[0].dari > 2 : null };
}
