/** Nama label skor untuk pesan ke Pak Rico. Logika & data tetap memakai nama lama (Beli kuat … Jual kuat). */
const NAMA: Record<string, string> = { 'Beli kuat': 'Sangat kuat', 'Beli': 'Kuat', 'Tahan': 'Netral', 'Jual': 'Lemah', 'Jual kuat': 'Sangat lemah' };
const ASLI: Record<string, string> = Object.fromEntries(Object.entries(NAMA).map(([a, b]) => [b, a]));
export const nmL = (l?: string | null) => (l ? NAMA[l] || l : '');
export const asliL = (l?: string | null) => (l ? ASLI[l] || l : '');
export const naikL = (l?: string | null) => !!l && /^(beli|kuat|sangat kuat)/i.test(l);
export const turunL = (l?: string | null) => !!l && /^(jual|lemah|sangat lemah)/i.test(l);
