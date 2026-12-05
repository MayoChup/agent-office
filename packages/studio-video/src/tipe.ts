/**
 * Resep video konten: SATU bentuk data yang dipakai pratinjau di tampilan (HP/laptop) dan render di Agen Studio.
 * Semua waktu dalam DETIK. Tanpa data waktu dari pekerja (suara asli), durasi diperkirakan dari jumlah kata.
 */
export type Rasio = '9:16' | '16:9' | '4:5' | '1:1';
export type GayaVideo = 'animasi' | 'wajah';
/** penuh = gambar layar penuh · popup = kartu melayang · bagi = separuh atas (wajah tetap di bawah) · latar = latar samar di belakang teks */
export type PosisiGambar = 'penuh' | 'popup' | 'bagi' | 'latar';

export interface Media { url: string; kredit?: string; lisensi?: string }
export interface GambarV { id: string; media: Media; posisi: PosisiGambar; /** detik sejak adegan mulai */ mulai: number; durasi: number }
/** Elemen visual pendukung di tengah adegan (diisi AI dari naskah — angka/isi harus ada di narasi). */
export type VisualV =
    | { jenis: 'angka'; nilai: number; awalan?: string; akhiran?: string; label?: string }
    | { jenis: 'daftar'; butir: string[] }
    | { jenis: 'banding'; kiri: { judul: string; isi?: string }; kanan: { judul: string; isi?: string } }
    | { jenis: 'grafik'; label: string[]; nilai: number[]; satuan?: string }
    | { jenis: 'kutipan'; teks: string; oleh?: string };
export interface AdeganV {
    id: string;
    /** yang diucapkan (voice over) */
    narasi: string;
    /** teks besar di layar (kata kunci), boleh kosong */
    teksLayar: string;
    /** emoji/ikon besar opsional untuk gaya animasi */
    ikon?: string;
    gambar: GambarV[];
    /** deskripsi efek suara di awal adegan, mis. "whoosh cepat" (dibuat pekerja) */
    sfx?: string;
    /** kata yang disorot warna aksen */
    sorot?: string[];
    /** visual pendukung (angka bergerak, daftar, perbandingan, grafik, kutipan) */
    visual?: VisualV | null;
}
export interface WaktuAdegan { mulai: number; durasi: number }
export interface KataV { teks: string; dari: number; sampai: number }
/** Gaya visual animasi. Gaya konten berbasis gambar (kartun 3D, clay, anime) memakai 'standar' + gambar ilustrasi bergaya itu. */
export type Tampilan = 'standar' | 'kinetik' | 'motion2d' | 'papantulis' | 'kolase';
export const TAMPILAN: Tampilan[] = ['standar', 'kinetik', 'motion2d', 'papantulis', 'kolase'];
export interface Tema {
    latar: string; latar2: string; teks: string; aksen: string;
    /** URL berkas .ttf (dari server kantor) — kosong = font sistem */
    fontUrl?: string; fontNama?: string;
}
export interface Caption { aktif: boolean; gaya: 'sorot' | 'pop' | 'bersih'; posisi: 'bawah' | 'tengah' }

export interface PropsVideo {
    judul: string;
    gaya: GayaVideo;
    rasio: Rasio;
    fps: number;
    adegan: AdeganV[];
    /** waktu nyata per adegan (dari pekerja, setelah suara dibuat) */
    waktu?: WaktuAdegan[] | null;
    /** caption per kata (dari whisper.cpp) — waktu absolut */
    kata?: KataV[] | null;
    /** voice over utuh */
    suara?: Media | null;
    /** video wajah (sudah dipotong jedanya) — gaya 'wajah' */
    rekaman?: Media | null;
    musik?: (Media & { volume: number }) | null;
    sfx?: Array<{ url: string; detik: number; volume?: number }> | null;
    caption: Caption;
    tema: Tema;
    /** gaya visual animasi (dari pilihan gaya konten) — kosong = standar */
    tampilan?: Tampilan;
    /** tanpa suara: teks & musik saja (narasi tampil sebagai teks, lama adegan = waktu baca) */
    bisu?: boolean;
    /** gaya wajah dengan suara AI: suara rekaman dimatikan, narasi AI di atasnya */
    rekamanBisu?: boolean;
    /** ajakan penutup (2 detik terakhir) */
    akhir?: { teks: string } | null;
}

export const UKURAN: Record<Rasio, { w: number; h: number }> = {
    '9:16': { w: 1080, h: 1920 }, '16:9': { w: 1920, h: 1080 }, '4:5': { w: 1080, h: 1350 }, '1:1': { w: 1080, h: 1080 }
};
export const TEMA_BAWAAN: Tema = { latar: '#0f172a', latar2: '#1e3a8a', teks: '#ffffff', aksen: '#facc15' };
