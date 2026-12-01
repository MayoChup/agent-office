import fs from 'fs';
import path from 'path';
import { extractJson } from './freeLlm';

/** Anggaran per kategori + awal periode gajian (mis. tanggal 25), disimpan di VPS. */
export interface Saldo { nilai: number; tanggal: string; sumber: string }
export interface Anggaran { mulai: number; batas: Record<string, number>; akun: string[]; saldo?: Record<string, Saldo>; /** Nama Pak Rico seperti tertulis di rekening — transfer dari/ke nama ini = pindah dana, bukan pengeluaran. */ namaSendiri?: string[];
    /** Kategori buatan Pak Rico (sekaligus nama anggaran). */ kategoriSendiri?: string[];
    /** Kategori bawaan yang disembunyikan dari pilihan. */ kategoriSembunyi?: string[];
    /** Ikon garis per kategori buatan sendiri. */ ikonKat?: Record<string, string>;
    /** Rencana anggaran terakhir yang disetujui (dari konsultan AI). */ rencana?: RencanaAnggaran | null;
    /** Versi-versi rencana sebelumnya (terbaru di depan, maks 12) — bisa dikembalikan. */ riwayatRencana?: RencanaAnggaran[];
    /** Kata kunci tambahan per kategori (mis. Anak → sekolah, les) untuk pencatat otomatis. */ kataKunci?: Record<string, string[]>;
    /** Jenis tiap pos yang dipilih Pak Rico (menang atas tebakan/rencana). */ jenisPos?: Record<string, 'kebutuhan' | 'keinginan' | 'tabungan'>;
    /** Pos tabungan yang dihitung dari pindahan dana ke rekening sendiri (pos → nama rekening). */ tujuanTabung?: Record<string, string> }
export interface RencanaBaris { kategori: string; nominal: number; jenis: 'kebutuhan' | 'keinginan' | 'tabungan'; alasan?: string }
export interface RencanaAnggaran { gaji: number; baris: RencanaBaris[]; ringkas: string; disetujui?: string }
const BAWAAN: Anggaran = { mulai: 1, batas: {}, akun: ['Cash', 'BCA', 'Mandiri', 'Jago', 'Krom'] };

export class AnggaranStore {
    private file: string;
    constructor(dataDir: string) { this.file = path.join(dataDir, 'anggaran.json'); }
    get(): Anggaran { try { return { ...BAWAAN, ...JSON.parse(fs.readFileSync(this.file, 'utf8')) }; } catch { return { ...BAWAAN }; } }
    set(x: any): Anggaran {
        const cur = this.get();
        const mulai = Math.min(28, Math.max(1, Math.round(Number(x?.mulai ?? cur.mulai)) || 1));
        const batas: Record<string, number> = {};
        for (const [k, v] of Object.entries(x?.batas ?? cur.batas)) { const n = Math.round(Number(v)); if (k && n > 0) batas[String(k).slice(0, 40)] = n; }
        const akun = Array.isArray(x?.akun) ? x.akun.map((a: any) => String(a).trim().slice(0, 30)).filter(Boolean).slice(0, 20) : cur.akun;
        const namaSendiri = Array.isArray(x?.namaSendiri) ? x.namaSendiri.map((a: any) => String(a).replace(/\s+/g, ' ').trim().slice(0, 50)).filter((a: string) => a.length >= 3).slice(0, 6) : (cur.namaSendiri || []);
        const bersih = (a: any) => String(a).replace(/\s+/g, ' ').trim().slice(0, 40);
        const kategoriSendiri = Array.isArray(x?.kategoriSendiri) ? [...new Set<string>(x.kategoriSendiri.map(bersih).filter(Boolean))].slice(0, 40) : (cur.kategoriSendiri || []);
        const kategoriSembunyi = Array.isArray(x?.kategoriSembunyi) ? [...new Set<string>(x.kategoriSembunyi.map(bersih).filter(Boolean))].slice(0, 40) : (cur.kategoriSembunyi || []);
        const ikonKat: Record<string, string> = {};
        for (const [k, v] of Object.entries(x?.ikonKat ?? cur.ikonKat ?? {})) if (/^[a-z0-9-]{2,30}$/.test(String(v))) ikonKat[bersih(k)] = String(v);
        const rencana = x?.rencana !== undefined ? x.rencana : (cur.rencana ?? null);
        // Rencana baru disetujui → versi lama masuk riwayat (bisa dikembalikan dari halaman Anggaran).
        let riwayatRencana = cur.riwayatRencana || [];
        if (x?.rencana !== undefined && cur.rencana?.disetujui && rencana?.disetujui !== cur.rencana.disetujui) riwayatRencana = [cur.rencana, ...riwayatRencana].slice(0, 12);
        const kataKunci: Record<string, string[]> = {};
        for (const [k, v] of Object.entries(x?.kataKunci ?? cur.kataKunci ?? {})) { const kk = [...new Set((Array.isArray(v) ? v : String(v).split(',')).map((w: any) => String(w).toLowerCase().replace(/\s+/g, ' ').trim().slice(0, 30)).filter((w: string) => w.length >= 2))].slice(0, 15); if (kk.length) kataKunci[bersih(k)] = kk; }
        const jenisPos: Record<string, 'kebutuhan' | 'keinginan' | 'tabungan'> = {};
        for (const [k, v] of Object.entries(x?.jenisPos ?? cur.jenisPos ?? {})) if (['kebutuhan', 'keinginan', 'tabungan'].includes(String(v))) jenisPos[bersih(k)] = v as any;
        const tujuanTabung: Record<string, string> = {};
        for (const [k, v] of Object.entries(x?.tujuanTabung ?? cur.tujuanTabung ?? {})) { const a = String(v || '').trim().slice(0, 30); if (a) tujuanTabung[bersih(k)] = a; }
        const out: Anggaran = { mulai, batas, akun, saldo: cur.saldo || {}, namaSendiri, kategoriSendiri, kategoriSembunyi, ikonKat, rencana, riwayatRencana, kataKunci, jenisPos, tujuanTabung };
        fs.writeFileSync(this.file, JSON.stringify(out, null, 1));
        return out;
    }
    /** Saldo patokan per akun (dari mutasi PDF). Saldo sekarang = patokan + transaksi sesudah tanggalnya. */
    setSaldo(akun: string, nilai: number, tanggal: string, sumber = 'Mutasi PDF') {
        const cur = this.get();
        const saldo = { ...(cur.saldo || {}), [akun]: { nilai: Math.round(nilai), tanggal, sumber } };
        const akunList = cur.akun.includes(akun) ? cur.akun : [...cur.akun, akun].slice(0, 20);
        fs.writeFileSync(this.file, JSON.stringify({ ...cur, akun: akunList, saldo }, null, 1));
    }
}

type Llm = { complete(system: string, user: string, maxTokens?: number, attempts?: number): Promise<string | null> } | null;

/** "beli nasi goreng 20rb pakai bca" → draf transaksi (AI gratis), untuk dikonfirmasi Pak Rico sebelum disimpan. */
export async function bacaTransaksi(llm: Llm, teks: string, akun: string[], kategori: string[]) {
    // Cara cepat tanpa AI untuk pola umum.
    const n = (() => {
        const m = teks.toLowerCase().replace(/\./g, '').match(/(\d+(?:,\d+)?)\s*(rb|ribu|k|jt|juta)?\b/);
        if (!m) return null;
        const v = parseFloat(m[1].replace(',', '.'));
        return Math.round(m[2] === 'rb' || m[2] === 'ribu' || m[2] === 'k' ? v * 1e3 : m[2] === 'jt' || m[2] === 'juta' ? v * 1e6 : v);
    })();
    if (!llm) return null;
    const now = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 16).replace('T', ' ');
    const out = await llm.complete(
        `Kamu pencatat keuangan. Ubah kalimat Pak Rico menjadi transaksi. Jawab HANYA JSON:
{"transaksi":true/false,"jenis":"Keluar|Masuk|Antar Rekening","nominal":angka rupiah,"akun":"salah satu: ${akun.join(', ')}","kategori":"salah satu: ${kategori.join(', ')}","pihak":"tempat/merchant singkat","keterangan":"barang/catatan singkat","tanggal":"YYYY-MM-DD"}
"transaksi": false kalau kalimat bukan pencatatan transaksi (mis. pertanyaan). Sekarang: ${now} WIB. "kemarin" = tanggal kemarin. Akun tidak disebut → "Cash".`,
        teks.slice(0, 400), 200, 2
    ).catch(() => null);
    const j = extractJson(out || '');
    if (!j || j.transaksi === false) return { transaksi: false as const };
    const nominal = Math.round(Number(j.nominal) || n || 0);
    if (!nominal) return { transaksi: false as const };
    return {
        transaksi: true as const,
        jenis: ['Keluar', 'Masuk', 'Antar Rekening'].includes(j.jenis) ? j.jenis : 'Keluar',
        nominal, akun: akun.find((a) => a.toLowerCase() === String(j.akun || '').toLowerCase()) || String(j.akun || 'Cash'),
        kategori: kategori.includes(j.kategori) ? j.kategori : 'Lainnya',
        pihak: String(j.pihak || '').slice(0, 80), keterangan: String(j.keterangan || '').slice(0, 200),
        tanggal: /^\d{4}-\d{2}-\d{2}$/.test(j.tanggal) ? j.tanggal : now.slice(0, 10)
    };
}
