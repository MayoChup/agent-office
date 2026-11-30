import { Tx } from '../../kantor/finance';
export type { Tx };

export const IKON: Record<string, string> = {
    'Makan & Minum': '🍜', 'Transport': '🚗', 'Belanja': '🛒', 'Tagihan & Langganan': '🧾', 'Pulsa & Internet': '📱', 'Kesehatan': '💊',
    'Hiburan': '🎬', 'Investasi': '📈', 'Transfer Keluarga': '👨‍👩‍👧', 'Pendapatan': '💼', 'Gaji': '💼', 'Lainnya': '🔖'
};
export const WARNA: Record<string, string> = {
    'Makan & Minum': '#f97316', 'Transport': '#0ea5e9', 'Belanja': '#ec4899', 'Tagihan & Langganan': '#a855f7', 'Pulsa & Internet': '#14b8a6',
    'Kesehatan': '#22c55e', 'Hiburan': '#eab308', 'Investasi': '#6366f1', 'Transfer Keluarga': '#f43f5e', 'Top Up E-Wallet': '#06b6d4',
    'Pendapatan': '#22c55e', 'Gaji': '#22c55e', 'Gaji/Pemasukan': '#22c55e', 'Lainnya': '#94a3b8'
};
const PALET = ['#2563eb', '#f97316', '#10b981', '#ec4899', '#8b5cf6', '#eab308', '#06b6d4', '#ef4444', '#84cc16', '#64748b'];
export const warnaDari = (k: string, i: number) => WARNA[k] || PALET[i % PALET.length];
export const ikon = (k: string) => IKON[k] || '🔖';
export const ikonKat = (k: string) => IKON_GARIS[k] || IKON_SENDIRI[k] || tebakIkon(k);
/** Ikon garis (Lucide) per kategori — pengganti emoji di daftar. */
export const IKON_GARIS: Record<string, string> = {
    'Makan & Minum': 'utensils', 'Transport': 'car', 'Belanja': 'shopping-cart', 'Tagihan & Langganan': 'receipt', 'Pulsa & Internet': 'smartphone',
    'Kesehatan': 'pill', 'Hiburan': 'film', 'Investasi': 'trending-up', 'Transfer Keluarga': 'users', 'Pendapatan': 'briefcase', 'Gaji': 'briefcase',
    'Gaji/Pemasukan': 'briefcase', 'Top Up E-Wallet': 'wallet', 'Transfer masuk': 'repeat', 'Transfer keluar': 'repeat', 'Lainnya': 'bookmark'
};
/** Ikon kategori buatan sendiri (diisi dari pengaturan anggaran). */
export const IKON_SENDIRI: Record<string, string> = {};
export function aturIkonSendiri(m: Record<string, string> | undefined) { for (const k of Object.keys(IKON_SENDIRI)) delete IKON_SENDIRI[k]; Object.assign(IKON_SENDIRI, m || {}); }
/** Tebak ikon dari nama kategori baru. */
export function tebakIkon(nama: string): string {
    const n = nama.toLowerCase();
    const T: Array<[RegExp, string]> = [[/kos|sewa|rumah|kontrak/, 'house'], [/bensin|bbm|parkir|tol/, 'fuel'], [/kuota|pulsa|internet|wifi/, 'smartphone'], [/listrik|pln|air|pdam/, 'zap'],
        [/laundry|cuci/, 'package'], [/darurat/, 'shield'], [/invest|saham|reksa/, 'trending-up'], [/tabung/, 'piggy-bank'], [/cicil|kredit|utang|pinjam/, 'landmark'], [/makan|minum|kopi|jajan/, 'utensils'],
        [/sehat|obat|dokter/, 'pill'], [/hibur|nonton|game|hobi/, 'gamepad-2'], [/belanja|groceries|sembako/, 'shopping-cart'], [/sedekah|zakat|donasi|keluarga|orang ?tua/, 'heart'], [/olahraga|gym/, 'dumbbell'],
        [/langganan|tagihan/, 'receipt'], [/jalan|liburan|travel/, 'plane'], [/pendidikan|kursus|buku/, 'graduation-cap'], [/hadiah|kado/, 'gift'], [/mobil|motor|servis|transport/, 'car']];
    return T.find(([r]) => r.test(n))?.[1] || 'bookmark';
}
/** Warna kategori untuk ikon transaksi (pindah dana tetap netral). */
export const warnaTx = (t: { jenis: string; kat: string }) => (t.jenis === 'Antar Rekening' ? '' : t.jenis === 'Masuk' ? '#22c55e' : WARNA[t.kat] || '#94a3b8');
export const ikonGaris = (t: { jenis: string; kat: string }) => (t.jenis === 'Antar Rekening' ? 'repeat' : t.jenis === 'Masuk' ? 'arrow-down' : IKON_GARIS[t.kat] || IKON_SENDIRI[t.kat] || tebakIkon(t.kat));
/** Rupiah ringkas untuk tabel & sumbu: 11,2 jt · 850 rb. */
export const rpRingkas = (n: number) => { const a = Math.abs(n), t = n < 0 ? '−' : ''; return a >= 1e9 ? `${t}${(a / 1e9).toLocaleString('id-ID', { maximumFractionDigits: 1 })} M` : a >= 1e6 ? `${t}${(a / 1e6).toLocaleString('id-ID', { maximumFractionDigits: 1 })} jt` : a >= 1e3 ? `${t}${Math.round(a / 1e3)} rb` : `${t}${Math.round(a)}`; };
/**
 * Arus kas satu transaksi. Semua rekening: pindah dana antar rekening sendiri tidak dihitung (uangnya tidak ke mana-mana).
 * Satu rekening: pindah dana masuk/keluar ikut dihitung karena memang mengubah isi rekening itu.
 */
export function arusDari(t: Tx, akun: string): { masuk: number; keluar: number } {
    if (akun && t.bank.toLowerCase().replace(/\s/g, '') !== akun.toLowerCase().replace(/\s/g, '')) return { masuk: 0, keluar: 0 };
    if (t.jenis === 'Masuk') return { masuk: t.n, keluar: 0 };
    if (t.jenis === 'Keluar') return { masuk: 0, keluar: t.n };
    if (!akun) return { masuk: 0, keluar: 0 };
    return transferMasuk(t) ? { masuk: t.n, keluar: 0 } : { masuk: 0, keluar: t.n };
}
export function arusTotal(xs: Tx[], akun: string) { let m = 0, k = 0; for (const t of xs) { const a = arusDari(t, akun); m += a.masuk; k += a.keluar; } return { masuk: m, keluar: k, bersih: m - k }; }
export const rp = (n: number) => `${n < 0 ? '−' : ''}Rp${Math.abs(Math.round(n)).toLocaleString('id-ID')}`;
export const rpk = (n: number) => { const a = Math.abs(n); return a >= 1e9 ? `${(n / 1e9).toFixed(1)}M` : a >= 1e6 ? `${(n / 1e6).toFixed(1)}jt` : a >= 1e3 ? `${Math.round(n / 1e3)}rb` : String(Math.round(n)); };

const BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const iso = (d: Date) => d.toISOString().slice(0, 10);
export const hariIni = () => iso(new Date(Date.now() + 7 * 3600_000));
export const tglPanjang = (d: string) => { const x = new Date(`${d}T00:00:00Z`); return `${HARI[x.getUTCDay()]}, ${x.getUTCDate()} ${BULAN[x.getUTCMonth()]} ${x.getUTCFullYear()}`; };
export const tglPendek = (d: string) => { const x = new Date(`${d}T00:00:00Z`); return `${x.getUTCDate()} ${BULAN[x.getUTCMonth()]}`; };

/** Periode mengikuti tanggal gajian (mis. 25 Okt – 24 Nov). k = geser periode (−1 = sebelumnya). */
export function periode(mulai: number, k = 0, acuan = hariIni()) {
    const d = new Date(`${acuan}T00:00:00Z`);
    let y = d.getUTCFullYear(), m = d.getUTCMonth();
    if (d.getUTCDate() < mulai) m -= 1;
    m += k;
    const start = new Date(Date.UTC(y, m, mulai));
    const end = new Date(Date.UTC(y, m + 1, mulai - 1));
    return { start: iso(start), end: iso(end), label: mulai === 1 ? `${['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'][start.getUTCMonth()]} ${start.getUTCFullYear()}` : `${tglPendek(iso(start))} – ${tglPendek(iso(end))} ${end.getUTCFullYear()}`, pendek: BULAN[(mulai >= 15 ? end : start).getUTCMonth()] + ` '${String((mulai >= 15 ? end : start).getUTCFullYear()).slice(2)}` };
}
export const dalam = (t: Tx, p: { start: string; end: string }) => t.d >= p.start && t.d <= p.end;
export const keluar = (t: Tx) => t.jenis === 'Keluar';
export const masuk = (t: Tx) => t.jenis === 'Masuk';
/** Pindah dana antar rekening sendiri: bukan pengeluaran/pemasukan; arahnya disimpan di kategori. */
export const transfer = (t: Tx) => t.jenis === 'Antar Rekening';
export const transferMasuk = (t: Tx) => transfer(t) && /masuk/i.test(t.kat || '');
/** Pengaruh satu transaksi ke saldo rekeningnya sendiri. */
export const efekSaldo = (t: Tx) => (t.jenis === 'Masuk' || transferMasuk(t) ? t.n : -t.n);
/** Rekening tujuan/asal dari keterangan "ke Mandiri" / "dari BCA" (diisi saat transfer sendiri dipasangkan). */
export const tujuanTransfer = (t: Tx) => (t.ket || '').match(/^(?:ke|dari)\s+([^·]+?)\s*(?:·|$)/i)?.[1]?.trim() || '';
export const samaAkun = (a: string, b: string) => a.toLowerCase().replace(/\s/g, '') === b.toLowerCase().replace(/\s/g, '');
/**
 * Saldo rekening = patokan (mutasi PDF) + semua transaksi rekening itu sesudah tanggal patokan,
 * termasuk dana pindahan dari rekening sendiri lain yang baru tercatat di sisi pengirim ("ke Mandiri" tanpa pasangan masuk di Mandiri).
 */
export function saldoKini(akun: string, patokan: { nilai: number; tanggal: string }, tx: Tx[]) {
    const sesudah = tx.filter((t) => t.d > patokan.tanggal);
    const milik = sesudah.filter((t) => samaAkun(t.bank, akun));
    let n = patokan.nilai + milik.reduce((a, t) => a + efekSaldo(t), 0);
    const hari = (a: string, b: string) => Math.abs(Date.parse(a) - Date.parse(b)) / 86400_000;
    for (const t of sesudah) {
        if (samaAkun(t.bank, akun) || !transfer(t) || transferMasuk(t) || !samaAkun(tujuanTransfer(t), akun)) continue;
        const adaPasangan = milik.some((m) => transferMasuk(m) && Math.abs(m.n - t.n) <= 1 && hari(m.d, t.d) <= 1);
        if (!adaPasangan) n += t.n;
    }
    return n;
}
export const sum = (xs: Tx[]) => xs.reduce((a, t) => a + t.n, 0);
export function kelompok<T>(xs: T[], key: (x: T) => string) {
    const m = new Map<string, T[]>();
    for (const x of xs) { const k = key(x); m.set(k, [...(m.get(k) || []), x]); }
    return m;
}
