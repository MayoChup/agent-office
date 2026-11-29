/**
 * Auto Signal: tanda teknikal otomatis dari candle yang sudah tutup — pola candle, persilangan MA, breakout,
 * puncak/lembah ayunan (grafik harga), zona & silang 50 (RSI), silang sinyal & silang 0 (MACD).
 * Tiap tanda: arah (1 naik, -1 turun, 0 netral), nama, label pendek, satu kalimat arti.
 */
export type Panel = 'harga' | 'rsi' | 'macd';
export interface Tanda { i: number; panel: Panel; kode: string; arah: 1 | -1 | 0; nama: string; pendek: string; arti: string; kuat: number }
export interface TitikSinyal { i: number; panel: Panel; arah: 1 | -1 | 0; tanda: Tanda[] }
interface K { o: number; h: number; l: number; c: number }

const ARTI: Record<string, [string, string, string, 1 | -1 | 0, number]> = {
    // kode: [nama, label pendek, arti, arah, kekuatan]
    bullEngulf: ['Bullish engulfing', 'Bull engulf', 'Candle hijau menelan candle merah sebelumnya: pembeli mulai menang, sering jadi awal naik.', 1, 3],
    bearEngulf: ['Bearish engulfing', 'Bear engulf', 'Candle merah menelan candle hijau sebelumnya: penjual mulai menang, sering jadi awal turun.', -1, 3],
    hammer: ['Hammer', 'Hammer', 'Ekor bawah panjang setelah turun: harga sempat dijual tapi dibeli balik — tanda pantulan naik.', 1, 2],
    shootingStar: ['Shooting star', 'Shooting star', 'Ekor atas panjang setelah naik: harga sempat naik tapi dijual balik — tanda rawan turun.', -1, 2],
    doji: ['Doji', 'Doji', 'Buka ≈ tutup: pembeli & penjual seimbang. Setelah tren panjang, sering tanda tren melemah.', 0, 1],
    goldenCross: ['Golden cross', 'Golden cross', 'MA50 menembus ke atas MA200: tren jangka menengah berbalik naik.', 1, 3],
    deathCross: ['Death cross', 'Death cross', 'MA50 menembus ke bawah MA200: tren jangka menengah berbalik turun.', -1, 3],
    tembusMa50Naik: ['Tembus MA50 ke atas', 'MA50 ↑', 'Harga tutup kembali di atas rata-rata 50 hari: tren pendek membaik.', 1, 2],
    tembusMa50Turun: ['Jatuh di bawah MA50', 'MA50 ↓', 'Harga tutup di bawah rata-rata 50 hari: tren pendek melemah.', -1, 2],
    breakout: ['Breakout 20 hari', 'Breakout ↑', 'Tutup di atas harga tertinggi 20 candle terakhir: pembeli mendorong ke level baru.', 1, 3],
    breakdown: ['Breakdown 20 hari', 'Breakdown ↓', 'Tutup di bawah harga terendah 20 candle terakhir: penjual menekan ke level baru.', -1, 3],
    puncak: ['Puncak ayunan (H)', 'H', 'Titik tertinggi di sekitarnya: harga berbalik turun dari sini. Level ini jadi penahan (resistance).', -1, 1],
    lembah: ['Lembah ayunan (L)', 'L', 'Titik terendah di sekitarnya: harga berbalik naik dari sini. Level ini jadi penopang (support).', 1, 1],
    rsiMasuk70: ['RSI masuk jenuh beli', 'RSI >70', 'RSI di atas 70: naik terlalu cepat, rawan istirahat/koreksi.', -1, 2],
    rsiKeluar70: ['RSI keluar jenuh beli', 'Turun <70', 'RSI turun kembali di bawah 70: momentum naik mulai melemah.', -1, 2],
    rsiMasuk30: ['RSI masuk jenuh jual', 'RSI <30', 'RSI di bawah 30: turun terlalu dalam, rawan memantul.', 1, 2],
    rsiKeluar30: ['RSI pulih dari jenuh jual', 'Pulih >30', 'RSI naik kembali di atas 30: tekanan jual mereda, peluang pantul.', 1, 3],
    rsiAtas50: ['RSI di atas 50', 'RSI >50', 'Momentum berpindah ke pembeli.', 1, 1],
    rsiBawah50: ['RSI di bawah 50', 'RSI <50', 'Momentum berpindah ke penjual.', -1, 1],
    macdCrossNaik: ['MACD cross naik', 'Cross naik', 'Garis MACD menembus ke atas garis sinyal: momentum berbalik naik.', 1, 2],
    macdCrossTurun: ['MACD cross turun', 'Cross turun', 'Garis MACD menembus ke bawah garis sinyal: momentum berbalik turun.', -1, 2],
    macdAtas0: ['MACD di atas 0', 'MACD >0', 'Rata-rata pendek di atas rata-rata panjang: tren naik terkonfirmasi.', 1, 2],
    macdBawah0: ['MACD di bawah 0', 'MACD <0', 'Rata-rata pendek di bawah rata-rata panjang: tren turun terkonfirmasi.', -1, 2],
};

export function deteksi(k: K[], ind: { ma20: Array<number | null>; ma50: Array<number | null>; ma200: Array<number | null>; rsi: Array<number | null>; macd: { line: Array<number | null>; sig: Array<number | null> } }, sampai = k.length): Tanda[] {
    const out: Tanda[] = [];
    // Jeda: jenis tanda yang sama tidak diulang dalam 8 candle (kecuali puncak/lembah) supaya grafik tidak penuh.
    const terakhir = new Map<string, number>();
    const t = (i: number, panel: Panel, kode: string) => {
        if (kode !== 'puncak' && kode !== 'lembah') { const jeda = kode === 'breakout' || kode === 'breakdown' ? 20 : 8; const l = terakhir.get(kode); if (l != null && i - l < jeda) return; terakhir.set(kode, i); }
        const [nama, pendek, arti, arah, kuat] = ARTI[kode]; out.push({ i, panel, kode, arah, nama, pendek, arti, kuat });
    };
    const rataBadan = (i: number) => { let a = 0, n = 0; for (let j = Math.max(0, i - 14); j < i; j++) { a += Math.abs(k[j].c - k[j].o); n++; } return n ? a / n : 0; };
    const rataRentang = (i: number) => { let a = 0, n = 0; for (let j = Math.max(0, i - 14); j < i; j++) { a += k[j].h - k[j].l; n++; } return n ? a / n : 0; };
    const silang = (a: Array<number | null>, b: Array<number | null> | number, i: number) => {
        const a0 = a[i - 1], a1 = a[i], b0 = typeof b === 'number' ? b : b[i - 1], b1 = typeof b === 'number' ? b : b[i];
        if (a0 == null || a1 == null || b0 == null || b1 == null) return 0;
        return a0 <= b0 && a1 > b1 ? 1 : a0 >= b0 && a1 < b1 ? -1 : 0;
    };
    const SW = 5;
    const cl = k.map((z) => z.c);
    for (let i = 1; i < sampai; i++) {
        const x = k[i], p = k[i - 1];
        const badan = Math.abs(x.c - x.o), rentang = x.h - x.l || 1e-9, atas = x.h - Math.max(x.o, x.c), bawah = Math.min(x.o, x.c) - x.l;
        const turunSebelum = ind.ma20[i] != null && x.c < ind.ma20[i]!, naikSebelum = ind.ma20[i] != null && x.c > ind.ma20[i]!;
        // Pola candle
        const besar = badan >= rataBadan(i) * 1.1, lebar = rentang >= rataRentang(i);
        if (besar && p.c < p.o && x.c > x.o && x.o <= p.c && x.c >= p.o && badan > Math.abs(p.c - p.o) * 1.15 && turunSebelum) t(i, 'harga', 'bullEngulf');
        else if (besar && p.c > p.o && x.c < x.o && x.o >= p.c && x.c <= p.o && badan > Math.abs(p.c - p.o) * 1.15 && naikSebelum) t(i, 'harga', 'bearEngulf');
        else if (lebar && badan > 0 && bawah >= 2 * badan && atas <= badan * 0.6 && turunSebelum) t(i, 'harga', 'hammer');
        else if (lebar && badan > 0 && atas >= 2 * badan && bawah <= badan * 0.6 && naikSebelum) t(i, 'harga', 'shootingStar');
        else if (lebar && badan <= rentang * 0.08 && ind.ma20[i] != null && Math.abs(x.c / ind.ma20[i]! - 1) > 0.06) t(i, 'harga', 'doji');
        // MA
        const gc = silang(ind.ma50, ind.ma200, i); if (gc > 0) t(i, 'harga', 'goldenCross'); else if (gc < 0) t(i, 'harga', 'deathCross');
        const m50 = silang([cl[i - 1], cl[i]], [ind.ma50[i - 1], ind.ma50[i]], 1); if (m50 > 0) t(i, 'harga', 'tembusMa50Naik'); else if (m50 < 0) t(i, 'harga', 'tembusMa50Turun');
        // Breakout / breakdown 20 candle (hanya hari pertama tembus)
        if (i >= 21) {
            let hi = -Infinity, lo = Infinity, hi1 = -Infinity, lo1 = Infinity;
            for (let j = i - 20; j < i; j++) { hi = Math.max(hi, k[j].h); lo = Math.min(lo, k[j].l); }
            for (let j = i - 21; j < i - 1; j++) { hi1 = Math.max(hi1, k[j].h); lo1 = Math.min(lo1, k[j].l); }
            if (x.c > hi && p.c <= hi1) t(i, 'harga', 'breakout'); else if (x.c < lo && p.c >= lo1) t(i, 'harga', 'breakdown');
        }
        // Puncak / lembah ayunan (perlu SW candle sesudahnya → otomatis hanya candle yang sudah "terbukti")
        if (i >= SW && i + SW < sampai) {
            let puncak = true, lembah = true;
            for (let j = i - SW; j <= i + SW; j++) { if (j === i) continue; if (k[j].h >= x.h) puncak = false; if (k[j].l <= x.l) lembah = false; }
            if (puncak) t(i, 'harga', 'puncak'); if (lembah) t(i, 'harga', 'lembah');
        }
        // RSI
        const r70 = silang(ind.rsi, 70, i), r30 = silang(ind.rsi, 30, i), r50 = silang(ind.rsi, 50, i);
        if (r70 > 0) t(i, 'rsi', 'rsiMasuk70'); else if (r70 < 0) t(i, 'rsi', 'rsiKeluar70');
        if (r30 < 0) t(i, 'rsi', 'rsiMasuk30'); else if (r30 > 0) t(i, 'rsi', 'rsiKeluar30');
        if (r50 > 0) t(i, 'rsi', 'rsiAtas50'); else if (r50 < 0) t(i, 'rsi', 'rsiBawah50');
        // MACD
        const mx = silang(ind.macd.line, ind.macd.sig, i); if (mx > 0) t(i, 'macd', 'macdCrossNaik'); else if (mx < 0) t(i, 'macd', 'macdCrossTurun');
        const m0 = silang(ind.macd.line, 0, i); if (m0 > 0) t(i, 'macd', 'macdAtas0'); else if (m0 < 0) t(i, 'macd', 'macdBawah0');
    }
    return out;
}

/** Seberapa sering tiap jenis tanda benar arahnya dalam n candle sesudahnya (di data grafik ini). */
export function rapor(k: K[], semua: Tanda[], n = 5): Record<string, { benar: number; total: number }> {
    const r: Record<string, { benar: number; total: number }> = {};
    for (const x of semua) {
        if (!x.arah || x.i + n >= k.length || x.kode === 'puncak' || x.kode === 'lembah') continue; // puncak/lembah baru diketahui sesudahnya → tidak adil dinilai
        const e = r[x.kode] || { benar: 0, total: 0 }; e.total++;
        if (Math.sign(k[x.i + n].c - k[x.i].c) === x.arah) e.benar++;
        r[x.kode] = e;
    }
    return r;
}

/** Gabungkan tanda per candle per panel jadi satu titik (arah = jumlah arah berbobot). */
export function gabung(xs: Tanda[]): TitikSinyal[] {
    const m = new Map<string, TitikSinyal>();
    for (const x of xs) { const kunci = `${x.panel}|${x.i}`; const e = m.get(kunci) || { i: x.i, panel: x.panel, arah: 0 as 1 | -1 | 0, tanda: [] }; e.tanda.push(x); m.set(kunci, e); }
    for (const e of m.values()) { e.tanda.sort((a, b) => b.kuat - a.kuat); const s = e.tanda.reduce((a, x) => a + x.arah * x.kuat, 0); e.arah = s > 0 ? 1 : s < 0 ? -1 : 0; }
    return [...m.values()].sort((a, b) => a.i - b.i);
}
