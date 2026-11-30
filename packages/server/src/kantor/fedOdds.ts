import fs from 'fs';
import { sumberOk, sumberGagal } from './statusSumber';
import path from 'path';
import { yahooChart } from './harga';
import { semuaMakro } from './acara';

/**
 * Fed Odds: peluang The Fed menurunkan / menahan / menaikkan suku bunga di rapat berikutnya,
 * dihitung dari harga kontrak berjangka fed funds 30 hari (CBOT ZQ) — metode yang sama dengan kalkulator pasar pada umumnya.
 * Suku bunga efektif (EFFR) & kisaran target dari New York Fed.
 */
export interface Peluang { langkah: number; label: string; p: number }
export interface RapatOdds { tgl: string; tersirat: number; ubahBp: number; peluang: Peluang[] }
export interface FedOdds { at: number; sekarang: { efektif: number; dari: number | null; ke: number | null; tgl: string }; rapat: RapatOdds[]; sumber: string[]; galat?: string }

const KODE_BULAN = 'FGHJKMNQUVXZ';
export const kontrakZQ = (y: number, m: number) => `ZQ${KODE_BULAN[m - 1]}${String(y % 100).padStart(2, '0')}.CBT`;
const hariDalamBulan = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();
const r3 = (x: number) => Math.round(x * 1000) / 1000;
const pctId = (x: number) => x.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function labelLangkah(n: number) { return n === 0 ? 'Tahan' : `${n < 0 ? 'Turun' : 'Naik'} ${pctId(Math.abs(n) * 0.25)}%`; }

/** Sebaran peluang dari perubahan tersirat (persen poin) dalam langkah 0,25%. */
export function sebaran(ubah: number): Peluang[] {
    const langkah = ubah / 0.25, lo = Math.floor(langkah + 1e-9), frac = langkah - lo;
    const out: Peluang[] = [{ langkah: lo, label: labelLangkah(lo), p: Math.round((1 - frac) * 1000) / 10 }];
    if (frac > 0.005) out.push({ langkah: lo + 1, label: labelLangkah(lo + 1), p: Math.round(frac * 1000) / 10 });
    // Selalu tampilkan "Tahan" sebagai pembanding bila tidak ada di sebaran.
    if (!out.some((x) => x.langkah === 0)) out.push({ langkah: 0, label: 'Tahan', p: 0 });
    return out.sort((a, b) => a.langkah - b.langkah);
}

/** Hitung (tanpa jaringan). hargaZQ(y, m) → harga kontrak bulan itu (100 − rata-rata suku bunga bulan itu). */
export function hitungOdds(rapat: string[], efektif: number, hargaZQ: (y: number, m: number) => number | null, maks = 3): RapatOdds[] {
    const out: RapatOdds[] = [];
    let pra = efektif;
    const bulanRapat = new Set(rapat.map((t) => t.slice(0, 7)));
    for (const tgl of rapat.slice(0, maks)) {
        const y = +tgl.slice(0, 4), m = +tgl.slice(5, 7), d = +tgl.slice(8, 10), N = hariDalamBulan(y, m);
        const ny = m === 12 ? y + 1 : y, nm = m === 12 ? 1 : m + 1;
        let pasca: number | null = null;
        const bulanDepanAdaRapat = bulanRapat.has(`${ny}-${String(nm).padStart(2, '0')}`);
        const pDepan = hargaZQ(ny, nm), pIni = hargaZQ(y, m);
        if (!bulanDepanAdaRapat && pDepan != null) pasca = 100 - pDepan;
        else if (pIni != null && N - d > 0) { const rata = 100 - pIni; pasca = (rata * N - pra * d) / (N - d); }
        if (pasca == null || !Number.isFinite(pasca)) break;
        const ubahDariSekarang = pasca - efektif;
        out.push({ tgl, tersirat: r3(pasca), ubahBp: Math.round((pasca - pra) * 100), peluang: sebaran(ubahDariSekarang) });
        pra = pasca;
    }
    return out;
}

async function effr(): Promise<{ efektif: number; dari: number | null; ke: number | null; tgl: string }> {
    let res: Response;
    try { res = await fetch('https://markets.newyorkfed.org/api/rates/unsecured/effr/last/1.json', { signal: AbortSignal.timeout(15_000) }); } catch (e: any) { sumberGagal('NY Fed', `tidak bisa dihubungi (${e?.cause?.code || e?.name || e?.message || e})`); throw e; }
    if (!res.ok) { sumberGagal('NY Fed', `HTTP ${res.status}`); throw new Error(`NY Fed HTTP ${res.status}`); }
    sumberOk('NY Fed');
    const r = (await res.json())?.refRates?.[0];
    if (!r || !(r.percentRate > 0)) throw new Error('EFFR kosong');
    return { efektif: +r.percentRate, dari: r.targetRateFrom != null ? +r.targetRateFrom : null, ke: r.targetRateTo != null ? +r.targetRateTo : null, tgl: String(r.effectiveDate || '') };
}

let cache: FedOdds | null = null;
export async function ambilFedOdds(dataDir: string, paksa = false): Promise<FedOdds> {
    const file = path.join(dataDir, 'fed-odds.json');
    if (!cache) { try { cache = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { /* */ } }
    if (!paksa && cache && Date.now() - cache.at < 2 * 3600_000) return cache;
    const kini = new Date(Date.now() - 5 * 3600_000).toISOString().slice(0, 10); // ±tanggal ET
    const rapat = semuaMakro().filter((a) => a.jenis === 'fomc' && !a.catatan && a.tgl >= kini).map((a) => a.tgl);
    try {
        const sk = await effr();
        // Harga kontrak untuk bulan-bulan yang dibutuhkan (bulan rapat & bulan sesudahnya).
        const butuh = new Set<string>();
        for (const t of rapat.slice(0, 3)) { const y = +t.slice(0, 4), m = +t.slice(5, 7); butuh.add(`${y}-${m}`); butuh.add(m === 12 ? `${y + 1}-1` : `${y}-${m + 1}`); }
        const harga = new Map<string, number>();
        await Promise.all([...butuh].map(async (k) => {
            const [y, m] = k.split('-').map(Number);
            try { const r = await yahooChart(kontrakZQ(y, m), '5d', '1d'); const p = Number(r?.meta?.regularMarketPrice); if (p > 90 && p < 100) harga.set(k, p); } catch { /* kontrak tidak tersedia */ }
        }));
        const hasil: FedOdds = { at: Date.now(), sekarang: sk, rapat: hitungOdds(rapat, sk.efektif, (y, m) => harga.get(`${y}-${m}`) ?? null), sumber: ['NY Fed (EFFR)', 'CBOT fed funds futures via Yahoo'] };
        if (!hasil.rapat.length) hasil.galat = 'Harga kontrak berjangka belum bisa diambil.';
        cache = hasil; try { fs.writeFileSync(file, JSON.stringify(hasil)); } catch { /* */ }
        return hasil;
    } catch (e: any) {
        if (cache) return { ...cache, galat: `Data terbaru gagal diambil (${e?.message || e}); menampilkan data terakhir.` };
        return { at: Date.now(), sekarang: { efektif: 0, dari: null, ke: null, tgl: '' }, rapat: [], sumber: [], galat: String(e?.message || e) };
    }
}

/** Ringkasan satu kalimat untuk Daily Recap / edisi Kilat. */
export function kalimatFed(f: FedOdds): string {
    const r = f.rapat[0]; if (!r) return '';
    const top = [...r.peluang].sort((a, b) => b.p - a.p)[0];
    return `Rapat The Fed ${r.tgl}: pasar berjangka memperkirakan ${r.peluang.filter((p) => p.p > 0).map((p) => `${p.label.toLowerCase()} ${p.p.toLocaleString('id-ID')}%`).join(', ')} (paling mungkin: ${top.label.toLowerCase()}). Suku bunga efektif sekarang ${f.sekarang.efektif.toLocaleString('id-ID')}%.`;
}
