/**
 * Browser Idle: satu tab Chrome yang tetap jalan di VPS walaupun aplikasi ditutup (mis. game idle).
 *
 * Dua cara jalan:
 *  - "layar" (utama): Chrome biasa di layar virtual (Xvfb), TANPA port kendali DevTools. Layarnya direkam ffmpeg
 *    dan klik/ketikan dikirim lewat xdotool, persis seperti remote desktop. Bagi website (termasuk login Google),
 *    ini Chrome biasa yang dipakai orang. Butuh sekali: sudo apt-get install -y xvfb xdotool ffmpeg
 *  - "cadangan": kalau alat di atas belum terpasang, Chrome tanpa jendela dikendalikan lewat DevTools.
 *    Website bisa melihat ini sebagai browser otomatis, jadi login Google mungkin ditolak (aplikasi memberi tahu).
 *
 * - Profil Chrome tersimpan di data/browser-idle/profil → login tetap ada setelah restart.
 *   Kata sandi diketik Pak Rico sendiri; isi ketikan tidak pernah dicatat atau disimpan kantor.
 * - Tutup tab = Chrome dimatikan sepenuhnya dan tidak dibuka lagi sampai Pak Rico menekan Buka tab.
 * - Saat VPS sedang render video (RAM 2 GB), Chrome mengalah sebentar lalu dibuka lagi otomatis.
 * - Tidak ada klik otomatis: kantor hanya menjaga tab tetap terbuka.
 */
import fs from 'fs';
import os from 'os';
import path from 'path';
import { spawn, execFile, type ChildProcess } from 'child_process';
import { Readable } from 'stream';
import { pipeline } from 'stream/promises';
import type { Express, Request, RequestHandler, Response } from 'express';
import { bebanBerat, adaBeban } from './bebanBerat';

type Ukuran = 'laptop' | 'hp';
type Mode = 'layar' | 'cadangan';
/** Ukuran layar yang dilihat website. Mode layar: tinggi termasuk bilah alamat Chrome. */
const UKURAN: Record<Mode, Record<Ukuran, { w: number; h: number }>> = {
    layar: { laptop: { w: 1280, h: 900 }, hp: { w: 430, h: 900 } },
    cadangan: { laptop: { w: 1280, h: 800 }, hp: { w: 412, h: 860 } }
};
interface TitikKlik { x: number; y: number; jeda: number }
/** Klik otomatis: satu urutan (maks 5 titik) yang dijalankan tiap N menit, hanya selama tab berjalan. */
interface AturKlik { titik: TitikKlik[]; menit: number; aktif: boolean; ukuran: Ukuran; terakhir: number; berikutnya: number; catatan: string }
interface Simpan { terbuka: boolean; url: string; ukuran: Ukuran; jeda: boolean; klik?: AturKlik }
type Status = 'tutup' | 'menyiapkan' | 'mengunduh' | 'jalan' | 'mengalah' | 'galat';
interface Halaman { targetId: string; sesi: string; judul: string; url: string }

const tidur = (ms: number) => new Promise((r) => setTimeout(r, ms));
const jalankan = (bin: string, arg: string[], env?: NodeJS.ProcessEnv, waktu = 10_000) => new Promise<string>((ok, gagal) =>
    execFile(bin, arg, { env, timeout: waktu, maxBuffer: 4e6 }, (e, o, er) => (e ? gagal(new Error(String(er || e.message).slice(-300))) : ok(String(o)))));

/* ── Klien Chrome DevTools Protocol (hanya untuk mode cadangan) ── */
class Cdp {
    private ws: any; private n = 0;
    private janji = new Map<number, { ok: (v: any) => void; gagal: (e: Error) => void; t: NodeJS.Timeout }>();
    onEvent: (method: string, params: any, sesi?: string) => void = () => {};
    onTutup: () => void = () => {};
    static async sambung(url: string): Promise<Cdp> {
        const c = new Cdp();
        // eslint-disable-next-line @typescript-eslint/no-var-requires
        const WS: any = (globalThis as any).WebSocket || require('ws');
        c.ws = new WS(url);
        await new Promise<void>((ok, gagal) => { c.ws.onopen = () => ok(); c.ws.onerror = (e: any) => gagal(new Error(`CDP: ${e?.message || 'tidak tersambung'}`)); });
        c.ws.onmessage = (e: any) => {
            let j: any; try { j = JSON.parse(String(e.data)); } catch { return; }
            if (j.id) { const p = c.janji.get(j.id); if (!p) return; c.janji.delete(j.id); clearTimeout(p.t); j.error ? p.gagal(new Error(j.error.message)) : p.ok(j.result); return; }
            if (j.method) try { c.onEvent(j.method, j.params || {}, j.sessionId); } catch { /* abaikan */ }
        };
        c.ws.onclose = () => { for (const p of c.janji.values()) { clearTimeout(p.t); p.gagal(new Error('CDP terputus')); } c.janji.clear(); c.onTutup(); };
        return c;
    }
    kirim(method: string, params: any = {}, sesi?: string, waktu = 30_000): Promise<any> {
        const id = ++this.n;
        return new Promise((ok, gagal) => {
            const t = setTimeout(() => { this.janji.delete(id); gagal(new Error(`${method} terlalu lama`)); }, waktu);
            this.janji.set(id, { ok, gagal, t });
            try { this.ws.send(JSON.stringify(sesi ? { id, method, params, sessionId: sesi } : { id, method, params })); } catch (e: any) { clearTimeout(t); this.janji.delete(id); gagal(e); }
        });
    }
    tutup() { try { this.ws.close(); } catch { /* */ } }
}

function cariBin(nama: string): string | null {
    for (const d of (process.env.PATH || '').split(path.delimiter)) { const f = path.join(d, nama); try { fs.accessSync(f, fs.constants.X_OK); return f; } catch { /* lanjut */ } }
    return null;
}

/** Tombol khusus: [kode DevTools, nama keysym xdotool]. */
const KODE: Record<string, [number, string, string]> = {
    Enter: [13, 'Enter', 'Return'], Backspace: [8, 'Backspace', 'BackSpace'], Tab: [9, 'Tab', 'Tab'], Escape: [27, 'Escape', 'Escape'], Delete: [46, 'Delete', 'Delete'],
    ArrowLeft: [37, 'ArrowLeft', 'Left'], ArrowUp: [38, 'ArrowUp', 'Up'], ArrowRight: [39, 'ArrowRight', 'Right'], ArrowDown: [40, 'ArrowDown', 'Down'],
    Home: [36, 'Home', 'Home'], End: [35, 'End', 'End'], PageUp: [33, 'PageUp', 'Prior'], PageDown: [34, 'PageDown', 'Next'], ' ': [32, 'Space', 'space']
};

export interface DepsBrowserIdle { app: Express; requireToken: RequestHandler; dataDir: string }

export function pasangBrowserIdle(d: DepsBrowserIdle) {
    const { app, requireToken } = d;
    const dir = path.join(d.dataDir, 'browser-idle');
    const profil = path.join(dir, 'profil');
    const file = path.join(d.dataDir, 'browser-idle.json');
    fs.mkdirSync(profil, { recursive: true });
    let st: Simpan = { terbuka: false, url: '', ukuran: 'laptop', jeda: false };
    try { st = { ...st, ...JSON.parse(fs.readFileSync(file, 'utf8')) }; } catch { /* baru */ }
    const simpan = () => { try { fs.writeFileSync(file, JSON.stringify(st)); } catch { /* */ } };

    let status: Status = st.terbuka ? 'menyiapkan' : 'tutup', galat = '', persen = 0, mode: Mode = 'cadangan';
    let proses: ChildProcess | null = null, xvfb: ChildProcess | null = null, cdp: Cdp | null = null, rekam: ChildProcess | null = null;
    let memulai: Promise<void> | null = null, bingkai: Buffer | null = null, nomor = 0, siaran = false, penontonSampai = 0;
    const penunggu: Array<() => void> = [];
    const restart: number[] = [];
    const ukuran = () => UKURAN[mode][st.ukuran] || UKURAN[mode].laptop;
    const gambarBaru = (b: Buffer) => { if (bingkai && b.equals(bingkai)) return; bingkai = b; nomor++; penunggu.splice(0).forEach((f) => f()); };

    /* ── Alat mode layar ── */
    let alat: { xvfb: string; xdotool: string; ffmpeg: string } | null | undefined;
    async function cariAlat() {
        if (alat !== undefined) return alat;
        alat = null;
        if (process.platform !== 'linux' || process.env.BROWSER_IDLE_XVFB === '0') return alat;
        const xv = cariBin('Xvfb'), xd = cariBin('xdotool'), ff = cariBin('ffmpeg');
        if (!xv || !xd || !ff) return alat;
        try { if (/x11grab/.test(await jalankan(ff, ['-hide_banner', '-devices']))) alat = { xvfb: xv, xdotool: xd, ffmpeg: ff }; } catch { /* ffmpeg tanpa perekam layar */ }
        return alat;
    }
    let tampilan = '', jendelaUtama = '', jendelaLain: string[] = [], judul = '';
    const xd = (arg: string[], waktu = 8000) => jalankan(alat!.xdotool, arg, { ...process.env, DISPLAY: tampilan }, waktu);

    /* ── Mencari / mengunduh Chrome ── */
    const dirUnduh = path.join(dir, 'chrome');
    const chromeUnduhan = path.join(dirUnduh, 'chrome-linux64', 'chrome');
    function cariChrome(): string | null {
        const env = process.env.BROWSER_IDLE_CHROME;
        if (env && fs.existsSync(env)) return env;
        for (const f of ['/usr/bin/google-chrome-stable', '/usr/bin/google-chrome', '/opt/google/chrome/chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser']) if (fs.existsSync(f)) return f;
        return fs.existsSync(chromeUnduhan) ? chromeUnduhan : null;
    }
    async function unduhChrome(): Promise<string> {
        if (process.platform !== 'linux') throw new Error('Chrome tidak ditemukan. Pasang Google Chrome dulu.');
        status = 'mengunduh'; persen = 0;
        const j: any = await (await fetch('https://googlechromelabs.github.io/chrome-for-testing/last-known-good-versions-with-downloads.json')).json();
        const url = j?.channels?.Stable?.downloads?.chrome?.find((x: any) => x.platform === 'linux64')?.url;
        if (!url) throw new Error('Alamat unduhan Chrome tidak ditemukan.');
        fs.mkdirSync(dirUnduh, { recursive: true });
        const zip = path.join(dirUnduh, 'chrome.zip');
        const res = await fetch(url);
        if (!res.ok || !res.body) throw new Error(`Unduh Chrome gagal (HTTP ${res.status}).`);
        const total = Number(res.headers.get('content-length')) || 170e6; let dapat = 0;
        const src = Readable.fromWeb(res.body as any); src.on('data', (x: Buffer) => { dapat += x.length; persen = Math.min(99, Math.round((dapat / total) * 100)); });
        await pipeline(src, fs.createWriteStream(zip));
        // Ekstrak dengan Python (tidak butuh unzip), izin eksekusi berkas ikut dipertahankan.
        const py = 'import sys,zipfile,os\nz=zipfile.ZipFile(sys.argv[1])\nfor i in z.infolist():\n  p=z.extract(i,sys.argv[2])\n  m=(i.external_attr>>16)&0o777\n  if m: os.chmod(p,m)\n';
        await jalankan('python3', ['-c', py, zip, dirUnduh], undefined, 10 * 60_000).catch((e) => { throw new Error(`Ekstrak Chrome gagal: ${e.message}`); });
        fs.rmSync(zip, { force: true });
        if (!fs.existsSync(chromeUnduhan)) throw new Error('Chrome hasil unduhan tidak lengkap.');
        return chromeUnduhan;
    }

    /* ── Menjalankan & mematikan Chrome ── */
    function mulai(): Promise<void> {
        if (memulai) return memulai;
        memulai = (async () => {
            if (proses) return;
            if (adaBeban()) { status = 'mengalah'; return; }
            status = 'menyiapkan'; galat = ''; bingkai = null;
            let bin = cariChrome();
            if (!bin) bin = await unduhChrome();
            status = 'menyiapkan';
            for (const f of ['SingletonLock', 'SingletonSocket', 'SingletonCookie', 'DevToolsActivePort']) try { fs.rmSync(path.join(profil, f), { force: true }); } catch { /* */ }
            // Satu tab saja: jangan pulihkan tab sesi lama (login/cookie tidak terhapus, hanya daftar tab).
            try { fs.rmSync(path.join(profil, 'Default', 'Sessions'), { recursive: true, force: true }); } catch { /* */ }
            try {
                const pf = path.join(profil, 'Default', 'Preferences'), j = JSON.parse(fs.readFileSync(pf, 'utf8'));
                j.profile = { ...(j.profile || {}), exit_type: 'Normal', exited_cleanly: true }; j.session = { ...(j.session || {}), restore_on_startup: 5 };
                fs.writeFileSync(pf, JSON.stringify(j));
            } catch { /* profil baru */ }
            const a = await cariAlat();
            mode = a ? 'layar' : 'cadangan';
            const env: NodeJS.ProcessEnv = { ...process.env };
            const u = ukuran(), layarPenuh = UKURAN.layar.laptop;
            if (a) {
                tampilan = `:${90 + Math.floor(Math.random() * 9)}`;
                xvfb = spawn(a.xvfb, [tampilan, '-screen', '0', `${layarPenuh.w}x${layarPenuh.h}x24`, '-nolisten', 'tcp'], { stdio: 'ignore' });
                env.DISPLAY = tampilan; await tidur(800);
            }
            const arg = [`--user-data-dir=${profil}`, '--no-first-run', '--no-default-browser-check', '--password-store=basic', '--use-mock-keychain',
                '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--disable-dev-shm-usage',
                '--mute-audio', '--lang=id-ID', '--disable-features=Translate,MediaRouter,OptimizationHints,AutofillServerCommunication,InterestFeedContentSuggestions',
                '--renderer-process-limit=3', '--disable-background-networking', '--disable-component-update', '--disable-sync', '--disable-extensions', '--disable-default-apps',
                '--disable-breakpad', '--no-pings', '--metrics-recording-only', '--hide-crash-restore-bubble', '--noerrdialogs'];
            if (process.platform === 'linux' && process.getuid?.() === 0) arg.push('--no-sandbox'); // Chrome menolak jalan sebagai root tanpa ini
            if (a) arg.push('--window-position=0,0', `--window-size=${u.w},${u.h}`, st.url || 'about:blank');
            else arg.push('--remote-debugging-port=0', '--headless=new', '--window-size=1300,900', 'about:blank');
            let keluaran = '';
            const p = spawn(bin, arg, { stdio: ['ignore', 'ignore', 'pipe'], env });
            proses = p;
            p.stderr?.on('data', (x) => { keluaran = (keluaran + String(x)).slice(-3000); });
            p.on('exit', (kode) => { if (proses === p) dimatikan(kode, keluaran); });
            const gagalBuka = () => {
                const lib = keluaran.match(/error while loading shared libraries: ([^:\s]+)/)?.[1];
                hentikan();
                return new Error(lib ? `Chrome butuh pustaka sistem ${lib}. Jalankan di VPS: sudo apt-get install -y libnss3 libatk1.0-0 libatk-bridge2.0-0 libcups2 libxkbcommon0 libxcomposite1 libxdamage1 libxrandr2 libgbm1 libpango-1.0-0 libcairo2 libasound2` : `Chrome tidak bisa dibuka. ${keluaran.split('\n').filter(Boolean).slice(-2).join(' ').slice(0, 200)}`);
            };
            if (a) {
                // Tunggu jendela Chrome muncul di layar virtual.
                for (let i = 0; i < 60 && proses === p && !jendelaUtama; i++) { await tidur(500); await cekJendela().catch(() => {}); }
                if (!jendelaUtama) throw gagalBuka();
            } else {
                let port = 0;
                for (let i = 0; i < 60 && !port && proses === p; i++) { await tidur(500); try { port = Number(fs.readFileSync(path.join(profil, 'DevToolsActivePort'), 'utf8').split('\n')[0]); } catch { /* belum */ } }
                if (!port) throw gagalBuka();
                const ver: any = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json();
                const c = await Cdp.sambung(ver.webSocketDebuggerUrl);
                cdp = c; halaman = []; aktif = null;
                c.onEvent = (m, pr, s) => { peristiwa(m, pr, s).catch(() => {}); };
                c.onTutup = () => { if (cdp === c) { cdp = null; halaman = []; aktif = null; } };
                await c.kirim('Target.setDiscoverTargets', { discover: true });
                await c.kirim('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: true, flatten: true });
            }
            if (!st.terbuka || adaBeban()) { hentikan(); status = st.terbuka ? 'mengalah' : 'tutup'; return; }
            status = 'jalan';
            if (!a) {
                for (let i = 0; i < 20 && !halaman.length; i++) await tidur(250);
                if (!halaman.length) await cdp!.kirim('Target.createTarget', { url: 'about:blank' });
                for (let i = 0; i < 20 && !halaman.length; i++) await tidur(250);
                if (st.url && halaman[0]) await cdp!.kirim('Page.navigate', { url: st.url }, halaman[0].sesi).catch(() => {});
            }
            if (st.jeda) await bekukan(true);
            await aturSiaran();
        })().catch((e: any) => { galat = String(e?.message || e); status = 'galat'; hentikan(); }).finally(() => { memulai = null; });
        return memulai;
    }
    function pohon(akar: number): number[] {
        if (process.platform !== 'linux') return [akar];
        const anak = new Map<number, number[]>();
        for (const n of fs.readdirSync('/proc')) {
            if (!/^\d+$/.test(n)) continue;
            try { const pp = Number(fs.readFileSync(`/proc/${n}/status`, 'utf8').match(/^PPid:\s+(\d+)/m)?.[1]); if (!anak.has(pp)) anak.set(pp, []); anak.get(pp)!.push(Number(n)); } catch { /* selesai */ }
        }
        const hasil: number[] = [], antre = [akar];
        while (antre.length) { const p = antre.pop()!; hasil.push(p); antre.push(...(anak.get(p) || [])); }
        return hasil;
    }
    function hentikan() {
        hentikanRekam();
        try { cdp?.tutup(); } catch { /* */ }
        cdp = null; halaman = []; aktif = null; siaran = false; jendelaUtama = ''; jendelaLain = []; judul = '';
        const p = proses; proses = null;
        if (p && p.exitCode === null) {
            if (st.jeda) for (const pid of pohon(p.pid!)) try { process.kill(pid, 'SIGCONT'); } catch { /* */ }
            try { p.kill('SIGTERM'); } catch { /* */ }
            setTimeout(() => { try { if (p.exitCode === null) p.kill('SIGKILL'); } catch { /* */ } }, 5000).unref();
        }
        const x = xvfb; xvfb = null; if (x) setTimeout(() => { try { x.kill('SIGTERM'); } catch { /* */ } }, 1500).unref();
    }
    /** Chrome mati sendiri (crash / kehabisan RAM / tab terakhir ditutup) → buka lagi kalau tab memang masih dibiarkan terbuka. */
    function dimatikan(kode: number | null, keluaran: string) {
        proses = null; hentikanRekam(); cdp = null; halaman = []; aktif = null; siaran = false; jendelaUtama = ''; jendelaLain = [];
        if (xvfb) { try { xvfb.kill('SIGTERM'); } catch { /* */ } xvfb = null; }
        if (!st.terbuka || status === 'mengalah' || status === 'tutup') return;
        const kini = Date.now(); restart.push(kini); while (restart.length && kini - restart[0] > 10 * 60_000) restart.shift();
        console.warn(`[Browser idle] Chrome berhenti (kode ${kode}). ${keluaran.split('\n').filter(Boolean).slice(-1)[0] || ''}`.slice(0, 300));
        if (restart.length > 5) { status = 'galat'; galat = 'Chrome berhenti berulang kali (kemungkinan RAM VPS penuh). Tekan Buka tab untuk mencoba lagi.'; return; }
        status = 'menyiapkan';
        setTimeout(() => { if (st.terbuka && !proses) mulai(); }, 5000 * restart.length).unref();
    }

    /* ══ Mode layar (Xvfb + ffmpeg + xdotool) ══ */
    async function cekJendela() {
        if (mode !== 'layar' || !proses?.pid) return;
        const id = (await xd(['search', '--onlyvisible', '--pid', String(proses.pid)]).catch(() => '')).split('\n').map((x) => x.trim()).filter(Boolean);
        if (!id.length) return;
        if (!jendelaUtama || !id.includes(jendelaUtama)) {
            // Jendela utama = yang paling besar (pop-up login biasanya kecil).
            let terbesar = id[0], luas = -1;
            for (const w of id) { const g = await xd(['getwindowgeometry', w]).catch(() => ''); const m = g.match(/Geometry:\s*(\d+)x(\d+)/); const l = m ? Number(m[1]) * Number(m[2]) : 0; if (l > luas) { luas = l; terbesar = w; } }
            jendelaUtama = terbesar;
            const u = ukuran(); await xd(['windowmove', jendelaUtama, '0', '0']).catch(() => {}); await xd(['windowsize', jendelaUtama, String(u.w), String(u.h)]).catch(() => {});
        }
        jendelaLain = id.filter((w) => w !== jendelaUtama);
        judul = (await xd(['getwindowname', jendelaLain[jendelaLain.length - 1] || jendelaUtama]).catch(() => '')).trim().replace(/ - (Google Chrome|Chromium|Google Chrome for Testing)$/, '');
    }
    setInterval(() => { if (mode === 'layar' && status === 'jalan') cekJendela().catch(() => {}); }, 3000).unref();
    function mulaiRekam() {
        if (rekam || !alat || !tampilan) return;
        const u = ukuran();
        // ±6 gambar/detik, hanya selama ada yang menonton. Gambar yang sama persis tidak dikirim ulang.
        const r = spawn(alat.ffmpeg, ['-loglevel', 'error', '-f', 'x11grab', '-draw_mouse', '0', '-framerate', '6', '-video_size', `${u.w}x${u.h}`, '-i', `${tampilan}+0,0`, '-c:v', 'mjpeg', '-q:v', '7', '-f', 'image2pipe', 'pipe:1'], { stdio: ['ignore', 'pipe', 'ignore'] });
        rekam = r;
        let sisa: Buffer = Buffer.alloc(0);
        r.stdout!.on('data', (x: Buffer) => {
            sisa = sisa.length ? Buffer.concat([sisa, x]) : x;
            for (;;) {
                const awal = sisa.indexOf(Buffer.from([0xff, 0xd8])); if (awal < 0) { sisa = Buffer.alloc(0); return; }
                const akhir = sisa.indexOf(Buffer.from([0xff, 0xd9]), awal + 2); if (akhir < 0) { if (awal) sisa = sisa.subarray(awal); return; }
                gambarBaru(Buffer.from(sisa.subarray(awal, akhir + 2))); sisa = sisa.subarray(akhir + 2);
            }
        });
        r.on('exit', () => { if (rekam === r) rekam = null; });
    }
    function hentikanRekam() { const r = rekam; rekam = null; if (r) try { r.kill('SIGTERM'); } catch { /* */ } }
    /** Klik/ketikan → perintah xdotool (tanpa shell). "type" dan "key" menelan semua argumen sesudahnya,
     *  jadi keduanya selalu jadi panggilan tersendiri; huruf yang diketik berurutan digabung jadi satu. */
    function perintahXdo(ev: any[]): string[][] {
        const u = ukuran(), hasil: string[][] = [];
        let mouse: string[] = [], ketik = '';
        const tutupMouse = () => { if (mouse.length) hasil.push(mouse); mouse = []; };
        const tutupKetik = () => { if (ketik) hasil.push(['type', '--delay', '8', '--', ketik]); ketik = ''; };
        const mods = (m: number) => [m & 2 ? 'ctrl' : '', m & 1 ? 'alt' : '', m & 8 ? 'shift' : '', m & 4 ? 'super' : ''].filter(Boolean);
        for (const e of ev) {
            const x = String(Math.round(Math.max(0, Math.min(1, Number(e.x) || 0)) * (u.w - 1))), y = String(Math.round(Math.max(0, Math.min(1, Number(e.y) || 0)) * (u.h - 1)));
            const tb = e.tombol === 'right' ? '3' : '1';
            if (e.t === 'gerak' || e.t === 'tekan' || e.t === 'lepas' || e.t === 'roda') {
                tutupKetik();
                if (e.t === 'gerak') mouse.push('mousemove', x, y);
                else if (e.t === 'tekan') mouse.push('mousemove', x, y, 'mousedown', tb);
                else if (e.t === 'lepas') mouse.push('mousemove', x, y, 'mouseup', tb);
                else {
                    const dy = Number(e.dy) || 0, dx = Number(e.dx) || 0, n = (v: number) => String(Math.min(15, Math.max(1, Math.round(Math.abs(v) / 100))));
                    mouse.push('mousemove', x, y);
                    if (Math.abs(dy) >= 1) mouse.push('click', '--repeat', n(dy), dy < 0 ? '4' : '5');
                    if (Math.abs(dx) >= 1) mouse.push('click', '--repeat', n(dx), dx < 0 ? '6' : '7');
                }
            } else if (e.t === 'teks') { tutupMouse(); ketik += String(e.teks || '').slice(0, 500); }
            else if (e.t === 'kunci') {
                const key = String(e.key || '').slice(0, 20), m = mods(Number(e.mod) & 15); if (!key) continue;
                tutupMouse();
                const k = KODE[key]?.[2];
                if (!k && key.length === 1 && !m.some((x) => x !== 'shift')) ketik += key;
                else if (k || /^[a-z0-9]$/i.test(key)) { tutupKetik(); hasil.push(['key', '--clearmodifiers', [...m, k || key.toLowerCase()].join('+')]); }
            }
        }
        tutupMouse(); tutupKetik();
        return hasil;
    }

    /* ══ Mode cadangan (DevTools) ══ */
    let halaman: Halaman[] = [], aktif: Halaman | null = null;
    async function siapkanHalaman(h: Halaman) {
        const c = cdp; if (!c) return;
        await c.kirim('Page.enable', {}, h.sesi).catch(() => {});
        const u = ukuran();
        await c.kirim('Emulation.setDeviceMetricsOverride', { width: u.w, height: u.h, deviceScaleFactor: 1, mobile: false }, h.sesi).catch(() => {});
    }
    async function aktifkan(h: Halaman | null) {
        const lama = aktif;
        if (lama === h) return;
        if (lama && siaran) { siaran = false; await cdp?.kirim('Page.stopScreencast', {}, lama.sesi).catch(() => {}); }
        aktif = h;
        if (h) await cdp?.kirim('Target.activateTarget', { targetId: h.targetId }).catch(() => {});
        await aturSiaran();
    }
    async function peristiwa(m: string, pr: any, sesi?: string) {
        const c = cdp; if (!c) return;
        if (m === 'Target.attachedToTarget') {
            const info = pr.targetInfo || {};
            if (info.type === 'page') {
                const h: Halaman = { targetId: info.targetId, sesi: pr.sessionId, judul: info.title || '', url: info.url || '' };
                halaman.push(h);
                await siapkanHalaman(h);
                await c.kirim('Runtime.runIfWaitingForDebugger', {}, pr.sessionId).catch(() => {});
                // Maksimal 1 tab + pop-up login. Kelebihan jendela (iklan dll.) ditutup, tab utama tidak pernah.
                while (halaman.length > 4) { const x = halaman[1]; halaman.splice(1, 1); await c.kirim('Target.closeTarget', { targetId: x.targetId }).catch(() => {}); }
                await aktifkan(h);
            } else await c.kirim('Runtime.runIfWaitingForDebugger', {}, pr.sessionId).catch(() => {});
            return;
        }
        if (m === 'Target.targetDestroyed' || m === 'Target.detachedFromTarget') {
            const id = pr.targetId, i = halaman.findIndex((h) => h.targetId === id || (m === 'Target.detachedFromTarget' && h.sesi === pr.sessionId));
            if (i < 0) return;
            const [x] = halaman.splice(i, 1);
            if (aktif === x) { aktif = null; siaran = false; await aktifkan(halaman[halaman.length - 1] || null); }
            if (!halaman.length && st.terbuka && status === 'jalan') await c.kirim('Target.createTarget', { url: st.url || 'about:blank' }).catch(() => {});
            return;
        }
        if (m === 'Target.targetInfoChanged') {
            const info = pr.targetInfo || {}, h = halaman.find((x) => x.targetId === info.targetId);
            if (h) { h.judul = info.title || ''; h.url = info.url || ''; if (h === halaman[0] && /^https?:/.test(h.url) && st.url !== h.url) { st.url = h.url; simpan(); } }
            return;
        }
        if (m === 'Target.targetCrashed') {
            const h = halaman.find((x) => x.targetId === pr.targetId);
            if (h) setTimeout(() => { cdp?.kirim('Page.reload', {}, h.sesi).catch(() => {}); }, 2000);
            return;
        }
        if (m === 'Page.screencastFrame') {
            if (!aktif || sesi !== aktif.sesi) { c.kirim('Page.screencastFrameAck', { sessionId: pr.sessionId }, sesi).catch(() => {}); return; }
            gambarBaru(Buffer.from(pr.data, 'base64'));
            // Ack ditunda → maks ±8 gambar/detik, supaya CPU VPS tetap ringan.
            setTimeout(() => { cdp?.kirim('Page.screencastFrameAck', { sessionId: pr.sessionId }, sesi).catch(() => {}); }, 120);
        }
    }

    /* ── Bersama ── */
    /** Siaran layar hanya jalan selama ada yang menonton (dan tab tidak dijeda). */
    async function aturSiaran() {
        const perlu = status === 'jalan' && Date.now() < penontonSampai && !st.jeda;
        if (mode === 'layar') { if (perlu && proses) mulaiRekam(); else if (!perlu) hentikanRekam(); return; }
        const c = cdp, h = aktif; if (!c || !h) return;
        if (perlu && !siaran) {
            siaran = true; const u = ukuran();
            await c.kirim('Page.startScreencast', { format: 'jpeg', quality: 60, maxWidth: u.w, maxHeight: u.h, everyNthFrame: 1 }, h.sesi).catch(() => { siaran = false; });
            const s = await c.kirim('Page.captureScreenshot', { format: 'jpeg', quality: 60 }, h.sesi, 15_000).catch(() => null);
            if (s?.data && aktif === h) gambarBaru(Buffer.from(s.data, 'base64'));
        } else if (!perlu && siaran) { siaran = false; await c.kirim('Page.stopScreencast', {}, h.sesi).catch(() => {}); }
    }
    setInterval(() => { aturSiaran().catch(() => {}); }, 2000).unref();
    async function bekukan(ya: boolean) {
        if (mode === 'layar') {
            // Seluruh proses Chrome dibekukan (game berhenti, CPU nol), lalu dilanjutkan persis dari posisi yang sama.
            if (proses?.pid) for (const pid of pohon(proses.pid)) try { process.kill(pid, ya ? 'SIGSTOP' : 'SIGCONT'); } catch { /* */ }
        } else if (cdp) for (const h of halaman) await cdp.kirim('Page.setWebLifecycleState', { state: ya ? 'frozen' : 'active' }, h.sesi).catch(() => {});
        await aturSiaran();
    }
    async function keUtama(...tombol: string[]) {
        if (!jendelaUtama) throw new Error('Tab belum terbuka.');
        await xd(['windowfocus', '--sync', jendelaUtama]).catch(() => {});
        await xd(['key', '--clearmodifiers', ...tombol]);
    }

    /* ── Mengalah saat VPS render video ── */
    bebanBerat.on('mulai', () => { if (st.terbuka && (proses || memulai)) { console.log('[Browser idle] VPS sedang render — Chrome diistirahatkan sementara'); status = 'mengalah'; hentikan(); } else if (st.terbuka) status = 'mengalah'; });
    bebanBerat.on('selesai', () => { if (st.terbuka && !proses) setTimeout(() => { if (st.terbuka && !proses && !adaBeban()) mulai(); }, 3000); });
    if (st.terbuka) setTimeout(() => { if (st.terbuka) mulai(); }, 20_000).unref();
    process.on('exit', () => { try { proses?.kill('SIGKILL'); xvfb?.kill('SIGKILL'); rekam?.kill('SIGKILL'); } catch { /* */ } });

    /* ── RAM (Chrome & seluruh VPS) ── */
    let ramCache = { at: 0, mb: 0 };
    function ramChrome(): number {
        if (!proses?.pid || process.platform !== 'linux') return 0;
        if (Date.now() - ramCache.at < 5000) return ramCache.mb;
        // PSS: memori bersama antar-proses Chrome dihitung sekali (RSS menjumlahkannya berkali-kali).
        let kb = 0;
        for (const p of [...pohon(proses.pid), ...(xvfb?.pid ? [xvfb.pid] : [])]) {
            try { kb += Number(fs.readFileSync(`/proc/${p}/smaps_rollup`, 'utf8').match(/^Pss:\s+(\d+)/m)?.[1] || 0); }
            catch { try { kb += Number(fs.readFileSync(`/proc/${p}/status`, 'utf8').match(/^VmRSS:\s+(\d+)/m)?.[1] || 0); } catch { /* selesai */ } }
        }
        ramCache = { at: Date.now(), mb: Math.round(kb / 1024) };
        return ramCache.mb;
    }
    function ramBebas(): number {
        try { const m = fs.readFileSync('/proc/meminfo', 'utf8').match(/^MemAvailable:\s+(\d+)/m); if (m) return Math.round(Number(m[1]) / 1024); } catch { /* */ }
        return Math.round(os.freemem() / 1048576);
    }
    const info = () => {
        const u = ukuran();
        const popup = mode === 'layar' ? jendelaLain.length > 0 : !!aktif && halaman.length > 1 && aktif !== halaman[0];
        return {
            status, galat, persen, mode, url: st.url, ukuran: st.ukuran, jeda: st.jeda, terbuka: st.terbuka, lebar: u.w, tinggi: u.h,
            judul: mode === 'layar' ? judul : aktif?.judul || halaman[0]?.judul || '', popup,
            ram: { chrome: ramChrome(), bebas: ramBebas(), total: Math.round(os.totalmem() / 1048576) },
            klik: { ...klikSt(), jalan: klikJalan }
        };
    };

    /* ── Rute ── */
    const r = (fn: (req: Request) => any) => async (req: Request, res: Response) => {
        try { res.json({ ok: true, ...(await fn(req)) }); } catch (e: any) { res.status(400).json({ ok: false, error: String(e?.message || e) }); }
    };
    function rapikanUrl(x: unknown): string {
        let u = String(x || '').trim(); if (!u) throw new Error('Isi alamat websitenya dulu.');
        if (!/^[a-z][a-z0-9+.-]*:/i.test(u)) u = `https://${u}`;
        let p: URL; try { p = new URL(u); } catch { throw new Error('Alamat website tidak valid.'); }
        if (!['http:', 'https:'].includes(p.protocol)) throw new Error('Hanya alamat http/https yang bisa dibuka.');
        return p.toString().slice(0, 2000);
    }
    const siap = () => { if (status !== 'jalan' || !proses) throw new Error('Tab belum terbuka.'); if (st.jeda) throw new Error('Tab sedang diistirahatkan. Tekan Jalankan lagi dulu.'); };
    const utama = () => { const h = halaman[0]; if (!cdp || !h) throw new Error('Tab belum terbuka.'); return h; };
    async function pergi(url: string) {
        if (mode === 'layar') { await keUtama('ctrl+l'); await xd(['type', '--delay', '4', '--', url]); await xd(['key', 'Return']); }
        else { await cdp!.kirim('Page.navigate', { url }, utama().sesi); await aktifkan(utama()); }
    }
    const B = '/api/kantor/browser-idle';

    app.get(B, requireToken, r(() => info()));
    app.post(`${B}/buka`, requireToken, r(async (req) => {
        if (req.body?.url) st.url = rapikanUrl(req.body.url);
        st.terbuka = true; st.jeda = false; restart.length = 0; simpan();
        if (adaBeban()) { status = 'mengalah'; return info(); }
        if (!proses) { void mulai(); await tidur(300); }
        else if (req.body?.url && status === 'jalan') await pergi(st.url);
        return info();
    }));
    app.post(`${B}/tutup`, requireToken, r(() => { st.terbuka = false; st.jeda = false; simpan(); status = 'tutup'; galat = ''; hentikan(); bingkai = null; return info(); }));
    app.post(`${B}/pergi`, requireToken, r(async (req) => {
        st.url = rapikanUrl(req.body?.url); simpan();
        if (!proses) { st.terbuka = true; simpan(); void mulai(); return info(); }
        siap(); await pergi(st.url); return info();
    }));
    app.post(`${B}/muat-ulang`, requireToken, r(async () => { siap(); if (mode === 'layar') await keUtama('F5'); else await cdp!.kirim('Page.reload', {}, (aktif || utama()).sesi); return info(); }));
    app.post(`${B}/kembali`, requireToken, r(async () => {
        siap();
        if (mode === 'layar') { await keUtama('alt+Left'); return info(); }
        const h = aktif || utama(), riw = await cdp!.kirim('Page.getNavigationHistory', {}, h.sesi);
        const e = riw.entries?.[riw.currentIndex - 1]; if (e) await cdp!.kirim('Page.navigateToHistoryEntry', { entryId: e.id }, h.sesi);
        return info();
    }));
    app.post(`${B}/tutup-popup`, requireToken, r(async () => {
        siap();
        if (mode === 'layar') {
            const w = jendelaLain[jendelaLain.length - 1];
            if (w) { await xd(['windowfocus', '--sync', w]).catch(() => {}); await xd(['key', '--clearmodifiers', 'ctrl+w']).catch(() => {}); await tidur(400); await cekJendela(); }
        } else { const h = aktif; if (cdp && h && h !== halaman[0]) await cdp.kirim('Target.closeTarget', { targetId: h.targetId }).catch(() => {}); }
        return info();
    }));
    app.post(`${B}/jeda`, requireToken, r(async (req) => { if (status !== 'jalan') throw new Error('Tab belum terbuka.'); st.jeda = !!req.body?.jeda; simpan(); await bekukan(st.jeda); return info(); }));
    app.post(`${B}/ukuran`, requireToken, r(async (req) => {
        st.ukuran = req.body?.ukuran === 'hp' ? 'hp' : 'laptop'; simpan();
        if (mode === 'layar') {
            hentikanRekam(); bingkai = null;
            if (jendelaUtama) { const u = ukuran(); await xd(['windowsize', jendelaUtama, String(u.w), String(u.h)]).catch(() => {}); }
        } else {
            for (const h of halaman) await siapkanHalaman(h);
            if (siaran && aktif) { siaran = false; await cdp?.kirim('Page.stopScreencast', {}, aktif.sesi).catch(() => {}); }
        }
        await aturSiaran(); return info();
    }));
    /** Gambar layar terbaru. ?setelah=N → menunggu (maks 15 dtk) sampai ada gambar yang lebih baru. */
    app.get(`${B}/layar`, requireToken, async (req: Request, res: Response) => {
        penontonSampai = Date.now() + 8000;
        void aturSiaran();
        const setelah = Number(req.query.setelah) || 0;
        if (nomor <= setelah && status === 'jalan' && !st.jeda) {
            await new Promise<void>((ok) => { const t = setTimeout(ok, 15_000); penunggu.push(() => { clearTimeout(t); ok(); }); });
        }
        if (!bingkai) { res.status(204).end(); return; }
        const u = ukuran();
        res.set({ 'Content-Type': 'image/jpeg', 'Cache-Control': 'no-store', 'X-Nomor': String(nomor), 'X-Lebar': String(u.w), 'X-Tinggi': String(u.h), 'Access-Control-Expose-Headers': 'X-Nomor, X-Lebar, X-Tinggi' });
        res.send(bingkai);
    });
    /** Klik, gulir, dan ketikan dari aplikasi. Isinya tidak dicatat (bisa berisi kata sandi). */
    let antreXdo: Promise<unknown> = Promise.resolve();

    /* ── Klik otomatis ── */
    const klikSt = (): AturKlik => (st.klik ||= { titik: [], menit: 5, aktif: false, ukuran: st.ukuran, terakhir: 0, berikutnya: 0, catatan: '' });
    let klikJalan = false;
    async function klikDi(fx: number, fy: number) {
        const u = ukuran(), x = Math.round(Math.max(0, Math.min(1, fx)) * (u.w - 1)), y = Math.round(Math.max(0, Math.min(1, fy)) * (u.h - 1));
        if (mode === 'layar') {
            const t = antreXdo.then(() => xd(['mousemove', String(x), String(y), 'click', '1'])); antreXdo = t.catch(() => {}); await t;
        } else {
            const h = aktif; if (!cdp || !h) throw new Error('Tab belum terbuka.');
            await cdp.kirim('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y }, h.sesi);
            await cdp.kirim('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 }, h.sesi);
            await cdp.kirim('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 }, h.sesi);
        }
    }
    /** Menjalankan urutan klik sekali. Berhenti di tengah kalau tab ditutup/dijeda. */
    async function jalankanKlik(): Promise<string> {
        const k = klikSt();
        if (!k.titik.length) return 'Belum ada titik klik.';
        if (status !== 'jalan' || !proses) return 'Dilewati: tab tidak sedang berjalan.';
        if (st.jeda) return 'Dilewati: tab sedang diistirahatkan.';
        if (k.ukuran !== st.ukuran) return `Dilewati: titik klik diatur untuk ukuran ${k.ukuran === 'hp' ? 'HP' : 'Laptop'}, sekarang ukuran ${st.ukuran === 'hp' ? 'HP' : 'Laptop'}.`;
        if (klikJalan) return 'Urutan klik masih berjalan.';
        klikJalan = true;
        try {
            for (let i = 0; i < k.titik.length; i++) {
                if (status !== 'jalan' || st.jeda || !proses) return `Berhenti di klik ke-${i + 1}: tab tidak berjalan.`;
                const t = k.titik[i];
                await klikDi(t.x, t.y);
                if (i < k.titik.length - 1) await tidur(Math.max(0.2, Math.min(600, t.jeda || 1)) * 1000);
            }
            return `${k.titik.length} klik berhasil.`;
        } catch (e: any) { return `Gagal: ${String(e?.message || e).slice(0, 120)}`; }
        finally { klikJalan = false; }
    }
    setInterval(() => {
        const k = st.klik; if (!k?.aktif || klikJalan || Date.now() < k.berikutnya) return;
        k.berikutnya = Date.now() + Math.max(1, k.menit) * 60_000;
        void jalankanKlik().then((c) => { k.terakhir = Date.now(); k.catatan = c; simpan(); });
    }, 5000).unref();
    app.post(`${B}/klik`, requireToken, r((req) => {
        const k = klikSt(), b = req.body || {};
        if (Array.isArray(b.titik)) {
            k.titik = b.titik.slice(0, 5).map((t: any) => ({ x: Math.max(0, Math.min(1, Number(t?.x) || 0)), y: Math.max(0, Math.min(1, Number(t?.y) || 0)), jeda: Math.max(0.2, Math.min(600, Number(t?.jeda) || 1)) }));
            k.ukuran = st.ukuran;
        }
        if (b.menit !== undefined) { const m = Number(b.menit); if (!(m >= 1 && m <= 1440)) throw new Error('Jadwal harus antara 1 dan 1440 menit.'); k.menit = Math.round(m * 10) / 10; if (k.aktif) k.berikutnya = Date.now() + k.menit * 60_000; }
        if (b.aktif !== undefined) {
            k.aktif = !!b.aktif;
            if (k.aktif && !k.titik.length) { k.aktif = false; throw new Error('Atur titik klik dulu.'); }
            if (k.aktif) { k.berikutnya = Date.now() + 3000; k.catatan = ''; }
        }
        simpan(); return info();
    }));
    app.post(`${B}/klik/coba`, requireToken, r(async () => {
        const c = await jalankanKlik(), k = klikSt(); k.terakhir = Date.now(); k.catatan = c; simpan();
        return info();
    }));
    app.post(`${B}/input`, requireToken, r(async (req) => {
        siap();
        penontonSampai = Date.now() + 8000;
        const ev: any[] = Array.isArray(req.body?.ev) ? req.body.ev.slice(0, 60) : [];
        if (mode === 'layar') {
            const daftar = perintahXdo(ev); if (!daftar.length) return {};
            // Berurutan, supaya tekan/lepas dan ketikan tidak tertukar.
            antreXdo = antreXdo.then(async () => { for (const arg of daftar) await xd(arg, 20_000).catch(() => {}); });
            await antreXdo; return {};
        }
        const c = cdp, h = aktif; if (!c || !h) throw new Error('Tab belum terbuka.');
        const u = ukuran();
        for (const e of ev) {
            const x = Math.max(0, Math.min(1, Number(e.x) || 0)) * u.w, y = Math.max(0, Math.min(1, Number(e.y) || 0)) * u.h;
            const mod = Number(e.mod) & 15, tombol = e.tombol === 'right' ? 'right' : 'left';
            if (e.t === 'tekan' || e.t === 'lepas' || e.t === 'gerak') {
                const type = e.t === 'tekan' ? 'mousePressed' : e.t === 'lepas' ? 'mouseReleased' : 'mouseMoved';
                await c.kirim('Input.dispatchMouseEvent', { type, x, y, button: e.t === 'gerak' ? (e.tahan ? tombol : 'none') : tombol, buttons: e.t === 'lepas' ? 0 : e.t === 'tekan' || e.tahan ? (tombol === 'right' ? 2 : 1) : 0, clickCount: e.t === 'gerak' ? 0 : 1, modifiers: mod }, h.sesi).catch(() => {});
            } else if (e.t === 'roda') {
                await c.kirim('Input.dispatchMouseEvent', { type: 'mouseWheel', x, y, deltaX: Math.max(-3000, Math.min(3000, Number(e.dx) || 0)), deltaY: Math.max(-3000, Math.min(3000, Number(e.dy) || 0)), modifiers: mod }, h.sesi).catch(() => {});
            } else if (e.t === 'teks') {
                const t = String(e.teks || '').slice(0, 500); if (t) await c.kirim('Input.insertText', { text: t }, h.sesi).catch(() => {});
            } else if (e.t === 'kunci') {
                const key = String(e.key || '').slice(0, 20); if (!key) continue;
                const k = KODE[key], cetak = key.length === 1 && !(mod & 6);
                const vk = k ? k[0] : key.length === 1 ? key.toUpperCase().charCodeAt(0) : 0;
                const code = k ? k[1] : /^[a-z]$/i.test(key) ? `Key${key.toUpperCase()}` : /^\d$/.test(key) ? `Digit${key}` : '';
                await c.kirim('Input.dispatchKeyEvent', { type: cetak ? 'keyDown' : 'rawKeyDown', key, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk, modifiers: mod, ...(cetak ? { text: key, unmodifiedText: key } : key === 'Enter' ? { text: '\r', unmodifiedText: '\r' } : {}) }, h.sesi).catch(() => {});
                await c.kirim('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk, modifiers: mod }, h.sesi).catch(() => {});
            }
        }
        return {};
    }));
}
