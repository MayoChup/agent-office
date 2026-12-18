import { buktiAlasan } from './ujimundur';
import { sumberOk, sumberGagal } from './statusSumber';
import fs from 'fs';
import { PresetAi, aturanDari, maskTeknikal, maskFundamental } from './presetAi';
import path from 'path';
import { Ekstra, Berita, Orang, ekstra, skorTeknikal, skorFundamental, skorBerita, skorWhales, gabung, bobot, proyeksi, Proyeksi, ambilBerita, ambilOrangDalam, bacaLaporanSari, Faktor, label, labelGabung, ambilBeritaIdx, umpanCnbcIndonesia, type Asing } from './skor';

/**
 * Penyaring saham AS (S&P 500 + watchlist) — data GRATIS, dihitung di VPS tanpa AI:
 *  - Fundamental (mingguan): laporan resmi SEC (XBRL "frames"): laba, pendapatan, ekuitas, aset, utang, jumlah saham.
 *    → ROE, ROA, PBV, PER, DER, margin laba, pertumbuhan pendapatan, kapitalisasi pasar.
 *  - Teknikal (tiap sesi): harga harian Yahoo 1 tahun → MA, RSI, MACD, golden/death cross, double top/bottom,
 *    breakout 52 minggu, lonjakan volume.
 */

import { DataIdx, fundamentalIdx, asingBersih, INDEKS_IDX } from './idxData';
import { daftarIdx, sektorIdx, simbolIdx, kodeIdx } from './idx';
import { UA, yahooChart, hargaHarian, hargaHarianPanjang, statusHarga, cnbcChart, simbolIdxAtauIndeks, type Bar } from './harga';
import { hitungInd, Ind, Fund, PRESET, evaluasi } from './preset';
import { fundamentalNasdaq } from './nasdaq';
import { bacaModel, hModel, skorModel, statusModel } from './bobot';
import { BeritaTerkait, gabungBerita } from './beritaTerkait';
import { cekDiskon, cekAmbilUntung, type Diskon } from './diskon';
import { petaMedian, skorFundamentalRelatif, relatifAktif, type Kelompok } from './fundRelatif';
export { yahooChart, statusHarga };
const SEC_UA = 'KantorRico research kantor-rico@users.noreply.github.com';
const SP500_CSV = 'https://raw.githubusercontent.com/datasets/s-and-p-500-companies/main/data/constituents.csv';

export type Fundamental = { roe: number | null; roa: number | null; pbv: number | null; per: number | null; der: number | null; npm: number | null; revGrowth: number | null; mcap: number | null; tahun: string } & Partial<Fund>;
export interface Sinyal {
    goldenCross: number | null; deathCross: number | null; // berapa hari lalu
    doubleTop: 'terbentuk' | 'terkonfirmasi' | null; doubleBottom: 'terbentuk' | 'terkonfirmasi' | null;
    breakout52: boolean; dekat52Low: boolean; rsiOversold: boolean; rsiOverbought: boolean;
    macdBullish: number | null; macdBearish: number | null; diAtasMa200: boolean; volumeSpike: boolean; tren: 'naik' | 'turun' | 'datar';
    /** MACD di atas garis sinyal sekarang? & berapa hari sejak terakhir memotong (maks 120). */
    macdAtas?: boolean | null; macdHari?: number | null;
    /** Harga tertinggi & terendah 52 minggu (penutupan). */
    hi52?: number | null; lo52?: number | null;
}
export interface Baris {
    s: string; nama: string; sektor: string; harga: number; chg1d: number; chg1m: number; chg3m: number; chg1y: number;
    rsi: number | null; ma50: number | null; ma200: number | null; volX: number; sinyal: Sinyal; f: Fundamental | null;
    x?: Ekstra; vol?: number; ind?: Ind;
    industri?: string; mcap?: number | null; // mcap: juta USD (dari Nasdaq; cadangan dari SEC)
    /** Di luar S&P 500: 'ADR' (perusahaan asing di bursa AS), 'non-S&P' (daftar pilihan/watchlist), atau 'luas' (semua saham AS ≥ $2 miliar). */
    luar?: string;
}
/** Calon semesta luas dari Nasdaq screener (kapitalisasi ≥ $2 miliar, harga ≥ $5, cukup ramai). */
export interface CalonLuas { s: string; nama: string; sektor: string; industri: string; mcap: number }
export interface InfoSemesta { at: number; sp: number; pilihan: number; luas: number; calon: number; tipis: number; batasMcap: number }
interface StatusLangkah { at: number; n: number; galat: string }
interface Spark { s: string; tgl: string[]; c: number[]; ma50: (number | null)[]; ma200: (number | null)[] }
interface Simpanan { baris: Baris[]; teknikalSesi: string; teknikalAt: number; fundamentalAt: number; gagal: string[]; berita?: Record<string, Berita>; beritaAt?: number; orang?: Record<string, Orang>; tape?: Array<{ s: string; nama: string; harga: number; chg: number }>; galatAt?: number; status?: Record<string, StatusLangkah>; spyC?: number; luas?: { at: number; list: CalonLuas[] }; semesta?: InfoSemesta; fundCoba?: Record<string, number> }

/* ── Indikator ─────────────────────────────────────────────── */
export function sma(x: number[], n: number): (number | null)[] {
    const out: (number | null)[] = []; let sum = 0;
    for (let i = 0; i < x.length; i++) { sum += x[i]; if (i >= n) sum -= x[i - n]; out.push(i >= n - 1 ? sum / n : null); }
    return out;
}
function ema(x: number[], n: number): number[] {
    const k = 2 / (n + 1); const out: number[] = [];
    x.forEach((v, i) => out.push(i === 0 ? v : v * k + out[i - 1] * (1 - k)));
    return out;
}
export function rsi(c: number[], n = 14): number | null {
    if (c.length <= n) return null;
    let g = 0, l = 0;
    for (let i = 1; i <= n; i++) { const d = c[i] - c[i - 1]; if (d >= 0) g += d; else l -= d; }
    g /= n; l /= n;
    for (let i = n + 1; i < c.length; i++) { const d = c[i] - c[i - 1]; g = (g * (n - 1) + Math.max(d, 0)) / n; l = (l * (n - 1) + Math.max(-d, 0)) / n; }
    return l === 0 ? 100 : 100 - 100 / (1 + g / l);
}
function crossAgo(a: (number | null)[], b: (number | null)[], up: boolean, within: number): number | null {
    for (let k = 0; k < within; k++) {
        const i = a.length - 1 - k;
        if (i < 1) break;
        const a0 = a[i - 1], b0 = b[i - 1], a1 = a[i], b1 = b[i];
        if (a0 == null || b0 == null || a1 == null || b1 == null) continue;
        if (up ? a0 <= b0 && a1 > b1 : a0 >= b0 && a1 < b1) return k;
    }
    return null;
}
/** Double top / bottom sederhana: dua puncak (lembah) setara ±3%, berjarak ≥10 hari, dipisah koreksi ≥5%. */
export function polaGanda(c: number[], atas: boolean): 'terbentuk' | 'terkonfirmasi' | null {
    const n = c.length, w = 5, start = Math.max(w, n - 120);
    const piv: number[] = [];
    for (let i = start; i < n - w; i++) {
        const win = c.slice(i - w, i + w + 1);
        if (c[i] === (atas ? Math.max(...win) : Math.min(...win))) piv.push(i);
    }
    if (piv.length < 2) return null;
    const p2 = piv[piv.length - 1];
    if (n - 1 - p2 > 40) return null;
    for (let j = piv.length - 2; j >= 0; j--) {
        const p1 = piv[j];
        if (p2 - p1 < 10) continue;
        const v1 = c[p1], v2 = c[p2];
        if (Math.abs(v1 - v2) / Math.max(v1, v2) > 0.03) continue;
        const mid = c.slice(p1, p2 + 1);
        const neck = atas ? Math.min(...mid) : Math.max(...mid);
        const lebar = atas ? 1 - neck / Math.max(v1, v2) : neck / Math.min(v1, v2) - 1;
        if (lebar < 0.05) continue;
        const now = c[n - 1];
        if (atas ? now < neck : now > neck) return 'terkonfirmasi';
        if (atas ? now < v2 * 0.97 : now > v2 * 1.03) return 'terbentuk';
        return null;
    }
    return null;
}

/** MACD sekarang di atas/bawah garis sinyal, hari sejak potongan terakhir, dan rentang 52 minggu (dari penutupan). */
export function sinyalTambahan(c: number[]) {
    const n = c.length;
    const e26 = ema(c, 26), macd = ema(c, 12).map((x, i) => x - e26[i]), sig = ema(macd, 9);
    const at = n > 35 ? macd[n - 1] > sig[n - 1] : null;
    let hari: number | null = null;
    if (at != null) for (let k = 1; k <= Math.min(120, n - 36); k++) { if ((macd[n - 1 - k] > sig[n - 1 - k]) !== at) { hari = k - 1; break; } }
    const th = c.slice(Math.max(0, n - 252));
    return { macdAtas: at, macdHari: hari, hi52: th.length > 100 ? +Math.max(...th).toFixed(2) : null, lo52: th.length > 100 ? +Math.min(...th).toFixed(2) : null };
}

export function analisis(c: number[], v: number[]) {
    const n = c.length;
    const m20 = sma(c, 20), m50 = sma(c, 50), m200 = sma(c, 200);
    const e26 = ema(c, 26);
    const macd = ema(c, 12).map((x, i) => x - e26[i]);
    const sig = ema(macd, 9);
    const r = rsi(c);
    const prior = c.slice(Math.max(0, n - 252), n - 1);
    const avgV = v.slice(Math.max(0, n - 21), n - 1).reduce((a, x) => a + x, 0) / Math.max(1, Math.min(20, n - 1));
    const last = c[n - 1], ma50 = m50[n - 1], ma200 = m200[n - 1];
    const slope = ma50 != null && m50[n - 21] != null ? ma50 / (m50[n - 21] as number) - 1 : 0;
    const sinyal: Sinyal = {
        goldenCross: crossAgo(m50, m200, true, 10),
        deathCross: crossAgo(m50, m200, false, 10),
        doubleTop: polaGanda(c, true),
        doubleBottom: polaGanda(c, false),
        breakout52: prior.length > 100 && last >= Math.max(...prior),
        dekat52Low: prior.length > 100 && last <= Math.min(...prior) * 1.03,
        rsiOversold: r != null && r < 30,
        rsiOverbought: r != null && r > 70,
        macdBullish: crossAgo(macd, sig, true, 5),
        macdBearish: crossAgo(macd, sig, false, 5),
        diAtasMa200: ma200 != null && last > ma200,
        volumeSpike: avgV > 0 && v[n - 1] >= avgV * 2,
        ...sinyalTambahan(c),
        tren: ma50 != null && ma200 != null && last > ma50 && ma50 > ma200 && slope > 0.01 ? 'naik' : ma50 != null && ma200 != null && last < ma50 && ma50 < ma200 && slope < -0.01 ? 'turun' : 'datar'
    };
    const pct = (k: number) => (n > k ? +((last / c[n - 1 - k] - 1) * 100).toFixed(2) : 0);
    return { sinyal, rsi: r != null ? +r.toFixed(1) : null, ma20: m20[n - 1], ma50, ma200, m50, m200, chg1d: pct(1), chg1m: pct(21), chg3m: pct(63), chg1y: pct(Math.min(n - 1, 251)), volX: avgV ? +(v[n - 1] / avgV).toFixed(2) : 1 };
}

/* ── Pengambil data ─────────────────────────────────────────── */
async function harian(s: string) {
    const { rows, nama } = await hargaHarian(s);
    if (rows.length < 60) throw new Error('data kurang');
    const col = (k: string) => rows.map((x: any) => x[k]) as number[];
    return { tgl: col('t') as unknown as string[], o: col('o'), h: col('h'), l: col('l'), c: col('c'), v: col('v'), nama };
}

/** Nama pendek emiten untuk mencocokkan judul berita (kode saja sering tidak disebut). */
const ALIAS_IDX: Record<string, string[]> = {
    BBCA: ['BCA'], BBRI: ['BRI'], BMRI: ['Bank Mandiri'], BBNI: ['BNI'], BBTN: ['BTN'], TLKM: ['Telkom'], ASII: ['Astra International'], GOTO: ['GoTo'], UNVR: ['Unilever Indonesia'],
    ANTM: ['Antam'], INDF: ['Indofood Sukses'], ICBP: ['Indofood CBP'], KLBF: ['Kalbe'], PGAS: ['PGN'], PTBA: ['Bukit Asam'], ADRO: ['Alamtri', 'Adaro Energy'], AADI: ['Adaro Andalan'],
    ADMR: ['Adaro Minerals'], AMMN: ['Amman Mineral'], AMRT: ['Alfamart'], ISAT: ['Indosat'], EXCL: ['XLSmart', 'XL Axiata'], INCO: ['Vale Indonesia'], MDKA: ['Merdeka Copper'], MBMA: ['Merdeka Battery'],
    UNTR: ['United Tractors'], CPIN: ['Charoen Pokphand'], JPFA: ['Japfa'], SMGR: ['Semen Indonesia'], TPIA: ['Chandra Asri'], BRPT: ['Barito Pacific'], MEDC: ['Medco'], JSMR: ['Jasa Marga'],
    INKP: ['Indah Kiat'], BUKA: ['Bukalapak'], ARTO: ['Bank Jago'], EMTK: ['Emtek'], TOWR: ['Sarana Menara'], GGRM: ['Gudang Garam'], MYOR: ['Mayora'], ACES: ['Aspirasi Hidup', 'Ace Hardware'],
    MAPA: ['MAP Aktif'], ERAA: ['Erajaya'], SCMA: ['Surya Citra'], BSDE: ['Bumi Serpong'], CTRA: ['Ciputra'], PWON: ['Pakuwon'], ITMG: ['Indo Tambangraya'], HRUM: ['Harum Energy'], INDY: ['Indika'], BUMI: ['Bumi Resources']
};
function aliasIdx(kode: string, nama: string): string[] {
    const bersih = String(nama || '').replace(/^PT\.?\s+/i, '').replace(/\s*(Tbk\.?|\(Persero\))\s*/gi, ' ').trim();
    return Array.from(new Set([...(ALIAS_IDX[kode] || []), ...(bersih && bersih.toUpperCase() !== kode && bersih.length >= 6 ? [bersih] : [])]));
}

let secGalat = '';
/** Galat SEC terakhir (untuk diagnosa uji mundur fundamental lampau). */
export const galatSec = () => secGalat;
export async function secJson(url: string): Promise<any | null> {
    try {
        const res = await fetch(url, { headers: { 'User-Agent': SEC_UA, Accept: 'application/json' }, signal: AbortSignal.timeout(30_000) });
        if (!res.ok) { if (res.status !== 404) { secGalat = `SEC HTTP ${res.status}${res.status === 403 || res.status === 429 ? ' (server diblokir/dibatasi SEC)' : ''}`; sumberGagal('SEC', secGalat); } else sumberOk('SEC'); return null; }
        sumberOk('SEC'); return await res.json();
    } catch (e: any) { secGalat = `SEC tidak bisa dihubungi (${e?.cause?.code || e?.name || e?.message || e})`; sumberGagal('SEC', secGalat); return null; }
}

/** Kapitalisasi pasar semua saham AS dalam SATU permintaan (Nasdaq screener). */
export async function kapNasdaq(): Promise<Map<string, { mcap: number; industri: string; nama: string; sektor: string; harga: number; vol: number }>> {
    const res = await fetch('https://api.nasdaq.com/api/screener/stocks?tableonly=true&limit=25&offset=0&download=true', { headers: { 'User-Agent': UA, Accept: 'application/json, text/plain, */*', Origin: 'https://www.nasdaq.com', Referer: 'https://www.nasdaq.com/' }, signal: AbortSignal.timeout(60_000) });
    if (!res.ok) throw new Error(`Nasdaq screener HTTP ${res.status}`);
    const rows = ((await res.json()) as any)?.data?.rows;
    if (!Array.isArray(rows) || !rows.length) throw new Error('Nasdaq screener: kosong');
    const m = new Map<string, { mcap: number; industri: string; nama: string; sektor: string; harga: number; vol: number }>();
    const angka = (x: any) => Number(String(x ?? '').replace(/[$,%\s]/g, ''));
    for (const r of rows) {
        const mc = angka(r.marketCap);
        if (r.symbol && Number.isFinite(mc) && mc > 0) m.set(String(r.symbol).trim().toUpperCase().replace(/[/.^]/g, '-'), { mcap: mc, industri: String(r.industry || ''), nama: String(r.name || '').trim(), sektor: String(r.sector || '').trim(), harga: angka(r.lastsale), vol: angka(r.volume) });
    }
    return m;
}

/** Batas semesta luas: kapitalisasi minimal (USD). */
export const BATAS_MCAP_LUAS = 2e9;
/** Sektor versi Nasdaq → nama sektor kantor (sama dengan GICS supaya pengelompokan tetap satu). */
const SEKTOR_NASDAQ: Record<string, string> = {
    Technology: 'Teknologi', 'Health Care': 'Kesehatan', Finance: 'Keuangan', 'Consumer Discretionary': 'Konsumen sekunder', 'Consumer Staples': 'Konsumen primer',
    Industrials: 'Industri', Energy: 'Energi', Utilities: 'Utilitas', 'Real Estate': 'Properti', 'Basic Materials': 'Bahan baku', Telecommunications: 'Komunikasi', Miscellaneous: 'Lainnya'
};
/** Nama perusahaan tanpa keterangan kelas saham & badan hukum — untuk membuang kelas ganda (GOOG/GOOGL, BRK-A/BRK-B). */
export function namaDasar(n: string): string {
    return n.toLowerCase().replace(/\(.*?\)/g, ' ')
        .replace(/\b(class [a-z]|series [a-z0-9]+|common stock|ordinary shares?|capital stock|american depositary shares?|depositary shares?|sponsored|adr|ads|subordinate voting shares?|voting shares?|shares?)\b/g, ' ')
        .replace(/\b(inc|incorporated|corp|corporation|co|company|ltd|limited|plc|n\.?v|s\.?a|ag|se|holdings?|group|the)\b\.?/g, ' ')
        .replace(/[^a-z0-9]+/g, ' ').trim();
}
/**
 * Pilih calon semesta luas dari baris Nasdaq: saham biasa (bukan waran/hak/unit/preferen/obligasi/reksa dana),
 * kapitalisasi ≥ $2 miliar, harga ≥ $5, nilai transaksi hari itu ≥ $2 juta. Kelas ganda: ambil yang paling ramai.
 */
export function pilihLuas(kap: Map<string, { mcap: number; industri: string; nama: string; sektor: string; harga: number; vol: number }>): CalonLuas[] {
    const BUKAN = /\b(warrants?|rights?|units?|preferred|preference|notes? due|debentures?|subordinated|fixed[- ]to[- ]floating|fund|etf|etn|closed[- ]end|trust preferred|when issued)\b|%/i;
    const kand = Array.from(kap.entries())
        .filter(([s, k]) => /^[A-Z]{1,5}(-[A-Z])?$/.test(s) && k.mcap >= BATAS_MCAP_LUAS && k.harga >= 5 && k.harga * k.vol >= 2e6 && k.nama && !BUKAN.test(k.nama))
        .sort((a, b) => b[1].harga * b[1].vol - a[1].harga * a[1].vol);
    const out: CalonLuas[] = [], namaAda = new Set<string>();
    for (const [s, k] of kand) {
        const nd = namaDasar(k.nama);
        if (nd && namaAda.has(nd)) continue;
        if (nd) namaAda.add(nd);
        const nama = k.nama.replace(/\s+(Class [A-Z] )?(Common Stock|Ordinary Shares?|American Depositary Shares?.*|Common Shares?|Capital Stock)\b.*$/i, '').trim() || k.nama;
        out.push({ s, nama, sektor: SEKTOR_NASDAQ[k.sektor] || (k.sektor ? k.sektor : 'Lainnya'), industri: k.industri, mcap: Math.round(k.mcap / 1e6) });
    }
    return out.sort((a, b) => b.mcap - a.mcap);
}
/** Satu konsep untuk semua perusahaan dalam satu periode → Map<CIK, nilai>. */
export async function frame(tax: string, konsep: string, unit: string, periode: string): Promise<Map<number, number>> {
    const j = await secJson(`https://data.sec.gov/api/xbrl/frames/${tax}/${konsep}/${unit}/${periode}.json`);
    const m = new Map<number, number>();
    for (const d of j?.data || []) if (Number.isFinite(d.val)) m.set(Number(d.cik), Number(d.val));
    await new Promise((r) => setTimeout(r, 250)); // sopan ke SEC (maks 10 permintaan/detik)
    return m;
}

export class Screener {
    private file: string;
    private sparkDir: string;
    private st: Simpanan;
    sibuk: '' | 'teknikal' | 'fundamental' | 'berita' = '';
    progres = '';

    private fileBobot: string;
    /** Berita terkait (global/tidak langsung) — dipasang dari index.ts. */
    terkait?: BeritaTerkait;
    bersihkanCache() { this.cacheData.clear(); }
    private dataDirS: string;
    /** Hasil uji tanding terakhir (dibaca dari berkas uji mundur, dicache per waktu ubah). */
    private tanding: { m: number; pantulUnggul: boolean } = { m: -1, pantulUnggul: false };
    pantulTerbukti(): boolean {
        if (this.pasar === 'idx') return false; // uji tanding pantul baru ada untuk saham AS
        try {
            const f = path.join(this.dataDirS, 'ujimundur.json'), m = fs.statSync(f).mtimeMs;
            if (m !== this.tanding.m) {
                const t = JSON.parse(fs.readFileSync(f, 'utf8'))?.tanding;
                const p = t?.pantulNaik, a = t?.arusNaik;
                this.tanding = { m, pantulUnggul: !!(p?.unggulTerbukti && (!a || p.vsSpyPerBulan > a.vsSpyPerBulan)) };
            }
        } catch { this.tanding = { m: -1, pantulUnggul: false }; }
        return this.tanding.pantulUnggul;
    }
    /** 'us' = saham AS (bawaan), 'idx' = Bursa Efek Indonesia (data dari Agen Studio di laptop). */
    readonly pasar: 'us' | 'idx';
    private dataIdx?: DataIdx;
    private get idx() { return this.pasar === 'idx'; }
    private get acuan() { return this.idx ? '^JKSE' : 'SPY'; }
    constructor(dataDir: string, private watchlist: () => string[], private deskDir = '', opsi: { pasar?: 'us' | 'idx'; dataIdx?: DataIdx } = {}) {
        this.pasar = opsi.pasar || 'us'; this.dataIdx = opsi.dataIdx;
        this.dataDirS = dataDir;
        this.presetAi = new PresetAi(dataDir);
        // IDX: bobot teknikal dari data saham AS tidak dipakai (perilaku pasar berbeda) — sampai dilatih ulang dengan data IDX.
        this.fileBobot = path.join(dataDir, this.pasar === 'idx' ? 'bobot-teknikal-idx.json' : 'bobot-teknikal.json');
        const dir = path.join(dataDir, this.pasar === 'idx' ? 'screener-idx' : 'screener');
        fs.mkdirSync(path.join(dir, 'spark'), { recursive: true });
        this.file = path.join(dir, 'data.json');
        this.sparkDir = path.join(dir, 'spark');
        try { this.st = JSON.parse(fs.readFileSync(this.file, 'utf8')); } catch { this.st = { baris: [], teknikalSesi: '', teknikalAt: 0, fundamentalAt: 0, gagal: [] }; }
        // Data lama (sebelum ada MACD/rentang 52 minggu) → lengkapi dari harga tersimpan, tanpa menunggu sesi bursa berikutnya.
        let isi = 0;
        for (const b of this.st.baris) {
            if (!b.sinyal || b.sinyal.macdAtas !== undefined) continue;
            try { const j = JSON.parse(fs.readFileSync(path.join(this.sparkDir, `${b.s}.hlc.json`), 'utf8')); if (Array.isArray(j.c) && j.c.length > 40) { Object.assign(b.sinyal, sinyalTambahan(j.c)); isi++; } } catch { /* tidak ada */ }
        }
        if (isi) try { fs.writeFileSync(this.file, JSON.stringify(this.st)); } catch { /* */ }
    }
    private simpan() { fs.writeFileSync(this.file, JSON.stringify(this.st)); this.cacheData.clear(); }
    /** Hasil data() per kombinasi horison/preset — dihitung sekali, dipakai ulang sampai data berubah (maks. 2 menit). */
    private cacheData = new Map<string, { at: number; v: any }>();
    private langkah(k: string, n: number, galat: string) { this.st.status = { ...(this.st.status || {}), [k]: { at: Date.now(), n, galat } }; }

    /* ── Horison: proyeksi & skor dihitung ulang untuk H hari bursa ── */
    private seri = new Map<string, { h: number[]; l: number[]; c: number[]; o?: number[] } | null>();
    private proyCache = new Map<number, Map<string, Proyeksi | null>>();
    private seriDari(s: string) {
        if (!this.seri.has(s)) { try { this.seri.set(s, JSON.parse(fs.readFileSync(path.join(this.sparkDir, `${s}.hlc.json`), 'utf8'))); } catch { this.seri.set(s, null); } }
        return this.seri.get(s) || null;
    }
    proyeksiH(b: Baris, H: number): Proyeksi | null {
        if (H === 20 || !b.x) return b.x?.proyeksi || null;
        let m = this.proyCache.get(H);
        if (!m) { m = new Map(); this.proyCache.set(H, m); if (this.proyCache.size > 12) this.proyCache.delete(this.proyCache.keys().next().value as number); }
        if (!m.has(b.s)) { const d = this.seriDari(b.s); m.set(b.s, d ? proyeksi(d.h, d.l, d.c, b.x.atr, H) : null); }
        return m.get(b.s) || null;
    }
    /** Seri harga harian (h,l,c[,o]) untuk simulasi. */
    seriHarian(s: string) { return this.seriDari(s); }
    daftarSimbol() { return this.st.baris.map((b) => b.s); }
    /** Nama sektor & industri yang ada di semesta saham (untuk pemetaan berita terkait). */
    kelompok() {
        const hit = (k: 'sektor' | 'industri') => { const m = new Map<string, number>(); for (const b of this.st.baris) { const v = (b as any)[k]; if (v) m.set(v, (m.get(v) || 0) + 1); } return [...m.entries()].sort((a, b) => b[1] - a[1]).map(([n]) => n); };
        return { sektor: hit('sektor'), industri: hit('industri').slice(0, 70) };
    }
    /** Industri & sektor tiap saham (untuk median pembanding skor fundamental relatif). */
    kelompokSaham(): Record<string, Kelompok> { return Object.fromEntries(this.st.baris.map((b) => [b.s, { i: (b as any).industri || '', s: b.sektor || '' }])); }
    private medianCache: { kunci: number; fn: ReturnType<typeof petaMedian> } | null = null;
    /** Skor fundamental: relatif-industri kalau uji mundur terakhir membuktikannya lebih baik, selain itu skor lama. */
    private fundSkor(b: Baris): Faktor | null {
        if (!this.idx && !relatifAktif(this.dataDirS)) return skorFundamental(b);
        const kunci = this.st.baris.length * 1e13 + (this.st.fundamentalAt || 0);
        if (!this.medianCache || this.medianCache.kunci !== kunci) this.medianCache = { kunci, fn: petaMedian(this.st.baris.map((x) => ({ s: x.s, f: x.f as any, k: { i: (x as any).industri || '', s: x.sektor || '' } }))) };
        return skorFundamentalRelatif(b as any, this.medianCache.fn({ i: (b as any).industri || '', s: b.sektor || '' }));
    }
    hargaTerakhir(s: string) { return this.st.baris.find((b) => b.s === s) || null; }
    private segarkanHorison() { this.seri.clear(); this.proyCache.clear(); }

    /** Status bukti skor teknikal untuk horison H: bobot dari data (lulus uji) atau rumus lama (belum terbukti). */
    teknikalTerbukti(H: number, mode = '') {
        const hm = mode === 'scalping' ? 1 : hModel(H);
        const m = bacaModel(this.fileBobot)[hm], sm = statusModel(m);
        const uji = m ? { dari: m.uji.dari, sampai: m.uji.sampai, selisih: m.uji.baru?.selisih, lama: m.uji.lama?.selisih, galat: m.uji.baru?.galat, t: m.uji.baru?.t } : undefined;
        if (sm === 'lulus') return { terbukti: true, sumber: 'data', H: hm, latih: m!.latih, uji };
        if (sm === 'lebihBaik') return { terbukti: false, sumber: 'data-belum', H: hm, latih: m!.latih, uji, alasan: m!.uji.alasan || [] };
        return { terbukti: false, sumber: m ? 'gagal-uji' : 'belum-diuji', H: hm, alasan: m?.uji?.alasan || [] };
    }
    private teknikalDasar(b: Baris, H: number, mode: string, pr: Proyeksi | null): Faktor {
        const hm = mode === 'scalping' ? 1 : hModel(H);
        const m = bacaModel(this.fileBobot)[hm];
        if (statusModel(m) && b.ind) return skorModel({ ...b }, b.ind, m);
        const f = skorTeknikal(b, H, pr);
        const ket = m ? `· belum terbukti: rumus teknikal untuk ±${hm} hari bursa tidak lulus uji mundur 2025–2026 — anggap sebagai gambaran grafik, bukan ramalan` : `· belum terbukti: jalankan Uji mundur untuk menguji skor teknikal horison ini`;
        return { ...f, alasan: [ket, ...f.alasan] };
    }

    /** Skor 4 faktor + gabungan untuk satu saham, untuk posisi ≤H hari bursa. */
    skor(b: Baris, sari = bacaLaporanSari(this.deskDir), H = 20, mode = '', pt = '', pf = ''): Record<string, Faktor | null> {
        const pr = this.proyeksiH(b, H);
        const f: Record<string, Faktor | null> = {
            teknikal: this.teknikalDasar(b, H, mode, pr), fundamental: this.fundSkor(b), berita: this.terkait ? gabungBerita(skorBerita(this.st.berita?.[b.s]), this.terkait.skor(b), this.terkait.atur) : skorBerita(this.st.berita?.[b.s]),
            whales: this.idx ? skorWhales(b, b.x, undefined, 0, this.asingDari(b.s)) : skorWhales(b, b.x, this.st.orang?.[b.s], sari.get(b.s) || 0)
        };
        // Preset guru aktif: skor faktor ikut kepatuhan preset (tidak harus lolos semua kriteria).
        // Tanpa preset guru = "Preset by AI": kombinasi juara dari uji mundur untuk gaya ini (kalau sudah ada).
        for (const [k, id, data] of [['teknikal', pt, b.ind], ['fundamental', pf, b.f]] as const) {
            const p = id ? PRESET.find((x) => x.id === id && x.jenis === k) : this.presetAiUntuk(k, H, b);
            if (!p) continue;
            const ev = evaluasi(p, data);
            if (ev.persen == null) continue;
            const base = f[k]?.skor ?? 0;
            const sk = Math.max(-1, Math.min(1, 0.55 * (ev.persen / 50 - 1) + 0.45 * base));
            f[k] = { skor: +sk.toFixed(2), label: label(sk), alasan: [`${ev.persen >= 50 ? '+' : '−'} preset ${p.guru} — ${p.nama}: lolos ${ev.lolos}/${ev.dinilai} kriteria (${ev.persen}%), bobot 55% dari skor ini`, ...(f[k]?.alasan || []).map((a) => (/^[+−]/.test(a) ? `${a[0]} ${a.slice(1).trim()}` : a))] };
        }
        return { semua: this.gerbang(b, gabung(f, H, mode, this.teknikalTerbukti(H, mode).terbukti)), ...f };
    }

    /** Bahan verdict per industri: fundamental + median sektor (hari ini), orang dalam, berita, aliran asing. */
    bahanVerdict(s: string) {
        const b = this.st.baris.find((x) => x.s === s); if (!b) return null;
        const sek = b.sektor || 'Lainnya';
        const sama = this.st.baris.filter((x) => (x.sektor || 'Lainnya') === sek && x.f);
        const kelompok = sama.length >= 5 ? sama : this.st.baris.filter((x) => x.f);
        const med = (k: string, ok: (v: number) => boolean = () => true) => { const a = kelompok.map((x: any) => x.f?.[k]).filter((v: any) => typeof v === 'number' && Number.isFinite(v) && ok(v)).sort((p: number, q: number) => p - q); if (a.length < 3) return null; const m = a.length >> 1; return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2; };
        const f: any = b.f || null; const br = this.st.berita?.[s];
        return {
            nama: b.nama || s, grup: sek, harga: b.harga,
            f: f ? { per: f.per ?? null, pbv: f.pbv ?? null, roe: f.roe ?? null, der: f.der ?? null, npm: f.npm ?? null, revGrowth: f.revGrowth ?? null } : null,
            med: { per: med('per', (v) => v > 0), pbv: med('pbv', (v) => v > 0), roe: med('roe'), der: med('der', (v) => v >= 0), npm: med('npm'), revGrowth: med('revGrowth'), n: kelompok.length },
            insider: this.idx ? null : (this.st.orang?.[s] || null),
            berita: br ? { skor: br.skor, n: br.n } : null,
            asing: this.idx && this.dataIdx ? this.dataIdx.asingSeri(kodeIdx(s)) : null
        };
    }
    /** Aliran asing bersih (saham IDX). */
    asingDari(s: string): Asing | null {
        if (!this.dataIdx) return null;
        return asingBersih(this.dataIdx.asingSeri(kodeIdx(s)), this.dataIdx.harga(s));
    }
    /**
     * Kesiapan data 4 indikator untuk satu saham. Sinyal Beli/Jual hanya boleh keluar kalau SEMUA siap
     * (permintaan Pak Rico, 19 Nov 2026: pernah ada sinyal terkirim padahal data fundamentalnya kosong).
     *  - teknikal: harga & indikator harian dari sesi bursa ≤5 hari lalu
     *  - fundamental: minimal 3 dari 6 rasio (ROE, PER, PBV, DER, margin, pertumbuhan pendapatan), data SEC ≤21 hari
     *  - berita: berita 7 hari sudah diambil ≤4 hari lalu (boleh nol judul = memang sepi berita)
     *  - whales: aliran dana dari volume (CMF/OBV) tersedia
     */
    kesiapan(b: Baris): string[] {
        const kini = Date.now(), kurang: string[] = [];
        if (!b.x || !b.harga || b.rsi == null || kini - (this.st.teknikalAt || 0) > 5 * 86400_000) kurang.push('teknikal');
        const f = b.f as any;
        const rasio = f ? ['roe', 'per', 'pbv', 'der', 'npm', 'revGrowth'].filter((k) => f[k] != null && Number.isFinite(+f[k])).length : 0;
        if (rasio < 3 || kini - (this.st.fundamentalAt || 0) > 21 * 86400_000) kurang.push('fundamental');
        const br = this.st.berita?.[b.s];
        if (!br || kini - (br.at || 0) > (b.luar === 'luas' ? 6 : 4) * 86400_000) kurang.push('berita'); // semesta luas: berita bergiliran tiap 2 sesi
        if (!b.x || !Number.isFinite(b.x.cmf) || !Number.isFinite(b.x.obv)) kurang.push('whales');
        return kurang;
    }
    /** Sinyal Beli/Jual dengan data belum lengkap → ditahan jadi "Tahan" (skor dipersempit ke zona Tahan, label asli disimpan). */
    private gerbang(b: Baris, g: Faktor): Faktor {
        const kurang = this.kesiapan(b);
        if (!kurang.length || g.label === 'Tahan') return { ...g, kurang };
        const sk = +(Math.sign(g.skor) * Math.min(Math.abs(g.skor), 0.14)).toFixed(2);
        return { skor: sk, label: 'Tahan', asli: g.label, skorAsli: g.skor, kurang, alasan: [`⏸ Sinyal ${g.label} ditahan: data ${kurang.join(', ')} belum siap. Sinyal baru keluar kalau teknikal, fundamental, berita & whales lengkap (skor asli ${g.skor}).`, ...g.alasan] };
    }
    /** Preset by AI sebagai objek preset biasa (kriteria = aturan kombinasi juara). null = juara masih rumus dasar. */
    readonly presetAi: PresetAi;
    private presetAiUntuk(jenis: 'teknikal' | 'fundamental', H: number, b: Baris) {
        const hm = jenis === 'teknikal' ? hModel(H) : H > 20 ? 60 : 20;
        const aturan = this.presetAi.aktif(jenis, hm); if (!aturan) return undefined;
        const A = aturanDari(jenis);
        const ctx = jenis === 'teknikal' ? (b.ind ? { ind: b.ind, b } : null) : b.f;
        const kriteria = aturan.map((key) => { const a = A.find((x) => x.k === key)!; return { t: a?.t || key, f: () => (ctx && a ? a.f(ctx as any) : null) }; });
        return { id: 'ai', jenis, nama: `Preset by AI (${aturan.length} indikator)`, guru: 'AI', ringkas: '', info: '', cocok: [], kriteria } as any;
    }
    /** Sesi bursa terakhir yang sudah dihitung (tanggal AS). */
    sesi() { return this.st.teknikalSesi || ''; }
    /** Potret sinyal harian lengkap (4 faktor + gabungan) untuk arsip: per saham & per gaya posisi H, plus kepatuhan tiap preset guru. */
    potretSinyal(HS = [1, 5, 20, 60]) {
        const sari = bacaLaporanSari(this.deskDir);
        const baris = this.st.baris.map((b) => {
            const L: Record<string, [number, string, number | null, number | null, number | null, number | null]> = {};
            const per: Record<number, Record<string, Faktor | null>> = {};
            for (const H of HS) {
                const lengkap = this.skor(b, sari, H); per[H] = lengkap;
                const sk = lengkap.semua; if (!sk) continue;
                const pr = this.proyeksiH(b, H); const tg = (n: string) => { const t = pr?.target.find((x) => x.nama === n); return t ? +t.harga.toFixed(2) : null; };
                // [skor, label, target Moderat, stop, target Konservatif, target Agresif]
                L[H] = [sk.skor, sk.label, tg('Moderat'), pr ? +pr.stop.harga.toFixed(2) : null, tg('Konservatif'), tg('Agresif')];
            }
            const g: Record<string, number> = {};
            for (const p of PRESET) { const e = evaluasi(p, p.jenis === 'teknikal' ? b.ind : b.f); if (e.persen != null) g[p.id] = e.persen; }
            // a / fa: aturan Preset by AI yang terpenuhi hari ini (untuk menguji kombinasi di sinyal nyata nanti).
            // k: rekaman komponen mentah (skor tiap faktor + angka penting) — bahan untuk menilai faktor "by data" di kemudian hari.
            const r2 = (v: any, d = 2) => (typeof v === 'number' && Number.isFinite(v) ? +v.toFixed(d) : null);
            const sf = (H: number, k: string) => r2(per[H]?.[k]?.skor);
            const prH = (H: number) => { const pr = this.proyeksiH(b, H); const t = pr?.target.find((x) => x.nama === pr.terbaik); return pr ? [r2(t?.harapan), t?.peluang ?? null, r2(pr.stop.pct)] : null; };
            const br = this.st.berita?.[b.s], f: any = b.f || {}, x: any = b.x || {}, dk: any = (b as any).diskon;
            const k = {
                t1: sf(1, 'teknikal'), t5: sf(5, 'teknikal'), t20: sf(20, 'teknikal'), t60: sf(60, 'teknikal'), f: sf(20, 'fundamental'), b: sf(20, 'berita'), w: sf(20, 'whales'),
                bn: br?.n ?? null, bs: r2(br?.skor), rsi: r2(b.rsi, 1), vx: r2(b.volX), cmf: r2(x.cmf, 3), obv: r2(x.obv, 3), atr: x.atr && b.harga ? r2(x.atr / b.harga * 100) : null,
                d1: r2(b.chg1d), m1: r2(b.chg1m), m3: r2((b as any).chg3m), ma50: b.ma50 ? r2(b.harga / b.ma50 - 1, 4) : null, ma200: b.ma200 ? r2(b.harga / b.ma200 - 1, 4) : null,
                per: r2(f.per), pbv: r2(f.pbv), roe: r2(f.roe), npm: r2(f.npm), der: r2(f.der), rg: r2(f.revGrowth), mc: b.mcap ?? null, sek: b.sektor || null,
                dk: dk ? `${dk.tahap}:${dk.jenis || ''}` : null, p5: prH(5), p20: prH(20),
            };
            return { s: b.s, c: b.harga, L, g, a: maskTeknikal(b.ind, b), fa: b.f ? maskFundamental(b.f as any) : 0, k };
        });
        return { tgl: this.st.teknikalSesi, at: Date.now(), spy: this.st.spyC ?? null, baris };
    }
    /** Kepatuhan semua preset untuk satu saham (untuk daftar centang di halaman detail). */
    presetSaham(b: Baris) { return PRESET.map((p) => ({ ...evaluasi(p, p.jenis === 'teknikal' ? b.ind : b.f), jenis: p.jenis })); }

    sesiTeknikal() { return this.st.teknikalSesi; }
    /** Pembelian bersih orang dalam terbesar (Form 4 SEC, 30 hari) — untuk Daily Recap. */
    orangDalamTop(n = 8) {
        return Object.entries(this.st.orang || {}).filter(([, o]) => o && o.net > 0).sort((a, b) => b[1].net - a[1].net).slice(0, n)
            .map(([s, o]) => ({ s, nama: this.st.baris.find((b) => b.s === s)?.nama || s, net: Math.round(o.net), beli: Math.round(o.beli), n: o.n }));
    }
    spyHarga() { return this.st.spyC ?? null; }
    /** "Fundamental kuat · lagi diskon" untuk satu saham (rumus dasar fundamental, sama dengan uji mundur). */
    diskonDari(b: any): Diskon | null { try { return cekDiskon(b, this.fundSkor(b)?.skor ?? null); } catch { return null; } }
    /** Pantul turun → "Ambil untung sebagian" (untuk yang memegang; bukan short). */
    untungDari(b: any) { try { return cekAmbilUntung(b); } catch { return null; } }
    /** Tahap diskon untuk daftar simbol (dipakai pemberitahuan watchlist). */
    diskonUntuk(simbol: string[]) {
        const set = new Set(simbol.map((x) => x.toUpperCase())), out: Record<string, Diskon | null> = {};
        for (const b of this.st.baris) if (set.has(b.s)) out[b.s] = this.diskonDari(b);
        return out;
    }
    data(H = 20, mode = '', pt = '', pf = '') {
        H = Math.max(1, Math.min(120, Math.round(H) || 20));
        const kunci = `${H}|${mode}|${pt}|${pf}|${this.sibuk}|${this.progres}`;
        const c = this.cacheData.get(kunci);
        if (c && Date.now() - c.at < 120_000) return c.v;
        const v = this.hitungData(H, mode, pt, pf);
        if (this.cacheData.size > 40) this.cacheData.clear();
        this.cacheData.set(kunci, { at: Date.now(), v });
        return v;
    }
    private hitungData(H: number, mode: string, pt: string, pf: string) {
        const sari = bacaLaporanSari(this.deskDir);
        const pT = PRESET.find((x) => x.id === pt), pF = PRESET.find((x) => x.id === pf);
        const pantulUnggul = this.pantulTerbukti();
        const baris = this.st.baris.map((b) => {
            const sk = this.skor(b, sari, H, mode, pt, pf);
            const ringkas: Record<string, { skor: number; label: string; kurang?: string[]; asli?: string } | null> = {};
            for (const k of Object.keys(sk)) ringkas[k] = sk[k] ? { skor: sk[k]!.skor, label: sk[k]!.label, ...(k === 'semua' && sk[k]!.kurang?.length ? { kurang: sk[k]!.kurang, asli: sk[k]!.asli, skorAsli: (sk[k] as any).skorAsli } : {}) } : null;
            const preset: Record<string, { lolos: number; dinilai: number; persen: number | null }> = {};
            if (pT) { const e = evaluasi(pT, b.ind); preset.teknikal = { lolos: e.lolos, dinilai: e.dinilai, persen: e.persen }; }
            if (pF) { const e = evaluasi(pF, b.f); preset.fundamental = { lolos: e.lolos, dinilai: e.dinilai, persen: e.persen }; }
            const { ind, ...tanpaInd } = b;
            const dk = this.diskonDari(b);
            // Kalau uji tanding MEMBUKTIKAN pantul naik lebih baik dari ikut arus, saham di Zona beli / Mulai berbalik ikut dinaikkan skornya
            // (jadi tidak otomatis "Jual kuat" padahal sedang di titik pantul). Tanpa bukti → tidak diubah.
            const g = ringkas.semua as any;
            if (g && dk && dk.tahap !== 'pantau' && H <= 30 && pantulUnggul) {
                const naik = dk.tahap === 'balik' ? 0.35 : 0.2;
                const asal = g.skorAsli ?? g.skor;
                if (g.asli) { g.skorAsli = Math.min(1, asal + naik); g.asli = labelGabung(g.skorAsli); }
                else { g.skor = Math.min(1, g.skor + naik); g.label = labelGabung(g.skor); }
                g.pantul = true;
            }
            return { ...tanpaInd, x: b.x ? { ...b.x, proyeksi: this.proyeksiH(b, H) } : b.x, skor: ringkas, preset, diskon: dk, ambilUntung: this.untungDari(b) };
        });
        // Ikhtisar pasar
        const naik = baris.filter((b) => b.chg1d > 0.05).length, turun = baris.filter((b) => b.chg1d < -0.05).length;
        const sek = new Map<string, { w: number; s: number; n: number }>();
        let mcap = 0;
        for (const b of baris) {
            const mc = b.mcap ?? b.f?.mcap ?? 0; const w = mc || 1; mcap += mc;
            const k = b.sektor || 'Lainnya'; const e = sek.get(k) || { w: 0, s: 0, n: 0 };
            e.w += w; e.s += b.chg1d * w; e.n++; sek.set(k, e);
        }
        const sektor = Array.from(sek.entries()).map(([k, e]) => ({ nama: k, n: e.n, chg: +(e.s / e.w).toFixed(2) })).sort((a, b) => b.chg - a.chg);
        const pasar = { naik, turun, tetap: baris.length - naik - turun, mcap, sektor, tape: this.st.tape || [] };
        // Ringkasan sinyal yang ditahan karena data belum lengkap (ditampilkan di tab Sinyal).
        const perF: Record<string, number> = {}; let nTahan = 0;
        for (const b of baris) { const k = (b.skor as any)?.semua?.kurang as string[] | undefined; if (!k?.length || !(b.skor as any).semua.asli) continue; nTahan++; for (const x of k) perF[x] = (perF[x] || 0) + 1; }
        const ditahan = { n: nTahan, per: perF };
        return { semesta: this.st.semesta || null, ditahan, horizon: H, mode, bobot: bobot(H, mode, this.teknikalTerbukti(H, mode).terbukti), teknikalBukti: this.teknikalTerbukti(H, mode), baris, pasar, beritaAt: this.st.beritaAt || 0, teknikalAt: this.st.teknikalAt, teknikalSesi: this.st.teknikalSesi, fundamentalAt: this.st.fundamentalAt, sibuk: this.sibuk, progres: this.progres, gagal: this.st.gagal.length, galat: [this.idx ? '' : statusHarga.galat, ...['fundamental', 'berita', 'kap'].map((k) => (this.st.baris.length ? this.st.status?.[k]?.galat : '') || '')].filter(Boolean).join('\n'), sumber: statusHarga.sumber, status: this.st.status || {} };
    }
    /** Detail lengkap satu saham: alasan tiap faktor, berita, orang dalam. */
    detail(s: string, H = 20, mode = '', pt = '', pf = '') {
        const b0 = this.st.baris.find((x) => x.s === s);
        if (!b0) return null;
        const b = { ...b0, x: b0.x ? { ...b0.x, proyeksi: this.proyeksiH(b0, H) } : b0.x };
        const sk: any = this.skor(b0, undefined, H, mode, pt, pf), dk0 = this.diskonDari(b0);
        // Sama dengan daftar: pantul yang terbukti ikut menaikkan skor gabungan (lihat hitungData).
        if (sk?.semua && dk0 && dk0.tahap !== 'pantau' && H <= 30 && this.pantulTerbukti()) {
            const g = { ...sk.semua }, naik = dk0.tahap === 'balik' ? 0.35 : 0.2;
            if (g.asli) { g.skorAsli = Math.min(1, (g.skorAsli ?? g.skor) + naik); g.asli = label(g.skorAsli); } else { g.skor = Math.min(1, g.skor + naik); g.label = labelGabung(g.skor); }
            g.pantul = true; g.alasan = [...(g.alasan || []), `Skor dinaikkan: saham di tahap pantul ${dk0.tahap === 'balik' ? 'Mulai berbalik' : 'Zona beli'}, dan uji tanding membuktikan pantul lebih baik dari ikut arus`]; sk.semua = g;
        }
        return { horizon: H, buktiTeknikal: sk?.teknikal?.alasan ? buktiAlasan(path.join(path.dirname(this.fileBobot), 'ujimundur.json'), H, sk.teknikal.alasan) : null, teknikalBukti: this.teknikalTerbukti(H, mode), bobot: bobot(H, mode, this.teknikalTerbukti(H, mode).terbukti), baris: b, skor: sk, preset: this.presetSaham(b0), berita: this.st.berita?.[s] || null, orang: this.st.orang?.[s] || null, diskon: this.diskonDari(b0), ambilUntung: this.untungDari(b0) };
    }

    /** Peta berita: berita (unik) ↔ saham yang terkait, untuk tampilan "tata surya".
     *  hari = 0: berita terbaru (±7 hari, cache per saham). hari 1/3/7/30: dari arsip news direct (dikumpulkan sejak 29 Nov 2026). */
    petaBerita(hari = 0) {
        const norm = (t: string) => t.toLowerCase().replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim();
        // Nama perusahaan → kode (kata pertama yang khas), untuk menangkap saham yang disebut di judul.
        const UMUM = new Set(['the', 'american', 'united', 'general', 'first', 'international', 'global', 'national', 'southern', 'american', 'news', 'corp', 'group', 'bank', 'energy', 'health', 'capital', 'financial', 'public', 'digital', 'west', 'east', 'north']);
        const namaKe = new Map<string, string>();
        for (const b of this.st.baris) {
            const w = (b.nama || '').toLowerCase().replace(/[^a-z0-9 &-]/g, ' ').split(/\s+/)[0];
            if (w && w.length >= 4 && !UMUM.has(w) && !namaKe.has(w)) namaKe.set(w, b.s);
        }
        const kode = new Set(this.st.baris.map((b) => b.s));
        const berita = new Map<string, { id: string; t: string; tgl: string; url: string; sent: number; saham: Set<string> }>();
        for (const [s, br] of Object.entries(this.st.berita || {})) {
            for (const j of br.judul || []) {
                const k = norm(j.t);
                if (!k) continue;
                let n = berita.get(k);
                if (!n) { n = { id: `b${berita.size}`, t: j.t, tgl: j.tgl, url: j.url, sent: j.s, saham: new Set() }; berita.set(k, n); }
                n.saham.add(s);
                for (const w of k.split(' ')) { const x = namaKe.get(w); if (x) n.saham.add(x); }
                for (const m of j.t.match(/\b[A-Z]{2,5}\b/g) || []) if (kode.has(m) && !['CEO', 'AI', 'US', 'IPO', 'ETF', 'EPS', 'FDA', 'SEC'].includes(m)) n.saham.add(m);
            }
        }
        // Arsip news direct: disimpan tiap kali data berita berganti, maks 45 hari.
        const fileArsip = path.join(this.dataDirS, 'berita-direct-arsip.json');
        type Ar = { t: string; tgl: string; url: string; sent: number; saham: string[] };
        let arsip: Record<string, Ar> = {};
        try { arsip = JSON.parse(fs.readFileSync(fileArsip, 'utf8')); } catch { arsip = {}; }
        if ((this as any).arsipBeritaAt !== this.st.beritaAt) {
            (this as any).arsipBeritaAt = this.st.beritaAt;
            for (const [k, n] of berita) { const a = arsip[k]; arsip[k] = { t: n.t, tgl: n.tgl, url: n.url, sent: n.sent, saham: Array.from(new Set([...(a?.saham || []), ...n.saham])) }; }
            const batas45 = new Date(Date.now() - 45 * 86400_000).toISOString().slice(0, 10);
            arsip = Object.fromEntries(Object.entries(arsip).filter(([, a]) => (a.tgl || '') >= batas45).slice(-6000));
            try { fs.writeFileSync(fileArsip, JSON.stringify(arsip)); } catch { /* disk penuh: lewati */ }
        }
        const tglArsip = Object.values(arsip).map((a) => a.tgl).filter(Boolean).sort();
        const arsipHari = tglArsip.length ? Math.max(1, Math.round((Date.now() - Date.parse(tglArsip[0])) / 86400_000)) : 0;
        if (hari > 0) {
            const batas = new Date(Date.now() + 7 * 3600_000 - hari * 86400_000).toISOString().slice(0, 10);
            berita.clear();
            for (const [k, a] of Object.entries(arsip)) if ((a.tgl || '') >= batas) berita.set(k, { id: `b${berita.size}`, t: a.t, tgl: a.tgl, url: a.url, sent: a.sent, saham: new Set(a.saham) });
        }
        const maks = hari >= 30 ? 130 : hari >= 7 ? 110 : 90;
        const list = Array.from(berita.values()).sort((a, b) => b.saham.size * (1 + Math.abs(b.sent || 0)) - a.saham.size * (1 + Math.abs(a.sent || 0)) || b.tgl.localeCompare(a.tgl)).slice(0, maks);
        const hitung = new Map<string, number>();
        for (const n of list) n.saham.forEach((s) => hitung.set(s, (hitung.get(s) || 0) + 1));
        const info = new Map(this.st.baris.map((b) => [b.s, b]));
        const saham = Array.from(hitung.entries()).sort((a, b) => b[1] - a[1]).slice(0, 80).map(([s, n]) => ({ s, n, nama: info.get(s)?.nama || s, chg: info.get(s)?.chg1d ?? 0, sektor: info.get(s)?.sektor || '' }));
        const ada = new Set(saham.map((x) => x.s));
        return {
            total: berita.size, at: this.st.beritaAt || 0, hari, arsipHari,
            berita: list.map((n) => ({ id: n.id, t: n.t, tgl: n.tgl, url: n.url, sent: n.sent, saham: Array.from(n.saham).filter((s) => ada.has(s)) })).filter((n) => n.saham.length),
            saham
        };
    }
    /** News related untuk peta & funnel: artikel dunia yang dipindai → info unik (tema) → dampak (sektor/industri/saham),
     *  dampak sektor/industri diturunkan ke saham: semua watchlist/posisi di kelompok itu + 5 saham terbesar. */
    petaRelated(pantau: string[], hari = 0) {
        const d0 = this.terkait?.data;
        // hari > 0: susun dari arsip info (mingguan/bulanan) — info dengan berita terbanyak, maks 40 info & 6 berita per info.
        const d: typeof d0 | null = hari > 0 ? ((): any => {
            const batas = new Date(Date.now() + 7 * 3600_000 - hari * 86400_000).toISOString().slice(0, 10);
            const riw = ((this.terkait as any)?.riwayat?.() || []).filter((x: any) => x.tgl >= batas).sort((a: any, b: any) => b.artikel.length - a.artikel.length).slice(0, 40);
            if (!riw.length) return null;
            const berita: any[] = [], idUrl = new Map<string, string>();
            const tema = riw.map((x: any) => ({ judul: x.judul, ringkas: x.ringkas, tgl: x.tgl, dampak: x.dampak, bukti: x.artikel.slice(0, 6).map((a: any) => { let id = idUrl.get(a.url || a.t); if (!id) { id = `A${berita.length + 1}`; idUrl.set(a.url || a.t, id); berita.push({ id, ...a }); } return id; }) }));
            return { at: Math.max(...riw.map((x: any) => x.at)), oleh: riw[0].oleh, tema, berita };
        })() : d0;
        if (!d) return null;
        const pan = new Set(pantau);
        const besar = (k: 'sektor' | 'industri', nama: string) => {
            const isi = this.st.baris.filter((b) => (b as any)[k] === nama);
            const top = [...isi].sort((a, b) => ((b as any).mcap || 0) - ((a as any).mcap || 0)).slice(0, 5).map((b) => b.s);
            return Array.from(new Set([...isi.filter((b) => pan.has(b.s)).map((b) => b.s), ...top]));
        };
        // Tanggal info (untuk putar ulang): dari arsip, atau berita bukti paling baru.
        const tglArt = new Map<string, string>((d.berita || []).map((a: any): [string, string] => [a.id, a.tgl || '']));
        const tglInfo = (t: any): string => t.tgl || (t.bukti || []).map((id: string) => tglArt.get(id) || '').sort().pop() || '';
        const info = d.tema.map((t, i) => ({ id: `T${i + 1}`, judul: t.judul, ringkas: t.ringkas, tgl: tglInfo(t), bukti: t.bukti,
            dampak: t.dampak.map((x) => ({ ...x, saham: x.jenis === 'saham' ? [x.nama] : besar(x.jenis, x.nama) })) }));
        const semua = new Set(info.flatMap((t) => t.dampak.flatMap((x) => x.saham)));
        const meta: Record<string, { nama: string; chg: number; sektor: string; industri: string }> = {};
        for (const b of this.st.baris) if (semua.has(b.s)) meta[b.s] = { nama: b.nama || b.s, chg: (b as any).chg1d ?? 0, sektor: b.sektor || '', industri: (b as any).industri || '' };
        return { at: d.at, oleh: d.oleh, artikel: d.berita, info, meta };
    }

    spark(s: string): Spark | null {
        try { return JSON.parse(fs.readFileSync(path.join(this.sparkDir, `${s.replace(/[^A-Z0-9-]/gi, '')}.json`), 'utf8')); } catch { return null; }
    }

    /** Saham di luar daftar (mis. saham kecil): hitung sinyal teknikal saat diminta. */
    async satu(simbol: string): Promise<Baris> {
        const s = simbol.toUpperCase().replace(/[^A-Z0-9.^-]/g, '').slice(0, 12);
        const ada = this.st.baris.find((b) => b.s === s);
        if (ada) return ada;
        const d = await harian(s);
        const a = analisis(d.c, d.v);
        const b: Baris = { s, nama: d.nama || s, sektor: '', harga: +d.c[d.c.length - 1].toFixed(2), chg1d: a.chg1d, chg1m: a.chg1m, chg3m: a.chg3m, chg1y: a.chg1y, rsi: a.rsi, ma50: a.ma50 != null ? +a.ma50.toFixed(2) : null, ma200: a.ma200 != null ? +a.ma200.toFixed(2) : null, volX: a.volX, sinyal: a.sinyal, f: null, x: ekstra(d.o, d.h, d.l, d.c, d.v, a.ma50, a.ma200), vol: d.v[d.v.length - 1] };
        return b;
    }

    /** Daftar simbol semesta (untuk pengambilan harga lewat laptop saat server diblokir). */
    /** Inti tanpa semesta luas (S&P 500 + pilihan + watchlist, atau IDX80 + watchlist) — untuk tarikan berbayar. */
    async simbolInti(): Promise<string[]> { return [this.acuan, ...(await this.semesta()).filter((u) => u.luar !== 'luas').map((u) => u.s)]; }
    async simbolSemesta(): Promise<string[]> { return [this.acuan, ...(await this.semesta()).map((u) => u.s)]; }
    private async semesta(): Promise<Array<{ s: string; nama: string; sektor: string; industri?: string; luar?: string }>> {
        const list: Array<{ s: string; nama: string; sektor: string; industri?: string; luar?: string }> = [];
        if (this.idx) {
            const ada = new Set<string>();
            for (const k of daftarIdx()) { const sim = simbolIdx(k); list.push({ s: sim, nama: this.dataIdx?.nama(sim) || k, sektor: sektorIdx(k) }); ada.add(sim); }
            for (const w of this.watchlist()) if (/\.JK$/i.test(w) && !ada.has(w.toUpperCase())) { const sim = w.toUpperCase(); list.push({ s: sim, nama: this.dataIdx?.nama(sim) || kodeIdx(sim), sektor: sektorIdx(sim), luar: 'non-IDX80' }); ada.add(sim); }
            this.calonN = 0;
            return list;
        }
        try {
            const res = await fetch(SP500_CSV, { headers: { 'User-Agent': UA } });
            if (res.ok) {
                const lines = (await res.text()).trim().split(/\r?\n/);
                const head = parseCsv(lines[0]);
                const iS = head.indexOf('Symbol'), iN = head.indexOf('Security'), iSec = head.findIndex((h) => /sector/i.test(h)), iInd = head.findIndex((h) => /sub-industry/i.test(h));
                for (const l of lines.slice(1)) {
                    const c = parseCsv(l);
                    if (c[iS]) list.push({ s: c[iS].replace('.', '-').toUpperCase(), nama: c[iN] || '', sektor: SEKTOR[c[iSec]] || c[iSec] || '', industri: iInd >= 0 ? c[iInd] || '' : '' });
                }
            }
        } catch { /* pakai cadangan */ }
        if (!list.length) for (const b of this.st.baris) if (!b.luar) list.push({ s: b.s, nama: b.nama, sektor: b.sektor, industri: b.industri });
        const ada = new Set(list.map((x) => x.s));
        for (const e of EKSTRA) if (!ada.has(e.s)) { list.push(e); ada.add(e.s); }
        for (const s of this.watchlist()) if (!ada.has(s)) { const lama = this.st.baris.find((b) => b.s === s); list.push({ s, nama: lama?.nama || '', sektor: lama?.sektor || '', industri: lama?.industri || '', luar: 'non-S&P' } as any); ada.add(s); }
        // Semesta luas: semua saham AS ≥ $2 miliar (Nasdaq screener, SATU permintaan). Gagal → pakai daftar terakhir.
        let calon = this.st.luas?.list || [];
        try { this.kapTerakhir = { at: Date.now(), m: await kapNasdaq() }; const c = pilihLuas(this.kapTerakhir.m); if (c.length >= 200) { calon = c; this.st.luas = { at: Date.now(), list: c }; } }
        catch (e: any) { console.warn('[Screener] semesta luas: pakai daftar terakhir —', e?.message || e); }
        const namaAda = new Set(list.map((x) => namaDasar(x.nama)).filter(Boolean));
        for (const k of calon) {
            const nd = namaDasar(k.nama);
            if (ada.has(k.s) || (nd && namaAda.has(nd))) continue;
            list.push({ s: k.s, nama: k.nama, sektor: k.sektor, industri: k.industri, luar: 'luas', mcap: k.mcap } as any); ada.add(k.s); if (nd) namaAda.add(nd);
        }
        this.calonN = calon.length;
        return list;
    }
    private kapTerakhir: { at: number; m: Awaited<ReturnType<typeof kapNasdaq>> } | null = null;
    private calonN = 0;
    /** Saham untuk uji mundur: S&P 500 + daftar pilihan + watchlist (semesta luas tidak ikut supaya uji tetap selesai di akhir pekan). */
    simbolUji() { return this.st.baris.filter((b) => b.luar !== 'luas').map((b) => b.s); }

    /**
     * Tambah & analisis SATU saham sekarang (mis. TSM yang belum ada di penyaring), tanpa menunggu pembaruan berikutnya.
     * Teknikal + fundamental Nasdaq; berita & whales menyusul di pembaruan rutin.
     */
    async tambahSatu(simbol: string): Promise<Baris> {
        if (this.idx) {
            const s = simbolIdx(simbol);
            const ada = this.st.baris.find((b) => b.s === s); if (ada) return ada;
            let d: Awaited<ReturnType<typeof harian>>;
            try { d = await harian(s); } catch { return { s, nama: kodeIdx(s), sektor: sektorIdx(s) } as any; } // data menyusul dari laptop
            const a = analisis(d.c, d.v);
            const b: Baris = { s, nama: d.nama || kodeIdx(s), sektor: sektorIdx(s), harga: d.c[d.c.length - 1], chg1d: a.chg1d, chg1m: a.chg1m, chg3m: a.chg3m, chg1y: a.chg1y, rsi: a.rsi, ma50: a.ma50, ma200: a.ma200, volX: a.volX, sinyal: a.sinyal, f: fundamentalIdx(this.dataIdx?.fund(kodeIdx(s)) || null, d.c[d.c.length - 1]) as any, x: ekstra(d.o, d.h, d.l, d.c, d.v, a.ma50, a.ma200), vol: d.v[d.v.length - 1], luar: 'non-IDX80' };
            this.st.baris = [...this.st.baris.filter((x) => x.s !== s), b].sort((x, y) => x.s.localeCompare(y.s));
            this.segarkanHorison(); this.simpan();
            return b;
        }
        const s = simbol.toUpperCase().replace('.', '-').replace(/[^A-Z0-9-]/g, '').slice(0, 10);
        if (!s) throw new Error('Kode saham kosong');
        const ada = this.st.baris.find((b) => b.s === s); if (ada) return ada;
        let d: Awaited<ReturnType<typeof harian>>;
        try { d = await harian(s); } catch { throw new Error(`Data harga ${s} tidak bisa diambil — kodenya salah, atau sumber harga sedang gangguan. Coba lagi sebentar lagi (TSMC = TSM).`); }
        if (!d?.c?.length || d.c.length < 30) throw new Error(`Data harga ${s} terlalu sedikit untuk dianalisis.`);
        const spy = await harian('SPY'); const spyMa50 = spy.c.slice(-50).reduce((a, x) => a + x, 0) / 50; const pasarNaik = spy.c[spy.c.length - 1] > spyMa50;
        const a = analisis(d.c, d.v), e = EKSTRA.find((x) => x.s === s);
        const b: Baris = { s, nama: e?.nama || d.nama || s, sektor: e?.sektor || '', harga: +d.c[d.c.length - 1].toFixed(2), chg1d: a.chg1d, chg1m: a.chg1m, chg3m: a.chg3m, chg1y: a.chg1y, rsi: a.rsi, ma50: a.ma50 != null ? +a.ma50.toFixed(2) : null, ma200: a.ma200 != null ? +a.ma200.toFixed(2) : null, volX: a.volX, sinyal: a.sinyal, f: null, industri: e?.industri || '', mcap: null, x: ekstra(d.o, d.h, d.l, d.c, d.v, a.ma50, a.ma200), vol: d.v[d.v.length - 1], ind: hitungInd(d, spy, pasarNaik), luar: e?.luar || 'non-S&P' };
        const k = Math.max(0, d.c.length - 130), r2 = (x: number | null) => (x == null ? null : +x.toFixed(2));
        try {
            fs.writeFileSync(path.join(this.sparkDir, `${s}.hlc.json`), JSON.stringify({ h: d.h.slice(-270).map((x) => +x.toFixed(3)), l: d.l.slice(-270).map((x) => +x.toFixed(3)), c: d.c.slice(-270).map((x) => +x.toFixed(3)), o: d.o.slice(-270).map((x) => +x.toFixed(3)), v: d.v.slice(-270), tgl: d.tgl.slice(-270) }));
            fs.writeFileSync(path.join(this.sparkDir, `${s}.json`), JSON.stringify({ s, tgl: d.tgl.slice(k), c: d.c.slice(k).map((x) => +x.toFixed(2)), ma50: a.m50.slice(k).map(r2), ma200: a.m200.slice(k).map(r2) }));
        } catch { /* grafik menyusul */ }
        try { const { _cek, ...f } = await fundamentalNasdaq(s, null); b.f = { ...f, tahun: '' } as Fundamental; if (f.mcap) b.mcap = f.mcap; if (!b.sektor && (f as any).sektor) b.sektor = (f as any).sektor; } catch { /* fundamental menyusul */ }
        this.st.baris = [...this.st.baris.filter((x) => x.s !== s), b].sort((x, y) => x.s.localeCompare(y.s));
        this.segarkanHorison(); this.simpan();
        return b;
    }

    /** Harga & sinyal teknikal semua saham (±3–6 menit). */
    async perbaruiTeknikal(paksa = false) {
        if (this.sibuk) return;
        this.sibuk = 'teknikal';
        this.progres = 'menghubungi sumber harga…';
        try {
            let spy: Awaited<ReturnType<typeof harian>>;
            try { spy = await harian(this.acuan); } catch (e: any) { if (!this.idx) statusHarga.galat = `Harga saham belum bisa diambil dari server (sumber harga sedang memblokir server): ${e?.message || e}. Kalau Agen Studio di laptop menyala, kantor otomatis mengambil harga lewat laptop.`; this.st.galatAt = Date.now(); throw e; }
            const sesi = spy.tgl[spy.tgl.length - 1];
            const spyMa50 = spy.c.slice(-50).reduce((a, x) => a + x, 0) / 50;
            const pasarNaik = spy.c[spy.c.length - 1] > spyMa50;
            if (!paksa && this.st.teknikalSesi === sesi && this.st.baris.length) return;
            const semesta = await this.semesta();
            const lama = new Map(this.st.baris.map((b) => [b.s, b]));
            const baru: Baris[] = []; const gagal: string[] = []; let contohGalat = ''; let tipis = 0;
            let i = 0;
            const kerja = async () => {
                while (i < semesta.length) {
                    const u = semesta[i++];
                    this.progres = `teknikal ${i}/${semesta.length}`;
                    try {
                        const d = await harian(u.s);
                        if (u.luar === 'luas') {
                            // Saham sepi tidak dipakai: rata-rata nilai transaksi 20 hari < $10 juta, atau harga < $5.
                            const n = d.c.length, k20 = Math.max(0, n - 20);
                            let nilai = 0; for (let j = k20; j < n; j++) nilai += d.c[j] * (d.v[j] || 0);
                            if (n < 30 || d.c[n - 1] < 5 || nilai / Math.max(1, n - k20) < 10e6) { tipis++; await new Promise((r) => setTimeout(r, 150)); continue; }
                        }
                        const a = analisis(d.c, d.v);
                        baru.push({ s: u.s, nama: u.nama || d.nama || u.s, sektor: u.sektor, harga: +d.c[d.c.length - 1].toFixed(2), chg1d: a.chg1d, chg1m: a.chg1m, chg3m: a.chg3m, chg1y: a.chg1y, rsi: a.rsi, ma50: a.ma50 != null ? +a.ma50.toFixed(2) : null, ma200: a.ma200 != null ? +a.ma200.toFixed(2) : null, volX: a.volX, sinyal: a.sinyal, f: lama.get(u.s)?.f || null, industri: u.industri || lama.get(u.s)?.industri || '', mcap: lama.get(u.s)?.mcap ?? (u as any).mcap ?? null, x: ekstra(d.o, d.h, d.l, d.c, d.v, a.ma50, a.ma200), vol: d.v[d.v.length - 1], ind: hitungInd(d, spy, pasarNaik), ...(u.luar ? { luar: u.luar } : {}) });
                        const k = Math.max(0, d.c.length - 130);
                        const r2 = (x: number | null) => (x == null ? null : +x.toFixed(2));
                        fs.writeFileSync(path.join(this.sparkDir, `${u.s}.hlc.json`), JSON.stringify({ h: d.h.slice(-270).map((x) => +x.toFixed(3)), l: d.l.slice(-270).map((x) => +x.toFixed(3)), c: d.c.slice(-270).map((x) => +x.toFixed(3)), o: d.o.slice(-270).map((x) => +x.toFixed(3)) }));
                        fs.writeFileSync(path.join(this.sparkDir, `${u.s}.json`), JSON.stringify({ s: u.s, tgl: d.tgl.slice(k), c: d.c.slice(k).map((x) => +x.toFixed(2)), ma50: a.m50.slice(k).map(r2), ma200: a.m200.slice(k).map(r2) }));
                    } catch (e: any) { gagal.push(u.s); if (!contohGalat) contohGalat = String(e?.message || e); }
                    await new Promise((r) => setTimeout(r, 150));
                }
            };
            await Promise.all([kerja(), kerja(), kerja()]);
            if (baru.length) {
                this.st.baris = baru.sort((a, b) => a.s.localeCompare(b.s));
                this.st.teknikalSesi = sesi; this.st.teknikalAt = Date.now(); this.st.gagal = gagal; this.st.spyC = spy.c[spy.c.length - 1];
                const nLuas = this.st.baris.filter((b) => b.luar === 'luas').length, nSp = this.st.baris.filter((b) => !b.luar).length;
                this.st.semesta = { at: Date.now(), sp: nSp, pilihan: this.st.baris.length - nSp - nLuas, luas: nLuas, calon: this.calonN, tipis, batasMcap: BATAS_MCAP_LUAS };
                this.segarkanHorison();
                this.simpan();
            }
            const galatHarga = !baru.length ? `Semua ${semesta.length} saham gagal diambil: ${contohGalat}` : gagal.length > (semesta.length - tipis) * 0.3 ? `${gagal.length} dari ${semesta.length} saham gagal diambil (${contohGalat}). Coba ↻ lagi nanti.` : '';
            if (this.idx) this.langkah('harga', baru.length, galatHarga); else statusHarga.galat = galatHarga;
            // Pita indeks (S&P 500, Nasdaq 100, Dow, Russell 2000, VIX) — IDX: IHSG & LQ45
            const tape: Array<{ s: string; nama: string; harga: number; chg: number }> = [];
            for (const [s, nama] of this.idx ? INDEKS_IDX : [['SPY', 'S&P 500'], ['QQQ', 'Nasdaq 100'], ['DIA', 'Dow Jones'], ['IWM', 'Russell 2000'], ['^VIX', 'VIX']]) {
                try { const d = await harian(s); const n = d.c.length; tape.push({ s, nama, harga: +d.c[n - 1].toFixed(2), chg: +((d.c[n - 1] / d.c[n - 2] - 1) * 100).toFixed(2) }); } catch { /* lewati */ }
            }
            if (tape.length) { this.st.tape = tape; this.simpan(); }
            // Kapitalisasi (1 permintaan ke Nasdaq) — untuk ukuran kotak peta panas. IDX: dari laporan keuangan (lembar saham × harga).
            this.progres = 'kapitalisasi pasar';
            if (!this.idx) try {
                const kap = this.kapTerakhir && Date.now() - this.kapTerakhir.at < 3600_000 ? this.kapTerakhir.m : await kapNasdaq();
                let n = 0;
                for (const b of this.st.baris) { const k = kap.get(b.s); if (k) { b.mcap = Math.round(k.mcap / 1e6); if (!b.industri) b.industri = k.industri; n++; } }
                this.langkah('kap', n, n ? '' : 'Nasdaq tidak punya data kapitalisasi untuk saham-saham ini');
                this.simpan();
            } catch (e: any) { this.langkah('kap', 0, String(e?.message || e)); }
            // Fundamental: kalau lebih dari 7 hari ATAU percobaan terakhir kosong. Berita & orang dalam tiap sesi.
            // Masing-masing berdiri sendiri: kalau satu gagal, yang lain tetap jalan.
            const fs0 = this.st.status?.fundamental;
            if (Date.now() - this.st.fundamentalAt > 7 * 86400_000 || !fs0?.n) { this.sibuk = ''; await this.perbaruiFundamental().catch((e) => console.warn('[Screener] fundamental', e?.message || e)); }
            else { this.sibuk = ''; await this.isiFundamentalKosong().catch((e) => console.warn('[Screener] fundamental kosong', e?.message || e)); }
            this.sibuk = ''; await this.perbaruiBerita().catch((e) => console.warn('[Screener] berita', e?.message || e));
        } finally { this.sibuk = ''; this.progres = ''; }
    }

    /**
     * Fundamental untuk saham yang belum punya (mis. baru masuk semesta luas) — tanpa menunggu pembaruan mingguan.
     * Saham yang gagal dicoba lagi paling cepat 3 hari kemudian.
     */
    async isiFundamentalKosong() {
        if (this.sibuk) return;
        if (this.idx) return this.perbaruiFundamental();
        const coba = this.st.fundCoba || (this.st.fundCoba = {});
        const daftar = this.st.baris.filter((b) => !b.f && Date.now() - (coba[b.s] || 0) > 3 * 86400_000);
        if (!daftar.length) return;
        this.sibuk = 'fundamental';
        try {
            let i = 0, ok = 0, gagalBeruntun = 0;
            const kerja = async () => {
                while (i < daftar.length) {
                    if (gagalBeruntun >= 30) return;
                    const b = daftar[i++];
                    this.progres = `fundamental saham baru ${i}/${daftar.length}`;
                    coba[b.s] = Date.now();
                    try { const { _cek, ...f } = await fundamentalNasdaq(b.s, b.mcap ?? null); b.f = { ...f, tahun: '' } as Fundamental; if (b.mcap == null && f.mcap) b.mcap = f.mcap; ok++; gagalBeruntun = 0; }
                    catch { gagalBeruntun++; }
                    if (i % 100 === 0) this.simpan();
                    await new Promise((r) => setTimeout(r, 250));
                }
            };
            await Promise.all([kerja(), kerja()]);
            for (const k of Object.keys(coba)) if (Date.now() - coba[k] > 30 * 86400_000) delete coba[k];
            console.log(`[Screener] fundamental saham baru: ${ok}/${daftar.length}`);
            this.simpan();
        } finally { this.sibuk = ''; this.progres = ''; }
    }
    /** Berita saham semesta luas diambil bergiliran (separuh tiap sesi) supaya sumber berita tidak menolak; sisanya umur ≤ ±4 hari. */
    private giliranBerita(b: Baris, sesi: string) {
        if (b.luar !== 'luas') return true;
        const br = this.st.berita?.[b.s];
        if (!br || Date.now() - (br.at || 0) > 3.5 * 86400_000) return true;
        let h = 0; for (const ch of b.s) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
        const hari = Math.floor(Date.parse(sesi || new Date().toISOString().slice(0, 10)) / 86400_000) || 0;
        return h % 2 === hari % 2;
    }
    /** Sentimen berita semua saham + transaksi orang dalam untuk watchlist (±4 menit). */
    async perbaruiBerita() {
        if (this.sibuk) return;
        this.sibuk = 'berita';
        try {
            if (this.idx) {
                const umpan = await umpanCnbcIndonesia().catch(() => []);
                const out: Record<string, Berita> = { ...(this.st.berita || {}) };
                let i = 0, ok = 0, berjudul = 0, galat = '';
                for (const b of this.st.baris) {
                    this.progres = `berita ${++i}/${this.st.baris.length}`;
                    const k = kodeIdx(b.s);
                    try { out[b.s] = await ambilBeritaIdx(k, aliasIdx(k, b.nama), umpan); ok++; if (out[b.s].n) berjudul++; } catch (e: any) { if (!galat) galat = String(e?.message || e); }
                    await new Promise((r) => setTimeout(r, 500));
                }
                this.st.berita = out; this.st.beritaAt = Date.now();
                this.langkah('berita', berjudul, !ok ? `Berita IDX gagal diambil: ${galat}` : '');
                this.simpan();
                return;
            }
            const daftar = this.st.baris.filter((b) => this.giliranBerita(b, this.st.teknikalSesi)).map((b) => b.s);
            const out: Record<string, Berita> = { ...(this.st.berita || {}) };
            const masih = new Set(this.st.baris.map((b) => b.s)); for (const k of Object.keys(out)) if (!masih.has(k)) delete out[k];
            let i = 0, ok = 0, berjudul = 0, galat = '', gagalBeruntun = 0;
            const kerja = async () => {
                while (i < daftar.length) {
                    if (gagalBeruntun >= 25) return; // sumber berita sedang menolak semua → berhenti, jangan buang waktu
                    const s = daftar[i++];
                    this.progres = `berita ${i}/${daftar.length}`;
                    try { out[s] = await ambilBerita(s); ok++; if (out[s].n) berjudul++; gagalBeruntun = 0; } catch (e: any) { gagalBeruntun++; if (!galat) galat = String(e?.message || e); }
                    await new Promise((r) => setTimeout(r, 350));
                }
            };
            await Promise.all([kerja(), kerja()]);
            this.st.berita = out; this.st.beritaAt = Date.now();
            this.langkah('berita', berjudul, !ok ? `Berita gagal diambil: ${galat}` : ok < daftar.length * 0.5 ? `Berita hanya ${ok}/${daftar.length} saham (${galat})` : '');
            this.simpan();
            // Orang dalam (Form 4) — hanya watchlist/posisi supaya hemat permintaan ke SEC.
            const map = await secJson('https://www.sec.gov/files/company_tickers.json');
            if (map) {
                const cikOf = new Map<string, number>();
                for (const k of Object.keys(map)) cikOf.set(String(map[k].ticker).toUpperCase(), Number(map[k].cik_str));
                const orang: Record<string, Orang> = { ...(this.st.orang || {}) };
                const wl = this.watchlist().slice(0, 25);
                for (let j = 0; j < wl.length; j++) {
                    this.progres = `orang dalam ${j + 1}/${wl.length}`;
                    const cik = cikOf.get(wl[j]);
                    if (!cik) continue;
                    try { orang[wl[j]] = await ambilOrangDalam(cik); } catch { /* lewati */ }
                }
                this.st.orang = orang;
                this.simpan();
            }
        } finally { this.sibuk = ''; this.progres = ''; }
    }

    /** Fundamental dari laporan resmi SEC (±1–2 menit, seminggu sekali). */
    async perbaruiFundamental() {
        if (this.sibuk) return;
        this.sibuk = 'fundamental';
        try {
            if (this.idx) {
                // Laporan keuangan tahunan (Yahoo) yang dikumpulkan Agen Studio + harga terakhir → rasio. mcap = juta Rupiah.
                let ok = 0;
                for (const b of this.st.baris) {
                    const f = fundamentalIdx(this.dataIdx?.fund(kodeIdx(b.s)) || null, b.harga);
                    b.f = f as any; if (f) { ok++; b.mcap = f.mcap ?? null; }
                }
                this.langkah('fundamental', ok, ok ? (ok < this.st.baris.length * 0.7 ? `Laporan keuangan baru ada untuk ${ok}/${this.st.baris.length} saham — sisanya menyusul dari laptop` : '') : 'Laporan keuangan IDX belum terkumpul dari laptop');
                if (ok) this.st.fundamentalAt = Date.now();
                this.simpan();
                return;
            }
            // Sumber utama: Nasdaq.com (SEC sering memblokir IP server/cloud).
            {
                let i = 0, ok = 0, galat = '', gagalBeruntun = 0;
                const daftar = this.st.baris;
                const kerja = async () => {
                    while (i < daftar.length) {
                        if (gagalBeruntun >= 30) return;
                        const b = daftar[i++];
                        this.progres = `fundamental ${i}/${daftar.length}`;
                        try {
                            const { _cek, ...f } = await fundamentalNasdaq(b.s, b.mcap ?? null);
                            b.f = { ...f, tahun: '' } as Fundamental;
                            if (b.mcap == null && f.mcap) b.mcap = f.mcap;
                            ok++; gagalBeruntun = 0;
                        } catch (e: any) { gagalBeruntun++; if (!galat) galat = String(e?.message || e); }
                        await new Promise((r) => setTimeout(r, 250));
                    }
                };
                await Promise.all([kerja(), kerja()]);
                if (ok >= Math.max(10, daftar.length * 0.3)) {
                    this.langkah('fundamental', ok, ok < daftar.length * 0.7 ? `Fundamental hanya ${ok}/${daftar.length} saham (${galat})` : '');
                    this.st.fundamentalAt = Date.now();
                    this.simpan();
                    return;
                }
                console.warn('[Screener] fundamental Nasdaq kurang:', ok, galat);
            }
            secGalat = '';
            const map = await secJson('https://www.sec.gov/files/company_tickers.json');
            if (!map) { const g = `Fundamental gagal: daftar perusahaan SEC tidak bisa diambil (${secGalat || 'tanpa keterangan'})`; this.langkah('fundamental', 0, g); this.simpan(); throw new Error(g); }
            const cikOf = new Map<string, number>();
            for (const k of Object.keys(map)) cikOf.set(String(map[k].ticker).toUpperCase(), Number(map[k].cik_str));

            const now = new Date(Date.now() + 7 * 3600_000);
            const y = now.getUTCFullYear();
            // Tahunan: tahun lalu (cadangan: 2 tahun lalu) — pembanding pertumbuhan: tahun sebelumnya.
            this.progres = 'fundamental: laba & pendapatan';
            const tahunan = async (konsep: string, tahun: number) => frame('us-gaap', konsep, 'USD', `CY${tahun}`);
            const gabung = (a: Map<number, number>, b: Map<number, number>) => { const m = new Map(b); a.forEach((v, k) => m.set(k, v)); return m; };
            const ni1 = await tahunan('NetIncomeLoss', y - 1), ni2 = await tahunan('NetIncomeLoss', y - 2);
            const rev1 = gabung(await tahunan('Revenues', y - 1), await tahunan('RevenueFromContractWithCustomerExcludingAssessedTax', y - 1));
            const rev2 = gabung(await tahunan('Revenues', y - 2), await tahunan('RevenueFromContractWithCustomerExcludingAssessedTax', y - 2));
            const rev3 = gabung(await tahunan('Revenues', y - 3), await tahunan('RevenueFromContractWithCustomerExcludingAssessedTax', y - 3));
            // Neraca: kuartal terbaru yang tersedia.
            this.progres = 'fundamental: neraca';
            const qs: string[] = [];
            for (let k = 1; k <= 4; k++) { const d = new Date(Date.UTC(y, now.getUTCMonth() - 3 * k, 1)); qs.push(`CY${d.getUTCFullYear()}Q${Math.floor(d.getUTCMonth() / 3) + 1}I`); }
            const terbaru = async (tax: string, konsep: string, unit: string) => {
                const m = new Map<number, number>();
                for (const q of qs) { const f = await frame(tax, konsep, unit, q); f.forEach((v, k) => { if (!m.has(k)) m.set(k, v); }); }
                return m;
            };
            const ekuitas = await terbaru('us-gaap', 'StockholdersEquity', 'USD');
            const aset = await terbaru('us-gaap', 'Assets', 'USD');
            const utang = await terbaru('us-gaap', 'Liabilities', 'USD');
            const saham = await terbaru('dei', 'EntityCommonStockSharesOutstanding', 'shares');

            const pct = (a: number | undefined, b: number | undefined) => (a != null && b ? +((a / b) * 100).toFixed(1) : null);
            for (const b of this.st.baris) {
                const cik = cikOf.get(b.s);
                if (!cik) { b.f = null; continue; }
                const ni = ni1.get(cik) ?? ni2.get(cik);
                const rv = rev1.has(cik) ? rev1.get(cik) : rev2.get(cik);
                const rvPrev = rev1.has(cik) ? rev2.get(cik) : rev3.get(cik);
                const eq = ekuitas.get(cik), as = aset.get(cik), li = utang.get(cik), sh = saham.get(cik);
                const mcap = sh ? b.harga * sh : null;
                b.f = {
                    roe: eq && eq > 0 && ni != null ? pct(ni, eq) : null,
                    roa: ni != null ? pct(ni, as) : null,
                    pbv: mcap && eq && eq > 0 ? +(mcap / eq).toFixed(2) : null,
                    per: mcap && ni && ni > 0 ? +(mcap / ni).toFixed(1) : null,
                    der: li != null && eq && eq > 0 ? +(li / eq).toFixed(2) : null,
                    npm: ni != null && rv ? pct(ni, rv) : null,
                    revGrowth: rv && rvPrev ? +((rv / rvPrev - 1) * 100).toFixed(1) : null,
                    mcap: mcap ? Math.round(mcap / 1e6) : null, // juta USD
                    tahun: ni1.has(cik) ? String(y - 1) : String(y - 2)
                };
            }
            const n = this.st.baris.filter((b) => b.f && (b.f.roe != null || b.f.per != null || b.f.pbv != null)).length;
            for (const b of this.st.baris) if (b.mcap == null && b.f?.mcap) b.mcap = b.f.mcap;
            if (!n) { const g = `Fundamental kosong: laporan keuangan SEC tidak terbaca (${secGalat || 'data tidak tersedia'})`; this.langkah('fundamental', 0, g); this.simpan(); throw new Error(g); }
            this.langkah('fundamental', n, '');
            this.st.fundamentalAt = Date.now();
            this.simpan();
        } finally { this.sibuk = ''; this.progres = ''; }
    }

    start(isClosed: () => boolean) {
        const tick = () => { if (this.idx || isClosed()) this.perbaruiTeknikal().catch((e) => console.warn(`[Screener${this.idx ? ' IDX' : ''}]`, e?.message || e)); };
        setTimeout(tick, 3 * 60_000);
        setInterval(tick, 60 * 60_000).unref();
    }
}

/* ── Candle untuk grafik (langsung dari Yahoo, cache 3 menit) ── */
const RENTANG: Record<string, { range: string; interval: string; tampil: number; harian: boolean; prepost?: boolean }> = {
    '1D': { range: '1d', interval: '5m', tampil: 400, harian: false, prepost: true },
    '1W': { range: '5d', interval: '15m', tampil: 400, harian: false },
    '1M': { range: '1mo', interval: '60m', tampil: 400, harian: false },
    '3M': { range: '2y', interval: '1d', tampil: 64, harian: true },
    'YTD': { range: '2y', interval: '1d', tampil: 0, harian: true },
    '1Y': { range: '2y', interval: '1d', tampil: 252, harian: true },
    '5Y': { range: '10y', interval: '1wk', tampil: 261, harian: true },
    // nama lama (tetap diterima)
    '1H': { range: '1d', interval: '5m', tampil: 80, harian: false },
    '5H': { range: '5d', interval: '15m', tampil: 140, harian: false },
    '1B': { range: '2y', interval: '1d', tampil: 22, harian: true },
    '3B': { range: '2y', interval: '1d', tampil: 64, harian: true },
    '6B': { range: '2y', interval: '1d', tampil: 126, harian: true },
    '1T': { range: '2y', interval: '1d', tampil: 252, harian: true },
    '5T': { range: '10y', interval: '1wk', tampil: 261, harian: true }
};
const candleCache = new Map<string, { at: number; data: any }>();
export async function ambilCandle(simbol: string, rentang: string) {
    const s = simbol.toUpperCase().replace(/[^A-Z0-9.^-]/g, '').slice(0, 12);
    const r = RENTANG[rentang] || RENTANG['6B'];
    const key = `${s}|${r.range}|${r.interval}|${r.prepost ? 'pp' : ''}`;
    const hit = candleCache.get(key);
    // YTD: tampilkan sejak hari bursa pertama tahun ini.
    const tampilDari = (data: any) => r.tampil || Math.max(1, data.candles.filter((k: any) => String(k.t) >= `${new Date().getUTCFullYear()}-01-01`).length);
    if (hit && Date.now() - hit.at < (r.prepost ? 60_000 : 180_000)) return { ...hit.data, tampil: hit.data.catatan ? Math.min(hit.data.candles.length, r.range === '1d' ? 22 : 66) : tampilDari(hit.data) };
    let j: any, cadanganHarian = false;
    const dariHarianIdx = (rows: Bar[], nama: string) => ({ meta: { currency: 'IDR', longName: nama || s }, timestamp: rows.map((x) => Date.parse(x.t + 'T00:00:00Z') / 1000), indicators: { quote: [{ open: rows.map((x) => x.o), high: rows.map((x) => x.h), low: rows.map((x) => x.l), close: rows.map((x) => x.c), volume: rows.map((x) => x.v) }] } });
    if (simbolIdxAtauIndeks(s)) {
        // IDX: hanya candle harian dari data laptop (server tidak bisa mengambil langsung). 5Y = mingguan; 1D/1W/1M = harian + keterangan.
        const h = await hargaHarian(s);
        if (r.interval === '1wk') j = dariHarianIdx(jadiMingguan(h.rows), h.nama);
        else { j = dariHarianIdx(h.rows, h.nama); if (r.interval !== '1d') cadanganHarian = true; }
    } else
    try { j = await yahooChart(s, r.range, r.interval, !!r.prepost); } catch (e: any) {
        // Yahoo diblokir → CNBC (menit / mingguan) atau harga harian dari sumber cadangan.
        // Yahoo diblokir → CNBC (menit / mingguan) → riwayat harian dari sumber cadangan (Nasdaq, Stooq, dst).
        const dariHarian = (rows: Bar[], nama: string) => ({ meta: { currency: 'USD', longName: nama || s }, timestamp: rows.map((x) => Date.parse(x.t + 'T00:00:00Z') / 1000), indicators: { quote: [{ open: rows.map((x) => x.o), high: rows.map((x) => x.h), low: rows.map((x) => x.l), close: rows.map((x) => x.c), volume: rows.map((x) => x.v) }] } });
        if (r.interval !== '1d') {
            try { j = await cnbcChart(s, r.range === '1d' ? '1D' : r.range === '5d' || r.range === '1mo' ? '5D' : '5Y'); }
            catch (e2: any) {
                if (r.interval === '1wk') {
                    // Grafik 5Y: candle mingguan disusun dari riwayat harian panjang.
                    const h = await hargaHarianPanjang(s, 10).catch(() => null) || await hargaHarian(s);
                    j = dariHarian(jadiMingguan(h.rows), h.nama);
                } else {
                    // Grafik per menit tidak tersedia dari sumber mana pun → tampilkan candle harian supaya grafik tetap muncul.
                    const h = await hargaHarian(s);
                    j = dariHarian(h.rows, h.nama); cadanganHarian = true;
                }
            }
        } else {
            const h = await hargaHarian(s);
            j = dariHarian(h.rows, h.nama);
        }
    }
    const q = j.indicators?.quote?.[0] || {};
    // Sesi tiap candle (pre-market / reguler / after-hours) untuk arsiran di grafik 1D.
    const reg = j.meta?.currentTradingPeriod?.regular;
    const harian = r.harian || cadanganHarian;
    const sesiDari = (t: number) => (!reg || harian ? 'reg' : t < reg.start ? 'pre' : t >= reg.end ? 'post' : 'reg');
    const candles = (j.timestamp || []).map((t: number, i: number) => ({
        sesi: sesiDari(t),
        t: harian ? new Date((t + (j.meta?.gmtoffset || 0)) * 1000).toISOString().slice(0, 10) : t + 7 * 3600, // intraday ditampilkan dalam WIB
        o: q.open?.[i], h: q.high?.[i], l: q.low?.[i], c: q.close?.[i], v: q.volume?.[i] || 0
    })).filter((k: any) => [k.o, k.h, k.l, k.c].every((x) => Number.isFinite(x)));
    // Hapus tanggal ganda (Yahoo kadang mengirim baris hari ini dua kali).
    const uniq: any[] = [];
    for (const k of candles) { if (uniq.length && uniq[uniq.length - 1].t === k.t) uniq[uniq.length - 1] = k; else uniq.push(k); }
    const closes = uniq.map((k) => k.c);
    const r2 = (x: number | null) => (x == null ? null : +x.toFixed(4));
    const data = {
        s, nama: String(j.meta?.longName || j.meta?.shortName || s), mataUang: j.meta?.currency || 'USD', bursa: j.meta?.fullExchangeName || j.meta?.exchangeName || '',
        harian, interval: cadanganHarian ? '1d' : r.interval,
        catatan: cadanganHarian ? (simbolIdxAtauIndeks(s) ? 'Data per menit saham IDX tidak tersedia, jadi ditampilkan candle harian.' : 'Data per menit sedang tidak tersedia, jadi ditampilkan candle harian.') : '',
        candles: uniq.map((k) => ({ ...k, o: +k.o.toFixed(4), h: +k.h.toFixed(4), l: +k.l.toFixed(4), c: +k.c.toFixed(4) })),
        prevClose: Number.isFinite(j.meta?.chartPreviousClose) ? +j.meta.chartPreviousClose : Number.isFinite(j.meta?.previousClose) ? +j.meta.previousClose : null,
        ext: (() => { // harga di luar jam bursa (pre-market / after-hours), dibanding penutupan reguler terakhir
            const akhir = uniq[uniq.length - 1]; if (!akhir || akhir.sesi === 'reg') return null;
            const regT = [...uniq].reverse().find((k) => k.sesi === 'reg'), tutup = regT?.c ?? j.meta?.regularMarketPrice;
            if (!(tutup > 0)) return null;
            return { sesi: akhir.sesi, harga: +akhir.c.toFixed(4), chg: +(akhir.c - tutup).toFixed(4), pct: +((akhir.c / tutup - 1) * 100).toFixed(2) };
        })(),
        ma20: sma(closes, 20).map(r2), ma50: sma(closes, 50).map(r2), ma200: sma(closes, 200).map(r2)
    };
    candleCache.set(key, { at: Date.now(), data });
    if (candleCache.size > 200) candleCache.delete(candleCache.keys().next().value as string);
    return { ...data, tampil: cadanganHarian ? Math.min(uniq.length, r.range === '1d' ? 22 : 66) : tampilDari(data) };
}

/** Candle harian → mingguan (minggu dimulai Senin; tanggal = hari bursa pertama minggu itu). */
export function jadiMingguan(rows: Bar[]): Bar[] {
    const hasil: Bar[] = [];
    let kunci = '';
    for (const b of rows) {
        const d = new Date(b.t + 'T00:00:00Z'), senin = new Date(d.getTime() - ((d.getUTCDay() + 6) % 7) * 86400_000).toISOString().slice(0, 10);
        const akhir = hasil[hasil.length - 1];
        if (akhir && kunci === senin) { akhir.h = Math.max(akhir.h, b.h); akhir.l = Math.min(akhir.l, b.l); akhir.c = b.c; akhir.v += b.v || 0; }
        else { hasil.push({ ...b, v: b.v || 0 }); kunci = senin; }
    }
    return hasil;
}

const SEKTOR: Record<string, string> = {
    'Information Technology': 'Teknologi', 'Health Care': 'Kesehatan', Financials: 'Keuangan', 'Consumer Discretionary': 'Konsumen sekunder',
    'Communication Services': 'Komunikasi', Industrials: 'Industri', 'Consumer Staples': 'Konsumen primer', Energy: 'Energi',
    Utilities: 'Utilitas', 'Real Estate': 'Properti', Materials: 'Bahan baku'
};

/** Saham besar & populer di bursa AS yang tidak masuk S&P 500 (kebanyakan ADR perusahaan asing). */
export const EKSTRA: Array<{ s: string; nama: string; sektor: string; industri: string; luar: string }> = [
    ['TSM', 'Taiwan Semiconductor (TSMC)', 'Teknologi', 'Semiconductors', 'ADR'], ['ASML', 'ASML Holding', 'Teknologi', 'Semiconductor Equipment', 'ADR'],
    ['ARM', 'Arm Holdings', 'Teknologi', 'Semiconductors', 'ADR'], ['SAP', 'SAP', 'Teknologi', 'Application Software', 'ADR'],
    ['SONY', 'Sony Group', 'Konsumen sekunder', 'Consumer Electronics', 'ADR'], ['TM', 'Toyota Motor', 'Konsumen sekunder', 'Automobile Manufacturers', 'ADR'],
    ['BABA', 'Alibaba Group', 'Konsumen sekunder', 'Internet Retail', 'ADR'], ['PDD', 'PDD Holdings (Temu, Pinduoduo)', 'Konsumen sekunder', 'Internet Retail', 'ADR'],
    ['JD', 'JD.com', 'Konsumen sekunder', 'Internet Retail', 'ADR'], ['BIDU', 'Baidu', 'Komunikasi', 'Interactive Media & Services', 'ADR'],
    ['NVO', 'Novo Nordisk', 'Kesehatan', 'Pharmaceuticals', 'ADR'], ['AZN', 'AstraZeneca', 'Kesehatan', 'Pharmaceuticals', 'ADR'],
    ['NVS', 'Novartis', 'Kesehatan', 'Pharmaceuticals', 'ADR'], ['SNY', 'Sanofi', 'Kesehatan', 'Pharmaceuticals', 'ADR'],
    ['SHOP', 'Shopify', 'Teknologi', 'Application Software', 'non-S&P'], ['MELI', 'MercadoLibre', 'Konsumen sekunder', 'Internet Retail', 'non-S&P'],
    ['SE', 'Sea Limited (Shopee, Garena)', 'Konsumen sekunder', 'Internet Retail', 'ADR'], ['GRAB', 'Grab Holdings', 'Industri', 'Passenger Ground Transportation', 'ADR'],
    ['NU', 'Nu Holdings (Nubank)', 'Keuangan', 'Diversified Banks', 'ADR'], ['SPOT', 'Spotify', 'Komunikasi', 'Movies & Entertainment', 'ADR'],
    ['HSBC', 'HSBC Holdings', 'Keuangan', 'Diversified Banks', 'ADR'], ['UL', 'Unilever', 'Konsumen primer', 'Personal Care Products', 'ADR'],
    ['SHEL', 'Shell', 'Energi', 'Integrated Oil & Gas', 'ADR'], ['BP', 'BP', 'Energi', 'Integrated Oil & Gas', 'ADR'],
    ['TTE', 'TotalEnergies', 'Energi', 'Integrated Oil & Gas', 'ADR'], ['RIO', 'Rio Tinto', 'Bahan baku', 'Diversified Metals & Mining', 'ADR'],
    ['BHP', 'BHP Group', 'Bahan baku', 'Diversified Metals & Mining', 'ADR'], ['TCOM', 'Trip.com', 'Konsumen sekunder', 'Hotels, Resorts & Cruise Lines', 'ADR'],
    ['NTES', 'NetEase', 'Komunikasi', 'Interactive Home Entertainment', 'ADR'], ['INFY', 'Infosys', 'Teknologi', 'IT Consulting', 'ADR'],
    ['MUFG', 'Mitsubishi UFJ Financial', 'Keuangan', 'Diversified Banks', 'ADR'], ['RY', 'Royal Bank of Canada', 'Keuangan', 'Diversified Banks', 'non-S&P'],
    ['TD', 'Toronto-Dominion Bank', 'Keuangan', 'Diversified Banks', 'non-S&P'], ['SPGI', '', '', '', ''],
    ['MSTR', 'Strategy (MicroStrategy)', 'Teknologi', 'Application Software', 'non-S&P'], ['RIVN', 'Rivian Automotive', 'Konsumen sekunder', 'Automobile Manufacturers', 'non-S&P'],
    ['SNOW', 'Snowflake', 'Teknologi', 'Internet Services & Infrastructure', 'non-S&P'], ['NET', 'Cloudflare', 'Teknologi', 'Internet Services & Infrastructure', 'non-S&P'],
    ['RBLX', 'Roblox', 'Komunikasi', 'Interactive Home Entertainment', 'non-S&P'], ['SOFI', 'SoFi Technologies', 'Keuangan', 'Consumer Finance', 'non-S&P'],
    ['ASTS', 'AST SpaceMobile', 'Komunikasi', 'Wireless Telecommunication Services', 'non-S&P'], ['RKLB', 'Rocket Lab', 'Industri', 'Aerospace & Defense', 'non-S&P']
].filter((x) => x[4]).map(([s, nama, sektor, industri, luar]) => ({ s, nama, sektor, industri, luar }));

function parseCsv(line: string): string[] {
    const out: string[] = []; let cur = '', q = false;
    for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (q) { if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') q = false; else cur += ch; }
        else if (ch === '"') q = true; else if (ch === ',') { out.push(cur); cur = ''; } else cur += ch;
    }
    out.push(cur);
    return out;
}
