import fs from 'fs';
import path from 'path';
import { j as nasdaq, sym, nilai } from './nasdaq';

/**
 * Short Pressure: berapa banyak saham yang sedang "dipertaruhkan turun" (short interest), dari laporan FINRA via Nasdaq (±2× sebulan).
 * Persentase dihitung terhadap total saham beredar (perkiraan: kapitalisasi ÷ harga), bukan float.
 */
export interface TitikShort { tgl: string; short: number; hariTutup: number | null }
export interface ShortPressure {
    s: string; at: number; tgl: string | null; short: number | null; persen: number | null; hariTutup: number | null; ubah: number | null;
    tingkat: 'rendah' | 'sedang' | 'tinggi' | 'sangat tinggi' | null; squeeze: boolean; alasanSqueeze: string[]; riwayat: TitikShort[]; catatan?: string;
}

const iso = (t: string) => { const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(String(t).trim()); return m ? `${m[3]}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}` : ''; };
const r2 = (x: number) => Math.round(x * 100) / 100;

export function tingkatShort(p: number | null): ShortPressure['tingkat'] { return p == null ? null : p >= 20 ? 'sangat tinggi' : p >= 10 ? 'tinggi' : p >= 5 ? 'sedang' : 'rendah'; }

/** Hitung (tanpa jaringan): persen, tren, dan tanda potensi short squeeze. */
export function susunShort(s: string, riwayat: TitikShort[], sahamBeredar: number | null, konteks: { skorBerita?: number | null; chg1m?: number | null }): ShortPressure {
    const r = [...riwayat].sort((a, b) => b.tgl.localeCompare(a.tgl));
    const kini = r[0], lalu = r[1];
    const persen = kini && sahamBeredar && sahamBeredar > 0 ? r2((kini.short / sahamBeredar) * 100) : null;
    const ubah = kini && lalu && lalu.short > 0 ? r2((kini.short / lalu.short - 1) * 100) : null;
    const alasan: string[] = [];
    if (persen != null && persen >= 10) alasan.push(`${persen.toLocaleString('id-ID', { maximumFractionDigits: 1 })}% saham sedang di-short`);
    if (kini?.hariTutup != null && kini.hariTutup >= 5) alasan.push(`butuh ±${Math.round(kini.hariTutup)} hari perdagangan untuk menutup semua short`);
    const pemicu: string[] = [];
    if ((konteks.skorBerita ?? 0) >= 0.3) pemicu.push('berita sedang positif');
    if ((konteks.chg1m ?? 0) >= 8) pemicu.push(`harga sudah naik ${Math.round(konteks.chg1m!)}% sebulan`);
    const squeeze = alasan.length === 2 && pemicu.length > 0;
    return {
        s, at: Date.now(), tgl: kini?.tgl ?? null, short: kini?.short ?? null, persen, hariTutup: kini?.hariTutup ?? null, ubah, tingkat: tingkatShort(persen),
        squeeze, alasanSqueeze: squeeze ? [...alasan, ...pemicu] : [], riwayat: r.slice(0, 12).reverse(),
        catatan: !kini ? 'Data short interest belum tersedia untuk saham ini.' : persen == null ? 'Jumlah saham beredar belum diketahui, jadi persentase belum bisa dihitung.' : undefined,
    };
}

export async function ambilShort(dataDir: string, s: string, sahamBeredar: number | null, konteks: { skorBerita?: number | null; chg1m?: number | null }, paksa = false): Promise<ShortPressure> {
    const dir = path.join(dataDir, 'short-interest'); const file = path.join(dir, `${s.replace(/[^A-Z0-9.\-]/gi, '')}.json`);
    let riwayat: TitikShort[] | null = null;
    try { const c = JSON.parse(fs.readFileSync(file, 'utf8')); if (!paksa && Date.now() - c.at < 12 * 3600_000) riwayat = c.riwayat; } catch { /* ambil baru */ }
    if (!riwayat) {
        try {
            const d = await nasdaq(`https://api.nasdaq.com/api/quote/${sym(s)}/short-interest?assetClass=stocks`);
            const rows: any[] = (d?.shortInterestTable ?? d?.data?.shortInterestTable)?.rows || [];
            riwayat = rows.map((x) => ({ tgl: iso(x.settlementDate), short: nilai(x.interest) ?? 0, hariTutup: nilai(x.daysToCover) })).filter((x) => x.tgl && x.short > 0);
            fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(file, JSON.stringify({ at: Date.now(), riwayat }));
        } catch (e) {
            try { riwayat = JSON.parse(fs.readFileSync(file, 'utf8')).riwayat; } catch { riwayat = []; }
            if (!riwayat?.length) { const h = susunShort(s, [], sahamBeredar, konteks); h.catatan = `Data short interest belum bisa diambil (${(e as Error)?.message || e}).`; return h; }
        }
    }
    return susunShort(s, riwayat || [], sahamBeredar, konteks);
}

/** Cache ringan untuk tanda "potensi short squeeze" di kartu sinyal. */
export function bacaSqueeze(dataDir: string): Record<string, string[]> {
    try { return JSON.parse(fs.readFileSync(path.join(dataDir, 'short-squeeze.json'), 'utf8')).saham || {}; } catch { return {}; }
}
export function simpanSqueeze(dataDir: string, saham: Record<string, string[]>) {
    try { fs.writeFileSync(path.join(dataDir, 'short-squeeze.json'), JSON.stringify({ at: Date.now(), saham })); } catch { /* */ }
}
