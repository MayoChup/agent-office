/**
 * Putusan versi server (untuk Rencana pagi & urutan). HARUS sama aturannya dengan ui/src/pages/trading/Putusan.tsx (hitungPutusan).
 * masuk = Layak masuk, tunggu = Tunggu dulu, hindari = Hindari.
 */
export type HasilPutusan = 'masuk' | 'tunggu' | 'hindari';
import { naikL as naik, turunL as turun } from './namaLabel';
export function hitungPutusan(x: { label?: string | null; labelFund?: string | null; rsi?: number | null; peluang?: number | null; harapan?: number | null; stopPct?: number | null; labaHari?: number | null; pantul?: string | null; H?: number | null }): { putus: HasilPutusan; rem: string[]; pantul: boolean; pendek: boolean } {
    const rem: string[] = [];
    if (x.labaHari != null && x.labaHari >= 0 && x.labaHari <= Math.max(3, Math.min(14, Math.ceil((x.H ?? 3) * 1.4)))) rem.push('laba'); // laporan laba di dalam masa pegang (sama dengan UI)
    if (x.rsi != null && x.rsi >= 75) rem.push('rsi');
    // Harapan target ★ = harapan terbaik dari semua target; negatif berarti secara historis tidak ada keunggulan.
    // (Peluang target ★ yang kecil & stop yang jauh BUKAN rem: target realistis dipilih di kartu, ukuran posisi diatur kalkulator.)
    if (x.harapan != null && x.harapan < 0) rem.push('harapan');
    const pantul = !!x.pantul && !turun(x.labelFund);
    // Fundamental lemah: untuk pegang ±20 hari ke atas jadi rem; untuk trading pendek tetap boleh, ditandai "jangka pendek".
    const fundLemah = !pantul && turun(x.labelFund);
    if (fundLemah && (x.H ?? 20) >= 20) rem.push('fund');
    if (pantul) return { putus: x.pantul === 'balik' && !rem.filter((r) => r !== 'rsi').length ? 'masuk' : 'tunggu', rem, pantul, pendek: false };
    const putus: HasilPutusan = turun(x.label) ? 'hindari' : naik(x.label) ? (rem.length ? 'tunggu' : 'masuk') : 'tunggu';
    return { putus, rem, pantul, pendek: putus === 'masuk' && fundLemah };
}
