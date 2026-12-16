/**
 * Verdict per industri — skor 0–100 kontinu dari 5 pilar (fundamental, teknikal, whales, berita, makro),
 * dikalibrasi mingguan dari data lampau dengan disiplin statistik:
 * - ukuran utama: korelasi peringkat (IC) poin indikator vs selisih hasil terhadap indeks (disesuaikan beta), per tanggal
 *   → saham pada tanggal yang sama tidak dihitung sebagai bukti terpisah; periode tumpang-tindih dikoreksi (sampel efektif);
 * - poin indikator diperkecil ke 50 bila buktinya lemah (shrinkage), jadi indikator tanpa bukti tidak menggeser skor;
 * - indikator dipakai hanya bila t ≥ 2 di data latih DAN tetap positif di data uji (25% tanggal terakhir, tidak dipakai melatih);
 * - versi baru menggantikan versi aktif hanya bila lebih baik di data uji; semua percobaan dicatat (jumlah uji).
 * Prediksi statistik, bukan saran beli/jual.
 */
export type Pasar = 'us' | 'idx';
export type Pilar = 'fundamental' | 'teknikal' | 'whales' | 'berita' | 'analis' | 'makro';
export type Level = 'belum' | 'lemah' | 'sedang' | 'kuat' | 'terkuat';
export interface BarV { t: string; o: number; h: number; l: number; c: number; v: number }

export const PILAR: Array<{ id: Pilar; nama: string }> = [
    { id: 'fundamental', nama: 'Fundamental' }, { id: 'teknikal', nama: 'Teknikal' }, { id: 'whales', nama: 'Whales & Flow' },
    { id: 'berita', nama: 'Berita & Sentimen' }, { id: 'analis', nama: 'Analis Wall St.' }, { id: 'makro', nama: 'Makro & Rezim Pasar' }
];
export const GAYA = [
    { id: 'scalping', nama: 'Scalping', H: 1 },
    { id: 'pendek', nama: '3–5 Hari', H: 5 },
    { id: 'swing', nama: 'Swing', H: 20 },
    { id: 'posisi', nama: 'Posisi', H: 60 },
    { id: 'investasi', nama: 'Investasi', H: 120 }
] as const;
export type GayaId = typeof GAYA[number]['id'];
export const gayaDariH = (H: number): GayaId => (H <= 1 ? 'scalping' : H <= 5 ? 'pendek' : H <= 20 ? 'swing' : H <= 60 ? 'posisi' : 'investasi');

/** Bobot awal pilar per gaya (sebelum bukti data). Pilar yang terbukti di data uji mendapat tambahan, yang tidak terbukti berkurang. */
export const PRIOR: Record<GayaId, Record<Pilar, number>> = {
    scalping: { fundamental: 0.04, teknikal: 0.45, whales: 0.25, berita: 0.16, analis: 0, makro: 0.10 },
    pendek: { fundamental: 0.10, teknikal: 0.36, whales: 0.23, berita: 0.15, analis: 0.04, makro: 0.12 },
    swing: { fundamental: 0.25, teknikal: 0.25, whales: 0.19, berita: 0.13, analis: 0.06, makro: 0.12 },
    posisi: { fundamental: 0.34, teknikal: 0.18, whales: 0.17, berita: 0.10, analis: 0.08, makro: 0.13 },
    investasi: { fundamental: 0.44, teknikal: 0.10, whales: 0.14, berita: 0.08, analis: 0.08, makro: 0.16 }
};

export interface DefInd { id: string; pilar: Pilar; nama: string; info: string; riwayat: boolean; pasar?: Pasar }
export const IND: DefInd[] = [
    // Fundamental — semuanya relatif terhadap median sektor pada tanggal yang sama.
    { id: 'per', pilar: 'fundamental', nama: 'Valuasi P/E vs median sektor', info: 'Harga dibagi laba per saham, dibanding median saham sesektor. Lebih rendah dari median = lebih murah.', riwayat: true },
    { id: 'pbv', pilar: 'fundamental', nama: 'P/BV vs median sektor', info: 'Harga dibagi nilai buku per saham, dibanding median sektor.', riwayat: true },
    { id: 'roe', pilar: 'fundamental', nama: 'ROE vs median sektor', info: 'Laba bersih dibagi ekuitas — seberapa efisien modal pemegang saham menghasilkan laba.', riwayat: true },
    { id: 'der', pilar: 'fundamental', nama: 'Kesehatan DER vs median sektor', info: 'Total utang dibagi ekuitas. Lebih rendah = neraca lebih aman.', riwayat: true },
    { id: 'npm', pilar: 'fundamental', nama: 'Margin laba bersih vs median sektor', info: 'Laba bersih dibagi pendapatan.', riwayat: true },
    { id: 'rg', pilar: 'fundamental', nama: 'Pertumbuhan pendapatan YoY vs median sektor', info: 'Kenaikan pendapatan tahunan dibanding tahun sebelumnya.', riwayat: true },
    // Teknikal
    { id: 'ema2050', pilar: 'teknikal', nama: 'EMA 20 vs EMA 50 (struktur tren)', info: 'Selisih rata-rata eksponensial 20 & 50 hari. Positif = tren menengah naik.', riwayat: true },
    { id: 'macdH', pilar: 'teknikal', nama: 'Histogram MACD (12/26/9)', info: 'Selisih MACD dengan garis sinyalnya, dibagi harga. Positif = momentum menguat.', riwayat: true },
    { id: 'rsi14', pilar: 'teknikal', nama: 'RSI 14', info: 'Kekuatan relatif 14 hari (0–100). Di bawah 30 jenuh jual, di atas 70 jenuh beli.', riwayat: true },
    { id: 'rsi2', pilar: 'teknikal', nama: 'RSI 2 (jenuh jangka sangat pendek)', info: 'RSI 2 hari — sering dipakai untuk pantulan jangka pendek.', riwayat: true },
    { id: 'hargaEma20', pilar: 'teknikal', nama: 'Harga vs EMA 20', info: 'Jarak harga dari rata-rata 20 hari.', riwayat: true },
    { id: 'hargaSma200', pilar: 'teknikal', nama: 'Harga vs SMA 200', info: 'Jarak harga dari rata-rata 200 hari (tren jangka panjang).', riwayat: true },
    { id: 'bbPct', pilar: 'teknikal', nama: 'Posisi Bollinger %B (20, 2)', info: '0 = di pita bawah, 1 = di pita atas.', riwayat: true },
    { id: 'mom63', pilar: 'teknikal', nama: 'Momentum 3 bulan', info: 'Perubahan harga 63 hari bursa terakhir.', riwayat: true },
    { id: 'rs126', pilar: 'teknikal', nama: 'Kekuatan relatif 6 bulan vs indeks', info: 'Hasil 6 bulan saham dikurangi hasil indeks.', riwayat: true },
    { id: 'jarak52', pilar: 'teknikal', nama: 'Jarak dari puncak 52 minggu', info: 'Seberapa jauh harga di bawah harga tertinggi setahun.', riwayat: true },
    { id: 'atrPct', pilar: 'teknikal', nama: 'Volatilitas (ATR 14 / harga)', info: 'Rata-rata rentang harian 14 hari dibagi harga.', riwayat: true },
    // Whales & flow
    { id: 'cmf20', pilar: 'whales', nama: 'Aliran uang institusi (CMF 20)', info: 'Chaikin Money Flow 20 hari: positif = akumulasi, negatif = distribusi.', riwayat: true },
    { id: 'volX', pilar: 'whales', nama: 'Lonjakan volume vs rata-rata 20 hari', info: 'Volume hari ini dibagi rata-rata 20 hari sebelumnya.', riwayat: true },
    { id: 'obv20', pilar: 'whales', nama: 'Tren OBV 20 hari', info: 'Perubahan On-Balance Volume 20 hari dibagi total volume — arah tekanan beli/jual.', riwayat: true },
    { id: 'asing20', pilar: 'whales', nama: 'Aliran asing bersih 20 hari', info: 'Beli dikurangi jual investor asing 20 hari, dibagi rata-rata nilai transaksi harian.', riwayat: true, pasar: 'idx' },
    { id: 'insider', pilar: 'whales', nama: 'Insider SEC Form 4', info: 'Transaksi pembelian/penjualan orang dalam perusahaan yang dilaporkan ke SEC.', riwayat: false, pasar: 'us' },
    // Berita
    { id: 'berita', pilar: 'berita', nama: 'Sentimen berita emiten', info: 'Rata-rata sentimen judul berita terbaru tentang saham ini.', riwayat: false },
    // Analis
    { id: 'konsensus', pilar: 'analis', nama: 'Konsensus rating & target harga analis', info: 'Persentase rekomendasi beli/tahan/jual dan jarak harga sekarang ke target rata-rata analis.', riwayat: false, pasar: 'us' },
    // Makro: rezim pasar × beta saham (supaya punya beda antar saham pada tanggal yang sama)
    { id: 'rezimTren', pilar: 'makro', nama: 'Rezim tren indeks × beta saham', info: 'Saat indeks di atas SMA 200, saham ber-beta tinggi diuntungkan; saat di bawah, saham ber-beta rendah lebih tahan.', riwayat: true },
    { id: 'rezimVol', pilar: 'makro', nama: 'Rezim volatilitas pasar × beta saham', info: 'Saat volatilitas indeks melonjak (risk-off), saham ber-beta rendah cenderung lebih tahan.', riwayat: true }
];
export const IND_RIWAYAT = IND.filter((d) => d.riwayat).map((d) => d.id);
export const FUND_IDS = ['per', 'pbv', 'roe', 'der', 'npm', 'rg'];

/* ─────────────────────────── Seri indikator dari batang harian ─────────────────────────── */
function ema(a: number[], n: number) { const k = 2 / (n + 1); const o = new Array(a.length); for (let i = 0; i < a.length; i++) o[i] = i ? a[i] * k + o[i - 1] * (1 - k) : a[i]; return o as number[]; }
function rsiSeri(c: number[], n: number) {
    const o = new Float64Array(c.length).fill(NaN); if (c.length < n + 2) return o;
    let up = 0, dn = 0;
    for (let i = 1; i <= n; i++) { const d = c[i] - c[i - 1]; if (d > 0) up += d; else dn -= d; }
    up /= n; dn /= n; o[n] = dn === 0 ? 100 : 100 - 100 / (1 + up / dn);
    for (let i = n + 1; i < c.length; i++) { const d = c[i] - c[i - 1]; up = (up * (n - 1) + Math.max(0, d)) / n; dn = (dn * (n - 1) + Math.max(0, -d)) / n; o[i] = dn === 0 ? 100 : 100 - 100 / (1 + up / dn); }
    return o;
}
export interface InfoAcuan { c: Map<string, number>; tren: Map<string, number>; volz: Map<string, number>; ret: Map<string, number> }
/** Info indeks per tanggal: penutupan, tren vs SMA200, z-skor volatilitas 20 hari terhadap setahun, return harian. */
export function infoAcuan(rows: BarV[]): InfoAcuan {
    const c = rows.map((r) => r.c), out: InfoAcuan = { c: new Map(), tren: new Map(), volz: new Map(), ret: new Map() };
    const r1 = c.map((x, i) => (i ? Math.log(x / c[i - 1]) : 0));
    const vol: number[] = [];
    let s200 = 0;
    for (let i = 0; i < rows.length; i++) {
        s200 += c[i]; if (i >= 200) s200 -= c[i - 200];
        out.c.set(rows[i].t, c[i]); out.ret.set(rows[i].t, i ? c[i] / c[i - 1] - 1 : 0);
        if (i >= 199) out.tren.set(rows[i].t, c[i] / (s200 / 200) - 1);
        if (i >= 20) { const w = r1.slice(i - 19, i + 1); const m = w.reduce((a, b) => a + b, 0) / 20; vol[i] = Math.sqrt(w.reduce((a, b) => a + (b - m) ** 2, 0) / 19) * Math.sqrt(252); }
        if (i >= 272) {
            const w = vol.slice(i - 251, i + 1).filter((x) => Number.isFinite(x)); const m = w.reduce((a, b) => a + b, 0) / w.length;
            const sd = Math.sqrt(w.reduce((a, b) => a + (b - m) ** 2, 0) / w.length) || 1; out.volz.set(rows[i].t, (vol[i] - m) / sd);
        }
    }
    return out;
}
/** Beta saham vs indeks dari ±252 hari sampai indeks i (hanya data lampau), dibatasi 0,2–3. */
export function betaPada(rows: BarV[], i: number, ac: InfoAcuan) {
    const xs: number[] = [], ys: number[] = [];
    for (let k = Math.max(1, i - 251); k <= i; k++) { const a = ac.ret.get(rows[k].t); if (a == null || !ac.c.has(rows[k - 1].t)) continue; xs.push(a); ys.push(rows[k].c / rows[k - 1].c - 1); }
    if (xs.length < 120) return 1;
    const mx = xs.reduce((p, q) => p + q, 0) / xs.length, my = ys.reduce((p, q) => p + q, 0) / ys.length;
    let cov = 0, v = 0; for (let k = 0; k < xs.length; k++) { cov += (xs[k] - mx) * (ys[k] - my); v += (xs[k] - mx) ** 2; }
    return v > 0 ? Math.max(0.2, Math.min(3, cov / v)) : 1;
}
/** Semua indikator teknikal & whales berbasis harga untuk tiap hari (NaN bila belum cukup data). */
export function seriIndikator(rows: BarV[], ac: InfoAcuan): Record<string, Float64Array> {
    const n = rows.length, c = rows.map((r) => r.c), h = rows.map((r) => r.h), l = rows.map((r) => r.l), v = rows.map((r) => r.v || 0);
    const z = () => new Float64Array(n).fill(NaN);
    const o: Record<string, Float64Array> = {};
    for (const k of ['ema2050', 'macdH', 'hargaEma20', 'hargaSma200', 'bbPct', 'mom63', 'rs126', 'jarak52', 'atrPct', 'cmf20', 'volX', 'obv20']) o[k] = z();
    const e20 = ema(c, 20), e50 = ema(c, 50), e12 = ema(c, 12), e26 = ema(c, 26);
    const macd = e12.map((x, i) => x - e26[i]), sig = ema(macd, 9);
    o.rsi14 = rsiSeri(c, 14); o.rsi2 = rsiSeri(c, 2);
    let s20 = 0, s20q = 0, s200 = 0, atr = 0, mfv = 0, vs = 0, obv = 0; const obvA: number[] = [];
    for (let i = 0; i < n; i++) {
        s20 += c[i]; s20q += c[i] * c[i]; s200 += c[i];
        if (i >= 20) { s20 -= c[i - 20]; s20q -= c[i - 20] ** 2; }
        if (i >= 200) s200 -= c[i - 200];
        const tr = i ? Math.max(h[i] - l[i], Math.abs(h[i] - c[i - 1]), Math.abs(l[i] - c[i - 1])) : h[i] - l[i];
        atr = i < 14 ? atr + tr / 14 : (atr * 13 + tr) / 14;
        const rg = h[i] - l[i], mf = rg > 0 ? (((c[i] - l[i]) - (h[i] - c[i])) / rg) * v[i] : 0;
        mfv += mf; vs += v[i]; if (i >= 20) { const rg0 = h[i - 20] - l[i - 20]; mfv -= rg0 > 0 ? (((c[i - 20] - l[i - 20]) - (h[i - 20] - c[i - 20])) / rg0) * v[i - 20] : 0; vs -= v[i - 20]; }
        if (i) obv += c[i] > c[i - 1] ? v[i] : c[i] < c[i - 1] ? -v[i] : 0; obvA.push(obv);
        if (i >= 50) o.ema2050[i] = (e20[i] / e50[i] - 1) * 100;
        if (i >= 35) o.macdH[i] = ((macd[i] - sig[i]) / c[i]) * 100;
        if (i >= 20) {
            o.hargaEma20[i] = (c[i] / e20[i] - 1) * 100;
            const m = s20 / 20, sd = Math.sqrt(Math.max(0, s20q / 20 - m * m)); if (sd > 0) o.bbPct[i] = (c[i] - (m - 2 * sd)) / (4 * sd);
            if (vs > 0) o.cmf20[i] = mfv / vs;
            const avgV = (vs - v[i] + v[i - 20]) / 20; if (avgV > 0) o.volX[i] = v[i] / avgV;
            if (vs > 0) o.obv20[i] = (obvA[i] - obvA[i - 20]) / vs;
        }
        if (i >= 199) o.hargaSma200[i] = (c[i] / (s200 / 200) - 1) * 100;
        if (i >= 63) o.mom63[i] = (c[i] / c[i - 63] - 1) * 100;
        if (i >= 126) { const b0 = ac.c.get(rows[i - 126].t), b1 = ac.c.get(rows[i].t); if (b0 && b1) o.rs126[i] = ((c[i] / c[i - 126]) - (b1 / b0)) * 100; }
        if (i >= 251) { let hi = 0; for (let k = i - 251; k <= i; k++) if (h[k] > hi) hi = h[k]; o.jarak52[i] = (c[i] / hi - 1) * 100; }
        if (i >= 14) o.atrPct[i] = (atr / c[i]) * 100;
    }
    return o;
}

/* ─────────────────────────── Poin kontinu & statistik ─────────────────────────── */
/** Poin indikator: anchor = kuantil 10/30/50/70/90 di data latih, p = poin tiap anchor; di antara anchor diinterpolasi (tanpa loncatan). */
export function poin(x: number, a: number[], p: number[]) {
    if (!Number.isFinite(x) || !a?.length) return NaN;
    if (x <= a[0]) return p[0];
    for (let k = 1; k < a.length; k++) if (x <= a[k]) { const f = a[k] === a[k - 1] ? 0.5 : (x - a[k - 1]) / (a[k] - a[k - 1]); return p[k - 1] + f * (p[k] - p[k - 1]); }
    return p[p.length - 1];
}
function peringkat(a: number[]) { const idx = a.map((_, i) => i).sort((i, j) => a[i] - a[j]); const r = new Array(a.length); let i = 0; while (i < idx.length) { let j = i; while (j + 1 < idx.length && a[idx[j + 1]] === a[idx[i]]) j++; for (let k = i; k <= j; k++) r[idx[k]] = (i + j) / 2; i = j + 1; } return r as number[]; }
/** Korelasi peringkat Spearman. */
export function spearman(x: number[], y: number[]) {
    const n = x.length; if (n < 5) return NaN;
    const rx = peringkat(x), ry = peringkat(y), m = (n - 1) / 2;
    let sxy = 0, sxx = 0, syy = 0; for (let i = 0; i < n; i++) { const a = rx[i] - m, b = ry[i] - m; sxy += a * b; sxx += a * a; syy += b * b; }
    return sxx > 0 && syy > 0 ? sxy / Math.sqrt(sxx * syy) : NaN;
}
/** IC rata-rata per tanggal & t dengan koreksi periode tumpang-tindih (sampel efektif = jumlah tanggal × langkah/H). */
export function icPerTanggal(grup: Map<number, { x: number[]; y: number[] }>, H: number, langkah = 5) {
    const ics: number[] = [];
    for (const g of grup.values()) { const r = spearman(g.x, g.y); if (Number.isFinite(r)) ics.push(r); }
    const nD = ics.length; if (nD < 8) return { ic: NaN, t: NaN, nD, nEff: 0 };
    const m = ics.reduce((a, b) => a + b, 0) / nD, sd = Math.sqrt(ics.reduce((a, b) => a + (b - m) ** 2, 0) / (nD - 1)) || 1e-9;
    const nEff = Math.max(1, nD * Math.min(1, langkah / H));
    return { ic: m, t: m / (sd / Math.sqrt(nEff)), nD, nEff: Math.round(nEff) };
}
/** Batas t untuk "kuat": koreksi banyak uji (Bonferroni, satu sisi) — makin banyak yang diuji, makin tinggi batasnya. */
export function batasT(M: number) { const p = 0.05 / Math.max(1, M); return Math.min(4.5, Math.max(3, Math.sqrt(-2 * Math.log(p)) - 0.8)); }
export function levelBukti(t: number, tHold: number | null, icHold: number | null, M: number): Level {
    if (!Number.isFinite(t)) return 'belum';
    if (t >= batasT(M)) return tHold != null && icHold != null && icHold > 0 && tHold >= 1.65 ? 'terkuat' : 'kuat';
    return t >= 2 ? 'sedang' : 'lemah';
}

/* ─────────────────────────── Konfigurasi versi ─────────────────────────── */
export interface StatInd {
    id: string; a: number[]; p: number[];
    ic: number | null; t: number | null; icHold: number | null; tHold: number | null;
    n: number; nEff: number; win: number | null; base: number | null; edge: number | null; median: number | null;
    level: Level; dipakai: boolean; bobot: number;
}
export interface StatPilar { bobot: number; prior: number; ic: number | null; icHold: number | null; tHold: number | null }
export interface ConfGaya {
    H: number; ind: Record<string, StatInd>; pilar: Record<Pilar, StatPilar>;
    regang: { m: number; k: number }; // skor akhir = 50 + (mentah − m) × k  (sebaran ±12 poin)
    final: { icHold: number | null; tHold: number | null; brier: number | null; brierBase: number | null; bss: number | null; win: number | null; base: number | null; edge: number | null; n: number; nEff: number; kal: { a: number; b: number }; ex: { a: number; b: number }; kalBin: Array<{ pred: number; aktual: number; n: number }> };
}
export interface Versi {
    v: number; at: number; pasar: Pasar; dari: string; sampai: string; potong: string; nSaham: number; nSampel: number;
    uji: number; ujiTotal: number; batasT: number;
    grup: Record<string, { nama: string; nSaham: number; gaya: Record<GayaId, ConfGaya> }>;
    ringkas: { icHold: number | null; win: number | null; base: number | null; edge: number | null; bss: number | null };
    catatan: string[];
}
export interface RiwayatVersi { v: number; at: number; diterima: boolean; alasan: string; ringkas: Versi['ringkas']; uji: number; nSampel: number }

/** Logistik sederhana P(y=1 | x) = σ(a + b·x) dengan gradien (x sudah diskalakan). */
export function fitLogistik(x: number[], y: number[]) {
    let a = 0, b = 0; const n = x.length; if (!n) return { a: 0, b: 0 };
    for (let it = 0; it < 300; it++) {
        let ga = 0, gb = 0, haa = 0, hab = 0, hbb = 0;
        for (let i = 0; i < n; i++) { const p = 1 / (1 + Math.exp(-(a + b * x[i]))), w = p * (1 - p); ga += y[i] - p; gb += (y[i] - p) * x[i]; haa += w; hab += w * x[i]; hbb += w * x[i] * x[i]; }
        haa += 1e-6; hbb += 1e-3; // sedikit regularisasi
        const det = haa * hbb - hab * hab; if (Math.abs(det) < 1e-12) break;
        const da = (hbb * ga - hab * gb) / det, db = (haa * gb - hab * ga) / det;
        a += da; b += db; if (Math.abs(da) + Math.abs(db) < 1e-7) break;
    }
    return { a, b };
}
export function fitLinear(x: number[], y: number[]) {
    const n = x.length; if (n < 3) return { a: 0, b: 0 };
    const mx = x.reduce((p, q) => p + q, 0) / n, my = y.reduce((p, q) => p + q, 0) / n;
    let sxy = 0, sxx = 0; for (let i = 0; i < n; i++) { sxy += (x[i] - mx) * (y[i] - my); sxx += (x[i] - mx) ** 2; }
    const b = sxx > 0 ? sxy / sxx : 0; return { a: my - b * mx, b };
}
export const sigmoid = (z: number) => 1 / (1 + Math.exp(-z));

/** Putusan dari skor akhir (0–100; 50 = tanpa keunggulan; sebaran ±12 poin di data latih). */
export function putusan(skor: number) {
    return skor >= 62 ? 'Layak Masuk' : skor >= 55 ? 'Cukup Layak' : skor > 45 ? 'Netral' : skor > 38 ? 'Kurang Layak' : 'Hindari';
}
/** Skor akhir dari poin per pilar + konfigurasi gaya. Pilar tanpa poin (data kosong) tidak ikut; bobotnya dibagi ke pilar lain. */
export function skorAkhir(conf: ConfGaya, poinPilar: Partial<Record<Pilar, number>>) {
    let s = 0, w = 0; const pakai: Partial<Record<Pilar, number>> = {};
    for (const p of PILAR) { const x = poinPilar[p.id], b = conf.pilar[p.id]?.bobot || 0; if (x == null || !Number.isFinite(x) || b <= 0) continue; s += x * b; w += b; pakai[p.id] = b; }
    const mentah = w > 0 ? s / w : 50;
    const skor = Math.max(1, Math.min(99, 50 + (mentah - conf.regang.m) * conf.regang.k));
    const bobotEfektif: Partial<Record<Pilar, number>> = {}; for (const k of Object.keys(pakai) as Pilar[]) bobotEfektif[k] = +(pakai[k]! / w).toFixed(3);
    return { skor, mentah, bobotEfektif };
}
/** Poin per pilar dari poin indikator yang dipakai (rata-rata berbobot). Indikator tanpa riwayat dipakai hanya bila pilarnya tidak punya indikator lain. */
export function poinPilar(conf: ConfGaya, poinInd: Record<string, number>) {
    const out: Partial<Record<Pilar, number>> = {};
    for (const p of PILAR) {
        let s = 0, w = 0;
        for (const d of IND) {
            if (d.pilar !== p.id) continue; const st = conf.ind[d.id]; const x = poinInd[d.id];
            if (!st?.dipakai || !Number.isFinite(x)) continue; s += x * st.bobot; w += st.bobot;
        }
        if (w > 0) out[p.id] = s / w;
    }
    return out;
}
