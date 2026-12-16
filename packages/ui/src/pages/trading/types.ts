export type Label = 'Jual kuat' | 'Jual' | 'Tahan' | 'Beli' | 'Beli kuat' | 'Sangat kuat' | 'Kuat' | 'Netral' | 'Lemah' | 'Sangat lemah';
export { nmL, asliL, naikL, turunL } from '../../kantor/label';
import { asliL as _asliL } from '../../kantor/label';
export type FaktorKey = 'semua' | 'teknikal' | 'fundamental' | 'berita' | 'whales';
export interface SkorRingkas { skor: number; label: Label; /** data yang belum siap (hanya skor gabungan) */ kurang?: string[]; /** label sebelum ditahan */ asli?: Label; /** skor sebelum ditahan */ skorAsli?: number; /** skor dinaikkan karena pantul terbukti */ pantul?: boolean }
/** "Fundamental kuat · lagi diskon" (lihat server kantor/diskon.ts). */
export type Tahap = 'pantau' | 'zona' | 'balik';
export interface DiskonB { tahap: Tahap; jenis?: 'koreksi' | 'diskon'; dariPuncak: number; alasan: string[] }
export interface AmbilUntungB { tahap: Tahap; diAtasMa50: number; alasan: string[] }
export interface RaporTanding { bulan: number; berisi: number; total: number; perBulan: number; winrate: number; pf: number | null; ddMaks: number; vsSpyPerBulan: number; unggulTerbukti: boolean }
export interface UjiAkum { n: number; rataEx: number | null; menang: number | null; galatStd: number | null }
export interface Target { nama: 'Konservatif' | 'Moderat' | 'Agresif'; harga: number; pct: number; peluang: number; nilai: number; rr?: number; harapan?: number }
export interface Proyeksi { horizon: number; target: Target[]; stop: { harga: number; pct: number; peluang: number }; peluangNaik: number; terbaik: Target['nama']; rr: number }
export interface Ekstra { spark: number[]; mom: { w1: number; m1: number; m3: number }; atr: number; cmf: number; obv: number; trenLabel: string; proyeksi: Proyeksi | null }
export interface F { roe: number | null; roa: number | null; pbv: number | null; per: number | null; der: number | null; npm: number | null; revGrowth: number | null; mcap: number | null; tahun: string }
export interface Sinyal {
    goldenCross: number | null; deathCross: number | null; doubleTop: string | null; doubleBottom: string | null;
    breakout52: boolean; dekat52Low: boolean; rsiOversold: boolean; rsiOverbought: boolean; macdBullish: number | null; macdBearish: number | null;
    diAtasMa200: boolean; volumeSpike: boolean; tren: 'naik' | 'turun' | 'datar';
    macdAtas?: boolean | null; macdHari?: number | null; hi52?: number | null; lo52?: number | null;
}
export interface Baris {
    s: string; nama: string; sektor: string; harga: number; chg1d: number; chg1m: number; chg3m: number; chg1y: number;
    rsi: number | null; ma50: number | null; ma200: number | null; volX: number; vol?: number; sinyal: Sinyal; f: F | null; x?: Ekstra;
    industri?: string; mcap?: number | null;
    skor?: Record<FaktorKey, SkorRingkas | null>;
    diskon?: DiskonB | null;
    ambilUntung?: AmbilUntungB | null;
    luar?: string;
}
export const kapOf = (b: { mcap?: number | null; f: { mcap: number | null } | null }) => b.mcap ?? b.f?.mcap ?? null;
export interface Pasar { naik: number; turun: number; tetap: number; mcap: number; sektor: Array<{ nama: string; n: number; chg: number }>; tape: Array<{ s: string; nama: string; harga: number; chg: number }> }
export interface ScreenerData { diskonUji?: { at: number; H: Record<string, Record<string, UjiAkum>>; tanding?: Record<'arusNaik' | 'arusTurun' | 'pantulNaik' | 'pantulTurun' | 'spy', RaporTanding | null> | null; fundInfo?: { ada: boolean; sampel: number; catatan: string } | null } | null; ditahan?: { n: number; per: Record<string, number> }; baris: Baris[]; pasar: Pasar; teknikalAt: number; teknikalSesi: string; fundamentalAt: number; beritaAt: number; sibuk: string; progres: string; gagal: number; galat?: string; sumber?: string }

export const LABELS: Label[] = ['Sangat kuat', 'Kuat', 'Netral', 'Lemah', 'Sangat lemah'];
export const FAKTOR: Array<{ k: FaktorKey; label: string; ico: string; info: string }> = [
    { k: 'semua', label: 'Semua', ico: '◎', info: 'Gabungan semua faktor — bobotnya mengikuti rencana pegang posisi di atas.' },
    { k: 'fundamental', label: 'Fundamental', ico: '🏦', info: 'ROE, PER, PBV, utang, margin, pertumbuhan pendapatan (laporan SEC).' },
    { k: 'teknikal', label: 'Teknikal', ico: '📈', info: 'Tren, MA50/MA200, golden/death cross, MACD, RSI, double top/bottom, breakout.' },
    { k: 'berita', label: 'Berita', ico: '📰', info: 'Sentimen judul berita 7 hari terakhir.' },
    { k: 'whales', label: 'Whales', ico: '🐋', info: 'Aliran dana besar (CMF, OBV, volume), pembelian orang dalam (Form 4), laporan Smart Money Sari.' }
];
export const kelas = (l?: Label | string | null) => (l ? `lb-${_asliL(l).toLowerCase().replace(' ', '-')}` : 'lb-none');
import { pasarAktif } from './pasar';
/** Harga saham: $ untuk saham AS, Rp (tanpa desimal) saat melihat IDX. */
export const usd = (n: number | null | undefined, d = 2) => (n == null ? '–' : pasarAktif() === 'idx' ? `Rp${Math.round(n).toLocaleString('id-ID')}` : `$${n.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d })}`);
export const persen = (n: number | null | undefined, d = 2) => (n == null ? '–' : `${n >= 0 ? '+' : '−'}${Math.abs(n).toFixed(d)}%`);
export const kap = (jt: number | null | undefined) => (jt == null ? '–' : pasarAktif() === 'idx' ? (jt >= 1e6 ? `Rp${(jt / 1e6).toLocaleString('id-ID', { maximumFractionDigits: 1 })} T` : `Rp${(jt / 1e3).toLocaleString('id-ID', { maximumFractionDigits: 0 })} M`) : jt >= 1e6 ? `$${(jt / 1e6).toFixed(2)} T` : jt >= 1e3 ? `$${(jt / 1e3).toFixed(1)} M` : `$${jt} jt`);
export const vol = (v?: number) => (v == null ? '–' : v >= 1e9 ? `${(v / 1e9).toFixed(1)} M` : v >= 1e6 ? `${(v / 1e6).toFixed(1)} jt` : v >= 1e3 ? `${(v / 1e3).toFixed(0)} rb` : String(v));
export const skorBar = (s: number) => Math.round((s + 1) * 50); // −1..1 → 0..100

/** "1:2,1" dan "+1,8%" untuk kotak target (kosong kalau data lama belum punya R:R/harapan). */
export const rrTeks = (rr?: number) => (rr == null ? '' : `1:${rr.toLocaleString('id-ID', { maximumFractionDigits: 1 })}`);
export const harapanTeks = (h?: number) => (h == null ? '' : `${h >= 0 ? '+' : '−'}${Math.abs(h).toLocaleString('id-ID', { maximumFractionDigits: 1 })}%`);
export const INFO_TARGET = (H: number) => `Tiga target untuk ${H} hari bursa ke depan, dipasang dari gerak wajar saham ini (ATR). Batas rugi di bawah titik terendah belakangan.\n\nPeluang: dari tiap hari dalam setahun terakhir, seberapa sering harga menyentuh target LEBIH DULU sebelum menyentuh batas rugi dalam ${H} hari bursa.\n\nR:R (risiko : hasil): jarak ke target dibanding jarak ke batas rugi. 1:2 = risiko 1 untuk potensi 2.\n\nHarapan: rata-rata hasil per transaksi kalau di setiap hari serupa beli lalu ditutup di target, batas rugi, atau akhir horison (mana yang duluan). Minus = rata-rata rugi.\n\n★ = target dengan harapan tertinggi. Prediksi statistik, bukan saran beli/jual.`;
