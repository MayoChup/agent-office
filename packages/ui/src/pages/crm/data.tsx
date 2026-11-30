import React, { useEffect, useState } from 'react';
import { apiBlob, apiPost } from '../../kantor/connection';
import { Ikon } from '../../components/Ikon';

export type Segmen = 'prioritas' | 'aktif' | 'prospek';
export const NAMA_HARI_RAYA: Record<string, string> = { idulfitri: 'Idulfitri', iduladha: 'Iduladha', natal: 'Natal', imlek: 'Imlek', nyepi: 'Nyepi', waisak: 'Waisak', tahunbaru: 'Tahun Baru' };
export const tglPanjang = (t?: string) => (t ? new Date(`${t.slice(0, 10)}T12:00:00`).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }) : '–');
export type Kategori = 'pebisnis' | 'payroll' | 'individu';
export const KATEGORI: Record<Kategori, string> = { pebisnis: 'Pebisnis', payroll: 'Payroll', individu: 'Individu' };
/** Kelompok untuk saringan: Prioritas bisa bersamaan dengan kategori lain. */
export type Kelompok = Kategori | 'prioritas';
export const KELOMPOK: Array<{ k: Kelompok; label: string }> = [{ k: 'prioritas', label: 'Prioritas' }, { k: 'pebisnis', label: 'Pebisnis' }, { k: 'payroll', label: 'Payroll' }, { k: 'individu', label: 'Individu' }];
export const masukKelompok = (n: { kategori: Kategori; prioritas: boolean }, k: Kelompok) => (k === 'prioritas' ? n.prioritas : n.kategori === k);
export interface Keluarga { nama: string; hubungan: string; ultah?: string; catatan?: string }
export interface Kontak { hChat: number | null; hKunjung: number | null; chat: 'hijau' | 'kuning' | 'merah'; kunjung: 'hijau' | 'kuning' | 'merah'; batas: number }
export interface Nasabah {
    id: string; nama: string; panggilan?: string; jenis: 'perorangan' | 'usaha' | 'perusahaan'; segmen: Segmen; wa?: string; jid?: string;
    kategori: Kategori; prioritas: boolean; ultahOtomatis?: boolean; ultahKeluarga?: boolean; riwayatUcapan?: Array<{ tahun: number; untuk: string; teks: string; at: number; cara: 'otomatis' | 'draf' | 'kartu' }>;
    hariRaya?: string[]; sejakNasabah?: string; tglNikah?: string; tglUsaha?: string; kesukaan?: string; hadiah?: Array<{ id: string; tgl: string; barang: string; catatan?: string }>; bidangUsaha?: string; kenalDari?: string; kenalLewat?: string; ringkasan?: { teks: string; at: number; sampai: string };
    pekerjaan?: string; kantor?: string; ultah?: string; alamat?: string; lat?: number; lng?: number; foto?: string;
    hobi: string[]; keluarga: Keluarga[]; relasi: Array<{ ke: string; jenis: string }>; produk: string[]; catatan?: string; minat?: string[]; sensitif?: string;
    gayaSapa?: string; otomatis?: boolean; jamKunjung?: string; terakhirChat?: number; terakhirKunjungan?: number; kontak: Kontak;
    brankas: { ktp?: string; norek: string[]; setuju: boolean } | null;
}
export type TahapPeluang = 'prospek' | 'dihubungi' | 'presentasi' | 'negosiasi' | 'closing' | 'batal';
export interface Peluang { id: string; nasabahId: string; produk: string; tahap: TahapPeluang; nilai?: number; catatan?: string; diubah: number; alasan?: string }
export interface Proses { id: string; nasabahId: string; produk: string; tahap: number; tahapList: string[]; batasHari: number[]; dokumen: Record<string, boolean>; mulai: number; riwayat: Array<{ tahap: number; at: number }>; catatan?: string; selesai?: number; status: { hari: number; batas: number; lewat: boolean } }
export interface Kunjungan { id: string; nasabahId: string; at: number; catatan?: string; foto: string[]; hasil?: string }
export interface Janji { id: string; nasabahId?: string; judul: string; mulai: string; menit: number; tempat?: string; lat?: number; lng?: number; status: 'rencana' | 'selesai' | 'batal'; catatan?: string; dariChat?: boolean }
export interface Produk { id: string; nama: string; kelompok: string; untuk: string; poin: string[]; tahap: string[]; batasHari: number[]; dokumen: string[]; larangan?: string[]; faq?: Array<{ q: string; a: string; otomatis?: boolean }> }
export interface EventCrm { id: string; judul: string; tanggal: string; tempat?: string; kuota?: number; saring: { hobi?: string[]; segmen?: string[] }; undangan: Record<string, 'diundang' | 'ikut' | 'tidak' | 'hadir'>; catatan?: string }
export interface Usulan { id: string; nasabahId: string; jenis: string; isi: any; ringkas: string; dari: string; at: number }
export interface OtoLog { id: string; nasabahId: string; at: number; jenis: string; ringkas: string }
export interface DataCrm { otoLog?: OtoLog[]; nasabah: Nasabah[]; peluang: Peluang[]; proses: Proses[]; kunjungan: Kunjungan[]; janji: Janji[]; produk: Produk[]; event: EventCrm[]; usulan: Usulan[]; jarak: Record<Segmen, number>; hariRaya: Record<string, string[]>; gaya: { catatan: string; jumlahContoh: number }; waTersambung: boolean; pinBrankas: boolean }

export const TAHAP: Array<{ k: TahapPeluang; label: string }> = [{ k: 'prospek', label: 'Prospek' }, { k: 'dihubungi', label: 'Dihubungi' }, { k: 'presentasi', label: 'Presentasi' }, { k: 'negosiasi', label: 'Negosiasi' }, { k: 'closing', label: 'Closing' }];
export const SEGMEN: Record<Segmen, string> = { prioritas: 'Prioritas', aktif: 'Pebisnis & payroll', prospek: 'Individu' };
export function LabelKelompok({ n }: { n: { kategori: Kategori; prioritas: boolean } }) {
    return <>{n.prioritas && <em className="cr-seg prio">Prioritas</em>}<em className={`cr-seg ${n.kategori}`}>{KATEGORI[n.kategori] || 'Individu'}</em></>;
}
export const JENIS: Record<Nasabah['jenis'], string> = { perorangan: 'Perorangan', usaha: 'Usaha / merchant', perusahaan: 'Perusahaan' };
export const rp = (n?: number) => (n == null ? '–' : `Rp${Math.round(n).toLocaleString('id-ID')}`);
export const rpRingkas = (n?: number) => (n == null ? '' : n >= 1e9 ? `Rp${(n / 1e9).toLocaleString('id-ID', { maximumFractionDigits: 1 })} M` : n >= 1e6 ? `Rp${(n / 1e6).toLocaleString('id-ID', { maximumFractionDigits: 1 })} jt` : rp(n));
export const hariWib = (t = Date.now()) => new Date(t + 7 * 3600_000).toISOString().slice(0, 10);
export const jamDari = (iso: string) => iso.slice(11, 16).replace(':', '.');
export function tglPendek(iso: string) { const d = new Date(`${iso.slice(0, 10)}T12:00:00`); return d.toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric', month: 'short' }); }
export function sejak(t?: number) {
    if (!t) return 'belum pernah';
    const h = Math.floor((Date.now() - t) / 86400_000);
    return h <= 0 ? 'hari ini' : h === 1 ? 'kemarin' : h < 30 ? `${h} hari lalu` : h < 365 ? `${Math.floor(h / 30)} bulan lalu` : `${Math.floor(h / 365)} tahun lalu`;
}
export const waktuChat = (t: number) => { const d = new Date(t); return hariWib(t) === hariWib() ? d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) : d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' }); };
export const inisial = (n: string) => n.split(/\s+/).filter(Boolean).slice(0, 2).map((x) => x[0]).join('').toUpperCase() || '?';

/** Foto nasabah (diambil lewat token, disimpan sebagai URL objek). */
const cacheFoto = new Map<string, string>();
export function useFoto(id?: string) {
    const [url, setUrl] = useState<string | null>(() => (id ? cacheFoto.get(id) || null : null));
    useEffect(() => {
        if (!id) { setUrl(null); return; }
        if (cacheFoto.has(id)) { setUrl(cacheFoto.get(id)!); return; }
        let hidup = true;
        apiBlob(`/api/kantor/crm/foto/${id}`).then((b) => { const u = URL.createObjectURL(b); cacheFoto.set(id, u); if (hidup) setUrl(u); }).catch(() => undefined);
        return () => { hidup = false; };
    }, [id]);
    return url;
}
export function Avatar({ n, size = 40 }: { n: { nama: string; foto?: string | null; segmen?: Segmen | null }; size?: number }) {
    const url = useFoto(n.foto || undefined);
    return (
        <span className={`cr-av ${n.segmen === 'prioritas' ? 'prio' : ''}`} style={{ width: size, height: size, fontSize: Math.round(size * 0.38) }}>
            {url ? <img src={url} alt="" /> : inisial(n.nama)}
        </span>
    );
}
export function TitikKontak({ k, jenis = 'chat' }: { k?: Kontak; jenis?: 'chat' | 'kunjung' }) {
    if (!k) return null;
    const t = jenis === 'chat' ? k.chat : k.kunjung, h = jenis === 'chat' ? k.hChat : k.hKunjung;
    return <span className={`cr-titik ${t}`} title={`${jenis === 'chat' ? 'Terakhir chat' : 'Terakhir dikunjungi'}: ${h == null ? 'belum pernah' : `${h} hari lalu`}`} />;
}

/** Kecilkan foto di HP sebelum dikirim (±1280px, JPEG 0,75 ≈ 200–400 KB). */
export async function unggahFoto(file: File): Promise<string> {
    const bmp = await createImageBitmap(file);
    const skala = Math.min(1, 1280 / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas'); c.width = Math.round(bmp.width * skala); c.height = Math.round(bmp.height * skala);
    c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
    const data = c.toDataURL('image/jpeg', 0.75);
    const r = await apiPost<{ id: string }>('/api/kantor/crm/foto', { data });
    return r.id;
}
export function TombolFoto({ onFoto, label = 'Foto', kamera = true }: { onFoto: (id: string) => void; label?: string; kamera?: boolean }) {
    const [busy, setBusy] = useState(false);
    return (
        <label className={`btn cr-foto-btn ${busy ? 'busy' : ''}`}>
            <Ikon n="image" /> {busy ? 'Mengunggah…' : label}
            <input type="file" accept="image/*" capture={kamera ? 'environment' : undefined} hidden onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; setBusy(true); try { onFoto(await unggahFoto(f)); } catch (er: any) { alert(er?.message || er); } setBusy(false); e.target.value = ''; }} />
        </label>
    );
}
/** Di dalam alat samping chat, Lembar tampil menyatu dengan halaman (bukan pop-up). */
export const LembarMenyatu = React.createContext(false);
export function Lembar({ judul, onTutup, children, lebar, kaki }: { judul: React.ReactNode; onTutup: () => void; children: React.ReactNode; lebar?: boolean; kaki?: React.ReactNode }) {
    const menyatu = React.useContext(LembarMenyatu);
    if (menyatu) return <div className="cr-menyatu"><div className="cr-lembar-isi">{children}</div>{kaki && <div className="cr-lembar-kaki">{kaki}</div>}</div>;
    return (
        <div className="k-sheet" onClick={onTutup}>
            <div className={`k-sheet-in cr-lembar ${lebar ? 'lebar' : ''}`} onClick={(e) => e.stopPropagation()}>
                <div className="k-sheet-h"><b>{judul}</b><button onClick={onTutup} aria-label="Tutup"><Ikon n="circle-x" /></button></div>
                <div className="cr-lembar-isi">{children}</div>
                {kaki && <div className="cr-lembar-kaki">{kaki}</div>}
            </div>
        </div>
    );
}
export function Kosong({ ikon, judul, teks, aksi }: { ikon: string; judul: string; teks?: string; aksi?: React.ReactNode }) {
    return <div className="cr-kosong"><span><Ikon n={ikon} size={22} /></span><b>{judul}</b>{teks && <p>{teks}</p>}{aksi}</div>;
}

/** Teks pesan untuk tampilan: share-loc jadi kalimat biasa. */
export const teksPesan = (t: string) => t.replace(/^\[lokasi (-?[\d.]+),(-?[\d.]+)\]$/, 'Membagikan lokasi');
