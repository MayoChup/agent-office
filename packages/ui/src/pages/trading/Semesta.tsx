import React, { useEffect, useState } from 'react';
import type { ScreenerData, Baris, Pasar } from './types';
import { Info } from './InfoI';

/**
 * Semesta saham yang ditampilkan: "S&P 500" (S&P 500 + daftar pilihan + watchlist, seperti dulu) atau
 * "Semua AS" (ditambah semua saham AS kapitalisasi ≥ $2 miliar yang cukup ramai). Pilihan diingat per perangkat
 * dan berlaku sama di Trend Signal, Reversal, Pasar, Peta panas, dan Penyaring.
 */
export type Semesta = 'semua' | 'sp';
const KUNCI = 'kantor:semesta';
const baca = (): Semesta => { try { return localStorage.getItem(KUNCI) === 'sp' ? 'sp' : 'semua'; } catch { return 'semua'; } };

export function useSemesta(): [Semesta, (x: Semesta) => void] {
    const [v, setV] = useState<Semesta>(baca);
    useEffect(() => { const f = () => setV(baca()); window.addEventListener('kantor:semesta', f); return () => window.removeEventListener('kantor:semesta', f); }, []);
    const set = (x: Semesta) => { try { localStorage.setItem(KUNCI, x); } catch { /* */ } setV(x); window.dispatchEvent(new Event('kantor:semesta')); };
    return [v, set];
}

const luas = (b: Baris) => (b as any).luar === 'luas';

/** Ringkasan pasar dihitung ulang dari baris yang tampil (sama rumusnya dengan server: sektor tertimbang kapitalisasi). */
function pasarDari(baris: Baris[], asal: Pasar): Pasar {
    const naik = baris.filter((b) => b.chg1d > 0.05).length, turun = baris.filter((b) => b.chg1d < -0.05).length;
    const sek = new Map<string, { w: number; s: number; n: number }>();
    let mcap = 0;
    for (const b of baris) {
        const mc = b.mcap ?? (b.f as any)?.mcap ?? 0, w = mc || 1; mcap += mc;
        const k = b.sektor || 'Lainnya', e = sek.get(k) || { w: 0, s: 0, n: 0 };
        e.w += w; e.s += b.chg1d * w; e.n++; sek.set(k, e);
    }
    const sektor = Array.from(sek.entries()).map(([nama, e]) => ({ nama, n: e.n, chg: +(e.s / e.w).toFixed(2) })).sort((a, b) => b.chg - a.chg);
    return { ...asal, naik, turun, tetap: baris.length - naik - turun, mcap, sektor };
}

/** Data penyaring sesuai semesta yang dipilih. */
export function saringSemesta<T extends ScreenerData | null>(d: T, s: Semesta): T {
    if (!d || s === 'semua' || !d.baris.some(luas)) return d;
    const baris = d.baris.filter((b) => !luas(b));
    const ditahan = (d as any).ditahan;
    let dt = ditahan;
    if (ditahan) { const per: Record<string, number> = {}; let n = 0; for (const b of baris) { const k = (b.skor as any)?.semua?.kurang as string[] | undefined; if (!k?.length || !(b.skor as any).semua.asli) continue; n++; for (const x of k) per[x] = (per[x] || 0) + 1; } dt = { n, per }; }
    return { ...d, baris, pasar: pasarDari(baris, d.pasar), ...(ditahan ? { ditahan: dt } : {}) } as T;
}

const angka = (n: number) => n.toLocaleString('id-ID');

/** Tombol pilih semesta + jumlah saham. Tidak tampil sebelum server punya semesta luas. */
export function PilihSemesta({ data, s, set }: { data: ScreenerData | null; s: Semesta; set: (x: Semesta) => void }) {
    if (!data) return null;
    const nLuas = data.baris.filter(luas).length;
    if (!nLuas) return null;
    const info = (data as any).semesta as { calon: number; tipis: number; batasMcap: number } | null;
    const teks = `S&P 500: 500 saham terbesar AS + daftar pilihan kantor (ADR & saham populer) + watchlist Bapak. Semua data lengkap & dipakai untuk uji mundur.\n\nSemua AS: ditambah semua saham bursa AS dengan kapitalisasi ≥ $2 miliar, harga ≥ $5, dan rata-rata nilai transaksi ≥ $10 juta/hari${info ? ` (${angka(info.calon)} calon dari Nasdaq, ${angka(info.tipis)} dibuang karena terlalu sepi)` : ''}. Waran, saham preferen, reksa dana & kelas saham ganda tidak ikut.\n\nBerita saham tambahan diambil bergiliran tiap 2 sesi, fundamentalnya menyusul ±sehari setelah masuk. Selama data belum lengkap, sinyalnya ditahan "Netral".`;
    return (
        <div className="smst">
            <span className="smst-lbl">Saham</span>
            <div className="sb-seg" role="group" aria-label="Semesta saham">
                <button className={s === 'sp' ? 'on' : ''} aria-pressed={s === 'sp'} onClick={() => set('sp')}>S&amp;P 500 <small>{angka(data.baris.length - nLuas)}</small></button>
                <button className={s === 'semua' ? 'on' : ''} aria-pressed={s === 'semua'} onClick={() => set('semua')}>Semua AS <small>{angka(data.baris.length)}</small></button>
            </div>
            <Info judul="Semesta saham" teks={teks} kini={s === 'sp' ? 'Sekarang: S&P 500 + daftar pilihan + watchlist.' : 'Sekarang: semua saham AS dengan kapitalisasi ≥ $2 miliar.'} />
        </div>
    );
}
