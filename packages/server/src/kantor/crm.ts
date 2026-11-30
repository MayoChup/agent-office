import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

/**
 * CRM Pak Rico (bankir funding & transaction). Disimpan di VPS: data/crm/crm.json.
 * Yang TIDAK disimpan di sini: KTP & nomor rekening (hanya di brankas terenkripsi, crmBrankas.ts), PIN/OTP/sandi (tidak pernah).
 */
export type Segmen = 'prioritas' | 'aktif' | 'prospek';
export type Jenis = 'perorangan' | 'usaha' | 'perusahaan';
export type Kategori = 'pebisnis' | 'payroll' | 'individu';
/** Segmen jadwal sapa diturunkan dari kategori + prioritas. */
export const segmenDari = (n: { prioritas?: boolean; kategori?: Kategori }): Segmen => (n.prioritas ? 'prioritas' : n.kategori === 'individu' ? 'prospek' : 'aktif');
export interface Keluarga { nama: string; hubungan: string; ultah?: string; catatan?: string }
export interface Relasi { ke: string; jenis: string }   // ke = id nasabah lain, atau nama bebas (diawali "~")
export interface Nasabah {
    id: string; nama: string; panggilan?: string; jenis: Jenis; segmen: Segmen;
    kategori: Kategori; prioritas: boolean; bidangUsaha?: string; kenalDari?: string; kenalLewat?: string;
    ringkasan?: { teks: string; at: number; sampai: string };
    ultahOtomatis?: boolean; ultahKeluarga?: boolean;
    hariRaya?: string[]; sejakNasabah?: string; tglNikah?: string; tglUsaha?: string; kesukaan?: string; hadiah?: Array<{ id: string; tgl: string; barang: string; catatan?: string }>; riwayatUcapan?: Array<{ tahun: number; untuk: string; teks: string; at: number; cara: 'otomatis' | 'draf' | 'kartu' }>;
    wa?: string; jid?: string; pekerjaan?: string; kantor?: string; ultah?: string;
    alamat?: string; lat?: number; lng?: number; foto?: string;
    hobi: string[]; keluarga: Keluarga[]; relasi: Relasi[]; produk: string[];
    catatan?: string; minat?: string[]; sensitif?: string;
    gayaSapa?: string; otomatis?: boolean;          // balasan otomatis untuk chat ringan (bawaan mati)
    jamKunjung?: string;                             // mis. "sore", "Sabtu pagi"
    terakhirChat?: number; terakhirKunjungan?: number;
    dibuat: number; diubah: number;
}
export interface Peluang { id: string; nasabahId: string; produk: string; tahap: TahapPeluang; nilai?: number; catatan?: string; dibuat: number; diubah: number; alasan?: string }
export type TahapPeluang = 'prospek' | 'dihubungi' | 'presentasi' | 'negosiasi' | 'closing' | 'batal';
export interface Proses { cekKepuasan?: boolean; id: string; nasabahId: string; produk: string; tahap: number; tahapList: string[]; batasHari: number[]; dokumen: Record<string, boolean>; mulai: number; riwayat: Array<{ tahap: number; at: number }>; catatan?: string; selesai?: number }
export interface Kunjungan { id: string; nasabahId: string; at: number; lat?: number; lng?: number; catatan?: string; foto: string[]; hasil?: string }
export interface Janji { id: string; nasabahId?: string; judul: string; mulai: string; menit: number; tempat?: string; lat?: number; lng?: number; status: 'rencana' | 'selesai' | 'batal'; catatan?: string; dariChat?: boolean; kalender?: string; otoSelesai?: boolean }
export interface Produk { id: string; nama: string; kelompok: string; untuk: string; poin: string[]; tahap: string[]; batasHari: number[]; dokumen: string[]; larangan?: string[]; faq?: Array<{ q: string; a: string; otomatis?: boolean }> }
export interface Event { id: string; judul: string; tanggal: string; tempat?: string; kuota?: number; saring: { hobi?: string[]; segmen?: Segmen[] }; undangan: Record<string, 'diundang' | 'ikut' | 'tidak' | 'hadir'>; catatan?: string; dibuat: number }
export interface Usulan { id: string; nasabahId: string; jenis: 'catatan' | 'hobi' | 'keluarga' | 'janji' | 'minat' | 'keluhan' | 'proses' | 'produk' | 'ucapan' | 'hariraya' | 'selesai'; isi: any; ringkas: string; dari: string; at: number }
export interface OtoLog { id: string; nasabahId: string; at: number; jenis: string; ringkas: string; sebelum: Record<string, any>; peluangId?: string; batal?: boolean }
export interface DataCrm { otoLog?: OtoLog[]; nasabah: Nasabah[]; peluang: Peluang[]; proses: Proses[]; kunjungan: Kunjungan[]; janji: Janji[]; produk: Produk[]; event: Event[]; usulan: Usulan[]; gaya: { contoh: Array<{ usul?: string; kirim: string; at: number }>; catatan: string }; jarak: Record<Segmen, number>; hariRaya: Record<string, string[]>; bahan: Record<string, { tgl: string; isi: Array<{ judul: string; kaitan: string; sapa: string }> }> }

/** Katalog awal produk funding & transaksi (bisa diubah Pak Rico). Isi poin bersifat umum; detail resmi dari Pustaka produk. */
const PRODUK_AWAL: Produk[] = [
    { id: 'livin', nama: "Livin' by Mandiri", kelompok: 'Transaksi', untuk: 'Semua nasabah perorangan', poin: ['Transfer, bayar tagihan, top up dari HP', 'Buka rekening & produk lain dari aplikasi'], tahap: ['Rekening siap', 'Unduh & daftar', 'Aktivasi', 'Transaksi pertama'], batasHari: [1, 2, 2, 7], dokumen: ['KTP', 'Rekening Mandiri aktif'] },
    { id: 'livin-merchant', nama: "Livin' Merchant", kelompok: 'Transaksi', untuk: 'Pemilik usaha / UMKM', poin: ['Terima pembayaran QRIS', 'Catatan penjualan di aplikasi'], tahap: ['Data lengkap', 'Diajukan', 'QR dicetak', 'Dipasang', 'Transaksi pertama'], batasHari: [2, 3, 3, 2, 7], dokumen: ['KTP', 'Rekening usaha/pribadi', 'Foto usaha', 'NIB (bila ada)'] },
    { id: 'livin-food', nama: "Livin' Food", kelompok: 'Transaksi', untuk: 'Usaha makanan & minuman', poin: ['Usaha kuliner tampil & dipesan lewat Livin'], tahap: ['Data lengkap', 'Diajukan', 'Menu & foto', 'Tayang', 'Pesanan pertama'], batasHari: [2, 5, 3, 3, 14], dokumen: ['KTP', 'Rekening', 'Foto menu', 'Foto usaha'] },
    { id: 'qris', nama: 'QRIS Mandiri', kelompok: 'Transaksi', untuk: 'Pedagang & usaha', poin: ['Satu QR untuk semua e-wallet & m-banking'], tahap: ['Data lengkap', 'Diajukan', 'QR dicetak', 'Dipasang', 'Transaksi pertama'], batasHari: [2, 3, 3, 2, 7], dokumen: ['KTP', 'Rekening', 'Foto usaha'] },
    { id: 'edc', nama: 'EDC Mandiri', kelompok: 'Transaksi', untuk: 'Usaha dengan transaksi kartu', poin: ['Terima kartu debit & kredit'], tahap: ['Pengajuan', 'Survei', 'Persetujuan', 'Instalasi', 'Pelatihan', 'Aktif'], batasHari: [2, 5, 5, 5, 2, 7], dokumen: ['KTP', 'NPWP', 'NIB/SIUP', 'Rekening usaha', 'Foto lokasi'] },
    { id: 'emas', nama: "Tabungan Emas Livin'", kelompok: 'Funding', untuk: 'Nasabah yang ingin menabung emas', poin: ['Menabung emas mulai nominal kecil dari Livin'], tahap: ['Tertarik', 'Buka di Livin', 'Setoran pertama'], batasHari: [3, 2, 7], dokumen: ["Livin' aktif"] },
    { id: 'giro', nama: 'Giro', kelompok: 'Funding', untuk: 'Perusahaan & usaha', poin: ['Rekening operasional usaha', 'Cek/bilyet giro'], tahap: ['Kebutuhan', 'Dokumen', 'Pembukaan', 'Aktif', 'Saldo rutin'], batasHari: [3, 5, 3, 3, 30], dokumen: ['Akta pendirian', 'SK Kemenkumham', 'NIB', 'NPWP perusahaan', 'KTP pengurus'] },
    { id: 'tab-bisnis', nama: 'Tabungan Bisnis', kelompok: 'Funding', untuk: 'Pemilik usaha', poin: ['Tabungan untuk kebutuhan usaha'], tahap: ['Kebutuhan', 'Dokumen', 'Pembukaan', 'Aktif'], batasHari: [3, 5, 3, 7], dokumen: ['KTP', 'NPWP', 'NIB'] },
    { id: 'prioritas', nama: 'Mandiri Prioritas', kelompok: 'Funding', untuk: 'Nasabah dengan dana besar', poin: ['Layanan prioritas & relationship manager'], tahap: ['Kandidat', 'Penawaran', 'Penempatan dana', 'Aktif Prioritas'], batasHari: [7, 7, 14, 7], dokumen: ['KTP', 'NPWP'] },
    { id: 'kk', nama: 'Kartu Kredit', kelompok: 'Transaksi', untuk: 'Nasabah berpenghasilan tetap', poin: ['Belanja & cicilan'], tahap: ['Pengajuan', 'Verifikasi', 'Analisa', 'Disetujui', 'Kartu dicetak', 'Dikirim', 'Aktivasi'], batasHari: [1, 5, 7, 2, 5, 5, 3], dokumen: ['KTP', 'NPWP', 'Slip gaji / SPT'] },
    { id: 'program', nama: 'Program tabungan', kelompok: 'Funding', untuk: 'Nasabah perorangan', poin: ['Program tabungan berjalan (isi detail dari Pustaka produk)'], tahap: ['Tertarik', 'Pembukaan', 'Setoran rutin'], batasHari: [3, 3, 30], dokumen: ['KTP'] },
    { id: 'payroll', nama: 'Payroll perusahaan', kelompok: 'Funding', untuk: 'Perusahaan dengan karyawan', poin: ['Gaji karyawan lewat Mandiri', 'Karyawan dapat rekening & Livin'], tahap: ['Didata', 'Kenalan', 'Presentasi', 'Proposal', 'PKS', 'Payroll jalan'], batasHari: [7, 7, 7, 14, 14, 30], dokumen: ['Data perusahaan', 'Data karyawan', 'PKS'] },
];

/** Perkiraan tanggal hari raya (bisa dikoreksi di Pengaturan CRM — tanggal resmi bisa bergeser 1 hari). */
export const NAMA_HARI_RAYA: Record<string, string> = { idulfitri: 'Idulfitri', iduladha: 'Iduladha', natal: 'Natal', imlek: 'Imlek', nyepi: 'Nyepi', waisak: 'Waisak', tahunbaru: 'Tahun Baru' };
export const HARI_RAYA_AWAL: Record<string, string[]> = { natal: ['2026-12-25', '2027-12-25'], tahunbaru: ['2027-01-01', '2028-01-01'], imlek: ['2027-02-06'], nyepi: ['2027-03-08'], idulfitri: ['2027-03-10'], iduladha: ['2027-05-17'], waisak: ['2027-05-20'] };
const BAWAAN: DataCrm = { nasabah: [], peluang: [], proses: [], kunjungan: [], janji: [], produk: PRODUK_AWAL, event: [], usulan: [], gaya: { contoh: [], catatan: '' }, jarak: { prioritas: 14, aktif: 30, prospek: 7 }, hariRaya: HARI_RAYA_AWAL, bahan: {} };
export const idBaru = (p: string) => `${p}${Date.now().toString(36)}${crypto.randomBytes(2).toString('hex')}`;
const str = (v: any, n = 200) => (v == null ? undefined : String(v).replace(/\s+/g, ' ').trim().slice(0, n) || undefined);
const arr = (v: any, n = 40) => (Array.isArray(v) ? v.map((x) => String(x).trim().slice(0, 60)).filter(Boolean).slice(0, n) : []);
const num = (v: any) => (v === '' || v == null || !Number.isFinite(Number(v)) ? undefined : Number(v));
/** Saring angka panjang (rekening/KTP/kartu) dari teks bebas supaya tidak tersimpan di CRM. */
export const sensorAngka = (t?: string) => (t ? t.replace(/\b\d[\d .-]{9,}\d\b/g, '[angka disensor]') : t);

export class CrmStore {
    private file: string; private d: DataCrm;
    constructor(private dataDir: string) {
        this.file = path.join(dataDir, 'crm', 'crm.json');
        fs.mkdirSync(path.dirname(this.file), { recursive: true });
        try { this.d = { ...BAWAAN, ...JSON.parse(fs.readFileSync(this.file, 'utf8')) }; } catch { this.d = JSON.parse(JSON.stringify(BAWAAN)); }
        if (!this.d.produk?.length) this.d.produk = PRODUK_AWAL;
        if (!this.d.hariRaya) this.d.hariRaya = HARI_RAYA_AWAL;
        if (!this.d.bahan) this.d.bahan = {};
        if (!this.d.otoLog) this.d.otoLog = [];
        // Migrasi: segmen lama → kategori + prioritas.
        for (const n of this.d.nasabah) {
            if (!n.kategori) n.kategori = n.jenis === 'perorangan' ? 'individu' : 'pebisnis';
            if (n.prioritas === undefined) n.prioritas = n.segmen === 'prioritas';
            n.segmen = segmenDari(n);
        }
    }
    get data() { return this.d; }
    simpan() { const tmp = `${this.file}.tmp`; fs.writeFileSync(tmp, JSON.stringify(this.d)); fs.renameSync(tmp, this.file); }
    nasabah(id: string) { return this.d.nasabah.find((n) => n.id === id) || null; }
    olehJid(jid: string) { const num = jid.split('@')[0]; return this.d.nasabah.find((n) => n.jid === jid || (!!n.wa && n.wa.replace(/\D/g, '').replace(/^0/, '62') === num)) || null; }

    simpanNasabah(x: any): Nasabah {
        const lama = x.id ? this.nasabah(String(x.id)) : null;
        const now = Date.now();
        const wa = str(x.wa, 20)?.replace(/[^\d+]/g, '');
        const ada = (k: string) => x[k] !== undefined;
        const pakai = <T,>(k: string, f: () => T, awal: T): T => (ada(k) ? f() : (lama ? (lama as any)[k] : awal));
        const n: Nasabah = {
            ...(lama || { id: idBaru('n'), dibuat: now, hobi: [], keluarga: [], relasi: [], produk: [] } as any),
            nama: str(x.nama, 80) || lama?.nama || 'Tanpa nama',
            panggilan: pakai('panggilan', () => str(x.panggilan, 40), undefined),
            jenis: ['perorangan', 'usaha', 'perusahaan'].includes(x.jenis) ? x.jenis : lama?.jenis || 'perorangan',
            segmen: 'prospek',
            kategori: (['pebisnis', 'payroll', 'individu'].includes(x.kategori) ? x.kategori : lama?.kategori || (x.segmen === 'prioritas' || !x.jenis || x.jenis === 'perorangan' ? 'individu' : 'pebisnis')),
            prioritas: ada('prioritas') ? !!x.prioritas : lama ? !!lama.prioritas : x.segmen === 'prioritas',
            bidangUsaha: pakai('bidangUsaha', () => str(x.bidangUsaha, 80), undefined), kenalDari: pakai('kenalDari', () => str(x.kenalDari, 160), undefined), kenalLewat: pakai('kenalLewat', () => str(x.kenalLewat, 40), undefined),
            ringkasan: lama?.ringkasan,
            wa: pakai('wa', () => wa, undefined),
            jid: str(x.jid, 60) || (ada('wa') && wa ? `${wa.replace(/^\+/, '').replace(/^0/, '62')}@s.whatsapp.net` : lama?.jid || (wa ? `${wa.replace(/^\+/, '').replace(/^0/, '62')}@s.whatsapp.net` : undefined)),
            pekerjaan: pakai('pekerjaan', () => str(x.pekerjaan, 80), undefined), kantor: pakai('kantor', () => str(x.kantor, 80), undefined),
            ultah: pakai('ultah', () => (/^\d{4}-\d{2}-\d{2}$/.test(String(x.ultah || '')) ? String(x.ultah) : undefined), undefined),
            alamat: pakai('alamat', () => str(x.alamat, 200), undefined), lat: pakai('lat', () => num(x.lat), undefined), lng: pakai('lng', () => num(x.lng), undefined),
            foto: pakai('foto', () => str(x.foto, 80), undefined),
            hobi: pakai('hobi', () => arr(x.hobi), []),
            keluarga: Array.isArray(x.keluarga) ? x.keluarga.map((k: any) => ({ nama: str(k?.nama, 60) || '', hubungan: str(k?.hubungan, 30) || '', ultah: str(k?.ultah, 10), catatan: str(k?.catatan, 120) })).filter((k: Keluarga) => k.nama).slice(0, 20) : lama?.keluarga || [],
            relasi: Array.isArray(x.relasi) ? x.relasi.map((r: any) => ({ ke: str(r?.ke, 80) || '', jenis: str(r?.jenis, 30) || 'kenal' })).filter((r: Relasi) => r.ke).slice(0, 40) : lama?.relasi || [],
            produk: pakai('produk', () => arr(x.produk), []),
            catatan: pakai('catatan', () => sensorAngka(str(x.catatan, 3000)), undefined), minat: pakai('minat', () => arr(x.minat), undefined),
            sensitif: pakai('sensitif', () => sensorAngka(str(x.sensitif, 500)), undefined),
            gayaSapa: pakai('gayaSapa', () => str(x.gayaSapa, 120), undefined), otomatis: pakai('otomatis', () => !!x.otomatis, false),
            jamKunjung: pakai('jamKunjung', () => str(x.jamKunjung, 60), undefined),
            hariRaya: pakai('hariRaya', () => arr(x.hariRaya, 8).filter((h) => h in NAMA_HARI_RAYA), undefined),
            sejakNasabah: pakai('sejakNasabah', () => (/^\d{4}-\d{2}-\d{2}$/.test(String(x.sejakNasabah || '')) ? String(x.sejakNasabah) : undefined), lama ? undefined : new Date(now + 7 * 3600_000).toISOString().slice(0, 10)),
            tglNikah: pakai('tglNikah', () => (/^\d{4}-\d{2}-\d{2}$/.test(String(x.tglNikah || '')) ? String(x.tglNikah) : undefined), undefined),
            tglUsaha: pakai('tglUsaha', () => (/^\d{4}-\d{2}-\d{2}$/.test(String(x.tglUsaha || '')) ? String(x.tglUsaha) : undefined), undefined),
            kesukaan: pakai('kesukaan', () => str(x.kesukaan, 300), undefined),
            hadiah: pakai('hadiah', () => (Array.isArray(x.hadiah) ? x.hadiah.map((h: any) => ({ id: str(h?.id, 30) || idBaru('h'), tgl: str(h?.tgl, 10) || '', barang: str(h?.barang, 100) || '', catatan: str(h?.catatan, 200) })).filter((h: any) => h.barang).slice(-50) : []), undefined),
            ultahOtomatis: pakai('ultahOtomatis', () => !!x.ultahOtomatis, false), ultahKeluarga: pakai('ultahKeluarga', () => !!x.ultahKeluarga, false), riwayatUcapan: lama?.riwayatUcapan,
            terakhirChat: lama?.terakhirChat, terakhirKunjungan: lama?.terakhirKunjungan,
            diubah: now,
        };
        n.segmen = segmenDari(n);
        // Kenal lewat nasabah lain → otomatis tercatat sebagai relasi "direferensikan oleh".
        if (n.kenalLewat && this.nasabah(n.kenalLewat) && !n.relasi.some((r) => r.ke === n.kenalLewat)) n.relasi.push({ ke: n.kenalLewat, jenis: 'direferensikan oleh' });
        if (lama) Object.assign(lama, n); else this.d.nasabah.push(n);
        this.simpan();
        return n;
    }
    hapusNasabah(id: string) {
        this.d.nasabah = this.d.nasabah.filter((n) => n.id !== id);
        for (const k of ['peluang', 'proses', 'kunjungan', 'usulan'] as const) (this.d as any)[k] = (this.d as any)[k].filter((x: any) => x.nasabahId !== id);
        this.d.janji = this.d.janji.filter((j) => j.nasabahId !== id);
        for (const n of this.d.nasabah) n.relasi = n.relasi.filter((r) => r.ke !== id);
        this.simpan();
    }
    simpanPeluang(x: any): Peluang {
        const lama = x.id ? this.d.peluang.find((p) => p.id === x.id) : null;
        const tahap: TahapPeluang = ['prospek', 'dihubungi', 'presentasi', 'negosiasi', 'closing', 'batal'].includes(x.tahap) ? x.tahap : lama?.tahap || 'prospek';
        const p: Peluang = { ...(lama || { id: idBaru('p'), dibuat: Date.now() } as any), nasabahId: String(x.nasabahId || lama?.nasabahId), produk: str(x.produk, 60) || lama?.produk || '', tahap, nilai: num(x.nilai) ?? lama?.nilai, catatan: x.catatan !== undefined ? sensorAngka(str(x.catatan, 500)) : lama?.catatan, alasan: x.alasan !== undefined ? str(x.alasan, 200) : lama?.alasan, diubah: Date.now() };
        if (!this.nasabah(p.nasabahId)) throw new Error('Nasabah tidak ditemukan.');
        if (lama) Object.assign(lama, p); else this.d.peluang.push(p);
        // Closing → produk otomatis tercatat dimiliki nasabah.
        if (tahap === 'closing') { const n = this.nasabah(p.nasabahId)!; if (!n.produk.includes(p.produk)) n.produk.push(p.produk); if (!n.sejakNasabah) n.sejakNasabah = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10); }
        this.simpan(); return p;
    }
    mulaiProses(nasabahId: string, produkId: string, catatan?: string): Proses {
        const pr = this.d.produk.find((p) => p.id === produkId || p.nama === produkId);
        if (!pr) throw new Error('Produk tidak ditemukan.');
        if (!this.nasabah(nasabahId)) throw new Error('Nasabah tidak ditemukan.');
        const x: Proses = { id: idBaru('r'), nasabahId, produk: pr.nama, tahap: 0, tahapList: [...pr.tahap], batasHari: [...pr.batasHari], dokumen: Object.fromEntries(pr.dokumen.map((d) => [d, false])), mulai: Date.now(), riwayat: [{ tahap: 0, at: Date.now() }], catatan: sensorAngka(str(catatan, 300)) };
        this.d.proses.push(x); this.simpan(); return x;
    }
    ubahProses(id: string, x: any): Proses {
        const p = this.d.proses.find((r) => r.id === id); if (!p) throw new Error('Proses tidak ditemukan.');
        if (x.tahap !== undefined) { const t = Math.max(0, Math.min(p.tahapList.length - 1, Number(x.tahap))); if (t !== p.tahap) { p.tahap = t; p.riwayat.push({ tahap: t, at: Date.now() }); } if (t === p.tahapList.length - 1 && x.selesai !== false) p.selesai = Date.now(); else delete p.selesai; }
        if (x.dokumen && typeof x.dokumen === 'object') for (const [k, v] of Object.entries(x.dokumen)) if (k in p.dokumen) p.dokumen[k] = !!v;
        if (x.catatan !== undefined) p.catatan = sensorAngka(str(x.catatan, 300));
        if (x.hapus) this.d.proses = this.d.proses.filter((r) => r.id !== id);
        this.simpan(); return p;
    }
    /** Hari berjalan di tahap sekarang & apakah lewat batas. */
    statusProses(p: Proses) {
        const sejak = p.riwayat[p.riwayat.length - 1]?.at || p.mulai;
        const hari = Math.floor((Date.now() - sejak) / 86400_000), batas = p.batasHari[p.tahap] ?? 7;
        return { hari, batas, lewat: !p.selesai && hari > batas };
    }
    tambahKunjungan(x: any): Kunjungan {
        const n = this.nasabah(String(x.nasabahId)); if (!n) throw new Error('Nasabah tidak ditemukan.');
        const k: Kunjungan = { id: idBaru('k'), nasabahId: n.id, at: Number(x.at) || Date.now(), lat: num(x.lat), lng: num(x.lng), catatan: sensorAngka(str(x.catatan, 2000)), foto: arr(x.foto, 12), hasil: str(x.hasil, 200) };
        this.d.kunjungan.push(k);
        n.terakhirKunjungan = Math.max(n.terakhirKunjungan || 0, k.at);
        if (k.lat != null && n.lat == null && x.simpanLokasi) { n.lat = k.lat; n.lng = k.lng; }
        this.simpan(); return k;
    }
    simpanJanji(x: any): Janji {
        const lama = x.id ? this.d.janji.find((j) => j.id === x.id) : null;
        if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(String(x.mulai || lama?.mulai))) throw new Error('Waktu janji tidak valid.');
        const n = x.nasabahId ? this.nasabah(String(x.nasabahId)) : null;
        const j: Janji = { ...(lama || { id: idBaru('j') } as any), nasabahId: n?.id ?? lama?.nasabahId, judul: str(x.judul, 120) || lama?.judul || (n ? `Ketemu ${n.panggilan || n.nama}` : 'Janji'), mulai: String(x.mulai || lama?.mulai), menit: Math.min(600, Math.max(15, Number(x.menit) || lama?.menit || 60)), tempat: x.tempat !== undefined ? str(x.tempat, 150) : lama?.tempat ?? n?.alamat, lat: num(x.lat) ?? lama?.lat ?? n?.lat, lng: num(x.lng) ?? lama?.lng ?? n?.lng, status: (['rencana', 'selesai', 'batal'].includes(x.status) ? x.status : lama?.status || 'rencana'), catatan: x.catatan !== undefined ? str(x.catatan, 300) : lama?.catatan, dariChat: x.dariChat ?? lama?.dariChat };
        if (lama) Object.assign(lama, j); else this.d.janji.push(j);
        this.simpan(); return j;
    }
    simpanProduk(x: any): Produk {
        const lama = x.id ? this.d.produk.find((p) => p.id === x.id) : null;
        const tahap = x.tahap !== undefined ? arr(x.tahap, 12) : lama?.tahap || ['Mulai', 'Selesai'];
        const p: Produk = { ...(lama || { id: idBaru('pr') } as any), nama: str(x.nama, 60) || lama?.nama || 'Produk', kelompok: str(x.kelompok, 30) || lama?.kelompok || 'Funding', untuk: str(x.untuk, 150) ?? lama?.untuk ?? '', poin: x.poin !== undefined ? arr(x.poin, 15) : lama?.poin || [], tahap, batasHari: tahap.map((_, i) => Math.max(1, Number(x.batasHari?.[i] ?? lama?.batasHari?.[i] ?? 7))), dokumen: x.dokumen !== undefined ? arr(x.dokumen, 15) : lama?.dokumen || [], larangan: x.larangan !== undefined ? arr(x.larangan, 15) : lama?.larangan, faq: Array.isArray(x.faq) ? x.faq.map((f: any) => ({ q: str(f?.q, 200) || '', a: str(f?.a, 800) || '', otomatis: !!f?.otomatis })).filter((f: any) => f.q && f.a).slice(0, 30) : lama?.faq };
        if (lama) Object.assign(lama, p); else this.d.produk.push(p);
        this.simpan(); return p;
    }
    simpanEvent(x: any): Event {
        const lama = x.id ? this.d.event.find((e) => e.id === x.id) : null;
        const e: Event = { ...(lama || { id: idBaru('e'), dibuat: Date.now(), undangan: {} } as any), judul: str(x.judul, 100) || lama?.judul || 'Event', tanggal: str(x.tanggal, 16) || lama?.tanggal || '', tempat: x.tempat !== undefined ? str(x.tempat, 150) : lama?.tempat, kuota: num(x.kuota) ?? lama?.kuota, saring: x.saring || lama?.saring || {}, catatan: x.catatan !== undefined ? str(x.catatan, 500) : lama?.catatan };
        if (x.undangan && typeof x.undangan === 'object') for (const [k, v] of Object.entries(x.undangan)) { if (v === null) delete e.undangan[k]; else if (['diundang', 'ikut', 'tidak', 'hadir'].includes(String(v))) e.undangan[k] = v as any; }
        if (lama) Object.assign(lama, e); else this.d.event.push(e);
        this.simpan(); return e;
    }
    tambahUsulan(u: Omit<Usulan, 'id' | 'at'>) {
        // Jangan dobel: usulan sama (jenis+ringkas) untuk nasabah sama.
        if (this.d.usulan.some((x) => x.nasabahId === u.nasabahId && x.jenis === u.jenis && x.ringkas === u.ringkas)) return;
        this.d.usulan.push({ ...u, id: idBaru('u'), at: Date.now() });
        this.d.usulan = this.d.usulan.slice(-300);
        this.simpan();
    }
    /** Contoh gaya chat Pak Rico (pesan yang benar-benar dikirim). */
    catatGaya(kirim: string, usul?: string) {
        const k = String(kirim || '').trim(); if (!k) return;
        if (this.d.gaya.contoh.slice(-5).some((c) => c.kirim === sensorAngka(k.slice(0, 500)))) return;
        this.d.gaya.contoh.push({ kirim: sensorAngka(k.slice(0, 500))!, usul: usul ? usul.slice(0, 500) : undefined, at: Date.now() });
        this.d.gaya.contoh = this.d.gaya.contoh.slice(-120);
        this.simpan();
    }
    sentuhChat(nasabahId: string, at: number) { const n = this.nasabah(nasabahId); if (n && (n.terakhirChat || 0) < at) { n.terakhirChat = at; this.simpan(); } }
}

/** Jarak garis lurus (km). */
export function jarakKm(a: { lat?: number; lng?: number }, b: { lat?: number; lng?: number }): number | null {
    if (a.lat == null || a.lng == null || b.lat == null || b.lng == null) return null;
    const R = 6371, rad = (x: number) => (x * Math.PI) / 180;
    const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
}
/** Perkiraan waktu tempuh dalam kota (menit): jarak jalan ≈ 1,4× garis lurus, rata-rata 25 km/jam, +5 menit parkir. */
export const menitTempuh = (km: number | null) => (km == null ? null : Math.round((km * 1.4) / 25 * 60 + 5));
