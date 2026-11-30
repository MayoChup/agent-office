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
const usd = (v: number | null | undefined, d = 2) => (v == null ? '–' : `$${v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d })}`);
const pct = (v: number | null | undefined, d = 1, tanda = true) => (v == null || !Number.isFinite(v) ? '–' : `${tanda && v > 0 ? '+' : v < 0 ? '−' : ''}${id(Math.abs(v), d)}%`);
const kali = (v: number | null | undefined, d = 1) => (v == null || !Number.isFinite(v) ? '–' : `${id(v, d)}×`);
const kapTeks = (x: number | null | undefined) => { const jt = x != null && x >= 1e9 ? x / 1e6 : x; /* ≥ 1e9 berarti satuan dolar, bukan juta */ return (jt == null ? '–' : jt >= 1e9 ? `$${id(jt / 1e6, 0)} T` : jt >= 1e6 ? `$${id(jt / 1e6, jt >= 1e7 ? 1 : 2)} T` : jt >= 1e3 ? `$${id(jt / 1e3, 1)} M` : `$${id(jt, 0)} jt`); };
const skor100 = (s?: number | null) => (s == null ? null : Math.round((s + 1) * 50));
type Nada = 'naik' | 'turun' | 'netral';
const warnaNada = (n: Nada) => (n === 'naik' ? C.naik : n === 'turun' ? C.turun : C.teks);
const nadaLabel = (l?: string | null): Nada => (!l ? 'netral' : /sangat kuat|^kuat|beli/i.test(l) ? 'naik' : /lemah|jual/i.test(l) ? 'turun' : 'netral');
const namaLabel = (l?: string | null) => ({ 'Beli kuat': 'Sangat kuat', Beli: 'Kuat', Tahan: 'Netral', Jual: 'Lemah', 'Jual kuat': 'Sangat lemah' } as Record<string, string>)[l || ''] || l || '–';

interface KV { k: string; v: string; n?: Nada }
interface Lengkap { isi: IsiKartu; put: HasilSusun | null; musim: Musim | null; tren: TrenFund | null; short: Short | null; harga: Array<{ t: number; c: number }>; laba: { tgl: string; waktu?: string } | null; waktu: Date }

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
    const g = cv.getContext('2d')!; const a = angka(x); const { b, namaPanjang, industri, skor, berita } = x.isi; const p = x.put; const pr = a.pr;
    const f = (uk: number, tebal = 400, mono = false) => { g.font = `${tebal} ${uk}px ${mono ? MONO : SANS}`; };
    const tulis = (t: string, xx: number, yy: number, warna = C.teks, rata: CanvasTextAlign = 'left') => { g.fillStyle = warna; g.textAlign = rata; g.fillText(t, xx, yy); };
    const potong = (t: string, lebar: number) => { if (g.measureText(t).width <= lebar) return t; let s = t; while (s.length > 1 && g.measureText(`${s}…`).width > lebar) s = s.slice(0, -1); return `${s}…`; };
    const kotak = (xx: number, yy: number, w: number, h: number, r = 18, isi = C.panel, tepi: string | null = C.garis) => { g.beginPath(); g.roundRect(xx, yy, w, h, r); g.fillStyle = isi; g.fill(); if (tepi) { g.strokeStyle = tepi; g.lineWidth = 1.5; g.stroke(); } };
    const judulPanel = (t: string, xx: number, yy: number, w: number, label?: string | null, nilai?: number | null) => {
        f(20, 600); tulis(t, xx, yy, C.redup);
        if (label) {
            const teks = `${namaLabel(label)}${nilai != null ? ` · ${nilai}` : ''}`; f(20, 600);
            const lw = g.measureText(teks).width + 28, nd = nadaLabel(label), w2 = warnaNada(nd);
            g.beginPath(); g.roundRect(xx + w - lw, yy - 24, lw, 34, 17); g.fillStyle = nd === 'naik' ? 'rgba(47,207,115,0.14)' : nd === 'turun' ? 'rgba(240,82,82,0.14)' : 'rgba(255,255,255,0.07)'; g.fill();
            tulis(teks, xx + w - 14, yy, w2, 'right');
        }
    };
    const kvGrid = (xs: KV[], xx: number, yy: number, w: number, kolom: number, tinggiBaris = 66) => {
        const lk = w / kolom;
        xs.forEach((k, i) => {
            const cx = xx + (i % kolom) * lk, cy = yy + Math.floor(i / kolom) * tinggiBaris;
            f(17, 400); tulis(potong(k.k, lk - 16), cx, cy, C.redup);
            f(25, 500, true); tulis(potong(k.v, lk - 16), cx, cy + 32, k.n ? warnaNada(k.n) : C.teks);
        });
    };

    // Latar
    g.fillStyle = C.bg; g.fillRect(0, 0, W, H);
    const cahaya = g.createRadialGradient(W * 0.15, -100, 0, W * 0.15, -100, 900); cahaya.addColorStop(0, 'rgba(77,141,255,0.10)'); cahaya.addColorStop(1, 'rgba(77,141,255,0)');
    g.fillStyle = cahaya; g.fillRect(0, 0, W, H);
    g.textBaseline = 'alphabetic';

    // ── Kepala ──
    const M = 48;
    f(64, 700); tulis(b.s, M, 104);
    const lebarKode = g.measureText(b.s).width;
    f(26, 500); tulis(potong(namaPanjang, 560), M + lebarKode + 22, 80, C.teks);
    f(20, 400); tulis(potong([b.sektor, industri].filter(Boolean).join(' · ') || 'Saham AS', 560), M + lebarKode + 22, 108, C.redup);
    // harga
    const xh = 800;
    f(56, 600, true); tulis(usd(b.harga), xh, 104);
    const lh = g.measureText(usd(b.harga)).width;
    f(24, 600, true); tulis(`${pct(b.chg1d, 2)} hari ini`, xh + lh + 20, 80, b.chg1d >= 0 ? C.naik : C.turun);
    f(19, 400, true); tulis(`1B ${pct(b.chg1m)}  3B ${pct(b.chg3m)}  1T ${pct(b.chg1y)}`, xh + lh + 20, 107, C.redup);
    // putusan + horizon
    if (p) {
        const warna = p.putus === 'masuk' ? C.naik : p.putus === 'hindari' ? C.turun : C.kuning;
        f(28, 700); const t = p.J[1]; const tw = g.measureText(t).width + 48;
        g.beginPath(); g.roundRect(W - M - tw, 52, tw, 54, 27); g.fillStyle = p.putus === 'masuk' ? 'rgba(47,207,115,0.16)' : p.putus === 'hindari' ? 'rgba(240,82,82,0.16)' : 'rgba(231,169,59,0.16)'; g.fill();
        tulis(t, W - M - 24, 89, warna, 'right');
    }
    f(19, 400); const tglT = x.waktu.toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    tulis(`Horizon ${p?.gaya || `±${a.horizon} hari`} · ${tglT} WIB`, W - M, 134, C.redup, 'right');
    g.fillStyle = C.garis; g.fillRect(M, 152, W - 2 * M, 1.5);

    // Kolom
    const top = 172, bawah = 1012;
    const xL = M, wL = 820, xM = xL + wL + 24, wM = 488, xR = xM + wM + 24, wR = W - M - xR;

    // ── Grafik harga ──
    const gy = top, gh = 360;
    kotak(xL, gy, wL, gh);
    f(20, 600); tulis('Harga 1 tahun', xL + 24, gy + 38, C.redup);
    f(16, 400); tulis('— MA50   ┄ masuk   ┄ stop   ┄ target', xL + wL - 24, gy + 38, C.samar, 'right');
    const hs = x.harga;
    if (hs.length > 10) {
        const px = xL + 72, pw = wL - 72 - 110, py = gy + 62, ph = gh - 62 - 44;
        const nilai = hs.map((h) => h.c).concat(pr ? [pr.stop.harga, ...pr.target.map((t) => t.harga)] : []);
        let lo = Math.min(...nilai), hi = Math.max(...nilai); const pad = (hi - lo) * 0.06; lo -= pad; hi += pad;
        const X = (i: number) => px + (i / (hs.length - 1)) * pw, Y = (v: number) => py + ((hi - v) / (hi - lo)) * ph;
        f(15, 400, true);
        for (let i = 0; i <= 4; i++) { const v = lo + ((hi - lo) * i) / 4, yy = Y(v); g.fillStyle = 'rgba(255,255,255,0.05)'; g.fillRect(px, yy, pw, 1); tulis(usd(v, v >= 100 ? 0 : 2), px - 10, yy + 5, C.samar, 'right'); }
        let blnLalu = -1;
        hs.forEach((h, i) => { const d = new Date(h.t); const bl = d.getUTCMonth(); if (bl !== blnLalu && i > 3 && i < hs.length - 4) { if (bl % 2 === 0) tulis(BLN3[bl], X(i), py + ph + 28, C.samar, 'center'); } blnLalu = bl; });
        // area + garis
        const isi = g.createLinearGradient(0, py, 0, py + ph); isi.addColorStop(0, 'rgba(77,141,255,0.22)'); isi.addColorStop(1, 'rgba(77,141,255,0)');
        g.beginPath(); hs.forEach((h, i) => (i ? g.lineTo(X(i), Y(h.c)) : g.moveTo(X(i), Y(h.c)))); g.lineTo(X(hs.length - 1), py + ph); g.lineTo(X(0), py + ph); g.closePath(); g.fillStyle = isi; g.fill();
        g.beginPath(); hs.forEach((h, i) => (i ? g.lineTo(X(i), Y(h.c)) : g.moveTo(X(i), Y(h.c)))); g.strokeStyle = C.aksen; g.lineWidth = 3; g.lineJoin = 'round'; g.stroke();
        // MA50
        g.beginPath(); let mulai = false;
        for (let i = 49; i < hs.length; i++) { let s = 0; for (let j = i - 49; j <= i; j++) s += hs[j].c; const v = s / 50; if (!mulai) { g.moveTo(X(i), Y(v)); mulai = true; } else g.lineTo(X(i), Y(v)); }
        g.strokeStyle = 'rgba(231,169,59,0.85)'; g.lineWidth = 2; g.stroke();
        // garis rencana
        const garisH = (v: number, warna: string, label: string) => { const yy = Y(v); g.setLineDash([7, 7]); g.beginPath(); g.moveTo(px, yy); g.lineTo(px + pw, yy); g.strokeStyle = warna; g.lineWidth = 1.6; g.stroke(); g.setLineDash([]); f(15, 600, true); tulis(label, px + pw + 10, yy + 5, warna); };
        if (pr) {
            pr.target.forEach((t) => garisH(t.harga, 'rgba(47,207,115,0.75)', `${t.nama[0]} ${usd(t.harga, t.harga >= 100 ? 0 : 2)}`));
            garisH(pr.stop.harga, 'rgba(240,82,82,0.85)', `Stop ${usd(pr.stop.harga, pr.stop.harga >= 100 ? 0 : 2)}`);
        }
        garisH(b.harga, 'rgba(233,237,244,0.7)', `Kini ${usd(b.harga, b.harga >= 100 ? 0 : 2)}`);
        g.beginPath(); g.arc(X(hs.length - 1), Y(hs[hs.length - 1].c), 6, 0, Math.PI * 2); g.fillStyle = C.aksen; g.fill();
    } else { f(20); tulis('Grafik harga belum termuat.', xL + 24, gy + 120, C.samar); }

    // ── Rencana posisi ──
    const ry = gy + gh + 16, rh = 226;
    kotak(xL, ry, wL, rh);
    f(20, 600); tulis(`Rencana · ${pr ? `${pr.horizon} hari bursa` : '–'}`, xL + 24, ry + 38, C.redup);
    if (pr) {
        f(17, 400); tulis(`Masuk ±${usd(b.harga)} · Stop ${usd(pr.stop.harga)} (${pct(pr.stop.pct)}) · Naik ${pr.peluangNaik}%`, xL + wL - 24, ry + 38, C.redup, 'right');
        const kol = ['', 'Konservatif', 'Moderat', 'Agresif'], kx = [xL + 24, xL + 250, xL + 440, xL + 630];
        const tg = (n: string) => pr.target.find((t) => t.nama === n);
        const real = p?.tgt?.nama;
        kol.forEach((k, i) => { if (!i) return; if (k === real) { g.beginPath(); g.roundRect(kx[i] - 14, ry + 54, 176, rh - 64, 12); g.fillStyle = 'rgba(77,141,255,0.10)'; g.fill(); } f(18, 600); tulis(k === real ? `${k} ★` : k, kx[i], ry + 80, k === real ? C.aksen : C.teks); });
        const baris: Array<[string, (n: string) => { v: string; w?: string }]> = [
            ['Target', (n) => ({ v: usd(tg(n)?.harga) })],
            ['Kenaikan', (n) => ({ v: pct(tg(n)?.pct), w: C.naik })],
            ['Peluang', (n) => ({ v: tg(n) ? `${tg(n)!.peluang}%` : '–' })],
            ['R:R · harapan', (n) => { const t = tg(n); return { v: t ? `1:${t.rr != null ? id(t.rr, 1) : '–'} · ${t.harapan != null ? pct(t.harapan) : '–'}` : '–', w: t?.harapan != null ? (t.harapan >= 0 ? C.naik : C.turun) : undefined }; }],
        ];
        baris.forEach(([lab, fn], r) => {
            const yy = ry + 114 + r * 32;
            f(18, 400); tulis(lab, kx[0], yy, C.redup);
            for (let i = 1; i < 4; i++) { const c = fn(kol[i]); f(20, 500, true); tulis(potong(c.v, 176), kx[i], yy, c.w || C.teks); }
        });
    } else { f(20); tulis('Proyeksi target belum tersedia untuk saham ini.', xL + 24, ry + 90, C.samar); }

    // ── Putusan ──
    const py2 = ry + rh + 16, ph2 = bawah - py2;
    kotak(xL, py2, wL, ph2);
    if (p) {
        f(20, 600); tulis('Putusan sistem', xL + 24, py2 + 38, C.redup);
        // Kalimat "kapan masuk" dibungkus maks 2 baris.
        f(20, 500); const kata = p.kapan.split(' '); const brs: string[] = []; let cur = '';
        for (const k of kata) { const c2 = cur ? `${cur} ${k}` : k; if (g.measureText(c2).width > wL - 48 && cur) { brs.push(cur); cur = k; } else cur = c2; } brs.push(cur);
        brs.slice(0, 2).forEach((t, i) => tulis(i === 1 && brs.length > 2 ? potong(`${t} ${brs.slice(2).join(' ')}`, wL - 48) : t, xL + 24, py2 + 70 + i * 27, C.teks));
        const geser = Math.min(brs.length, 2) > 1 ? 27 : 0;
        const daftar = (judul: string, xs: string[], xx: number, w: number, warna: string) => {
            f(17, 600); tulis(judul, xx, py2 + 106 + geser, C.redup);
            xs.slice(0, 3).forEach((t, i) => { const yy = py2 + 136 + geser + i * 28; g.beginPath(); g.arc(xx + 5, yy - 6, 4.5, 0, Math.PI * 2); g.fillStyle = warna; g.fill(); f(17, 400); tulis(potong(t, w - 24), xx + 20, yy, C.teks); });
            if (!xs.length) { f(17); tulis('–', xx, py2 + 136 + geser, C.samar); }
        };
        if (p.catatan.length && Math.max(p.alasan.length, p.menahan.length) <= 2) { f(16, 400); tulis(potong(`⚠ ${p.catatan.join(' ')}`, wL - 48), xL + 24, bawah - 14, C.kuning); }
        daftar('Alasan', p.alasan, xL + 24, (wL - 72) / 2, C.naik);
        daftar('Yang menahan', p.menahan, xL + 48 + (wL - 72) / 2, (wL - 72) / 2, C.kuning);
    }

    // ── Fundamental (tengah) ──
    const fy = top, fh = 598;
    kotak(xM, fy, wM, fh);
    judulPanel('Fundamental', xM + 24, fy + 40, wM - 48, skor.fundamental?.label, skor100(skor.fundamental?.skor));
    kvGrid(a.fund, xM + 24, fy + 84, wM - 32, 3, 66);
    let yy = fy + 84 + 4 * 66 + 6;
    g.fillStyle = C.garis; g.fillRect(xM + 24, yy - 22, wM - 48, 1.5);
    f(18, 600); tulis('Tren 5 tahun', xM + 24, yy + 6, C.redup);
    if (x.tren) {
        const st = { kuat: ['Konsisten', C.naik], campur: ['Campuran', C.kuning], lemah: ['Kurang konsisten', C.turun] }[x.tren.status] as [string, string];
        f(18, 600); tulis(st[0], xM + wM - 24, yy + 6, st[1], 'right');
        const tr: KV[] = [{ k: 'CAGR omzet', v: pct(x.tren.cagrRev), n: x.tren.cagrRev == null ? undefined : x.tren.cagrRev > 0 ? 'naik' : 'turun' }, { k: 'CAGR laba', v: pct(x.tren.cagrNi), n: x.tren.cagrNi == null ? undefined : x.tren.cagrNi > 0 ? 'naik' : 'turun' }, { k: 'ROE rata-rata', v: pct(x.tren.roeRata, 1, false) }];
        kvGrid(tr, xM + 24, yy + 40, wM - 32, 3, 66);
        f(16, 400); tulis(`Pendapatan naik ${x.tren.revNaik[0]}/${x.tren.revNaik[1]} th · laba ${x.tren.niNaik[0]}/${x.tren.niNaik[1]} th · ROE ≥15% ${x.tren.roeBagus[0]}/${x.tren.roeBagus[1]} th`, xM + 24, yy + 108, C.redup);
    } else { f(18); tulis('belum termuat', xM + wM - 24, yy + 6, C.samar, 'right'); }
    yy += 134;
    g.fillStyle = C.garis; g.fillRect(xM + 24, yy, wM - 48, 1.5);
    f(18, 600); tulis('Analis Wall Street', xM + 24, yy + 32, C.redup);
    if (a.an) {
        const w = a.an.konsensus === 'BUY' ? C.naik : a.an.konsensus === 'SELL' ? C.turun : C.kuning;
        f(18, 700); tulis(a.an.konsensus, xM + wM - 24, yy + 32, w, 'right');
        f(22, 500, true); tulis(`Target ${usd(a.an.target)}${a.upside != null ? ` (${pct(a.upside)})` : ''}`, xM + 24, yy + 68, a.upside != null && a.upside >= 0 ? C.naik : C.teks);
        f(16, 400); tulis(`${a.an.buy} buy · ${a.an.hold} hold · ${a.an.sell} sell · rentang ${usd(a.an.rendah, 0)}–${usd(a.an.tinggi, 0)}`, xM + 24, yy + 96, C.redup);
    } else { f(18); tulis('tidak tersedia', xM + wM - 24, yy + 32, C.samar, 'right'); }

    // ── Musiman & agenda (tengah bawah) ──
    const my = fy + fh + 16, mh = bawah - my;
    kotak(xM, my, wM, mh);
    f(20, 600); tulis('Musiman & agenda', xM + 24, my + 40, C.redup);
    if (a.musim) {
        const mk: KV[] = [
            { k: `Rata-rata ${BLN3[a.musim.bulanDepan]}`, v: pct(a.musim.rataDepan, 2), n: a.musim.rataDepan == null ? undefined : a.musim.rataDepan >= 0 ? 'naik' : 'turun' },
            { k: `Naik di ${BLN3[a.musim.bulanDepan]}`, v: a.musim.naikDepan == null ? '–' : `${a.musim.naikDepan}% thn` },
            { k: `Rata-rata ${BLN3[a.musim.bulanIni]}`, v: pct(a.musim.rataIni, 2), n: a.musim.rataIni == null ? undefined : a.musim.rataIni >= 0 ? 'naik' : 'turun' },
        ];
        kvGrid(mk, xM + 24, my + 82, wM - 32, 3, 66);
        f(15, 400); tulis(`Dari ${a.musim.nTahun} tahun terakhir`, xM + wM - 24, my + 40, C.samar, 'right');
    } else { f(18); tulis('belum termuat', xM + wM - 24, my + 40, C.samar, 'right'); }
    f(17, 400); tulis('Laporan laba berikutnya', xM + 24, my + 170, C.redup);
    f(23, 500, true); tulis(x.laba ? `${new Date(`${x.laba.tgl}T12:00:00Z`).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })}${a.nLaba != null && a.nLaba >= 0 ? ` · ${a.nLaba} hari lagi` : ''}` : 'Belum diketahui', xM + 24, my + 202, a.nLaba != null && a.nLaba >= 0 && a.nLaba <= 7 ? C.kuning : C.teks);

    // ── Teknikal (kanan) ──
    const ty = top, th = 360;
    kotak(xR, ty, wR, th);
    judulPanel('Teknikal', xR + 24, ty + 40, wR - 48, skor.teknikal?.label, skor100(skor.teknikal?.skor));
    kvGrid(a.tek, xR + 24, ty + 84, wR - 32, 3, 66);
    f(16, 400); tulis(`Rentang 52 minggu ${usd(a.lo)} – ${usd(a.hi)}`, xR + 24, ty + th - 48, C.redup);
    tulis(potong(a.sinyalTek.length ? `Sinyal: ${a.sinyalTek.join(' · ')}` : 'Sinyal pola: tidak ada yang aktif', wR - 48), xR + 24, ty + th - 22, C.redup);

    // ── Whales ──
    const wy = ty + th + 16, wh2 = 222;
    kotak(xR, wy, wR, wh2);
    judulPanel('Whales & short', xR + 24, wy + 40, wR - 48, skor.whales?.label, skor100(skor.whales?.skor));
    kvGrid(a.wh, xR + 24, wy + 84, wR - 32, 3, 66);

    // ── Berita ──
    const by = wy + wh2 + 16, bh = bawah - by;
    kotak(xR, by, wR, bh);
    judulPanel(`Berita 7 hari${berita ? ` · ${berita.n}` : ''}`, xR + 24, by + 40, wR - 48, skor.berita?.label, skor100(skor.berita?.skor));
    (berita?.judul || []).slice(0, 4).forEach((j, i) => {
        const yy2 = by + 82 + i * 40; g.beginPath(); g.arc(xR + 30, yy2 - 6, 5, 0, Math.PI * 2); g.fillStyle = j.s > 0.05 ? C.naik : j.s < -0.05 ? C.turun : C.samar; g.fill();
        f(17, 400); tulis(potong(j.t, wR - 72), xR + 46, yy2, C.teks);
    });
    if (!berita?.judul?.length) { f(18); tulis('Tidak ada berita 7 hari terakhir.', xR + 24, by + 82, C.samar); }

    // ── Kaki ──
    f(16, 400); tulis('Prediksi statistik dari data historis, bukan saran beli/jual. Sumber: SEC, Nasdaq, berita publik · Kantor Virtual', M, 1052, C.samar);
    f(16, 600); tulis(`${b.s} · ${tglT} WIB`, W - M, 1052, C.samar, 'right');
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
    const [buka, setBuka] = useState(false);
    return (
        <>
            <button className="al-tombol" onClick={() => setBuka(true)} title="Gambar ringkasan untuk second opinion"><Ikon n="image" /> <span>Kartu sinyal</span></button>
            {buka && <LembarKartu onTutup={() => setBuka(false)} data={{ isi, musim, tren, short, candle, laba: acara?.laba?.[s] || null, makro: acara?.makro || null }} />}
        </>
    );
}

function LembarKartu({ onTutup, data }: { onTutup: () => void; data: { isi: IsiKartu; musim: Musim | null; tren: TrenFund | null; short: Short | null; candle: DataCandle | null; laba: { tgl: string; waktu?: string } | null; makro: Array<{ jenis: string; tgl: string; judul: string }> | null } }) {
    const { isi } = data;
    const lengkap: Lengkap = useMemo(() => {
        const harga = (data.candle?.candles || []).filter((c) => (c.sesi || 'reg') === 'reg').map((c) => ({ t: typeof c.t === 'number' ? (c.t < 1e12 ? c.t * 1000 : c.t) : Date.parse(String(c.t)), c: c.c })).filter((c) => Number.isFinite(c.t) && Number.isFinite(c.c));
        const put = susunPutusan({ horizon: isi.horizon, skor: isi.skor as any, rsi: isi.b.rsi, proyeksi: (isi.b.x?.proyeksi || null) as Proyeksi | null, pantul: isi.pantul, laba: data.laba, tren: data.tren, vix: vixKini(), makro: data.makro, volX: isi.b.volX, breakout: !!isi.b.sinyal?.breakout52, cmf: isi.b.x?.cmf ?? null, obv: isi.b.x?.obv ?? null, short: data.short });
        return { isi, put, musim: data.musim, tren: data.tren, short: data.short, harga, laba: data.laba, waktu: new Date() };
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
