import { Tx, dalam, keluar, sum, transfer, transferMasuk, tujuanTransfer, samaAkun, hariIni, periode } from './util';
import type { Anggaran, RencanaBaris } from './AnggaranBaru';

/**
 * Satu-satunya tempat hitungan anggaran (dipakai Ringkasan & halaman Anggaran), supaya angkanya selalu sama:
 *  - Pos belanja (kebutuhan/keinginan): pengeluaran berkategori sama.
 *  - Pos tabungan: pengeluaran berkategori sama (mis. beli reksa dana) + pindahan dana ke rekening tujuannya.
 *  - Jatah harian hanya dari pos belanja; pengeluaran di kategori tanpa batas ikut mengurangi, jadi tidak ada yang lolos.
 */
export type Jenis = RencanaBaris['jenis'];
export const tebakJenis = (k: string): Jenis => (/invest|tabung|darurat|dana|saham|emas|reksa|deposito|pensiun/i.test(k) ? 'tabungan' : /hiburan|nongkrong|hobi|jajan|liburan|langganan|belanja online/i.test(k) ? 'keinginan' : 'kebutuhan');
const sama = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

export function jenisPos(ang: Anggaran, k: string): Jenis {
    return ang.jenisPos?.[k] || ang.rencana?.baris?.find((b) => sama(b.kategori, k))?.jenis || (ang.tujuanTabung?.[k] ? 'tabungan' : tebakJenis(k));
}

/** Dana pindahan ke rekening tabungan dalam periode (pasangan kirim–terima dihitung sekali). */
export function pindahanKe(akun: string, tx: Tx[], p: { start: string; end: string }) {
    const masukKe = tx.filter((t) => dalam(t, p) && transferMasuk(t) && samaAkun(t.bank, akun));
    const hari = (a: string, b: string) => Math.abs(Date.parse(a) - Date.parse(b)) / 86400_000;
    const kirim = tx.filter((t) => dalam(t, p) && transfer(t) && !transferMasuk(t) && !samaAkun(t.bank, akun) && samaAkun(tujuanTransfer(t), akun)
        && !masukKe.some((m) => Math.abs(m.n - t.n) <= 1 && hari(m.d, t.d) <= 1));
    return sum(masukKe) + sum(kirim);
}

export interface Pos { k: string; b: number; u: number; pc: number; jenis: Jenis; tujuan?: string }
export function hitungAnggaran(ang: Anggaran, tx: Tx[], p: ReturnType<typeof periode>, today = hariIni()) {
    const pakaiKat = (k: string) => sum(tx.filter((t) => dalam(t, p) && keluar(t) && t.kat === k));
    const pos: Pos[] = Object.entries(ang.batas).filter(([, b]) => b > 0).map(([k, b]) => {
        const jenis = jenisPos(ang, k), tujuan = jenis === 'tabungan' ? ang.tujuanTabung?.[k] : undefined;
        const u = pakaiKat(k) + (tujuan ? pindahanKe(tujuan, tx, p) : 0);
        return { k, b, u, pc: Math.round((u / b) * 100), jenis, tujuan };
    });
    const belanja = pos.filter((x) => x.jenis !== 'tabungan');
    const tabung = pos.filter((x) => x.jenis === 'tabungan');
    const adaBatas = new Set(pos.map((x) => x.k.toLowerCase()));
    /** Kategori bernuansa tabungan/investasi (bukan belanja) — tidak mengurangi jatah harian. */
    const kTabung = (k: string) => tabung.some((x) => sama(x.k, k)) || (!adaBatas.has(k.toLowerCase()) && tebakJenis(k) === 'tabungan');
    const tanpa = new Map<string, { k: string; u: number; n: number }>();
    for (const t of tx) {
        if (!dalam(t, p) || !keluar(t) || adaBatas.has((t.kat || '').toLowerCase()) || kTabung(t.kat || '')) continue;
        const k = t.kat || 'Lainnya'; const x = tanpa.get(k) || { k, u: 0, n: 0 }; x.u += t.n; x.n += 1; tanpa.set(k, x);
    }
    const tanpaBatas = [...tanpa.values()].sort((a, b) => b.u - a.u);
    const batasBelanja = belanja.reduce((a, x) => a + x.b, 0);
    const pakaiTanpaBatas = tanpaBatas.reduce((a, x) => a + x.u, 0);
    const terpakaiBelanja = belanja.reduce((a, x) => a + x.u, 0) + pakaiTanpaBatas;
    const sisaHari = Math.max(1, Math.round((Date.parse(p.end) - Date.parse(today)) / 86400_000) + 1);
    const sisa = batasBelanja - terpakaiBelanja;
    return {
        pos, belanja, tabung, tanpaBatas, pakaiTanpaBatas, batasBelanja, terpakaiBelanja, sisa, sisaHari, kTabung,
        jatah: batasBelanja ? Math.max(0, sisa / sisaHari) : 0,
        batasTabung: tabung.reduce((a, x) => a + x.b, 0), terkumpul: tabung.reduce((a, x) => a + Math.min(x.u, x.b), 0),
    };
}

/* ── Pencocokan nama: "Makanan" ≈ "Makan & Minum" ─────────── */
const SINONIM: Array<[RegExp, string]> = [
    [/makan|minum|kuliner|jajan|kopi|snack|resto/, 'Makan & Minum'], [/bensin|bbm|ojek|ojol|parkir|tol|grab|gojek|kendaraan|transport/, 'Transport'],
    [/kuota|pulsa|internet|wifi|data seluler/, 'Pulsa & Internet'], [/listrik|pln|pdam|air|tagihan|langganan|netflix|spotify|iuran/, 'Tagihan & Langganan'],
    [/obat|dokter|klinik|apotek|sehat|bpjs/, 'Kesehatan'], [/nonton|bioskop|game|hiburan|rekreasi/, 'Hiburan'], [/belanja|groceries|sembako|bulanan|supermarket/, 'Belanja'],
    [/invest|saham|reksa|obligasi|crypto|kripto/, 'Investasi'], [/ortu|orang ?tua|keluarga|kirim ke/, 'Transfer Keluarga'],
];
const norm = (s: string) => s.toLowerCase().replace(/&/g, ' ').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
const akar = (w: string) => w.replace(/(an|kan|nya)$/, '');
function jarak(a: string, b: string) {
    const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
    for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return d[a.length][b.length];
}
/** Kategori lama yang kemungkinan maksudnya sama dengan nama baru; null kalau memang beda. */
export function cariMirip(nama: string, daftar: string[]): string | null {
    const n = norm(nama); if (!n) return null;
    if (daftar.some((k) => norm(k) === n)) return null;
    const kata = n.split(' ').filter((w) => w.length >= 3).map(akar);
    for (const k of daftar) {
        if (k === 'Lainnya' || k === 'Pendapatan') continue;
        const kk = norm(k).split(' ').filter((w) => w.length >= 3).map(akar);
        if (kata.some((w) => kk.some((v) => w === v || (w.length >= 4 && v.length >= 4 && (w.startsWith(v) || v.startsWith(w)))))) return k;
        if (n.length >= 5 && jarak(n, norm(k)) <= 2) return k;
    }
    const s = SINONIM.find(([r]) => r.test(n))?.[1];
    return s && daftar.includes(s) ? s : null;
}
