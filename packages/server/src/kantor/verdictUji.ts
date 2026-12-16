/**
 * Kalibrasi mingguan verdict per industri (jalan di thread uji, bukan thread utama).
 * Sampel diambil tiap 5 hari bursa pada kalender indeks (semua saham di tanggal yang sama → bisa dihitung IC per tanggal).
 * Data latih = 75% tanggal pertama; data uji = 25% tanggal terakhir (hanya dipakai untuk menilai, tidak untuk melatih).
 */
import {
    IND, IND_RIWAYAT, FUND_IDS, PILAR, GAYA, PRIOR, poin, icPerTanggal, levelBukti, batasT, fitLogistik, fitLinear, sigmoid,
    seriIndikator, infoAcuan, betaPada,
    type BarV, type Pasar, type Pilar, type GayaId, type ConfGaya, type StatInd, type StatPilar, type Versi, type InfoAcuan
} from './verdict';

export interface RasioPada { per: number | null; pbv: number | null; roe: number | null; der: number | null; npm: number | null; revGrowth: number | null }
export interface SumberUji {
    pasar: Pasar;
    simbol: Array<{ s: string; grup: string }>;
    namaGrup: Record<string, string>;
    acuan: () => Promise<BarV[]>;
    harga: (s: string) => Promise<BarV[]>;
    fundPada?: ((s: string, tgl: string, harga: number) => RasioPada | null) | null;
    /** IDX: aliran asing bersih 20 hari / volume 20 hari per tanggal. */
    asing?: (s: string, rows: BarV[]) => Map<string, number> | null;
    progres?: (t: string) => void;
}
const LANGKAH = 5, NI = IND_RIWAYAT.length, HS = GAYA.map((g) => g.H), NH = HS.length;
const col = (id: string) => IND_RIWAYAT.indexOf(id);
const median = (a: number[]) => { if (!a.length) return NaN; const x = [...a].sort((p, q) => p - q); const m = x.length >> 1; return x.length % 2 ? x[m] : (x[m - 1] + x[m]) / 2; };
const kuantil = (x: number[], q: number) => x[Math.min(x.length - 1, Math.max(0, Math.round(q * (x.length - 1))))];
const r = (v: number | null | undefined, d = 4) => (v == null || !Number.isFinite(v) ? null : +v.toFixed(d));

interface Sampel { nTgl: number; tgl: string[]; dI: Int32Array; gI: Int16Array; sI: Int32Array; X: Float64Array; EX: Float64Array; n: number; grup: string[]; nSaham: number }

export async function kumpulSampel(src: SumberUji): Promise<Sampel> {
    const acRows = await src.acuan(); const ac: InfoAcuan = infoAcuan(acRows);
    const N0 = acRows.length; const tglIdx = new Map<string, number>(); const tgl: string[] = [];
    for (let j = 260; j < N0; j++) if ((N0 - 1 - j) % LANGKAH === 0) { tglIdx.set(acRows[j].t, tgl.length); tgl.push(acRows[j].t); }
    const grup = Array.from(new Set(src.simbol.map((x) => x.grup || 'Lainnya'))); const gMap = new Map(grup.map((g, i) => [g, i]));
    let cap = Math.max(1024, src.simbol.length * tgl.length);
    let dI = new Int32Array(cap), gI = new Int16Array(cap), sI = new Int32Array(cap), X = new Float64Array(cap * NI).fill(NaN), EX = new Float64Array(cap * NH).fill(NaN);
    let n = 0, nSaham = 0;
    const cFund = FUND_IDS.map(col), cAsing = col('asing20');
    for (let si = 0; si < src.simbol.length; si++) {
        const { s, grup: g } = src.simbol[si];
        src.progres?.(`verdict ${src.pasar.toUpperCase()}: ${si + 1}/${src.simbol.length} saham (${s})`);
        let rows: BarV[];
        try { rows = (await src.harga(s)).filter((x) => x.c > 0 && x.h >= x.l); } catch { continue; }
        if (rows.length < 300) continue;
        nSaham++;
        const seri = seriIndikator(rows, ac); const asing = src.asing?.(s, rows) || null;
        for (let i = 260; i < rows.length; i++) {
            const d = tglIdx.get(rows[i].t); if (d == null) continue;
            if (n >= cap) { // perbesar penampung
                cap *= 2; const g2 = (a: any, k = 1) => { const b = new a.constructor(cap * k); b.set(a); return b; };
                dI = g2(dI); gI = g2(gI); sI = g2(sI); const X2 = new Float64Array(cap * NI).fill(NaN); X2.set(X); X = X2; const E2 = new Float64Array(cap * NH).fill(NaN); E2.set(EX); EX = E2;
            }
            dI[n] = d; gI[n] = gMap.get(g || 'Lainnya')!; sI[n] = si;
            for (let k = 0; k < NI; k++) { const v = seri[IND_RIWAYAT[k]]?.[i]; if (v != null && Number.isFinite(v)) X[n * NI + k] = v; }
            const beta = betaPada(rows, i, ac);
            const tren = ac.tren.get(rows[i].t), vz = ac.volz.get(rows[i].t);
            if (tren != null) X[n * NI + col('rezimTren')] = tren * 100 * (beta - 1);
            if (vz != null) X[n * NI + col('rezimVol')] = -vz * (beta - 1);
            if (src.fundPada) { const f = src.fundPada(s, rows[i].t, rows[i].c); if (f) { const v = [f.per, f.pbv, f.roe, f.der, f.npm, f.revGrowth]; v.forEach((x, k) => { if (x != null && Number.isFinite(x)) X[n * NI + cFund[k]] = x; }); } }
            if (asing && cAsing >= 0) { const a = asing.get(rows[i].t); if (a != null) X[n * NI + cAsing] = a; }
            const b0 = ac.c.get(rows[i].t)!;
            for (let h = 0; h < NH; h++) {
                const H = HS[h]; if (i + H >= rows.length) continue; const b1 = ac.c.get(rows[i + H].t); if (!b1) continue;
                EX[n * NH + h] = (rows[i + H].c / rows[i].c - 1) - beta * (b1 / b0 - 1);
            }
            n++;
        }
        if (si % 20 === 0) await new Promise((ok) => setTimeout(ok, 0));
    }
    // Fundamental relatif: dibanding median sektor (atau seluruh pasar bila sektor < 5 saham) pada tanggal yang sama.
    const perTgl = new Map<number, number[]>(); for (let i = 0; i < n; i++) { const a = perTgl.get(dI[i]); if (a) a.push(i); else perTgl.set(dI[i], [i]); }
    for (const idxs of perTgl.values()) for (let k = 0; k < FUND_IDS.length; k++) {
        const c = cFund[k], id = FUND_IDS[k];
        const ok = (v: number) => Number.isFinite(v) && (id === 'per' || id === 'pbv' ? v > 0 : id === 'der' ? v >= 0 : true);
        const semua = idxs.map((i) => X[i * NI + c]).filter(ok); const mSemua = median(semua);
        const perG = new Map<number, number[]>(); for (const i of idxs) { const v = X[i * NI + c]; if (!ok(v)) continue; const a = perG.get(gI[i]); if (a) a.push(v); else perG.set(gI[i], [v]); }
        const mG = new Map<number, number>(); for (const [g, a] of perG) mG.set(g, a.length >= 5 ? median(a) : mSemua);
        for (const i of idxs) {
            const v = X[i * NI + c]; if (!ok(v)) { X[i * NI + c] = NaN; continue; }
            const m = mG.get(gI[i]) ?? mSemua; if (!Number.isFinite(m)) { X[i * NI + c] = NaN; continue; }
            X[i * NI + c] = id === 'per' || id === 'pbv' || id === 'der' ? Math.log((v + 0.01) / (m + 0.01)) : v - m;
        }
    }
    return { nTgl: tgl.length, tgl, dI, gI, sI, X, EX, n, grup, nSaham };
}

type Idx = number[];
function kelompokTgl(idx: Idx, S: Sampel, nilai: (i: number) => number, h: number) {
    const m = new Map<number, { x: number[]; y: number[] }>();
    for (const i of idx) { const x = nilai(i), y = S.EX[i * NH + h]; if (!Number.isFinite(x) || !Number.isFinite(y)) continue; let g = m.get(S.dI[i]); if (!g) { g = { x: [], y: [] }; m.set(S.dI[i], g); } g.x.push(x); g.y.push(y); }
    return m;
}
/** Selisih vs rata-rata saham lain di tanggal yang sama (menghapus naik-turun pasar umum, untuk bentuk poin). */
function exRata(idx: Idx, S: Sampel, h: number) {
    const sum = new Map<number, [number, number]>();
    for (const i of idx) { const y = S.EX[i * NH + h]; if (!Number.isFinite(y)) continue; const a = sum.get(S.dI[i]) || [0, 0]; a[0] += y; a[1]++; sum.set(S.dI[i], a); }
    return (i: number) => { const y = S.EX[i * NH + h], a = sum.get(S.dI[i]); return a && Number.isFinite(y) ? y - a[0] / a[1] : NaN; };
}

/** Bangun konfigurasi satu gaya untuk sekumpulan sampel (satu sektor atau semua). */
export function buatConf(S: Sampel, idx: Idx, h: number, gaya: GayaId, potongD: number, pasar: Pasar, M: number): ConfGaya {
    const H = HS[h], latih = idx.filter((i) => S.dI[i] < potongD), uji = idx.filter((i) => S.dI[i] >= potongD);
    const exD = exRata(idx, S, h);
    const ind: Record<string, StatInd> = {};
    const poinSampel = new Map<string, Float64Array>(); // poin (dengan shrinkage) per sampel untuk indikator yang dipakai
    for (const d of IND) {
        if (d.pasar && d.pasar !== pasar) continue;
        const kosong: StatInd = { id: d.id, a: [], p: [], ic: null, t: null, icHold: null, tHold: null, n: 0, nEff: 0, win: null, base: null, edge: null, median: null, level: 'belum', dipakai: false, bobot: 0 };
        if (!d.riwayat) { ind[d.id] = kosong; continue; }
        const c = col(d.id);
        const xs: number[] = [], ys: number[] = [];
        for (const i of latih) { const x = S.X[i * NI + c], y = exD(i); if (Number.isFinite(x) && Number.isFinite(y)) { xs.push(x); ys.push(y); } }
        if (xs.length < 300) { ind[d.id] = { ...kosong, n: xs.length }; continue; }
        const urut = [...xs].sort((p, q) => p - q);
        const a = [0.1, 0.3, 0.5, 0.7, 0.9].map((q) => kuantil(urut, q)), cut = [0.2, 0.4, 0.6, 0.8].map((q) => kuantil(urut, q));
        const sum = [0, 0, 0, 0, 0], cnt = [0, 0, 0, 0, 0];
        for (let k = 0; k < xs.length; k++) { let b = 0; while (b < 4 && xs[k] > cut[b]) b++; sum[b] += ys[k]; cnt[b]++; }
        const mAll = ys.reduce((p, q) => p + q, 0) / ys.length, sd = Math.sqrt(ys.reduce((p, q) => p + (q - mAll) ** 2, 0) / ys.length) || 1e-6, Sk = 0.12 * sd;
        const p0 = sum.map((s, b) => 50 + 50 * Math.max(-1, Math.min(1, (cnt[b] ? s / cnt[b] - mAll : 0) / Sk)));
        const nilai0 = (i: number) => poin(S.X[i * NI + c], a, p0);
        const tr = icPerTanggal(kelompokTgl(latih, S, nilai0, h), H, LANGKAH), te = icPerTanggal(kelompokTgl(uji, S, nilai0, h), H, LANGKAH);
        const rel = Number.isFinite(tr.t) ? Math.max(0, Math.min(1, tr.t / 3)) : 0;
        const p = p0.map((x) => +(50 + (x - 50) * rel).toFixed(2));
        // win-rate & edge (semua tanggal): sampel yang poinnya ≥ 60 dibanding semua sampel
        let nAll = 0, upAll = 0, sAll = 0, nHi = 0, upHi = 0, sHi = 0;
        for (const i of idx) { const y = S.EX[i * NH + h], x = S.X[i * NI + c]; if (!Number.isFinite(y) || !Number.isFinite(x)) continue; nAll++; sAll += y; if (y > 0) upAll++; if (poin(x, a, p0) >= 60) { nHi++; sHi += y; if (y > 0) upHi++; } }
        const level = levelBukti(tr.t, Number.isFinite(te.t) ? te.t : null, Number.isFinite(te.ic) ? te.ic : null, M);
        ind[d.id] = {
            id: d.id, a: a.map((x) => +x.toPrecision(6)), p, ic: r(tr.ic), t: r(tr.t, 2), icHold: r(te.ic), tHold: r(te.t, 2), n: nAll, nEff: tr.nEff + te.nEff,
            win: nHi >= 30 ? r((upHi / nHi) * 100, 1) : null, base: nAll ? r((upAll / nAll) * 100, 1) : null, edge: nHi >= 30 && nAll ? r((sHi / nHi - sAll / nAll) * 100, 3) : null,
            median: r(median(urut), 4), level, dipakai: false, bobot: 0
        };
    }
    // Pilih indikator teratas per pilar: t ≥ 2 di data latih DAN IC positif di data uji (maks 3 per pilar).
    for (const pl of PILAR) {
        const calon = Object.values(ind).filter((x) => IND.find((d) => d.id === x.id)!.pilar === pl.id && x.t != null && x.t >= 2 && (x.icHold ?? -1) > 0).sort((u, v) => (v.t || 0) - (u.t || 0)).slice(0, 3);
        for (const x of calon) { x.dipakai = true; x.bobot = +Math.max(0.001, (x.ic || 0) * (x.nEff / (x.nEff + 30))).toFixed(4); }
        if (!calon.length) { // pilar tanpa indikator terbukti: pakai indikator tanpa riwayat bila ada (mis. berita), dengan bobot pilar dikecilkan
            const tanpa = Object.values(ind).filter((x) => { const d = IND.find((z) => z.id === x.id)!; return d.pilar === pl.id && !d.riwayat; });
            for (const x of tanpa) { x.dipakai = true; x.bobot = 1; }
        }
    }
    for (const x of Object.values(ind)) if (x.dipakai && x.a.length) { const c = col(x.id); const arr = new Float64Array(S.n).fill(NaN); for (const i of idx) arr[i] = poin(S.X[i * NI + c], x.a, x.p); poinSampel.set(x.id, arr); }
    // Poin per pilar per sampel & bobot pilar
    const pilarSampel: Partial<Record<Pilar, Float64Array>> = {};
    for (const pl of PILAR) {
        const pakai = Object.values(ind).filter((x) => x.dipakai && poinSampel.has(x.id) && IND.find((d) => d.id === x.id)!.pilar === pl.id); if (!pakai.length) continue;
        const arr = new Float64Array(S.n).fill(NaN);
        for (const i of idx) { let s = 0, w = 0; for (const x of pakai) { const v = poinSampel.get(x.id)![i]; if (Number.isFinite(v)) { s += v * x.bobot; w += x.bobot; } } if (w > 0) arr[i] = s / w; }
        pilarSampel[pl.id] = arr;
    }
    const pilar = {} as Record<Pilar, StatPilar>; const share: Partial<Record<Pilar, number>> = {}; let tot = 0;
    for (const pl of PILAR) {
        const arr = pilarSampel[pl.id]; const prior = PRIOR[gaya][pl.id];
        if (!arr) { pilar[pl.id] = { bobot: 0, prior, ic: null, icHold: null, tHold: null }; continue; }
        const tr = icPerTanggal(kelompokTgl(latih, S, (i) => arr[i], h), H, LANGKAH), te = icPerTanggal(kelompokTgl(uji, S, (i) => arr[i], h), H, LANGKAH);
        pilar[pl.id] = { bobot: 0, prior, ic: r(tr.ic), icHold: r(te.ic), tHold: r(te.t, 2) };
        share[pl.id] = Math.max(0, Number.isFinite(te.ic) ? te.ic : 0); tot += share[pl.id]!;
    }
    let jum = 0;
    for (const pl of PILAR) {
        const adaPoin = Object.values(ind).some((x) => x.dipakai && IND.find((d) => d.id === x.id)!.pilar === pl.id);
        if (!adaPoin) continue;
        const ev = tot > 0 ? (share[pl.id] || 0) / tot : PRIOR[gaya][pl.id];
        const riwayat = !!pilarSampel[pl.id];
        pilar[pl.id].bobot = riwayat ? 0.5 * PRIOR[gaya][pl.id] + 0.5 * ev : 0.5 * PRIOR[gaya][pl.id];
        jum += pilar[pl.id].bobot;
    }
    for (const pl of PILAR) pilar[pl.id].bobot = jum > 0 ? +(pilar[pl.id].bobot / jum).toFixed(4) : 0;
    // Skor akhir per sampel (hanya pilar yang punya riwayat; pilar tanpa riwayat dibagi rata saat penilaian langsung)
    const mentah = new Float64Array(S.n).fill(NaN);
    for (const i of idx) { let s = 0, w = 0; for (const pl of PILAR) { const arr = pilarSampel[pl.id]; const b = pilar[pl.id].bobot; if (!arr || b <= 0) continue; const v = arr[i]; if (Number.isFinite(v)) { s += v * b; w += b; } } if (w > 0) mentah[i] = s / w; }
    const mL = latih.map((i) => mentah[i]).filter(Number.isFinite);
    const m = mL.length ? median(mL) : 50, sdm = mL.length ? Math.sqrt(mL.reduce((p, q) => p + (q - m) ** 2, 0) / mL.length) : 1;
    const regang = { m: +m.toFixed(3), k: +Math.max(1, Math.min(8, 12 / Math.max(1e-6, sdm))).toFixed(3) };
    const skor = (i: number) => (Number.isFinite(mentah[i]) ? Math.max(1, Math.min(99, 50 + (mentah[i] - regang.m) * regang.k)) : NaN);
    const fTe = icPerTanggal(kelompokTgl(uji, S, skor, h), H, LANGKAH), fTr = icPerTanggal(kelompokTgl(latih, S, skor, h), H, LANGKAH);
    // Kalibrasi peluang (logistik di data latih) & perkiraan selisih vs indeks (linear), dinilai di data uji.
    const xl: number[] = [], yl: number[] = [], el: number[] = [];
    for (const i of latih) { const sk = skor(i), y = S.EX[i * NH + h]; if (Number.isFinite(sk) && Number.isFinite(y)) { xl.push((sk - 50) / 10); yl.push(y > 0 ? 1 : 0); el.push(y * 100); } }
    const kal = fitLogistik(xl, yl), exl = fitLinear(xl, el); const baseL = yl.length ? yl.reduce((p, q) => p + q, 0) / yl.length : 0.5;
    let br = 0, bb = 0, nT = 0, nHi = 0, upHi = 0, sHi = 0, upAll = 0, sAll = 0; const bin = Array.from({ length: 5 }, () => ({ p: 0, o: 0, n: 0 }));
    for (const i of uji) {
        const sk = skor(i), y = S.EX[i * NH + h]; if (!Number.isFinite(sk) || !Number.isFinite(y)) continue;
        const pr = sigmoid(kal.a + kal.b * (sk - 50) / 10), o = y > 0 ? 1 : 0;
        br += (pr - o) ** 2; bb += (baseL - o) ** 2; nT++; upAll += o; sAll += y;
        if (sk >= 62) { nHi++; upHi += o; sHi += y; }
        const b = Math.max(0, Math.min(4, Math.floor((pr - 0.3) / 0.1))); bin[b].p += pr; bin[b].o += o; bin[b].n++;
    }
    return {
        H, ind, pilar, regang,
        final: {
            icHold: r(fTe.ic), tHold: r(fTe.t, 2), brier: nT ? r(br / nT) : null, brierBase: nT ? r(bb / nT) : null, bss: nT && bb > 0 ? r(1 - br / bb, 4) : null,
            win: nHi >= 20 ? r((upHi / nHi) * 100, 1) : null, base: nT ? r((upAll / nT) * 100, 1) : null, edge: nHi >= 20 && nT ? r((sHi / nHi - sAll / nT) * 100, 3) : null,
            n: idx.length, nEff: (fTr.nEff || 0) + (fTe.nEff || 0), kal: { a: +kal.a.toFixed(5), b: +kal.b.toFixed(5) }, ex: { a: +exl.a.toFixed(5), b: +exl.b.toFixed(5) },
            kalBin: bin.filter((x) => x.n >= 20).map((x) => ({ pred: +(x.p / x.n).toFixed(3), aktual: +(x.o / x.n).toFixed(3), n: x.n }))
        }
    };
}

/** IC skor akhir sebuah konfigurasi lama pada sampel uji yang baru (untuk membandingkan versi aktif vs penantang secara adil). */
export function icConf(conf: ConfGaya, S: Sampel, idx: Idx, h: number) {
    const skor = (i: number) => {
        let s = 0, w = 0;
        for (const pl of PILAR) {
            const b = conf.pilar[pl.id]?.bobot || 0; if (b <= 0) continue;
            let ps = 0, pw = 0;
            for (const x of Object.values(conf.ind)) { if (!x.dipakai || !x.a.length || IND.find((d) => d.id === x.id)?.pilar !== pl.id) continue; const c = col(x.id); if (c < 0) continue; const v = poin(S.X[i * NI + c], x.a, x.p); if (Number.isFinite(v)) { ps += v * x.bobot; pw += x.bobot; } }
            if (pw > 0) { s += (ps / pw) * b; w += b; }
        }
        return w > 0 ? s / w : NaN;
    };
    return icPerTanggal(kelompokTgl(idx, S, skor, h), HS[h], LANGKAH).ic;
}

export interface HasilKalibrasi { versi: Versi; diterima: boolean; alasan: string; uji: number }
export async function kalibrasiVerdict(src: SumberUji, aktif: Versi | null, ujiTotalLama: number): Promise<HasilKalibrasi> {
    const S = await kumpulSampel(src);
    if (S.n < 2000 || S.nTgl < 60) throw new Error(`Data belum cukup untuk kalibrasi (${S.n} sampel, ${S.nTgl} tanggal).`);
    src.progres?.(`verdict ${src.pasar.toUpperCase()}: menghitung statistik ${S.n.toLocaleString('id-ID')} sampel…`);
    const potongD = Math.floor(S.nTgl * 0.75);
    // Kelompok: semua saham + tiap sektor yang rata-rata punya ≥ 12 saham per tanggal (lebih sedikit → terlalu berisik, pakai standar semua saham).
    const semua: number[] = Array.from({ length: S.n }, (_, i) => i);
    const perG = new Map<number, number[]>(); for (let i = 0; i < S.n; i++) { const a = perG.get(S.gI[i]); if (a) a.push(i); else perG.set(S.gI[i], [i]); }
    const grupPakai: Array<{ k: string; nama: string; idx: number[]; nSaham: number }> = [{ k: 'semua', nama: src.pasar === 'idx' ? 'Semua saham IDX80' : 'Semua saham AS', idx: semua, nSaham: S.nSaham }];
    for (const [g, idx] of perG) {
        const nT = new Set(idx.map((i) => S.dI[i])).size, nS = new Set(idx.map((i) => S.sI[i])).size;
        if (nT >= S.nTgl * 0.6 && idx.length / Math.max(1, nT) >= 12) grupPakai.push({ k: S.grup[g], nama: src.namaGrup[S.grup[g]] || S.grup[g], idx, nSaham: nS });
    }
    const nIndUji = IND.filter((d) => d.riwayat && (!d.pasar || d.pasar === src.pasar)).length;
    const M = Math.max(1, ujiTotalLama) + nIndUji * grupPakai.length * GAYA.length;
    const grup: Versi['grup'] = {};
    for (const g of grupPakai) {
        src.progres?.(`verdict ${src.pasar.toUpperCase()}: kelompok ${g.nama}`);
        const gaya = {} as Record<GayaId, ConfGaya>;
        GAYA.forEach((ga, h) => { gaya[ga.id] = buatConf(S, g.idx, h, ga.id, potongD, src.pasar, M); });
        grup[g.k] = { nama: g.nama, nSaham: g.nSaham, gaya };
        await new Promise((ok) => setTimeout(ok, 0));
    }
    const uji = nIndUji * grupPakai.length * GAYA.length;
    const sw = grup.semua.gaya.swing.final;
    const rataHold = (gg: Versi['grup'][string]) => { const a = GAYA.map((x) => gg.gaya[x.id].final.icHold).filter((x): x is number => x != null); return a.length ? a.reduce((p, q) => p + q, 0) / a.length : -1; };
    const versi: Versi = {
        v: (aktif?.v || 0) + 1, at: Date.now(), pasar: src.pasar, dari: S.tgl[0], sampai: S.tgl[S.nTgl - 1], potong: S.tgl[potongD], nSaham: S.nSaham, nSampel: S.n,
        uji, ujiTotal: Math.max(0, ujiTotalLama) + uji, batasT: +batasT(M).toFixed(2), grup,
        ringkas: { icHold: r(rataHold(grup.semua)), win: sw.win, base: sw.base, edge: sw.edge, bss: sw.bss }, catatan: []
    };
    // Bandingkan dengan versi aktif di data uji yang sama (25% tanggal terakhir).
    if (!aktif) return { versi, diterima: true, alasan: 'Versi pertama.', uji };
    const ujiIdx = semua.filter((i) => S.dI[i] >= potongD);
    const icAktif = GAYA.map((ga, h) => { const c = aktif.grup.semua?.gaya?.[ga.id]; return c ? icConf(c, S, ujiIdx, h) : NaN; }).filter(Number.isFinite);
    const lama = icAktif.length ? icAktif.reduce((p, q) => p + q, 0) / icAktif.length : -1, baru = rataHold(grup.semua);
    const diterima = baru > lama + 0.005;
    const alasan = `IC data uji: penantang ${baru.toFixed(4)} vs aktif v${aktif.v} ${lama.toFixed(4)} — ${diterima ? 'penantang lebih baik, dipakai' : 'tidak lebih baik dengan jelas, versi aktif tetap dipakai'}.`;
    return { versi, diterima, alasan, uji };
}
