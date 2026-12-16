import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useApi } from '../../kantor/api';
import { useAcara, hariLagi } from './Acara';
import { susunPutusan, HasilSusun } from './Putusan';
import { kapOf, type Baris, type FaktorKey, type Proyeksi } from './types';
import { Ikon } from '../../components/Ikon';
import { vixKini } from '../../kantor/pasarKini';
import type { DataEkstra, TrenFund } from './HalamanSaham';
import type { DataCandle } from '../../components/GrafikSaham';
import { gayaDariHorizon, type DataVerdict } from './VerdictPanel';

/**
 * Kartu sinyal: satu gambar landscape (1920×1080, gelap) berisi semua angka yang dipakai investor profesional
 * untuk menilai satu rencana posisi — untuk "second opinion" ke AI lain. Digambar langsung di perangkat (canvas),
 * dari data yang sudah dimuat halaman → muncul seketika, tanpa server & tanpa AI.
 */
type Fk = Exclude<FaktorKey, 'semua'>;
interface SkorF { skor: number; label: string; alasan?: string[] }
interface Musim { tahun: Array<{ th: number; bulan: Array<number | null> }>; rata: Array<number | null>; naik: Array<number | null>; sumber: string }
interface Short { persen: number | null; hariTutup: number | null; tingkat: string | null; squeeze: boolean; tgl: string | null; ubah?: number | null }
export interface IsiKartu {
    b: Baris; namaPanjang: string; industri?: string; horizon: number; skor: Partial<Record<'semua' | Fk, SkorF | null>>;
    berita: { n: number; judul: Array<{ t: string; s: number; tgl: string }> } | null; orang: { net: number; beli: number; jual: number; n: number } | null;
    pantul?: { tahap: 'pantau' | 'zona' | 'balik'; jenis?: 'koreksi' | 'diskon'; dariPuncak: number; alasan: string[] } | null;
    ek: DataEkstra | null;
}

const BLN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const BLN3 = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const W = 1920, H = 1080;
const C = { bg: '#07090d', panel: '#0e1218', garis: 'rgba(255,255,255,0.08)', teks: '#e9edf4', redup: '#8d95a5', samar: '#5c6576', aksen: '#4d8dff', naik: '#2fcf73', turun: '#f05252', kuning: '#e7a93b' };
const SANS = "'Geist', 'Plus Jakarta Sans', system-ui, -apple-system, 'Segoe UI', sans-serif";
const MONO = "'Geist Mono', ui-monospace, 'SF Mono', Menlo, monospace";

const id = (v: number, d = 1) => v.toLocaleString('id-ID', { minimumFractionDigits: d, maximumFractionDigits: d });
import { usd as usdPasar } from './types';
const usd = (v: number | null | undefined, d = 2) => usdPasar(v, d);
const pct = (v: number | null | undefined, d = 1, tanda = true) => (v == null || !Number.isFinite(v) ? '–' : `${tanda && v > 0 ? '+' : v < 0 ? '−' : ''}${id(Math.abs(v), d)}%`);
const kali = (v: number | null | undefined, d = 1) => (v == null || !Number.isFinite(v) ? '–' : `${id(v, d)}×`);
const kapTeks = (x: number | null | undefined) => { const jt = x != null && x >= 1e9 ? x / 1e6 : x; /* ≥ 1e9 berarti satuan dolar, bukan juta */ return (jt == null ? '–' : jt >= 1e9 ? `$${id(jt / 1e6, 0)} T` : jt >= 1e6 ? `$${id(jt / 1e6, jt >= 1e7 ? 1 : 2)} T` : jt >= 1e3 ? `$${id(jt / 1e3, 1)} M` : `$${id(jt, 0)} jt`); };
const skor100 = (s?: number | null) => (s == null ? null : Math.round((s + 1) * 50));
type Nada = 'naik' | 'turun' | 'netral';
const warnaNada = (n: Nada) => (n === 'naik' ? C.naik : n === 'turun' ? C.turun : C.teks);
const nadaLabel = (l?: string | null): Nada => (!l ? 'netral' : /sangat kuat|^kuat|beli/i.test(l) ? 'naik' : /lemah|jual/i.test(l) ? 'turun' : 'netral');
const namaLabel = (l?: string | null) => ({ 'Beli kuat': 'Sangat kuat', Beli: 'Kuat', Tahan: 'Netral', Jual: 'Lemah', 'Jual kuat': 'Sangat lemah' } as Record<string, string>)[l || ''] || l || '–';

interface KV { k: string; v: string; n?: Nada }
interface Lengkap { verdict: DataVerdict | null; isi: IsiKartu; put: HasilSusun | null; musim: Musim | null; tren: TrenFund | null; short: Short | null; harga: Array<{ t: number; c: number }>; laba: { tgl: string; waktu?: string } | null; waktu: Date }

/* ── Kumpulan angka (dipakai gambar & teks untuk AI) ── */
function angka(x: Lengkap) {
    const { b, ek, skor, orang, horizon } = x.isi; const f = b.f; const e = ek?.ekstra; const an = ek?.analis; const pr = b.x?.proyeksi || null;
    const bulanIni = new Date(x.waktu.getTime() + 7 * 3600_000).getUTCMonth(), bulanDepan = (bulanIni + 1) % 12;
    const atrPct = b.x?.atr && b.harga ? (b.x.atr / b.harga) * 100 : null;
    const hi = e?.hi52 ?? b.sinyal?.hi52 ?? null, lo = e?.lo52 ?? b.sinyal?.lo52 ?? null;
    const posRange = hi != null && lo != null && hi > lo ? ((b.harga - lo) / (hi - lo)) * 100 : null;
    const upside = an?.target ? ((an.target / b.harga) - 1) * 100 : null;
    const fund: KV[] = [
        { k: 'Market cap', v: kapTeks(kapOf(b as any)) },
        { k: 'PER (TTM)', v: kali(f?.per) },
        { k: 'Forward PE', v: kali(e?.fwdPe) },
        { k: 'PEG', v: e?.peg == null ? '–' : id(e.peg, 2), n: e?.peg == null ? undefined : e.peg < 1 ? 'naik' : e.peg > 2 ? 'turun' : 'netral' },
        { k: 'PBV', v: kali(f?.pbv) },
        { k: 'ROE', v: pct(f?.roe, 1, false), n: f?.roe == null ? undefined : f.roe >= 15 ? 'naik' : f.roe < 5 ? 'turun' : 'netral' },
        { k: 'ROA', v: pct(f?.roa, 1, false), n: f?.roa == null ? undefined : f.roa >= 7 ? 'naik' : f.roa < 2 ? 'turun' : 'netral' },
        { k: 'Net profit margin', v: pct(f?.npm, 1, false), n: f?.npm == null ? undefined : f.npm >= 10 ? 'naik' : f.npm < 5 ? 'turun' : 'netral' },
        { k: 'Debt / equity', v: kali(f?.der, 2), n: f?.der == null ? undefined : f.der <= 1 ? 'naik' : f.der > 2 ? 'turun' : 'netral' },
        { k: 'Pendapatan YoY', v: pct(f?.revGrowth), n: f?.revGrowth == null ? undefined : f.revGrowth >= 10 ? 'naik' : f.revGrowth < 0 ? 'turun' : 'netral' },
        { k: 'EPS (TTM)', v: e?.eps == null ? '–' : usd(e.eps), n: e?.eps == null ? undefined : e.eps < 0 ? 'turun' : 'netral' },
        { k: 'Dividend yield', v: e?.yieldDiv == null ? '–' : pct(e.yieldDiv, 2, false) },
    ];
    const s = b.sinyal;
    const tek: KV[] = [
        { k: 'Tren', v: b.x?.trenLabel || (s?.tren === 'naik' ? 'Naik' : s?.tren === 'turun' ? 'Turun' : 'Datar'), n: s?.tren === 'naik' ? 'naik' : s?.tren === 'turun' ? 'turun' : 'netral' },
        { k: 'RSI (14)', v: b.rsi == null ? '–' : id(b.rsi, 0), n: b.rsi == null ? undefined : b.rsi >= 70 ? 'turun' : b.rsi <= 30 ? 'naik' : 'netral' },
        { k: 'MACD', v: s?.macdAtas == null ? '–' : s.macdAtas ? 'Bullish' : 'Bearish', n: s?.macdAtas == null ? undefined : s.macdAtas ? 'naik' : 'turun' },
        { k: 'vs MA50', v: b.ma50 ? pct((b.harga / b.ma50 - 1) * 100) : '–', n: b.ma50 ? (b.harga >= b.ma50 ? 'naik' : 'turun') : undefined },
        { k: 'vs MA200', v: b.ma200 ? pct((b.harga / b.ma200 - 1) * 100) : '–', n: b.ma200 ? (b.harga >= b.ma200 ? 'naik' : 'turun') : undefined },
        { k: 'ATR harian', v: atrPct == null ? '–' : `${id(atrPct, 1)}%` },
        { k: 'Posisi 52 mgg', v: posRange == null ? '–' : `${id(posRange, 0)}%` },
        { k: 'Beta', v: e?.beta == null ? '–' : id(e.beta, 2) },
        { k: 'Volume vs rata', v: kali(b.volX) },
    ];
    const sinyalTek: string[] = [];
    if (s?.goldenCross != null) sinyalTek.push(`Golden cross ${s.goldenCross} hari lalu`);
    if (s?.deathCross != null) sinyalTek.push(`Death cross ${s.deathCross} hari lalu`);
    if (s?.breakout52) sinyalTek.push('Breakout 52 minggu');
    if (s?.doubleBottom) sinyalTek.push('Double bottom'); if (s?.doubleTop) sinyalTek.push('Double top');
    if (s?.volumeSpike) sinyalTek.push('Lonjakan volume');
    const wh: KV[] = [
        { k: 'CMF', v: b.x?.cmf == null ? '–' : id(b.x.cmf, 2), n: b.x?.cmf == null ? undefined : b.x.cmf > 0.05 ? 'naik' : b.x.cmf < -0.05 ? 'turun' : 'netral' },
        { k: 'OBV', v: b.x?.obv == null ? '–' : b.x.obv > 0 ? 'Naik' : b.x.obv < 0 ? 'Turun' : 'Datar', n: b.x?.obv == null ? undefined : b.x.obv > 0 ? 'naik' : b.x.obv < 0 ? 'turun' : 'netral' },
        // Data insider (Form 4) sering kosong → ganti dengan perubahan short interest supaya kotaknya tetap berguna.
        orang && orang.n ? { k: 'Insider beli/jual', v: `${orang.beli} / ${orang.jual}`, n: orang.net > 0 ? 'naik' : orang.net < 0 ? 'turun' : 'netral' }
            : { k: 'Short berubah', v: x.short?.ubah == null ? '–' : pct(x.short.ubah), n: x.short?.ubah == null ? undefined : x.short.ubah < 0 ? 'naik' : x.short.ubah > 10 ? 'turun' : 'netral' },
        { k: 'Short % float', v: x.short?.persen == null ? '–' : `${id(x.short.persen, 1)}%`, n: x.short?.persen == null ? undefined : x.short.persen >= 10 ? 'turun' : 'netral' },
        { k: 'Days to cover', v: x.short?.hariTutup == null ? '–' : `${id(x.short.hariTutup, 1)} hari` },
    ];
    const m = x.musim;
    const musim = m ? { bulanDepan, rataDepan: m.rata[bulanDepan], naikDepan: m.naik[bulanDepan], bulanIni, rataIni: m.rata[bulanIni], naikIni: m.naik[bulanIni], nTahun: m.tahun.length, sumber: m.sumber } : null;
    const nLaba = x.laba ? hariLagi(x.laba.tgl) : null;
    return { fund, tek, sinyalTek, wh, musim, an, upside, pr, nLaba, atrPct, posRange, hi, lo, horizon };
}

/* ── Teks terstruktur untuk ditempel ke AI lain ── */
function teksAi(x: Lengkap): string {
    const { b, namaPanjang, industri, skor, berita } = x.isi; const a = angka(x); const p = x.put; const pr = a.pr;
    const L: string[] = [];
    const tgl = x.waktu.toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', dateStyle: 'medium', timeStyle: 'short' });
    L.push(`Saya mempertimbangkan posisi di ${b.s} (${namaPanjang}${industri ? `, ${industri}` : ''}). Data per ${tgl} WIB, horizon ${p?.gaya || `±${a.horizon} hari bursa`}.`);
    L.push(`Harga $${b.harga.toFixed(2)} · 1H ${pct(b.chg1d, 2)} · 1B ${pct(b.chg1m)} · 3B ${pct(b.chg3m)} · 1T ${pct(b.chg1y)} · 52 mgg ${usd(a.lo)}–${usd(a.hi)}.`);
    if (p) { L.push('', `PUTUSAN SISTEM: ${p.J[1]} — ${p.kapan}`); if (p.alasan.length) L.push(`Alasan: ${p.alasan.join('; ')}.`); if (p.menahan.length) L.push(`Yang menahan: ${p.menahan.join('; ')}.`); }
    if (pr) {
        L.push('', `RENCANA (dari ATR & sejarah harga ${pr.horizon} hari bursa): masuk ±$${b.harga.toFixed(2)}, stop ${usd(pr.stop.harga)} (${pct(pr.stop.pct)}), peluang naik ${pr.peluangNaik}%.`);
        for (const t of pr.target) L.push(`- ${t.nama}: target ${usd(t.harga)} (${pct(t.pct)}), peluang tersentuh duluan ${t.peluang}%, R:R 1:${t.rr != null ? id(t.rr, 1) : '–'}, harapan ${t.harapan != null ? pct(t.harapan) : '–'}`);
    }
    const v = x.verdict;
    if (v) {
        L.push('', `VERDICT PER INDUSTRI v${v.versi.v} (standar: ${v.standar.nama}): ${v.akhir.skor}/100 — ${v.akhir.putusan}. Peluang di atas indeks ${v.akhir.pNaik}%, perkiraan selisih ${v.akhir.exPct}% dalam ${v.akhir.H} hari bursa.`);
        L.push(`Per gaya: ${v.gaya.map((z) => `${z.nama} ${z.skor}`).join(' · ')}.`);
        L.push(`Pilar: ${v.pilar.filter((q) => q.ind.length).map((q) => `${q.nama} ${q.skor ?? '–'} (bobot ${Math.round(q.bobot * 100)}%)`).join(' · ')}.`);
        const f2 = v.akhir.final; L.push(`Bukti uji mundur (data uji terpisah): edge ${f2.edge ?? '–'}% vs indeks, menang ${f2.win ?? '–'}% vs patokan ${f2.base ?? '–'}%, IC ${f2.icHold ?? '–'} (t ${f2.tHold ?? '–'}), Brier skill ${f2.bss != null ? (f2.bss * 100).toFixed(1) : '–'}%, ${f2.nEff} sampel efektif.`);
    }
    const sk = (k: Fk) => { const z = skor[k]; return z ? `${namaLabel(z.label)} (${skor100(z.skor)}/100)` : '–'; };
    L.push('', `SKOR: gabungan ${skor.semua ? `${namaLabel(skor.semua.label)} (${skor100(skor.semua.skor)}/100)` : '–'} · fundamental ${sk('fundamental')} · teknikal ${sk('teknikal')} · berita ${sk('berita')} · whales ${sk('whales')}.`);
    L.push('', `FUNDAMENTAL: ${a.fund.map((k) => `${k.k} ${k.v}`).join(' · ')}.`);
    if (x.tren) L.push(`Tren 5 tahun: ${x.tren.kesimpulan} CAGR pendapatan ${pct(x.tren.cagrRev)}/th, laba ${pct(x.tren.cagrNi)}/th, ROE rata-rata ${pct(x.tren.roeRata, 1, false)}.`);
    if (a.an) L.push(`Analis Wall Street: konsensus ${a.an.konsensus} (${a.an.buy} buy/${a.an.hold} hold/${a.an.sell} sell dari ${a.an.n}), target rata-rata ${usd(a.an.target)}${a.upside != null ? ` (${pct(a.upside)})` : ''}, rentang ${usd(a.an.rendah)}–${usd(a.an.tinggi)}.`);
    L.push('', `TEKNIKAL: ${a.tek.map((k) => `${k.k} ${k.v}`).join(' · ')}.${a.sinyalTek.length ? ` Sinyal: ${a.sinyalTek.join(', ')}.` : ''}`);
    L.push(`WHALES: ${a.wh.map((k) => `${k.k} ${k.v}`).join(' · ')}.`);
    if (berita) L.push(`BERITA 7 hari: ${berita.n} berita, sentimen ${sk('berita')}.${berita.judul.length ? ` Judul: ${berita.judul.slice(0, 3).map((j) => `"${j.t}" (${j.s > 0 ? '+' : ''}${id(j.s, 2)})`).join('; ')}.` : ''}`);
    if (a.musim) L.push(`MUSIMAN (${a.musim.nTahun} th): ${BLN[a.musim.bulanDepan]} rata-rata ${pct(a.musim.rataDepan, 2)}, naik di ${a.musim.naikDepan ?? '–'}% tahun; ${BLN[a.musim.bulanIni]} rata-rata ${pct(a.musim.rataIni, 2)}.`);
    L.push(`AGENDA: laporan laba berikutnya ${x.laba ? `${x.laba.tgl}${a.nLaba != null && a.nLaba >= 0 ? ` (${a.nLaba} hari lagi)` : ''}` : 'belum diketahui'}.`);
    L.push('', 'Tolong beri second opinion yang kritis: (1) apakah rencana masuk, stop, dan target di atas masuk akal untuk horizon ini; (2) risiko terbesar yang mungkin terlewat; (3) skenario yang membatalkan rencana; (4) apakah ada data penting lain yang perlu dicek. Ini analisis statistik, bukan saran beli/jual.');
    return L.join('\n');
}

/* ── Gambar ── */
function gambar(cv: HTMLCanvasElement, x: Lengkap) {
    cv.width = W; cv.height = H;
    const g = cv.getContext('2d')!; const a = angka(x); const { b, namaPanjang, industri, skor, berita } = x.isi; const p = x.put; const pr = a.pr; const v = x.verdict;
    const idx = /\.JK$/i.test(b.s), acuan = idx ? 'IHSG' : 'S&P 500', kode = b.s.replace(/\.JK$/i, '');
    const f = (uk: number, tebal = 400, mono = false) => { g.font = `${tebal} ${uk}px ${mono ? MONO : SANS}`; };
    const tulis = (t: string, xx: number, yy: number, warna = C.teks, rata: CanvasTextAlign = 'left') => { g.fillStyle = warna; g.textAlign = rata; g.fillText(t, xx, yy); };
    const potong = (t: string, lebar: number) => { if (g.measureText(t).width <= lebar) return t; let s = t; while (s.length > 1 && g.measureText(`${s}…`).width > lebar) s = s.slice(0, -1); return `${s}…`; };
    const kotak = (xx: number, yy: number, w: number, h: number, r = 18, isi = C.panel, tepi: string | null = C.garis) => { g.beginPath(); g.roundRect(xx, yy, w, h, r); g.fillStyle = isi; g.fill(); if (tepi) { g.strokeStyle = tepi; g.lineWidth = 1.5; g.stroke(); } };
    const garisT = (xx: number, yy: number, w: number) => { g.fillStyle = C.garis; g.fillRect(xx, yy, w, 1.5); };
    const pil = (t: string, xx: number, yy: number, warna: string, latar: string, uk = 18, kanan = false) => { f(uk, 600); const w = g.measureText(t).width + 24; const x0 = kanan ? xx - w : xx; g.beginPath(); g.roundRect(x0, yy - uk - 2, w, uk + 14, (uk + 14) / 2); g.fillStyle = latar; g.fill(); tulis(t, x0 + 12, yy + 3, warna); return w; };
    const warnaSkor = (s: number) => (s >= 62 ? C.naik : s <= 45 ? C.turun : C.kuning);
    const latarSkor = (s: number) => (s >= 62 ? 'rgba(47,207,115,0.15)' : s <= 45 ? 'rgba(240,82,82,0.15)' : 'rgba(231,169,59,0.15)');
    const bungkus = (t: string, lebar: number, maks: number) => { const kata = t.split(' '); const out: string[] = []; let cur = ''; for (const k of kata) { const c2 = cur ? `${cur} ${k}` : k; if (g.measureText(c2).width > lebar && cur) { out.push(cur); cur = k; } else cur = c2; } if (cur) out.push(cur); if (out.length > maks) { out.length = maks; out[maks - 1] = potong(`${out[maks - 1]} …`, lebar); } return out; };
    const LVL: Record<string, [string, string]> = { terkuat: ['Terkuat', C.naik], kuat: ['Kuat', C.naik], sedang: ['Sedang', C.kuning], lemah: ['Lemah', C.turun], belum: ['Belum diuji', C.samar] };

    // Latar
    g.fillStyle = C.bg; g.fillRect(0, 0, W, H);
    const cahaya = g.createRadialGradient(W * 0.12, -160, 0, W * 0.12, -160, 900); cahaya.addColorStop(0, 'rgba(77,141,255,0.10)'); cahaya.addColorStop(1, 'rgba(77,141,255,0)');
    g.fillStyle = cahaya; g.fillRect(0, 0, W, H);
    g.textBaseline = 'alphabetic';
    const M = 48;
    const tglT = x.waktu.toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

    // ── Kepala ──
    f(17, 600); tulis(`Catatan riset saham · ${[b.sektor, industri].filter(Boolean).join(' · ') || (idx ? 'Bursa Efek Indonesia' : 'Saham AS')}`, M, 52, C.aksen);
    f(64, 700); tulis(kode, M, 118);
    const lk = g.measureText(kode).width;
    f(26, 500); tulis(potong(namaPanjang, 520), M + lk + 22, 92);
    f(19, 400); tulis(`${idx ? 'IDX' : 'NYSE/Nasdaq'} · data ${tglT} WIB`, M + lk + 22, 120, C.redup);
    const xh = 840;
    f(54, 600, true); tulis(usd(b.harga), xh, 118);
    const lh = g.measureText(usd(b.harga)).width;
    f(23, 600, true); tulis(`${pct(b.chg1d, 2)} hari ini`, xh + lh + 18, 92, b.chg1d >= 0 ? C.naik : C.turun);
    f(18, 400, true); tulis(`1B ${pct(b.chg1m)} · 3B ${pct(b.chg3m)} · 1T ${pct(b.chg1y)}`, xh + lh + 18, 119, C.redup);
    // Blok verdict
    const vx = W - M - 400;
    kotak(vx, 30, 400, 112, 18, 'rgba(255,255,255,0.035)');
    if (v) {
        f(15, 600); tulis(`Verdict v${v.versi.v} · ${v.gaya.find((z) => z.id === v.gayaAktif)?.nama || ''}`, vx + 22, 60, C.redup);
        f(62, 700, true); tulis(String(v.akhir.skor), vx + 22, 124, warnaSkor(v.akhir.skor)); const ws = g.measureText(String(v.akhir.skor)).width;
        f(22, 500, true); tulis('/100', vx + 28 + ws, 124, C.samar);
        pil(v.akhir.putusan, vx + 400 - 20, 74, warnaSkor(v.akhir.skor), latarSkor(v.akhir.skor), 20, true);
        f(16, 400); tulis(`P(> ${acuan}) ${id(v.akhir.pNaik, 0)}%`, vx + 400 - 22, 106, C.teks, 'right');
        tulis(`Perk. ${pct(v.akhir.exPct, 2)} vs indeks`, vx + 400 - 22, 130, v.akhir.exPct >= 0 ? C.naik : C.turun, 'right');
    } else if (p) {
        f(15, 600); tulis('Putusan sistem', vx + 22, 60, C.redup);
        f(34, 700); tulis(p.J[1], vx + 22, 112, p.putus === 'masuk' ? C.naik : p.putus === 'hindari' ? C.turun : C.kuning);
    }
    garisT(M, 160, W - 2 * M);

    const top = 180, bawah = 1008;
    const xL = M, wL = 800, xM = xL + wL + 22, wM = 500, xR = xM + wM + 22, wR = W - M - xR;

    // ── Grafik harga ──
    const gy = top, gh = 340;
    kotak(xL, gy, wL, gh);
    f(19, 600); tulis('Harga 1 tahun & rencana', xL + 22, gy + 36, C.redup);
    f(15, 400); tulis('— MA50   ┄ target   ┄ stop', xL + wL - 22, gy + 36, C.samar, 'right');
    const hs = x.harga.slice(-260);
    if (hs.length > 10) {
        const px = xL + 70, pw = wL - 70 - 112, py = gy + 56, ph = gh - 56 - 40;
        const nilai = hs.map((h) => h.c).concat(pr ? [pr.stop.harga, ...pr.target.map((t) => t.harga)] : []);
        let lo = Math.min(...nilai), hi = Math.max(...nilai); const pad = (hi - lo) * 0.06; lo -= pad; hi += pad;
        const X = (i: number) => px + (i / (hs.length - 1)) * pw, Y = (vv: number) => py + ((hi - vv) / (hi - lo)) * ph;
        f(14, 400, true);
        for (let i = 0; i <= 4; i++) { const vv = lo + ((hi - lo) * i) / 4, yy = Y(vv); g.fillStyle = 'rgba(255,255,255,0.05)'; g.fillRect(px, yy, pw, 1); tulis(usd(vv, vv >= 100 ? 0 : 2), px - 10, yy + 5, C.samar, 'right'); }
        let blnLalu = -1;
        hs.forEach((h, i) => { const bl = new Date(h.t).getUTCMonth(); if (bl !== blnLalu && i > 3 && i < hs.length - 4 && bl % 2 === 0) tulis(BLN3[bl], X(i), py + ph + 26, C.samar, 'center'); blnLalu = bl; });
        const isi = g.createLinearGradient(0, py, 0, py + ph); isi.addColorStop(0, 'rgba(77,141,255,0.22)'); isi.addColorStop(1, 'rgba(77,141,255,0)');
        g.beginPath(); hs.forEach((h, i) => (i ? g.lineTo(X(i), Y(h.c)) : g.moveTo(X(i), Y(h.c)))); g.lineTo(X(hs.length - 1), py + ph); g.lineTo(X(0), py + ph); g.closePath(); g.fillStyle = isi; g.fill();
        g.beginPath(); hs.forEach((h, i) => (i ? g.lineTo(X(i), Y(h.c)) : g.moveTo(X(i), Y(h.c)))); g.strokeStyle = C.aksen; g.lineWidth = 3; g.lineJoin = 'round'; g.stroke();
        g.beginPath(); let mulai = false;
        for (let i = 49; i < hs.length; i++) { let s = 0; for (let j = i - 49; j <= i; j++) s += hs[j].c; const vv = s / 50; if (!mulai) { g.moveTo(X(i), Y(vv)); mulai = true; } else g.lineTo(X(i), Y(vv)); }
        g.strokeStyle = 'rgba(231,169,59,0.85)'; g.lineWidth = 2; g.stroke();
        const garisH = (vv: number, warna: string, label: string) => { const yy = Y(vv); g.setLineDash([7, 7]); g.beginPath(); g.moveTo(px, yy); g.lineTo(px + pw, yy); g.strokeStyle = warna; g.lineWidth = 1.6; g.stroke(); g.setLineDash([]); f(14, 600, true); tulis(label, px + pw + 10, yy + 5, warna); };
        if (pr) { pr.target.forEach((t) => garisH(t.harga, 'rgba(47,207,115,0.75)', `${t.nama[0]} ${usd(t.harga, t.harga >= 100 ? 0 : 2)}`)); garisH(pr.stop.harga, 'rgba(240,82,82,0.85)', `Stop ${usd(pr.stop.harga, pr.stop.harga >= 100 ? 0 : 2)}`); }
        g.beginPath(); g.arc(X(hs.length - 1), Y(hs[hs.length - 1].c), 6, 0, Math.PI * 2); g.fillStyle = C.aksen; g.fill();
    } else { f(19); tulis('Grafik harga belum termuat.', xL + 22, gy + 110, C.samar); }

    // ── Rangkuman verdict per pilar ──
    kotak(xM, top, wM, gh);
    f(19, 600); tulis('Rangkuman verdict per pilar', xM + 22, top + 36, C.redup);
    if (v) {
        f(14, 400); tulis(`Standar: ${potong(v.standar.nama, 210)}`, xM + wM - 22, top + 36, C.samar, 'right');
        const pil2 = v.pilar.filter((q) => q.ind.length);
        const jr = Math.min(36, 180 / Math.max(1, pil2.length));
        pil2.forEach((q, i) => {
            const yy = top + 74 + i * jr, sk = q.skor;
            f(16, 500); tulis(potong(q.nama, 176), xM + 22, yy, q.bobot > 0 ? C.teks : C.samar);
            const bx = xM + 200, bw = wM - 200 - 120;
            g.beginPath(); g.roundRect(bx, yy - 13, bw, 12, 6); g.fillStyle = 'rgba(255,255,255,0.06)'; g.fill();
            if (sk != null) { g.beginPath(); g.roundRect(bx, yy - 13, Math.max(8, (bw * sk) / 100), 12, 6); g.fillStyle = warnaSkor(sk); g.fill(); g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(bx + bw / 2, yy - 16, 1.5, 18); }
            f(17, 600, true); tulis(sk != null ? String(sk) : '–', xM + wM - 76, yy, sk != null ? warnaSkor(sk) : C.samar, 'right');
            f(15, 500, true); tulis(`${Math.round(q.bobot * 100)}%`, xM + wM - 22, yy, C.redup, 'right');
        });
        const sy = top + 74 + pil2.length * jr - 4;
        garisT(xM + 22, sy - 14, wM - 44);
        f(15, 600); tulis('Skor per gaya posisi', xM + 22, sy + 10, C.redup);
        const cw = (wM - 44) / v.gaya.length;
        v.gaya.forEach((z, i) => {
            const cx = xM + 22 + i * cw; const aktif = z.id === v.gayaAktif;
            if (aktif) { g.beginPath(); g.roundRect(cx + 2, sy + 22, cw - 4, 62, 10); g.fillStyle = 'rgba(77,141,255,0.12)'; g.fill(); }
            f(14, 500); tulis(potong(z.nama, cw - 12), cx + cw / 2, sy + 44, aktif ? C.aksen : C.redup, 'center');
            f(24, 700, true); tulis(String(z.skor), cx + cw / 2, sy + 74, warnaSkor(z.skor), 'center');
        });
    } else {
        const fk: Array<[string, string]> = [['fundamental', 'Fundamental'], ['teknikal', 'Teknikal'], ['whales', 'Whales'], ['berita', 'Berita']];
        fk.forEach(([k, n], i) => { const z = skor[k as Fk]; const yy = top + 80 + i * 44; f(18, 500); tulis(n, xM + 22, yy); const s100 = skor100(z?.skor); f(18, 600, true); tulis(s100 != null ? `${s100}/100 · ${namaLabel(z?.label)}` : '–', xM + wM - 22, yy, s100 != null ? warnaSkor(s100) : C.samar, 'right'); });
        f(15); tulis('Verdict per industri belum dikalibrasi.', xM + 22, top + gh - 24, C.samar);
    }

    // ── Rencana posisi ──
    kotak(xR, top, wR, gh);
    f(19, 600); tulis(`Rencana posisi${pr ? ` · ${pr.horizon} hari bursa` : ''}`, xR + 22, top + 36, C.redup);
    if (pr) {
        const tg = (n: string) => pr.target.find((t) => t.nama === n);
        const baris: Array<[string, string, string, string]> = [
            ['Masuk', usd(b.harga), 'harga terakhir', C.teks],
            ...(['Konservatif', 'Moderat', 'Agresif'].map((n) => { const t = tg(n); return [`Target ${n.toLowerCase()}`, t ? usd(t.harga) : '–', t ? `${pct(t.pct)} · peluang ${t.peluang}%` : '', C.naik] as [string, string, string, string]; })),
            ['Batas rugi (stop)', usd(pr.stop.harga), `${pct(pr.stop.pct)}`, C.turun],
        ];
        baris.forEach(([k, vv, ket, w], i) => {
            const yy = top + 78 + i * 44;
            f(16, 400); tulis(k, xR + 22, yy, C.redup);
            f(21, 600, true); tulis(vv, xR + wR - 22, yy - 2, w, 'right');
            f(13, 400); tulis(ket, xR + wR - 22, yy + 17, C.samar, 'right');
        });
        const t = tg(p?.tgt?.nama || 'Moderat');
        garisT(xR + 22, top + gh - 50, wR - 44);
        f(15, 400); tulis(`R:R 1:${t?.rr != null ? id(t.rr, 1) : '–'} · harapan ${t?.harapan != null ? pct(t.harapan) : '–'} · naik ${pr.peluangNaik}%`, xR + 22, top + gh - 22, C.redup);
    } else { f(18); tulis('Proyeksi target belum tersedia.', xR + 22, top + 90, C.samar); }

    // ── Tesis, risiko, indikator teratas ──
    const y2 = top + gh + 18, h2 = bawah - y2;
    kotak(xL, y2, wL, h2);
    const indSemua = v ? v.pilar.flatMap((q) => q.ind.filter((z) => z.dipakai && z.poin != null).map((z) => ({ ...z, kontrib: ((z.poin! - 50) * q.bobot) }))) : [];
    const plus = indSemua.filter((z) => z.kontrib > 0).sort((a1, b1) => b1.kontrib - a1.kontrib).slice(0, 3).map((z) => `${z.nama}: ${z.nilai}${z.ket ? ` — ${z.ket.toLowerCase()}` : ''}`);
    const minus = indSemua.filter((z) => z.kontrib < 0).sort((a1, b1) => a1.kontrib - b1.kontrib).slice(0, 2).map((z) => `${z.nama}: ${z.nilai}${z.ket ? ` — ${z.ket.toLowerCase()}` : ''}`);
    const tesis = plus.length ? plus : (p?.alasan || []).slice(0, 3);
    const risiko = [...minus, ...(a.nLaba != null && a.nLaba >= 0 && a.nLaba <= 14 ? [`Laporan laba ${a.nLaba} hari lagi — harga bisa melompat`] : []), ...(p?.menahan || [])].slice(0, 3);
    const daftar = (judul: string, xs: string[], xx: number, yy: number, w: number, warna: string) => {
        f(17, 600); tulis(judul, xx, yy, C.redup);
        let y = yy + 30;
        for (const t of xs) { f(16, 400); const ls = bungkus(t, w - 22, 2); g.beginPath(); g.arc(xx + 5, y - 6, 4.5, 0, Math.PI * 2); g.fillStyle = warna; g.fill(); ls.forEach((l, k) => tulis(l, xx + 18, y + k * 22, C.teks)); y += ls.length * 22 + 8; }
        if (!xs.length) { f(16); tulis('–', xx, y, C.samar); }
    };
    const kw = (wL - 66) / 2;
    daftar('Tesis', tesis, xL + 22, y2 + 36, kw, C.naik);
    daftar('Risiko', risiko, xL + 44 + kw, y2 + 36, kw, C.kuning);
    const ty0 = y2 + 210;
    garisT(xL + 22, ty0 - 24, wL - 44);
    f(17, 600); tulis('Indikator terpakai (lolos uji)', xL + 22, ty0, C.redup);
    f(13, 600); tulis('Nilai', xL + 330, ty0, C.samar); tulis('Bukti · menang vs patokan', xL + 520, ty0, C.samar); tulis('Poin', xL + wL - 22, ty0, C.samar, 'right');
    const top5 = indSemua.filter((z) => z.riwayat).sort((a1, b1) => (b1.t || 0) - (a1.t || 0)).slice(0, 6);
    top5.forEach((z, i) => {
        const yy = ty0 + 34 + i * 34;
        f(15, 500); tulis(potong(z.nama, 296), xL + 22, yy);
        f(15, 500, true); tulis(potong(z.nilai, 180), xL + 330, yy, C.teks);
        const [lt, lw] = LVL[z.level] || LVL.belum; f(14, 600); tulis(lt, xL + 520, yy, lw);
        const lwT = g.measureText(lt).width; f(13, 400, true); tulis(potong(z.win != null ? ` · ${id(z.win, 0)}% vs ${id(z.base ?? 0, 0)}%` : z.t != null ? ` · t ${id(z.t, 1)}` : '', wL - 22 - 50 - (520 + lwT)), xL + 520 + lwT, yy, C.redup);
        f(16, 700, true); tulis(String(z.poin), xL + wL - 22, yy, warnaSkor(z.poin!), 'right');
    });
    if (!top5.length) { f(15); tulis(v ? 'Belum ada indikator yang lolos uji untuk gaya ini.' : 'Verdict belum dikalibrasi.', xL + 22, ty0 + 34, C.samar); }

    // ── Fundamental vs median sektor ──
    kotak(xM, y2, wM, h2);
    f(19, 600); tulis('Fundamental vs median sektor', xM + 22, y2 + 36, C.redup);
    const fund = v?.pilar.find((q) => q.id === 'fundamental')?.ind || [];
    if (fund.length && fund.some((z) => z.nilai !== '—')) {
        fund.forEach((z, i) => {
            const yy = y2 + 76 + i * 46;
            f(15, 400); tulis(potong(z.nama.replace(/ vs median sektor/, ''), 220), xM + 22, yy, C.redup);
            f(18, 600, true); tulis(potong(z.nilai, 250), xM + wM - 22, yy, C.teks, 'right');
            f(13, 400); tulis(potong(z.ket || '', 250), xM + wM - 22, yy + 18, z.poin != null && z.poin >= 55 ? C.naik : z.poin != null && z.poin <= 45 ? C.turun : C.samar, 'right');
        });
    } else kvGridSedikit(a.fund.slice(0, 9), xM + 22, y2 + 76, wM - 40);
    const ay = bawah - 104;
    garisT(xM + 22, ay - 20, wM - 44);
    f(16, 600); tulis(idx ? 'Agenda' : 'Analis Wall Street', xM + 22, ay + 4, C.redup);
    if (idx) { f(15, 400); tulis(`Fraksi harga ${usd(b.harga >= 5000 ? 25 : b.harga >= 2000 ? 10 : b.harga >= 500 ? 5 : b.harga >= 200 ? 2 : 1, 0)} · 1 lot = 100 lembar = ${usd(Math.round(b.harga) * 100, 0)}`, xM + 22, ay + 36, C.teks); }
    if (!idx && a.an) {
        f(16, 700); tulis(a.an.konsensus, xM + wM - 22, ay + 4, a.an.konsensus === 'BUY' ? C.naik : a.an.konsensus === 'SELL' ? C.turun : C.kuning, 'right');
        f(18, 500, true); tulis(`Target ${usd(a.an.target)}${a.upside != null ? ` (${pct(a.upside)})` : ''} · ${a.an.buy}/${a.an.hold}/${a.an.sell}`, xM + 22, ay + 36, C.teks);
    }
    f(15, 400); tulis(`Laporan laba berikutnya: ${x.laba ? `${new Date(`${x.laba.tgl}T12:00:00Z`).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })}${a.nLaba != null && a.nLaba >= 0 ? ` (${a.nLaba} hari)` : ''}` : 'belum diketahui'}`, xM + 22, ay + 70, a.nLaba != null && a.nLaba >= 0 && a.nLaba <= 7 ? C.kuning : C.redup);

    // ── Bukti uji mundur ──
    kotak(xR, y2, wR, h2);
    f(19, 600); tulis('Bukti uji mundur', xR + 22, y2 + 36, C.redup);
    if (v) {
        const fi = v.akhir.final;
        const st: Array<[string, string, string, string?]> = [
            [`Edge vs ${acuan} (skor ≥ 62)`, pct(fi.edge, 2), `per ${v.akhir.H} hari bursa, data uji`, (fi.edge ?? 0) >= 0 ? C.naik : C.turun],
            ['Menang vs patokan', fi.win != null ? `${id(fi.win, 1)}%` : '–', `patokan ${fi.base != null ? id(fi.base, 1) : '–'}%`],
            ['IC data uji · t', fi.icHold != null ? id(fi.icHold, 3) : '–', `t = ${fi.tHold != null ? id(fi.tHold, 1) : '–'}`],
            ['Brier skill', fi.bss != null ? pct(fi.bss * 100, 1) : '–', '> 0 = lebih baik dari patokan', (fi.bss ?? 0) > 0 ? C.naik : C.turun],
            ['Sampel efektif', fi.nEff.toLocaleString('id-ID'), `${fi.n.toLocaleString('id-ID')} pengamatan`],
        ];
        st.forEach(([k, vv, ket, w], i) => {
            const yy = y2 + 76 + i * 52;
            f(15, 400); tulis(k, xR + 22, yy, C.redup);
            f(20, 600, true); tulis(vv, xR + wR - 22, yy, w || C.teks, 'right');
            f(13, 400); tulis(ket, xR + wR - 22, yy + 19, C.samar, 'right');
        });
        garisT(xR + 22, bawah - 104, wR - 44);
        f(14, 400);
        bungkus(`${v.versi.nSaham} saham, ${new Date(`${v.versi.dari}T12:00:00Z`).getUTCFullYear()}–${new Date(`${v.versi.sampai}T12:00:00Z`).getUTCFullYear()}. Data uji = sesudah ${new Date(`${v.versi.potong}T12:00:00Z`).toLocaleDateString('id-ID', { month: 'short', year: 'numeric' })}, tidak dipakai melatih. ${v.versi.ujiTotal.toLocaleString('id-ID')} uji tercatat.`, wR - 44, 3)
            .forEach((l, k) => tulis(l, xR + 22, bawah - 76 + k * 22, C.redup));
    } else { f(16); bungkus('Verdict per industri belum dikalibrasi. Bukti uji tampil di sini setelah kalibrasi mingguan pertama selesai.', wR - 44, 3).forEach((l, k) => tulis(l, xR + 22, y2 + 80 + k * 24, C.samar)); }

    // ── Kaki ──
    f(15, 400); tulis('Metodologi: skor 0–100 dari indikator yang lolos uji mundur per sektor (data latih & data uji terpisah, koreksi banyak uji). Disusun otomatis oleh model statistik Kantor Virtual — prediksi statistik, bukan saran beli/jual.', M, 1050, C.samar);
    f(15, 600); tulis(`${kode} · ${tglT} WIB`, W - M, 1050, C.samar, 'right');

    function kvGridSedikit(xs: KV[], xx: number, yy: number, w: number) {
        const lk2 = w / 3;
        xs.forEach((k, i) => { const cx = xx + (i % 3) * lk2, cy = yy + Math.floor(i / 3) * 62; f(15, 400); tulis(potong(k.k, lk2 - 12), cx, cy, C.redup); f(22, 500, true); tulis(potong(k.v, lk2 - 12), cx, cy + 28, k.n ? warnaNada(k.n) : C.teks); });
    }
}

/* ── Tombol + lembar pratinjau ── */
export function TombolKartuSinyal({ isi }: { isi: IsiKartu }) {
    const s = isi.b.s;
    // Diambil sejak halaman dibuka (tersimpan di cache), supaya saat tombol ditekan gambar langsung jadi.
    const musim = useApi<Musim>(`/api/kantor/musiman/${encodeURIComponent(s)}`, 0).data || null;
    const tren = useApi<TrenFund>(`/api/kantor/tren-fund/${encodeURIComponent(s)}`, 0).data || null;
    const short = useApi<{ short: Short }>(`/api/kantor/short/${encodeURIComponent(s)}`, 0).data?.short || null;
    const candle = useApi<DataCandle>(`/api/kantor/candle/${encodeURIComponent(s)}?r=1Y`, 0).data || null;
    const acara = useAcara().data;
    const verdict = useApi<DataVerdict>(`/api/kantor/verdict/${encodeURIComponent(s)}?gaya=${gayaDariHorizon(isi.horizon)}`, 0).data || null;
    const [buka, setBuka] = useState(false);
    return (
        <>
            <button className="al-tombol" onClick={() => setBuka(true)} title="Gambar ringkasan untuk second opinion"><Ikon n="image" /> <span>Kartu sinyal</span></button>
            {buka && <LembarKartu onTutup={() => setBuka(false)} data={{ isi, verdict: verdict?.ok ? verdict : null, musim, tren, short, candle, laba: acara?.laba?.[s] || null, makro: acara?.makro || null }} />}
        </>
    );
}

function LembarKartu({ onTutup, data }: { onTutup: () => void; data: { isi: IsiKartu; verdict: DataVerdict | null; musim: Musim | null; tren: TrenFund | null; short: Short | null; candle: DataCandle | null; laba: { tgl: string; waktu?: string } | null; makro: Array<{ jenis: string; tgl: string; judul: string }> | null } }) {
    const { isi } = data;
    const lengkap: Lengkap = useMemo(() => {
        const harga = (data.candle?.candles || []).filter((c) => (c.sesi || 'reg') === 'reg').map((c) => ({ t: typeof c.t === 'number' ? (c.t < 1e12 ? c.t * 1000 : c.t) : Date.parse(String(c.t)), c: c.c })).filter((c) => Number.isFinite(c.t) && Number.isFinite(c.c));
        const put = susunPutusan({ horizon: isi.horizon, skor: isi.skor as any, rsi: isi.b.rsi, proyeksi: (isi.b.x?.proyeksi || null) as Proyeksi | null, pantul: isi.pantul, laba: data.laba, tren: data.tren, vix: vixKini(), makro: data.makro, volX: isi.b.volX, breakout: !!isi.b.sinyal?.breakout52, cmf: isi.b.x?.cmf ?? null, obv: isi.b.x?.obv ?? null, short: data.short });
        return { verdict: data.verdict, isi, put, musim: data.musim, tren: data.tren, short: data.short, harga, laba: data.laba, waktu: new Date() };
    }, []);
    const cv = useRef<HTMLCanvasElement | null>(null);
    const [url, setUrl] = useState(''); const [pesan, setPesan] = useState('');
    useEffect(() => {
        const c = document.createElement('canvas'); cv.current = c;
        const jalan = () => { gambar(c, lengkap); setUrl(c.toDataURL('image/png')); };
        // Font halaman sudah termuat → gambar langsung; kalau belum, tunggu sebentar (maks 300 ms).
        Promise.race([document.fonts?.ready, new Promise((r) => setTimeout(r, 300))]).then(jalan, jalan);
    }, [lengkap]);
    useEffect(() => { const k = (e: KeyboardEvent) => e.key === 'Escape' && onTutup(); addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, []);
    const nama = `kartu-sinyal-${isi.b.s}-${new Date().toISOString().slice(0, 10)}.png`;
    const blob = () => new Promise<Blob>((r, j) => cv.current?.toBlob((b) => (b ? r(b) : j(new Error('gagal'))), 'image/png'));
    const salinGambar = async () => {
        try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob() })]); setPesan('Gambar tersalin — tinggal paste di Gemini/ChatGPT.'); }
        catch { setPesan('Perangkat ini belum bisa menyalin gambar. Pakai Unduh atau Bagikan.'); }
    };
    const salinTeks = async () => { try { await navigator.clipboard.writeText(teksAi(lengkap)); setPesan('Teks untuk AI tersalin — paste bersama gambarnya.'); } catch { setPesan('Gagal menyalin teks.'); } };
    const bagikan = async () => {
        try { const f = new File([await blob()], nama, { type: 'image/png' }); if ((navigator as any).canShare?.({ files: [f] })) { await (navigator as any).share({ files: [f], text: teksAi(lengkap) }); return; } } catch { /* dibatalkan */ }
        const a = document.createElement('a'); a.href = url; a.download = nama; a.click();
    };
    const bisaBagi = typeof navigator !== 'undefined' && 'share' in navigator;
    return createPortal(
        <div className="ks-latar" onClick={(e) => e.target === e.currentTarget && onTutup()} role="dialog" aria-modal="true" aria-label="Kartu sinyal">
            <div className="ks-kotak">
                <div className="ks-kepala"><b>Kartu sinyal · {isi.b.s}</b><button className="ks-tutup" onClick={onTutup} aria-label="Tutup"><Ikon n="x" /></button></div>
                <div className="ks-gambar">{url ? <img src={url} alt={`Kartu sinyal ${isi.b.s}`} /> : <div className="ks-muat">Menyusun gambar…</div>}</div>
                <div className="ks-aksi">
                    <button className="btn primary" disabled={!url} onClick={() => void salinGambar()}><Ikon n="copy" /> Salin gambar</button>
                    <button className="btn" disabled={!url} onClick={() => void salinTeks()}><Ikon n="file-text" /> Teks untuk AI</button>
                    <a className={`btn ${url ? '' : 'disabled'}`} href={url || undefined} download={nama}><Ikon n="arrow-down" /> Unduh</a>
                    {bisaBagi && <button className="btn" disabled={!url} onClick={() => void bagikan()}><Ikon n="upload" /> Bagikan</button>}
                </div>
                {pesan && <small className="ks-pesan">{pesan}</small>}
            </div>
        </div>,
        document.body,
    );
}
