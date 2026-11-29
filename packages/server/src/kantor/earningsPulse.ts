import fs from 'fs';
import path from 'path';
import { secJson } from './screener';
import { cikDari, labaUntuk } from './sahamEkstra';
import { j as nasdaq, sym } from './nasdaq';
import { hargaPanjang } from './harga';

/** Earnings Pulse: bagaimana harga bereaksi di sekitar laporan laba (8 kuartal terakhir) + seberapa sering laba melebihi perkiraan. */
export interface Kuartal { tgl: string; reaksi: number | null; lanjut5: number | null; eps: number | null; perkiraan: number | null; kejutan: number | null }
export interface EarningsPulse {
    s: string; at: number; berikut: { tgl: string; waktu: string; hari: number } | null;
    kuartal: Kuartal[];
    ringkas: { n: number; rataGerak: number | null; rataArah: number | null; naik: number; terbesar: number | null; beat: number; nBeat: number; rataLanjut: number | null };
    sumber: string[]; catatan?: string;
}

const r2 = (x: number) => Math.round(x * 100) / 100;
const iso = (t: string) => { const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(t.trim()); return m ? `${m[3]}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}` : /^\d{4}-\d{2}-\d{2}/.test(t) ? t.slice(0, 10) : ''; };
const angka = (v: any) => { const n = Number(String(v ?? '').replace(/[$,%\s]/g, '')); return Number.isFinite(n) && String(v ?? '').trim() !== '' && v !== 'N/A' ? n : null; };
const hariKe = (t: string) => Math.round((Date.parse(`${t}T00:00:00Z`) - Date.parse(`${new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10)}T00:00:00Z`)) / 86400_000);

/** Tanggal rilis laba dari laporan 8-K item 2.02 ("Results of Operations") di SEC — resmi & gratis. */
async function tanggalSec(s: string): Promise<string[]> {
    const cik = await cikDari(s); if (!cik) return [];
    const f: any = (await secJson(`https://data.sec.gov/submissions/CIK${String(cik).padStart(10, '0')}.json`))?.filings?.recent;
    if (!f) return [];
    const out = new Set<string>();
    for (let i = 0; i < (f.form || []).length; i++) {
        if (f.form[i] !== '8-K') continue;
        if (!String(f.items?.[i] || '').split(',').map((x: string) => x.trim()).includes('2.02')) continue;
        out.add(f.filingDate[i]);
    }
    // Rilis kuartalan berjarak ±3 bulan; buang duplikat yang terlalu dekat (koreksi/rilis ulang).
    const urut = [...out].sort().reverse(), hasil: string[] = [];
    for (const t of urut) if (!hasil.length || Date.parse(hasil[hasil.length - 1]) - Date.parse(t) > 40 * 86400_000) hasil.push(t);
    return hasil.slice(0, 12);
}

async function kejutanNasdaq(s: string): Promise<Array<{ tgl: string; eps: number | null; perkiraan: number | null; kejutan: number | null }>> {
    try {
        const d = await nasdaq(`https://api.nasdaq.com/api/company/${sym(s)}/earnings-surprise`);
        const rows: any[] = (d?.earningsSurpriseTable ?? d?.data?.earningsSurpriseTable)?.rows || [];
        return rows.map((r) => ({ tgl: iso(String(r.dateReported || '')), eps: angka(r.eps), perkiraan: angka(r.consensusForecast), kejutan: angka(r.percentageSurprise) })).filter((r) => r.tgl);
    } catch { return []; }
}

export async function ambilEarningsPulse(dataDir: string, s: string): Promise<EarningsPulse> {
    const dir = path.join(dataDir, 'earnings-pulse'); const file = path.join(dir, `${s.replace(/[^A-Z0-9.\-]/gi, '')}.json`);
    try { const c = JSON.parse(fs.readFileSync(file, 'utf8')) as EarningsPulse; if (Date.now() - c.at < 12 * 3600_000) return { ...c, berikut: c.berikut ? { ...c.berikut, hari: hariKe(c.berikut.tgl) } : null }; } catch { /* hitung baru */ }
    const sumber: string[] = [];
    const [tglSec, kej, bars, berikut] = await Promise.all([
        tanggalSec(s).catch(() => [] as string[]), kejutanNasdaq(s), hargaPanjang(s, 3).catch(() => []), labaUntuk(s).catch(() => null),
    ]);
    if (tglSec.length) sumber.push('SEC 8-K'); if (kej.length) sumber.push('Nasdaq'); if (bars.length) sumber.push('harga harian');
    const hasil = susunPulse(s, tglSec, kej, bars, berikut, sumber);
    try { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(file, JSON.stringify(hasil)); } catch { /* */ }
    return hasil;
}

/** Bagian hitung (tanpa jaringan) — dipisah supaya bisa diuji. */
export function susunPulse(s: string, tglSec: string[], kej: Array<{ tgl: string; eps: number | null; perkiraan: number | null; kejutan: number | null }>, bars: Array<{ t: string; c: number }>, berikut: { tgl: string; waktu: string } | null, sumber: string[]): EarningsPulse {
    // Tanggal: SEC; kalau kosong (mis. ADR), pakai tanggal dari Nasdaq.
    const tanggal = tglSec.length ? tglSec : kej.map((k) => k.tgl);
    const hari = bars.map((b) => String(b.t).slice(0, 10));
    const idxPada = (t: string) => { let lo = 0, hi = hari.length - 1, a = -1; while (lo <= hi) { const m = (lo + hi) >> 1; if (hari[m] <= t) { a = m; lo = m + 1; } else hi = m - 1; } return a; };
    const kuartal: Kuartal[] = [];
    for (const t of tanggal) {
        const i = idxPada(t); // hari rilis (atau hari bursa terakhir sebelum)
        // Rilis bisa sebelum buka atau sesudah tutup: reaksi = tutup H+1 vs tutup H-1 (dua hari, menangkap keduanya).
        const sebelum = hari[i] === t ? i - 1 : i, sesudah = i + 1;
        const reaksi = sebelum >= 0 && sesudah < bars.length ? r2((bars[sesudah].c / bars[sebelum].c - 1) * 100) : null;
        const lanjut5 = sesudah < bars.length && sesudah + 5 < bars.length ? r2((bars[sesudah + 5].c / bars[sesudah].c - 1) * 100) : null;
        const k = kej.find((x) => Math.abs(Date.parse(x.tgl) - Date.parse(t)) <= 5 * 86400_000);
        if (reaksi == null && !k) continue;
        kuartal.push({ tgl: t, reaksi, lanjut5, eps: k?.eps ?? null, perkiraan: k?.perkiraan ?? null, kejutan: k?.kejutan ?? null });
        if (kuartal.length >= 8) break;
    }
    const rx = kuartal.map((k) => k.reaksi).filter((x): x is number => x != null);
    const lx = kuartal.map((k) => k.lanjut5).filter((x): x is number => x != null);
    const kb = kuartal.filter((k) => k.kejutan != null);
    const rata = (a: number[]) => (a.length ? r2(a.reduce((p, x) => p + x, 0) / a.length) : null);
    return {
        s, at: Date.now(), berikut: berikut ? { tgl: berikut.tgl, waktu: berikut.waktu, hari: hariKe(berikut.tgl) } : null, kuartal,
        ringkas: { n: rx.length, rataGerak: rata(rx.map(Math.abs)), rataArah: rata(rx), naik: rx.filter((x) => x > 0).length, terbesar: rx.length ? rx.reduce((a, x) => (Math.abs(x) > Math.abs(a) ? x : a), 0) : null, beat: kb.filter((k) => k.kejutan! > 0).length, nBeat: kb.length, rataLanjut: rata(lx) },
        sumber, catatan: !kuartal.length ? 'Riwayat laporan laba belum ditemukan untuk saham ini.' : undefined,
    };
}
