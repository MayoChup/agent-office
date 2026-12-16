/**
 * Penilaian verdict hari ini untuk satu saham, memakai versi kalibrasi aktif (dan versi-versi lama untuk riwayat).
 * Menghasilkan semua yang ditampilkan di panel "Perhitungan verdict": matriks per gaya, tabel indikator, skor akhir.
 */
import {
    IND, PILAR, GAYA, poin, poinPilar, skorAkhir, putusan, sigmoid, seriIndikator, infoAcuan, betaPada,
    type BarV, type Pasar, type Pilar, type GayaId, type Versi, type ConfGaya, type RiwayatVersi
} from './verdict';

export interface BahanVerdict {
    pasar: Pasar; s: string; nama: string; grup: string; rows: BarV[]; acuan: BarV[];
    f: { per: number | null; pbv: number | null; roe: number | null; der: number | null; npm: number | null; revGrowth: number | null } | null;
    med: { per: number | null; pbv: number | null; roe: number | null; der: number | null; npm: number | null; revGrowth: number | null; n: number } | null;
    insider: { net: number; beli: number; jual: number; n: number } | null;
    berita: { skor: number | null; n: number } | null;
    analis?: { buy: number; hold: number; sell: number; n: number; target: number | null } | null;
    asing: Array<{ t: string; beli: number; jual: number }> | null;
}
const fin = (x: any): x is number => typeof x === 'number' && Number.isFinite(x);
const n1 = (x: number, d = 1) => x.toLocaleString('id-ID', { minimumFractionDigits: d, maximumFractionDigits: d });
const tanda = (x: number, d = 1) => `${x >= 0 ? '+' : '−'}${n1(Math.abs(x), d)}`;

/** Nilai mentah semua indikator hari ini (definisi sama persis dengan saat kalibrasi) + teks tampilan. */
export function nilaiMentah(b: BahanVerdict) {
    const ac = infoAcuan(b.acuan), seri = seriIndikator(b.rows, ac), i = b.rows.length - 1, c = b.rows[i].c;
    const rp = b.pasar === 'idx', uang = (x: number) => (rp ? `Rp${Math.round(x).toLocaleString('id-ID')}` : `$${x.toFixed(2)}`);
    const beta = betaPada(b.rows, i, ac);
    const akhirAc = (m: Map<string, number>) => m.get(b.rows[i].t) ?? Array.from(m.values()).at(-1);
    const tren = akhirAc(ac.tren), vz = akhirAc(ac.volz);
    const raw: Record<string, number> = {}; const teks: Record<string, { nilai: string; ket: string }> = {};
    for (const k of Object.keys(seri)) raw[k] = seri[k][i];
    if (fin(tren)) raw.rezimTren = tren * 100 * (beta - 1);
    if (fin(vz)) raw.rezimVol = -vz * (beta - 1);
    const f = b.f, m = b.med;
    const rel = (id: string, v: number | null | undefined, md: number | null | undefined) => {
        if (!fin(v) || !fin(md)) return;
        if ((id === 'per' || id === 'pbv') && (v <= 0 || md <= 0)) return;
        if (id === 'der' && (v < 0 || md < 0)) return;
        raw[id] = id === 'per' || id === 'pbv' || id === 'der' ? Math.log((v + 0.01) / (md + 0.01)) : v - md;
    };
    if (f && m) { rel('per', f.per, m.per); rel('pbv', f.pbv, m.pbv); rel('roe', f.roe, m.roe); rel('der', f.der, m.der); rel('npm', f.npm, m.npm); rel('rg', f.revGrowth, m.revGrowth); }
    if (b.asing && b.asing.length >= 20) {
        const vol = new Map(b.rows.map((r) => [r.t, r.v || 0])); const a = b.asing.slice(-20);
        let net = 0, v = 0; for (const x of a) { net += x.beli - x.jual; v += vol.get(x.t) || 0; }
        if (v > 0) raw.asing20 = net / v;
        const nilaiRp = a.reduce((s, x) => s + (x.beli - x.jual) * c, 0);
        teks.asing20 = { nilai: `${nilaiRp >= 0 ? '+' : '−'}Rp${n1(Math.abs(nilaiRp) / 1e9, 1)} M`, ket: `${net >= 0 ? 'Asing beli bersih' : 'Asing jual bersih'} 20 hari (${n1(Math.abs(raw.asing20 ?? 0) * 100, 1)}% volume)` };
    }
    // Teks tampilan
    const e20 = fin(raw.hargaEma20) ? c / (1 + raw.hargaEma20 / 100) : null, e50 = e20 && fin(raw.ema2050) ? e20 / (1 + raw.ema2050 / 100) : null;
    const sma200 = fin(raw.hargaSma200) ? c / (1 + raw.hargaSma200 / 100) : null;
    const xMed = (v: number | null | undefined, md: number | null | undefined, suf: string, d = 1) => (fin(v) ? `${n1(v, d)}${suf}${fin(md) ? ` (median ${n1(md, d)}${suf})` : ''}` : '—');
    if (f) {
        teks.per = { nilai: fin(f.per) && f.per > 0 ? xMed(f.per, m?.per, 'x') : f.per != null ? 'Rugi (P/E tidak berlaku)' : '—', ket: fin(raw.per) ? (raw.per < 0 ? 'Lebih murah dari median sektor' : 'Lebih mahal dari median sektor') : '' };
        teks.pbv = { nilai: xMed(f.pbv, m?.pbv, 'x', 2), ket: fin(raw.pbv) ? (raw.pbv < 0 ? 'Di bawah median sektor' : 'Di atas median sektor') : '' };
        teks.roe = { nilai: xMed(f.roe, m?.roe, '%'), ket: fin(raw.roe) ? (raw.roe > 0 ? 'Profitabilitas di atas sektor' : 'Profitabilitas di bawah sektor') : '' };
        teks.der = { nilai: xMed(f.der, m?.der, 'x', 2), ket: fin(raw.der) ? (raw.der < 0 ? 'Utang lebih ringan dari sektor' : 'Utang lebih berat dari sektor') : '' };
        teks.npm = { nilai: xMed(f.npm, m?.npm, '%'), ket: fin(raw.npm) ? (raw.npm > 0 ? 'Margin di atas sektor' : 'Margin di bawah sektor') : '' };
        teks.rg = { nilai: fin(f.revGrowth) ? `${tanda(f.revGrowth)}%${fin(m?.revGrowth) ? ` (median ${tanda(m!.revGrowth!)}%)` : ''}` : '—', ket: fin(raw.rg) ? (raw.rg > 0 ? 'Tumbuh lebih cepat dari sektor' : 'Tumbuh lebih lambat dari sektor') : '' };
    }
    if (e20 && e50) teks.ema2050 = { nilai: `${uang(e20)} / ${uang(e50)}`, ket: raw.ema2050 >= 0 ? 'EMA 20 di atas EMA 50 — tren menengah naik' : 'EMA 20 di bawah EMA 50 — tren menengah tertekan' };
    if (fin(raw.macdH)) teks.macdH = { nilai: `${tanda(raw.macdH, 2)}% dari harga`, ket: raw.macdH >= 0 ? 'Momentum menguat' : 'Momentum melemah' };
    if (fin(raw.rsi14)) teks.rsi14 = { nilai: n1(raw.rsi14), ket: raw.rsi14 < 30 ? 'Jenuh jual' : raw.rsi14 > 70 ? 'Jenuh beli' : 'Wajar' };
    if (fin(raw.rsi2)) teks.rsi2 = { nilai: n1(raw.rsi2), ket: raw.rsi2 < 10 ? 'Sangat jenuh jual (jangka sangat pendek)' : raw.rsi2 > 90 ? 'Sangat jenuh beli' : 'Wajar' };
    if (e20) teks.hargaEma20 = { nilai: `${uang(c)} vs ${uang(e20)}`, ket: `${tanda(raw.hargaEma20)}% ${raw.hargaEma20 >= 0 ? 'di atas' : 'di bawah'} EMA 20` };
    if (sma200) teks.hargaSma200 = { nilai: `${uang(c)} vs ${uang(sma200)}`, ket: `${tanda(raw.hargaSma200)}% — ${raw.hargaSma200 >= 0 ? 'tren panjang naik' : 'fase koreksi panjang'}` };
    if (fin(raw.bbPct)) teks.bbPct = { nilai: n1(raw.bbPct, 2), ket: raw.bbPct < 0.2 ? 'Dekat pita bawah' : raw.bbPct > 0.8 ? 'Dekat pita atas' : 'Di tengah pita' };
    if (fin(raw.mom63)) teks.mom63 = { nilai: `${tanda(raw.mom63)}%`, ket: '63 hari bursa terakhir' };
    if (fin(raw.rs126)) teks.rs126 = { nilai: `${tanda(raw.rs126)} poin %`, ket: raw.rs126 >= 0 ? `Lebih kuat dari ${rp ? 'IHSG' : 'S&P 500'}` : `Lebih lemah dari ${rp ? 'IHSG' : 'S&P 500'}` };
    if (fin(raw.jarak52)) teks.jarak52 = { nilai: `${tanda(raw.jarak52)}%`, ket: raw.jarak52 > -5 ? 'Dekat puncak setahun' : 'Di bawah puncak setahun' };
    if (fin(raw.atrPct)) teks.atrPct = { nilai: `${n1(raw.atrPct, 2)}% / hari`, ket: 'Rata-rata rentang harian 14 hari' };
    if (fin(raw.cmf20)) teks.cmf20 = { nilai: n1(raw.cmf20, 3), ket: raw.cmf20 > 0.05 ? 'Akumulasi' : raw.cmf20 < -0.05 ? 'Distribusi' : 'Netral' };
    if (fin(raw.volX)) teks.volX = { nilai: `${n1(raw.volX, 2)}×`, ket: raw.volX >= 1.5 ? 'Lonjakan volume' : raw.volX < 0.7 ? 'Volume sepi' : 'Volume normal' };
    if (fin(raw.obv20)) teks.obv20 = { nilai: tanda(raw.obv20, 3), ket: raw.obv20 >= 0 ? 'Tekanan beli lebih besar' : 'Tekanan jual lebih besar' };
    if (fin(tren)) teks.rezimTren = { nilai: `Indeks ${tanda(tren * 100)}% vs SMA 200 · beta ${n1(beta, 2)}`, ket: tren >= 0 ? (beta >= 1 ? 'Pasar naik, saham ber-beta tinggi diuntungkan' : 'Pasar naik, saham ini kurang ikut melaju') : (beta < 1 ? 'Pasar lemah, saham defensif lebih tahan' : 'Pasar lemah, saham ber-beta tinggi lebih rentan') };
    if (fin(vz)) teks.rezimVol = { nilai: `Volatilitas indeks z ${tanda(vz, 2)} · beta ${n1(beta, 2)}`, ket: vz > 1 ? 'Risk-off — volatilitas tinggi' : vz < -0.5 ? 'Risk-on — pasar tenang' : 'Volatilitas normal' };
    if (b.insider && b.insider.n > 0) teks.insider = { nilai: `${b.insider.beli} beli / ${b.insider.jual} jual`, ket: b.insider.beli > b.insider.jual ? 'Orang dalam lebih banyak membeli' : b.insider.jual > b.insider.beli ? 'Orang dalam lebih banyak menjual' : 'Seimbang' };
    if (b.berita && b.berita.n > 0 && fin(b.berita.skor)) teks.berita = { nilai: `${Math.round(50 + 50 * b.berita.skor)}/100 · ${b.berita.n} berita`, ket: b.berita.skor > 0.15 ? 'Positif' : b.berita.skor < -0.15 ? 'Negatif' : 'Campuran' };
    if (b.analis && b.analis.n > 0) { const a = b.analis; teks.konsensus = { nilai: `${Math.round((a.buy / a.n) * 100)}% Buy · ${a.n} analis`, ket: a.target ? `Target rata-rata ${uang(a.target)} (${tanda((a.target / c - 1) * 100)}%)` : 'Target belum tersedia' }; }
    return { raw, teks, harga: c, beta, tgl: b.rows[i].t };
}
/** Poin indikator tanpa riwayat uji (aturan tetap, dikecilkan). */
function poinAturan(id: string, b: BahanVerdict) {
    if (id === 'berita') return b.berita && b.berita.n > 0 && fin(b.berita.skor) ? Math.max(5, Math.min(95, 50 + 45 * b.berita.skor)) : NaN;
    if (id === 'konsensus') { const a = b.analis; if (!a || !a.n) return NaN; const c = b.rows.at(-1)!.c, up = a.target && c ? a.target / c - 1 : 0; return Math.max(5, Math.min(95, 50 + 25 * ((a.buy - a.sell) / a.n) + 15 * Math.tanh(up / 0.2))); }
    if (id === 'insider') return b.insider && b.insider.n > 0 ? 50 + 40 * Math.tanh((b.insider.beli - b.insider.jual) / 2) : NaN;
    return NaN;
}
export function confUntuk(v: Versi, grup: string) { const g = v.grup[grup] && grup !== 'semua' ? v.grup[grup] : v.grup.semua; return { g, k: v.grup[grup] ? grup : 'semua' }; }
function hitungGaya(conf: ConfGaya, raw: Record<string, number>, b: BahanVerdict) {
    const pi: Record<string, number> = {};
    for (const d of IND) { const st = conf.ind[d.id]; if (!st) continue; pi[d.id] = d.riwayat ? (st.a.length ? poin(raw[d.id], st.a, st.p) : NaN) : poinAturan(d.id, b); }
    const pp = poinPilar(conf, pi), sa = skorAkhir(conf, pp);
    const z = (sa.skor - 50) / 10;
    return { pi, pp, ...sa, pNaik: sigmoid(conf.final.kal.a + conf.final.kal.b * z), exPct: conf.final.ex.a + conf.final.ex.b * z };
}

export function nilaiVerdict(b: BahanVerdict, v: Versi, gayaAktif: GayaId, lama: { daftar: RiwayatVersi[]; ambil: (n: number) => Versi | null }) {
    const { raw, teks, harga, beta, tgl } = nilaiMentah(b);
    const { g, k } = confUntuk(v, b.grup);
    const gaya = GAYA.map((ga) => {
        const conf = g.gaya[ga.id]; const h = hitungGaya(conf, raw, b);
        return { id: ga.id, nama: ga.nama, H: ga.H, skor: Math.round(h.skor), putusan: putusan(h.skor), pNaik: +(h.pNaik * 100).toFixed(1), exPct: +h.exPct.toFixed(2), bobot: h.bobotEfektif, base: conf.final.base, win: conf.final.win, edge: conf.final.edge, icHold: conf.final.icHold };
    });
    const conf = g.gaya[gayaAktif]; const h = hitungGaya(conf, raw, b);
    const pilar = PILAR.map((p) => ({
        id: p.id, nama: p.nama, skor: fin(h.pp[p.id]) ? Math.round(h.pp[p.id]!) : null, bobot: h.bobotEfektif[p.id] ?? 0, prior: conf.pilar[p.id]?.prior ?? 0,
        icHold: conf.pilar[p.id]?.icHold ?? null, tHold: conf.pilar[p.id]?.tHold ?? null,
        ind: IND.filter((d) => d.pilar === p.id && (!d.pasar || d.pasar === b.pasar)).map((d) => {
            const st = conf.ind[d.id];
            return {
                id: d.id, nama: d.nama, info: d.info, riwayat: d.riwayat, nilai: teks[d.id]?.nilai ?? '—', ket: teks[d.id]?.ket ?? (fin(raw[d.id]) ? '' : 'Data belum tersedia'),
                poin: fin(h.pi[d.id]) ? Math.round(h.pi[d.id]) : null, dipakai: !!st?.dipakai, bobot: st?.bobot ?? 0, level: st?.level ?? 'belum',
                ic: st?.ic ?? null, t: st?.t ?? null, icHold: st?.icHold ?? null, tHold: st?.tHold ?? null, win: st?.win ?? null, base: st?.base ?? null, edge: st?.edge ?? null, n: st?.n ?? 0, nEff: st?.nEff ?? 0
            };
        })
    }));
    const riwayat = lama.daftar.slice(0, 12).map((r) => {
        let skor: number | null = null;
        if (r.diterima) { const vv = r.v === v.v ? v : lama.ambil(r.v); if (vv) { const { g: gg } = confUntuk(vv, b.grup); const c = gg.gaya[gayaAktif]; if (c) skor = Math.round(hitungGaya(c, raw, b).skor); } }
        return { ...r, skor };
    });
    return {
        ok: true, pasar: b.pasar, s: b.s, nama: b.nama, tgl, harga, beta: +beta.toFixed(2),
        versi: { v: v.v, at: v.at, dari: v.dari, sampai: v.sampai, potong: v.potong, nSaham: v.nSaham, nSampel: v.nSampel, uji: v.uji, ujiTotal: v.ujiTotal, batasT: v.batasT, catatan: v.catatan, ringkas: v.ringkas },
        standar: { k, nama: g.nama, nSaham: g.nSaham, sektor: b.grup, pakaiSektor: k !== 'semua' },
        gayaAktif, gaya, pilar,
        akhir: { skor: Math.round(h.skor), putusan: putusan(h.skor), pNaik: +(h.pNaik * 100).toFixed(1), exPct: +h.exPct.toFixed(2), H: conf.H, final: conf.final, regang: conf.regang },
        riwayat
    };
}
