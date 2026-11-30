/**
 * Nama label skor untuk tampilan. Server & logika tetap memakai nama lama (Beli kuat … Jual kuat),
 * data dari server diubah di satu tempat (apiGet) supaya semua tampilan konsisten.
 */
export const NAMA_LABEL: Record<string, string> = { 'Beli kuat': 'Sangat kuat', 'Beli': 'Kuat', 'Tahan': 'Netral', 'Jual': 'Lemah', 'Jual kuat': 'Sangat lemah' };
const ASLI: Record<string, string> = Object.fromEntries(Object.entries(NAMA_LABEL).map(([a, b]) => [b, a]));
export const nmL = (l?: string | null) => (l ? NAMA_LABEL[l] || l : '');
export const asliL = (l?: string | null) => (l ? ASLI[l] || l : '');
/** Arah label (nama lama atau baru). */
export const naikL = (l?: string | null) => !!l && /^(beli|kuat|sangat kuat)/i.test(l);
export const turunL = (l?: string | null) => !!l && /^(jual|lemah|sangat lemah)/i.test(l);

/** Ubah label skor ({ skor: number, label }) di data dari server ke nama baru. Objek lain tidak disentuh. */
export function ubahLabelData<T>(x: T, dalam = 0): T {
    if (!x || typeof x !== 'object' || dalam > 12) return x;
    if (Array.isArray(x)) { for (let i = 0; i < x.length; i++) ubahLabelData(x[i], dalam + 1); return x; }
    const o = x as any;
    if (typeof o.skor === 'number' && typeof o.label === 'string' && NAMA_LABEL[o.label]) { o.label = NAMA_LABEL[o.label]; if (typeof o.asli === 'string' && NAMA_LABEL[o.asli]) o.asli = NAMA_LABEL[o.asli]; }
    for (const k of ['labelBeli', 'labelKini']) if (typeof o[k] === 'string' && NAMA_LABEL[o[k]]) o[k] = NAMA_LABEL[o[k]];
    for (const k in o) { const v = o[k]; if (v && typeof v === 'object') ubahLabelData(v, dalam + 1); }
    return x;
}
