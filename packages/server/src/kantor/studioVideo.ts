/**
 * Studio Video: dari naskah konten → proyek video (adegan, gambar ilustrasi, musik, efek suara) → render di PERANGKAT
 * Pak Rico (Agen Studio di PC/laptop) atau di VPS sebagai cadangan → MP4 masuk ke konten dengan status "Siap tinjau".
 * Tetap tidak ada yang diunggah ke platform sebelum Pak Rico menekan "Setujui".
 *
 * Bentuk resep (PropsVideo) sama dengan packages/studio-video/src/tipe.ts — salinan tipe di sini karena server
 * dikompilasi terpisah (rootDir src). Ubah keduanya bersamaan.
 *
 * Pekerja (Agen Studio) memanggil /api/kantor/studio-agen/* dengan header "X-Agen: <token>" (didapat saat menyambung
 * dengan kode 6 angka dari halaman Konten). Token disimpan sebagai hash; tidak pernah ditampilkan lagi.
 */
import { mulaiBerat, selesaiBerat } from './bebanBerat';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { spawn, execFile, type ChildProcess } from 'child_process';
import express, { type Express, type RequestHandler, type Request, type Response } from 'express';
import type { Berkas } from './berkas';
import type { Papan } from './papan';
import type { Konten } from './sosmed';

/* ── Tipe resep (salinan dari studio-video/src/tipe.ts) ── */
export type Rasio = '9:16' | '16:9' | '4:5' | '1:1';
export type GayaVideo = 'animasi' | 'wajah';
export type PosisiGambar = 'penuh' | 'popup' | 'bagi' | 'latar';
/** Gaya gambar 2D: ilustrasi digambar AI per adegan (teknik animation-styles, MIT). Sama dengan studio-video/src/tipe.ts. */
export const KULIT_ID = ['papan-putih', 'papan-kapur', 'coretan', 'blueprint', 'pensil', 'krayon', 'satu-garis', 'flat', 'guntingan', 'stiker', 'diagram', 'film-bisu', 'berita-lama', 'hologram', 'memphis'] as const;
export type Tampilan = 'standar' | 'kinetik' | 'motion2d' | 'papantulis' | 'kolase' | typeof KULIT_ID[number];
const TAMPILAN: Tampilan[] = ['standar', 'kinetik', 'motion2d', 'papantulis', 'kolase', ...KULIT_ID];
const adaKulit = (v?: string) => !!v && (KULIT_ID as readonly string[]).includes(v);
const NAMA_KULIT: Record<string, string> = { 'papan-putih': 'whiteboard (spidol hitam, lalu diwarnai)', 'papan-kapur': 'papan kapur hijau (kapur warna)', coretan: 'coretan pulpen biru di buku bergaris', blueprint: 'gambar teknik blueprint (garis putih)', pensil: 'sketsa pensil', krayon: 'krayon anak', 'satu-garis': 'satu garis putih tanpa isian', flat: 'flat vector cerah tanpa garis tepi', guntingan: 'guntingan kertas berwarna', stiker: 'stiker berbingkai putih', diagram: 'diagram kapur di papan navy', 'film-bisu': 'film bisu sepia', 'berita-lama': 'siaran berita hitam-putih', hologram: 'hologram neon cyan', memphis: 'Memphis 80-an pastel' };
/** Resep ilustrasi dari AI → dibersihkan (hanya bentuk & angka; path hanya perintah SVG yang sah). */
export function bersihIlustrasi(x: any): any {
    const el = Array.isArray(x?.elemen) ? x.elemen : null; if (!el) return null;
    const n = (v: any, a = -200, b = 1200) => { const z = Number(v); return Number.isFinite(z) ? Math.max(a, Math.min(b, Math.round(z * 10) / 10)) : undefined; };
    const w = (v: any) => { const t = String(v ?? '').trim(); return /^#[0-9a-f]{3,8}$/i.test(t) || ['utama', 'kedua', 'aksen', 'gelap', 'terang', 'hijau', 'merah', 'kulit', 'none'].includes(t) ? t : undefined; };
    const B = ['path', 'lingkaran', 'kotak', 'garis', 'panah', 'teks'], M = ['gambar', 'pop', 'geser', 'naik', 'tumbuh', 'pudar'], L = ['goyang', 'denyut', 'putar', 'melayang'];
    const hasil = el.slice(0, 18).map((e: any) => {
        if (!e || !B.includes(e.b)) return null;
        const o: any = { b: e.b, x: n(e.x), y: n(e.y), x2: n(e.x2), y2: n(e.y2), w: n(e.w, 0, 1200), h: n(e.h, 0, 1200), r: n(e.r, 0, 600), isi: w(e.isi), garis: w(e.garis), tebal: n(e.tebal, 0.2, 4),
            masuk: M.includes(e.masuk) ? e.masuk : undefined, mulai: n(e.mulai, 0, 0.85), lalu: L.includes(e.lalu) ? e.lalu : undefined };
        if (e.b === 'path') { const d = String(e.d || '').trim(); if (!d || d.length > 2400 || !/^[MmLlHhVvCcSsQqTtAaZz0-9\s,.\-e]+$/.test(d)) return null; o.d = d; }
        if (e.b === 'teks') { o.teks = String(e.teks || '').replace(/[<>]/g, '').slice(0, 26); o.ukuran = n(e.ukuran, 20, 160); if (!o.teks) return null; }
        Object.keys(o).forEach((k) => o[k] === undefined && delete o[k]);
        return o;
    }).filter(Boolean);
    return hasil.length >= 2 ? { elemen: hasil } : null;
}
/** Gaya konten (kalender) → gaya video studio. Gaya berbasis gambar (kartun 3D, clay, anime, buatan sendiri) = standar + ilustrasi bergaya itu. */
export function dariGayaKonten(id: string): { gaya: GayaVideo; tampilan: Tampilan } {
    if (id === 'real') return { gaya: 'wajah', tampilan: 'standar' };
    return { gaya: 'animasi', tampilan: (TAMPILAN as string[]).includes(id) ? (id as Tampilan) : 'standar' };
}
const FONT_TAMPILAN: Partial<Record<Tampilan, string>> = { kinetik: 'ArchivoBlack', papantulis: 'Caveat', kolase: 'Syne', motion2d: 'Outfit', 'papan-putih': 'Caveat', 'papan-kapur': 'Caveat', coretan: 'Caveat', blueprint: 'SpaceMono-Bold', pensil: 'Caveat', krayon: 'Caveat', 'satu-garis': 'Syne', flat: 'Outfit', guntingan: 'Fraunces', stiker: 'Unbounded', diagram: 'Caveat', 'film-bisu': 'BodoniModa', 'berita-lama': 'SpaceMono-Bold', hologram: 'SpaceMono-Bold', memphis: 'Unbounded' };
/** ref: "berkas:<path di Berkas>" atau URL https */
export interface MediaRef { ref: string; kredit?: string; lisensi?: string; judul?: string }
export interface GambarP { id: string; media: MediaRef; posisi: PosisiGambar; mulai: number; durasi: number }
export interface AdeganP { id: string; narasi: string; teksLayar: string; ikon?: string; gambar: GambarP[]; sfx?: string; sorot?: string[]; kueri?: string; visual?: any; ilustrasi?: any }
/** Visual pendukung dari AI/editor — dibersihkan. Angka & nilai grafik WAJIB ada di narasi (tidak boleh dikarang). */
export function bersihVisual(v: any, narasi: string): any {
    if (!v || typeof v !== 'object') return null;
    const t = (x: any, n: number) => String(x ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
    const angkaDi = (n: number) => { const s = narasi.replace(/(\d)[.](?=\d{3}\b)/g, '$1'); return new RegExp(`(^|[^\\d])${String(n).replace('.', '[.,]')}([^\\d]|$)`).test(s); };
    if (v.jenis === 'angka') { const n = Number(String(v.nilai).replace(',', '.')); return Number.isFinite(n) && angkaDi(n) ? { jenis: 'angka', nilai: n, awalan: t(v.awalan, 6) || undefined, akhiran: t(v.akhiran, 14) || undefined, label: t(v.label, 50) || undefined } : null; }
    if (v.jenis === 'daftar') { const b = (Array.isArray(v.butir) ? v.butir : []).map((x: any) => t(x, 40)).filter(Boolean).slice(0, 5); return b.length >= 2 ? { jenis: 'daftar', butir: b } : null; }
    if (v.jenis === 'banding') { const k = { judul: t(v.kiri?.judul, 28), isi: t(v.kiri?.isi, 60) || undefined }, n = { judul: t(v.kanan?.judul, 28), isi: t(v.kanan?.isi, 60) || undefined }; return k.judul && n.judul ? { jenis: 'banding', kiri: k, kanan: n } : null; }
    if (v.jenis === 'grafik') {
        const nilai = (Array.isArray(v.nilai) ? v.nilai : []).map((x: any) => Number(String(x).replace(',', '.'))).slice(0, 6), label = (Array.isArray(v.label) ? v.label : []).map((x: any) => t(x, 16)).slice(0, nilai.length);
        return nilai.length >= 2 && label.length === nilai.length && nilai.every((x: number) => Number.isFinite(x) && angkaDi(x)) ? { jenis: 'grafik', label, nilai, satuan: t(v.satuan, 8) || undefined } : null;
    }
    if (v.jenis === 'kutipan') { const q = t(v.teks, 120); return q ? { jenis: 'kutipan', teks: q, oleh: t(v.oleh, 40) || undefined } : null; }
    return null;
}
export interface TemaP { latar: string; latar2: string; teks: string; aksen: string; font: string }
export interface RenderSt {
    id: string; status: 'antre' | 'jalan' | 'selesai' | 'gagal' | 'batal'; pilih: string; pekerja?: string; persen: number; langkah: string;
    log: string[]; dibuat: number; mulai?: number; selesai?: number; galat?: string; hasil?: string; detak?: number;
    /** 'browser': VPS menyiapkan suara & subtitle (tahap bahan), lalu perangkat yang menekan Render merakit videonya (tahap rakit). */
    cara?: 'agen' | 'browser'; tahap?: 'bahan' | 'rakit'; browser?: string; perangkat?: string; bahan?: any
}
export interface Proyek {
    id: string; akun: string; kontenId: string; judul: string; status: 'menyusun' | 'siap' | 'gagal'; galat?: string;
    gaya: GayaVideo; rasio: Rasio; fps: number; tampilan?: Tampilan; gayaKonten?: string; menggambar?: boolean;
    caption: { aktif: boolean; gaya: 'sorot' | 'pop' | 'bersih'; posisi: 'bawah' | 'tengah' };
    tema: TemaP; adegan: AdeganP[];
    suara: { mesin: 'otomatis' | 'voicestudio' | 'piper' | 'tanpa'; suara?: string; kecepatan: number };
    rekaman?: MediaRef | null; potongJeda: boolean;
    /** gaya wajah: 'asli' = suara rekaman; 'ai' = rekaman dibisukan, narasi dibacakan suara AI */
    suaraRekaman?: 'asli' | 'ai';
    musik?: (MediaRef & { volume: number }) | null; musikKueri?: string;
    sfxAktif: boolean; akhir?: { teks: string } | null;
    meta?: { waktu: Array<{ mulai: number; durasi: number }>; kata: Array<{ teks: string; dari: number; sampai: number }>; at: number; renderId: string } | null;
    render?: RenderSt | null; riwayat?: Array<{ at: number; path: string; pekerja: string }>;
    dibuat: number; diubah: number;
}
export interface Pekerja {
    id: string; nama: string; os: string; tokenHash: string; terakhir: number; alat: Record<string, any>; sibuk?: string; vps?: boolean; versi?: string; dibuat: number
}
/** Tugas lain untuk Agen Studio di komputer Pak Rico (riset Instagram, login akun riset). */
export interface TugasLain { id: string; jenis: string; pekerja: string; akun: string; status: 'antre' | 'jalan' | 'selesai' | 'gagal'; data: any; persen: number; langkah: string; galat?: string; dibuat: number; detak?: number; selesai?: number }
interface Simpanan { proyek: Proyek[]; pekerja: Pekerja[]; kode: Array<{ kode: string; exp: number }>; tugas?: TugasLain[] }

type Ctx = { a: { id: string; nama: string; platform: string }; s: { semuaGaya?: Array<{ id: string; nama: string; jenis: string; deskripsi: string }>; st: { konten: Konten[]; profil?: { gayaVideo?: string } }; cari: (id: string) => Konten; pasangAset: (id: string, p: string, tambah?: boolean) => Konten; simpan: () => void } };
export interface DepsStudioVideo {
    app: Express; requireToken: RequestHandler; berkas: Berkas; papan: Papan; dataDir: string;
    ctx: (akun: string) => Ctx; semua: () => Ctx[]; folderAkun: (a: Ctx['a']) => string;
    kerjaSosmed: (ai: string, judul: string, prompt: string, detail?: string) => Promise<string>;
    kabari: (t: string) => Promise<any>; portLokal: number;
    /** folder rilis Agen Studio (release/agen-studio) & font (release/fonta) */
    agenDir: string; fontDir: string;
}

export const SFX_DAFTAR = ['whoosh', 'pop', 'ding', 'klik', 'swoosh', 'dentum', 'kaching', 'notifikasi', 'ketik', 'transisi'];
const ID_PRODUKSI = 'sosmed-produksi';
const MAKS_PROYEK = 60;
const gid = () => crypto.randomBytes(6).toString('hex');
const hash = (t: string) => crypto.createHash('sha256').update(t).digest('hex');
const teks = (x: any, n: number) => String(x ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const angka = (x: any, a: number, b: number, d: number) => { const n = Number(x); return Number.isFinite(n) ? Math.min(b, Math.max(a, n)) : d; };
const warnaOk = (x: any, d: string) => (/^#[0-9a-f]{6}$/i.test(String(x || '')) ? String(x) : d);
export const pecahKata = (t: string) => String(t || '').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
/** Perkiraan lama adegan (sama rumusnya dengan studio-video/src/waktu.ts). */
export const perkiraDurasi = (narasi: string) => Math.min(30, Math.max(1.5, pecahKata(narasi).length / 2.6 + 0.4));

/** Bersihkan naskah dari label struktur ("HOOK:", "CTA:" …) supaya yang dibacakan hanya kalimatnya. */
export function naskahBersih(t: string): string {
    return String(t || '').split(/\r?\n/).map((l) => {
        let x = l.replace(/^\s*(\[[^\]]*\]|\(?\d{1,2}[:.]\d{2}\)?|[-*•]+)\s*/, '').replace(/^\s*(HOOK|MASALAH|SOLUSI|CTA|PEMBUKA|ISI|PENUTUP|NARASI|VO|VOICE ?OVER|TEKS LAYAR|ADEGAN \d+)\s*[:：-]\s*/i, '');
        // Tanda jeda naskah VO: "//" = jeda panjang (jadi titik), "/" = jeda pendek (jadi koma).
        x = x.replace(/([^\s.!?,;:])\s*\/\/+(?=\s|$)/g, '$1.').replace(/\s*\/\/+(?=\s|$)/g, '').replace(/([^\s.!?,;:])\s+\/(?=\s|$)/g, '$1,').replace(/\s+\/(?=\s|$)/g, '');
        return x.replace(/\s+/g, ' ').trim();
    }).filter(Boolean).join(' ');
}
/** Pecah naskah jadi adegan (cadangan bila AI tidak menjawab): per kalimat; kalimat pendek digabung (±7–14 kata per adegan). */
export function pecahAdegan(t: string): AdeganP[] {
    const kal = naskahBersih(t).match(/[^.!?]+[.!?]+|[^.!?]+$/g)?.map((x) => x.trim()).filter(Boolean) || [];
    const out: AdeganP[] = []; let cur = '';
    for (const k of kal) {
        if (cur && (pecahKata(cur).length >= 7 || pecahKata(cur + ' ' + k).length > 14)) { out.push(adeganBaru(cur)); cur = k; } else cur = cur ? `${cur} ${k}` : k;
    }
    if (cur) out.push(adeganBaru(cur));
    return out.slice(0, 40);
}
function adeganBaru(narasi: string, x: Partial<AdeganP> = {}): AdeganP {
    const kata = pecahKata(narasi);
    return { id: gid(), narasi: teks(narasi, 600), teksLayar: teks(x.teksLayar ?? kata.slice(0, 5).join(' ').replace(/[,.;:!?]+$/, ''), 80), ikon: x.ikon ? teks(x.ikon, 8) : undefined, gambar: x.gambar || [], sfx: x.sfx && SFX_DAFTAR.includes(x.sfx) ? x.sfx : undefined, sorot: (x.sorot || []).map((s) => teks(s, 30)).filter(Boolean).slice(0, 4), kueri: x.kueri ? teks(x.kueri, 80) : undefined };
}

/* ── Openverse (gambar & musik berlisensi bebas, tanpa kunci) ── */
const UA = 'KantorVirtual/1.0 (studio video; kontak: kantor-rico@users.noreply.github.com)';
const LISENSI = (l: string, v?: string) => (l ? `CC ${String(l).toUpperCase()}${v ? ` ${v}` : ''}`.replace('CC CC0', 'CC0').replace('CC PDM', 'Domain publik') : '');
export async function cariGambarOpenverse(q: string, n = 18) {
    const u = `https://api.openverse.org/v1/images/?q=${encodeURIComponent(q)}&license_type=commercial&mature=false&page_size=${n}`;
    const r = await fetch(u, { headers: { 'User-Agent': UA, Accept: 'application/json' }, signal: AbortSignal.timeout(20_000) });
    if (!r.ok) throw new Error(`Openverse HTTP ${r.status}`);
    const j: any = await r.json();
    return (j.results || []).filter((x: any) => x.url).map((x: any) => ({
        id: String(x.id), judul: teks(x.title, 120), url: String(x.url), thumb: String(x.thumbnail || x.url), lebar: x.width || null, tinggi: x.height || null,
        kredit: teks(`${x.creator ? `Foto: ${x.creator}` : 'Openverse'}${x.source ? ` (${x.source})` : ''}`, 120), lisensi: LISENSI(x.license, x.license_version), halaman: x.foreign_landing_url || ''
    }));
}
export async function cariMusikOpenverse(q: string, n = 15) {
    // CC0 / domain publik dulu (paling aman untuk Content ID & tanpa wajib kredit), lalu CC BY.
    const u = `https://api.openverse.org/v1/audio/?q=${encodeURIComponent(q)}&license=cc0,pdm,by&category=music&mature=false&page_size=${n}`;
    const r = await fetch(u, { headers: { 'User-Agent': UA, Accept: 'application/json' }, signal: AbortSignal.timeout(20_000) });
    if (!r.ok) throw new Error(`Openverse HTTP ${r.status}`);
    const j: any = await r.json();
    const urut = (l: string) => (l === 'cc0' || l === 'pdm' ? 0 : 1);
    return (j.results || []).filter((x: any) => x.url).sort((a: any, b: any) => urut(a.license) - urut(b.license)).map((x: any) => ({
        id: String(x.id), judul: teks(x.title, 120), url: String(x.url), durasi: x.duration ? Math.round(x.duration / 1000) : null,
        kredit: teks(`Musik: ${x.creator || 'Openverse'}${x.title ? ` — ${x.title}` : ''}`, 140), lisensi: LISENSI(x.license, x.license_version), halaman: x.foreign_landing_url || ''
    }));
}

/* ── Kelas utama ── */
export function pasangStudioVideo(d: DepsStudioVideo) {
    const { app, requireToken, berkas, papan } = d;
    const file = path.join(d.dataDir, 'studio-video.json');
    let st: Simpanan = { proyek: [], pekerja: [], kode: [] };
    try { st = { ...st, ...JSON.parse(fs.readFileSync(file, 'utf8')) }; } catch { /* baru */ }
    let kotor: NodeJS.Timeout | null = null;
    const simpan = (segera = false) => {
        const tulis = () => { kotor = null; try { fs.writeFileSync(file + '.tmp', JSON.stringify(st)); fs.renameSync(file + '.tmp', file); } catch (e: any) { console.warn('[Studio video] simpan:', e?.message || e); } };
        if (segera) { if (kotor) clearTimeout(kotor); tulis(); } else if (!kotor) kotor = setTimeout(tulis, 800);
    };
    // Render yang sedang "jalan" saat server mati → kembali antre.
    for (const p of st.proyek) if (p.render?.status === 'jalan') { p.render.status = 'antre'; p.render.pekerja = undefined; p.render.log.push('Server dimulai ulang — render diantrekan lagi.'); }

    // Pekerja VPS bawaan (token hanya di memori, berganti tiap server hidup).
    const tokenVps = crypto.randomBytes(24).toString('base64url');
    let vps = st.pekerja.find((x) => x.vps);
    if (!vps) { vps = { id: 'vps', nama: 'VPS kantor (cadangan)', os: 'linux', tokenHash: '', terakhir: 0, alat: {}, vps: true, dibuat: Date.now() }; st.pekerja.push(vps); }
    vps.tokenHash = hash(tokenVps); simpan(true);

    const cariP = (id: string) => { const p = st.proyek.find((x) => x.id === id); if (!p) throw new Error('Proyek video tidak ditemukan.'); return p; };
    const online = (w: Pekerja) => Date.now() - w.terakhir < 25_000;

    /* ── Tema dari brand kit akun ── */
    const fontAda = (nama: string) => { const f = String(nama || '').replace(/[^A-Za-z0-9]/g, ''); return f && fs.existsSync(path.join(d.fontDir, `${f}.ttf`)) ? f : ''; };
    function temaAkun(akun: string): TemaP {
        let b: any = null; try { b = JSON.parse(fs.readFileSync(path.join(d.dataDir, `sosmed-gudang-${akun}.json`), 'utf8')).brand; } catch { /* belum ada brand */ }
        const w: string[] = (b?.warna || []).filter((x: string) => /^#[0-9a-f]{6}$/i.test(x));
        const terang = (h: string) => { const n = parseInt(h.slice(1), 16), r = (n >> 16) & 255, g = (n >> 8) & 255, bb = n & 255; return 0.299 * r + 0.587 * g + 0.114 * bb > 160; };
        // Latar selalu gelap (teks putih terbaca); warna merek dipakai sebagai gradasi & aksen.
        const gelap = w.find((x) => !terang(x));
        // Aksen harus berwarna (bukan putih/abu) & beda dari teks putih — kalau tidak, kata yang disorot tidak kelihatan.
        const jenuh = (h: string) => { const n = parseInt(h.slice(1), 16), r = (n >> 16) & 255, g = (n >> 8) & 255, bb = n & 255, mx = Math.max(r, g, bb), mn = Math.min(r, g, bb); return mx ? (mx - mn) / mx : 0; };
        const aksen = w.find((x) => terang(x) && jenuh(x) > 0.45) || w.find((x) => jenuh(x) > 0.55 && x !== gelap) || '#facc15';
        return { latar: '#0b1220', latar2: gelap || '#1d4ed8', teks: '#ffffff', aksen, font: fontAda(b?.fontJudul) || 'PlusJakartaSans' };
    }

    /* ── Folder konten di Berkas ── */
    function folderKonten(c: Ctx, k: Konten) {
        const dasar = d.folderAkun(c.a), nama = `${k.kode || ''} ${k.tgl} ${k.format} ${k.judul}`.replace(/[\\/:*?"<>|]+/g, ' ').slice(0, 60).trim();
        try { berkas.buatFolder(dasar, nama); } catch { /* sudah ada */ }
        return `${dasar}/${nama}`;
    }
    const absBerkas = (rel: string) => path.join(berkas.root, ...rel.split('/'));
    /** Unduh berkas dari internet ke folder konten (gambar Openverse, musik) → ref "berkas:…". */
    async function unduhKeBerkas(url: string, folder: string, nama: string, maks = 40e6): Promise<string> {
        if (!/^https:\/\//i.test(url)) throw new Error('Hanya alamat https yang boleh diunduh.');
        const r = await fetch(url, { headers: { 'User-Agent': UA }, redirect: 'follow', signal: AbortSignal.timeout(60_000) });
        if (!r.ok) throw new Error(`Unduh gagal (HTTP ${r.status})`);
        const buf = Buffer.from(await r.arrayBuffer()); if (buf.length > maks) throw new Error('Berkas terlalu besar.');
        const jenis = String(r.headers.get('content-type') || '');
        const ext = /png/.test(jenis) ? '.png' : /webp/.test(jenis) ? '.webp' : /gif/.test(jenis) ? '.gif' : /jpe?g/.test(jenis) ? '.jpg' : /mpeg|mp3/.test(jenis) ? '.mp3' : /ogg/.test(jenis) ? '.ogg' : /wav/.test(jenis) ? '.wav' : (path.extname(new URL(url).pathname).slice(0, 5) || '.bin');
        if (/text\/html|svg/.test(jenis)) throw new Error('Bukan berkas gambar/audio.');
        try { berkas.buatFolder(folder, 'studio'); } catch { /* ada */ }
        const rel = `${folder}/studio/${nama.replace(/[\\/:*?"<>|]+/g, ' ').slice(0, 50).trim() || 'media'}-${gid()}${ext}`;
        fs.writeFileSync(absBerkas(rel), buf);
        return `berkas:${rel}`;
    }

    /* ── Menyusun proyek dari konten (AI memecah naskah jadi adegan + saran gambar/efek/musik) ── */
    function promptSusun(k: Konten, gaya: GayaVideo, sumber: string) {
        return [
            `Kamu editor video pendek. Ubah naskah konten berikut jadi ADEGAN video gaya ${gaya === 'animasi' ? 'ANIMASI (teks bergerak, ikon, gambar ilustrasi; tanpa wajah)' : 'WAJAH (orang bicara ke kamera + animasi & gambar pendukung)'}.`,
            `Judul: ${k.judul}`, k.hook ? `Hook: ${k.hook}` : '', `Format: ${k.format}`,
            k.storyboard?.length ? `Storyboard: ${JSON.stringify(k.storyboard.map((a) => ({ narasi: a.narasi, teksLayar: a.teksLayar, sfx: a.sfx })))}` : '',
            `NASKAH YANG DIBACAKAN (jangan diubah kata-katanya):\n${sumber}`,
            '', 'Aturan:',
            '- "narasi": potongan naskah di atas PERSIS kata per kata, berurutan, tanpa menambah/menghapus (gabungan semua narasi = naskah utuh). 1–3 kalimat per adegan (±6–22 kata).',
            '- "teksLayar": 2–5 kata kunci yang tampil besar di layar (bukan salinan narasi).',
            '- "sorot": 1–2 kata dari teksLayar yang diberi warna aksen (WAJIB diisi).',
            gaya === 'animasi' ? '- "visual": supaya video tidak monoton, beri ±setengah adegan satu visual pendukung yang muncul di tengah adegan. Pilih yang cocok dengan narasinya: {"jenis":"angka","nilai":45,"awalan":"Rp","akhiran":" juta","label":"…"} (angka yang DISEBUT di narasi), {"jenis":"daftar","butir":["…","…","…"]} (2–4 butir pendek), {"jenis":"banding","kiri":{"judul":"…","isi":"…"},"kanan":{"judul":"…","isi":"…"}} (dua hal dibandingkan), {"jenis":"grafik","label":["…","…"],"nilai":[10,30],"satuan":"%"} (SEMUA angka harus disebut di narasi), {"jenis":"kutipan","teks":"…","oleh":"…"}. Variasikan jenisnya. Jangan mengarang angka; kalau tidak ada yang cocok tulis null.' : '',
            gaya === 'animasi' ? '- "ikon": satu emoji yang mewakili adegan (isi di hampir semua adegan; jangan ulang emoji yang sama).' : '- "ikon": kosongkan.',
            '- "gambar": hanya di adegan yang butuh konteks visual (maks separuh adegan): {"kueri": kata kunci BAHASA INGGRIS untuk mencari foto berlisensi bebas (2–4 kata, benda/tempat nyata, bukan konsep abstrak), "posisi": "popup" | "penuh" | ' + (gaya === 'wajah' ? '"bagi"' : '"latar"') + '}. Kalau tidak perlu: null.',
            `- "sfx": salah satu dari ${SFX_DAFTAR.join(', ')} atau "" (jangan di setiap adegan; untuk pergantian topik / angka penting).`,
            '- "musik": suasana musik latar dalam BAHASA INGGRIS (mis. "upbeat corporate", "calm lofi", "dramatic cinematic").',
            '- "akhir": ajakan penutup 2–6 kata (mis. "Simpan biar nggak lupa").',
            'Jawab JSON saja: {"adegan":[{"narasi":"…","teksLayar":"…","sorot":["…"],"ikon":"…","gambar":{"kueri":"…","posisi":"popup"}|null,"visual":null,"sfx":"…"}],"musik":"…","akhir":"…"}'
        ].filter(Boolean).join('\n');
    }
    function bacaJson(t: string): any {
        const s = String(t || '').replace(/<think>[\s\S]*?<\/think>/g, '').replace(/```(?:json)?/g, '');
        const a = s.indexOf('{'), b = s.lastIndexOf('}');
        if (a < 0 || b <= a) return null;
        try { return JSON.parse(s.slice(a, b + 1).replace(/,\s*([}\]])/g, '$1')); } catch { return null; }
    }
    async function susun(p: Proyek, c: Ctx, k: Konten) {
        const sumber = naskahBersih(k.voiceover || k.naskah || (k.storyboard || []).map((a) => a.narasi).join(' ') || k.hook || k.judul);
        if (pecahKata(sumber).length < 3) throw new Error('Naskah konten masih kosong — kembangkan kontennya dulu (Buat naskah).');
        let j: any = null;
        try { j = bacaJson(await d.kerjaSosmed(ID_PRODUKSI, `[${c.a.nama}] Menyusun adegan video: ${k.judul}`, promptSusun(k, p.gaya, sumber), `Gaya ${p.gaya}`)); } catch (e: any) { console.warn('[Studio video] AI susun:', e?.message || e); }
        let adegan: AdeganP[] = [];
        if (Array.isArray(j?.adegan) && j.adegan.length) {
            adegan = j.adegan.slice(0, 40).filter((x: any) => teks(x?.narasi, 600)).map((x: any) => adeganBaru(teks(x.narasi, 600), {
                teksLayar: teks(x.teksLayar, 80), ikon: p.gaya === 'animasi' ? teks(x.ikon, 8) : undefined, sorot: Array.isArray(x.sorot) ? x.sorot : [], visual: x.visual === null ? null : bersihVisual(x.visual, String(x.narasi || '')) || undefined,
                sfx: SFX_DAFTAR.includes(String(x.sfx || '')) ? String(x.sfx) : undefined,
                kueri: x.gambar?.kueri ? teks(x.gambar.kueri, 80) : undefined, gambar: []
            }));
            // Posisi gambar saran disimpan sementara di kueri sebagai "kueri|posisi".
            j.adegan.forEach((x: any, i: number) => { if (adegan[i] && x?.gambar?.kueri) { const pos = ['popup', 'penuh', 'bagi', 'latar'].includes(x.gambar.posisi) ? x.gambar.posisi : 'popup'; (adegan[i] as any)._posisi = p.gaya === 'animasi' && pos === 'bagi' ? 'popup' : pos; } });
            // Narasi AI harus sama dengan naskah: kalau menyimpang jauh, pakai pecahan otomatis.
            const gab = pecahKata(adegan.map((a) => a.narasi).join(' ')).length, asli = pecahKata(sumber).length;
            if (Math.abs(gab - asli) > Math.max(4, asli * 0.12)) { console.warn(`[Studio video] narasi AI menyimpang (${gab} vs ${asli} kata) → dipecah otomatis`); adegan = pecahAdegan(sumber); }
        } else if ((k.storyboard || []).length >= 2 && k.storyboard!.every((a) => naskahBersih(a.narasi)) && Math.abs(pecahKata(k.storyboard!.map((a) => naskahBersih(a.narasi)).join(' ')).length - pecahKata(sumber).length) <= Math.max(3, pecahKata(sumber).length * 0.15)) {
            adegan = k.storyboard!.slice(0, 40).map((a) => adeganBaru(naskahBersih(a.narasi), { teksLayar: teks(a.teksLayar, 80) || undefined, sfx: undefined }));
        } else adegan = pecahAdegan(sumber);
        p.adegan = adegan;
        p.musikKueri = teks(j?.musik, 60) || 'upbeat background';
        p.akhir = { teks: teks(j?.akhir, 60) || teks(k.ajakan, 60) || 'Simpan & ikuti untuk tips berikutnya' };
        p.status = 'siap'; p.diubah = Date.now(); simpan();
        if (p.gaya === 'animasi' && adaKulit(p.tampilan)) await gambarIlustrasi(p, c, k).catch((e) => console.warn('[Studio video] ilustrasi:', e?.message || e));
        // Gambar & musik saran: dicari di Openverse lalu disalin ke folder konten (boleh gagal, bisa diganti di editor).
        const folder = folderKonten(c, k);
        for (const a of p.adegan) {
            const pos = (a as any)._posisi as PosisiGambar | undefined; delete (a as any)._posisi;
            if (!a.kueri) continue;
            try {
                const h = (await cariGambarOpenverse(a.kueri, 6)).find((x: any) => !x.lebar || x.lebar >= 600);
                if (!h) continue;
                const ref = await unduhKeBerkas(h.url, folder, a.kueri, 15e6);
                const dur = perkiraDurasi(a.narasi);
                a.gambar = [{ id: gid(), media: { ref, kredit: h.kredit, lisensi: h.lisensi, judul: h.judul }, posisi: pos || 'popup', mulai: Math.min(0.4, dur / 4), durasi: Math.max(1.2, Math.min(3.5, dur - 0.6)) }];
                p.diubah = Date.now(); simpan();
            } catch (e: any) { console.warn('[Studio video] gambar saran:', a.kueri, e?.message || e); }
        }
        try {
            const m = (await cariMusikOpenverse(p.musikKueri || 'upbeat', 8)).find((x: any) => !x.durasi || x.durasi >= 30);
            if (m) { const ref = await unduhKeBerkas(m.url, folder, 'musik', 30e6); p.musik = { ref, kredit: m.kredit, lisensi: m.lisensi, judul: m.judul, volume: 0.5 }; simpan(); }
        } catch (e: any) { console.warn('[Studio video] musik saran:', e?.message || e); }
    }

    /** AI (Claude bila ada) menggambar ilustrasi untuk adegan — satu panggilan untuk semua adegan yang dipilih. */
    async function gambarIlustrasi(p: Proyek, c: Ctx, k: Konten, hanya?: string[]) {
        const target = p.adegan.filter((a) => (hanya ? hanya.includes(a.id) : !a.ilustrasi));
        if (!target.length) return 0;
        p.menggambar = true; simpan();
        try {
            const raw = await d.kerjaSosmed(ID_PRODUKSI, `[${c.a.nama}] Menggambar ilustrasi video: ${k.judul}`, [
                `Kamu ilustrator video penjelas (explainer). Gaya: ${NAMA_KULIT[p.tampilan || ''] || 'gambar 2D'}. Gambarkan satu ilustrasi untuk tiap adegan di bawah, sesuai isi narasinya.`,
                `Topik video: ${k.judul}`,
                'ADEGAN:', ...target.map((a) => `- id ${a.id} | teks layar: "${a.teksLayar}" | narasi: "${a.narasi}"`),
                '', 'ATURAN GAMBAR:',
                '- Kanvas 1000×1000 (x ke kanan, y ke bawah). Ilustrasi di tengah, rapi, mudah dikenali dalam 1 detik — benda/metafora konkret (grafik, dompet, koin, uang kertas, kalender, rumah, HP, orang sederhana, timbangan, panah, tanda tanya, dll.), bukan konsep abstrak.',
                '- 5–12 elemen per adegan, digambar berurutan (urutan array = urutan digambar). Bentuk: {"b":"lingkaran","x","y","r"}, {"b":"kotak","x","y","w","h","r"}, {"b":"garis"|"panah","x","y","x2","y2"}, {"b":"teks","x","y","teks","ukuran"} (label ≤ 3 kata, jangan mengulang teks layar), {"b":"path","d":"M… L… Q… C… A… Z"} untuk bentuk bebas (hanya angka & perintah SVG).',
                '- Warna "isi" & "garis": pakai kunci palet: utama, kedua, aksen, gelap, terang, hijau, merah, kulit (warna asli diatur gaya). Tanpa isi → hanya garis.',
                '- Gerak: "masuk": gambar (digambar garisnya) | pop | geser | naik | tumbuh | pudar; "mulai": 0–0.8 (bagian adegan saat elemen muncul, naik bertahap); "lalu" (opsional, maks 2 elemen): goyang | denyut | putar | melayang.',
                '- Angka di label hanya yang disebut di narasi. Jangan menggambar logo merek atau wajah orang nyata.',
                'Jawab JSON saja: {"adegan":[{"id":"…","ilustrasi":{"elemen":[{"b":"kotak","x":150,"y":200,"w":700,"h":500,"r":30,"isi":"terang","garis":"gelap","masuk":"gambar","mulai":0}]}}]}'
            ].join('\n'), `Ilustrasi ${target.length} adegan`);
            const j = bacaJson(raw); let n = 0;
            for (const x of Array.isArray(j?.adegan) ? j.adegan : []) {
                const a = p.adegan.find((y) => y.id === String(x?.id)); const il = bersihIlustrasi(x?.ilustrasi);
                if (a && il) { a.ilustrasi = il; n++; }
            }
            p.diubah = Date.now(); return n;
        } finally { p.menggambar = false; simpan(); }
    }

    /* ── Resolusi media untuk pratinjau (URL relatif server) & pekerja (absolut) ── */
    function url(ref: string | undefined, dasar = ''): string {
        if (!ref) return '';
        if (ref.startsWith('berkas:')) { try { return dasar + berkas.tautan(ref.slice(7), false).url; } catch { return ''; } }
        return /^https:\/\//.test(ref) ? ref : '';
    }
    /** PropsVideo untuk komposisi Remotion. */
    function props(p: Proyek, dasar = '') {
        const m = p.meta && p.meta.waktu.length === p.adegan.length ? p.meta : null;
        const sfx = p.sfxAktif && m ? p.adegan.map((a, i) => (a.sfx ? { nama: a.sfx, detik: m.waktu[i].mulai } : null)).filter(Boolean) : [];
        return {
            judul: p.judul, gaya: p.gaya, rasio: p.rasio, fps: p.fps, caption: p.caption, tampilan: p.tampilan || 'standar', bisu: p.gaya === 'animasi' && p.suara.mesin === 'tanpa', rekamanBisu: p.gaya === 'wajah' && p.suaraRekaman === 'ai',
            tema: { latar: p.tema.latar, latar2: p.tema.latar2, teks: p.tema.teks, aksen: p.tema.aksen, fontNama: p.tema.font, fontUrl: `${dasar}/api/kantor/studio-video/fonta/${p.tema.font}.ttf` },
            adegan: p.adegan.map((a) => ({ id: a.id, narasi: a.narasi, teksLayar: a.teksLayar, ikon: a.ikon, sorot: a.sorot, sfx: a.sfx, visual: a.visual || null, ilustrasi: a.ilustrasi || null, gambar: a.gambar.map((g) => ({ id: g.id, posisi: g.posisi, mulai: g.mulai, durasi: g.durasi, media: { url: url(g.media.ref, dasar), kredit: g.media.kredit, lisensi: g.media.lisensi } })).filter((g) => g.media.url) })),
            waktu: m?.waktu || null, kata: m?.kata || null,
            rekaman: p.rekaman ? { url: url(p.rekaman.ref, dasar) } : null,
            musik: p.musik ? { url: url(p.musik.ref, dasar), volume: p.musik.volume, kredit: p.musik.kredit, lisensi: p.musik.lisensi } : null,
            akhir: p.akhir || null, _sfx: sfx
        };
    }
    const ringkasPekerja = () => st.pekerja.map((w) => ({ id: w.id, nama: w.nama, os: w.os, vps: !!w.vps, online: w.vps ? true : online(w), sibuk: w.sibuk || '', alat: w.alat, versi: w.versi || '', terakhir: w.terakhir }));
    const infoProyek = (p: Proyek) => ({ ...p, props: props(p) });

    /* ── Validasi ubahan dari editor ── */
    function terapkan(p: Proyek, b: any) {
        if (b.gaya && ['animasi', 'wajah'].includes(b.gaya)) p.gaya = b.gaya;
        if (b.rasio && ['9:16', '16:9', '4:5', '1:1'].includes(b.rasio)) p.rasio = b.rasio;
        if (b.tampilan && (TAMPILAN as string[]).includes(b.tampilan)) p.tampilan = b.tampilan;
        if (b.gayaKonten !== undefined) p.gayaKonten = teks(b.gayaKonten, 40) || undefined;
        if (b.caption) p.caption = { aktif: b.caption.aktif !== false, gaya: ['sorot', 'pop', 'bersih'].includes(b.caption.gaya) ? b.caption.gaya : p.caption.gaya, posisi: b.caption.posisi === 'tengah' ? 'tengah' : 'bawah' };
        if (b.tema) p.tema = { latar: warnaOk(b.tema.latar, p.tema.latar), latar2: warnaOk(b.tema.latar2, p.tema.latar2), teks: warnaOk(b.tema.teks, p.tema.teks), aksen: warnaOk(b.tema.aksen, p.tema.aksen), font: fontAda(b.tema.font) || p.tema.font };
        if (b.suara && b.suara.mesin && b.suara.mesin !== p.suara.mesin) p.meta = null;
        if (b.suara) p.suara = { mesin: ['otomatis', 'voicestudio', 'piper', 'tanpa'].includes(b.suara.mesin) ? b.suara.mesin : p.suara.mesin, suara: teks(b.suara.suara, 80) || undefined, kecepatan: angka(b.suara.kecepatan, 0.7, 1.5, 1) };
        if (b.potongJeda !== undefined) p.potongJeda = !!b.potongJeda;
        if (b.suaraRekaman === 'asli' || b.suaraRekaman === 'ai') { if (p.suaraRekaman !== b.suaraRekaman) p.meta = null; p.suaraRekaman = b.suaraRekaman; }
        if (b.sfxAktif !== undefined) p.sfxAktif = !!b.sfxAktif;
        if (b.akhir !== undefined) p.akhir = teks(b.akhir?.teks ?? b.akhir, 60) ? { teks: teks(b.akhir?.teks ?? b.akhir, 60) } : null;
        if (b.musikVolume !== undefined && p.musik) p.musik.volume = angka(b.musikVolume, 0, 1, 0.5);
        if (b.musik === null) p.musik = null;
        if (b.rekaman === null) p.rekaman = null;
        if (Array.isArray(b.adegan)) {
            const lama = new Map(p.adegan.map((a) => [a.id, a]));
            const baru: AdeganP[] = [];
            for (const x of b.adegan.slice(0, 60)) {
                const narasi = teks(x?.narasi, 600); if (!narasi) continue;
                const asal = lama.get(String(x.id || ''));
                const gambar: GambarP[] = (Array.isArray(x.gambar) ? x.gambar : []).slice(0, 6).map((g: any) => {
                    const g0 = asal?.gambar.find((y) => y.id === g?.id); const ref = g0?.media.ref || (typeof g?.media?.ref === 'string' && g.media.ref.startsWith('berkas:') ? g.media.ref : '');
                    if (!ref) return null;
                    if (ref.startsWith('berkas:')) { try { berkas.lokasi(ref.slice(7)); } catch { return null; } }
                    return { id: String(g.id || gid()), media: { ...(g0?.media || { ref }), ref }, posisi: ['penuh', 'popup', 'bagi', 'latar'].includes(g.posisi) ? g.posisi : 'popup', mulai: angka(g.mulai, 0, 60, 0), durasi: angka(g.durasi, 0.3, 60, 2) };
                }).filter(Boolean) as GambarP[];
                baru.push({ id: asal ? asal.id : gid(), narasi, teksLayar: teks(x.teksLayar, 80), ikon: x.ikon ? teks(x.ikon, 8) : undefined, visual: bersihVisual(x.visual, narasi) || undefined, ilustrasi: x.ilustrasi === null ? undefined : bersihIlustrasi(x.ilustrasi) || asal?.ilustrasi, gambar, sfx: SFX_DAFTAR.includes(x.sfx) ? x.sfx : undefined, sorot: (Array.isArray(x.sorot) ? x.sorot : []).map((s: any) => teks(s, 30)).filter(Boolean).slice(0, 4) });
            }
            if (!baru.length) throw new Error('Minimal satu adegan.');
            // Narasi berubah → waktu suara lama tidak berlaku lagi.
            const narasiBerubah = baru.length !== p.adegan.length || baru.some((a, i) => a.narasi !== p.adegan[i]?.narasi);
            if (narasiBerubah) p.meta = null;
            p.adegan = baru;
        }
        p.diubah = Date.now();
    }

    /* ── Rute pemilik (halaman Konten) ── */
    const r = (fn: (req: Request) => any): RequestHandler => async (req, res) => { try { res.json({ ok: true, ...((await fn(req)) || {}) }); } catch (e: any) { res.status(400).json({ ok: false, error: String(e?.message || e) }); } };
    app.use(['/api/kantor/studio-video', '/api/kantor/studio-agen'], express.json({ limit: '4mb' }));

    app.get('/api/kantor/studio-video', requireToken, r((req) => {
        const akun = String(req.query.akun || 'utama'), konten = String(req.query.konten || '');
        const daftar = st.proyek.filter((p) => p.akun === akun && (!konten || p.kontenId === konten)).sort((a, b) => b.diubah - a.diubah);
        let gayaKonten: any[] = []; try { gayaKonten = (d.ctx(akun).s.semuaGaya || []).map((g) => ({ id: g.id, nama: g.nama, jenis: g.jenis, deskripsi: g.deskripsi })); } catch { /* akun belum ada */ }
        return { proyek: daftar.map(infoProyek), pekerja: ringkasPekerja(), sfx: SFX_DAFTAR, gayaKonten, font: fs.existsSync(d.fontDir) ? fs.readdirSync(d.fontDir).filter((f) => f.endsWith('.ttf')).map((f) => f.slice(0, -4)) : [] };
    }));
    /** Ringkasan semua proyek video satu akun (untuk folder Proyek per tanggal upload). */
    app.get('/api/kantor/studio-video/ringkas', requireToken, r((req) => {
        const akun = String(req.query.akun || 'utama');
        return { proyek: st.proyek.filter((p) => p.akun === akun).map((p) => ({ id: p.id, kontenId: p.kontenId, status: p.status, gaya: p.gaya, tampilan: p.tampilan || 'standar', gayaKonten: p.gayaKonten || '', rekaman: !!p.rekaman, adegan: p.adegan.length, render: p.render ? { status: p.render.status, persen: p.render.persen, langkah: p.render.langkah, hasil: p.render.hasil || '' } : null, diubah: p.diubah })) };
    }));
    app.post('/api/kantor/studio-video/buat', requireToken, r((req) => {
        const b = req.body || {}, akun = String(b.akun || 'utama'), c = d.ctx(akun), k = c.s.cari(String(b.konten || ''));
        const ada = st.proyek.find((p) => p.akun === akun && p.kontenId === k.id);
        if (ada && !b.ulang) return { proyek: infoProyek(ada) };
        const idGaya = teks(b.gayaKonten, 40) || k.gayaId || (c.s.st.profil?.gayaVideo && c.s.st.profil.gayaVideo !== 'otomatis' ? c.s.st.profil.gayaVideo : '');
        const dari = dariGayaKonten(idGaya);
        const gaya: GayaVideo = b.gaya === 'wajah' || b.gaya === 'animasi' ? b.gaya : dari.gaya;
        const tampilan: Tampilan = (TAMPILAN as string[]).includes(b.tampilan) ? b.tampilan : dari.tampilan;
        const tema = temaAkun(akun); if (FONT_TAMPILAN[tampilan] && fontAda(FONT_TAMPILAN[tampilan])) tema.font = FONT_TAMPILAN[tampilan]!;
        const rasio: Rasio = ['9:16', '16:9', '4:5', '1:1'].includes(b.rasio) ? b.rasio : k.format === 'video' ? '16:9' : '9:16';
        const p: Proyek = {
            id: ada?.id || gid(), akun, kontenId: k.id, judul: k.judul, status: 'menyusun', gaya, rasio, fps: 30, tampilan, gayaKonten: idGaya || undefined,
            caption: { aktif: true, gaya: 'sorot', posisi: 'bawah' }, tema, adegan: [], suara: { mesin: 'otomatis', kecepatan: 1 },
            rekaman: ada?.rekaman || null, potongJeda: true, musik: null, sfxAktif: true, akhir: null, meta: null, render: null, riwayat: ada?.riwayat || [], dibuat: ada?.dibuat || Date.now(), diubah: Date.now()
        };
        st.proyek = [p, ...st.proyek.filter((x) => x.id !== p.id)].slice(0, MAKS_PROYEK); simpan();
        papan.jalankan({ ai: ID_PRODUKSI, nama: 'Vino · Studio video', judul: `Menyiapkan video: ${k.judul}`, detail: `Gaya ${gaya}, ${rasio}. Adegan, gambar ilustrasi & musik.`, sumber: 'tugas' }, () => susun(p, c, k))
            .catch((e: any) => { p.status = 'gagal'; p.galat = String(e?.message || e).slice(0, 200); simpan(); });
        return { proyek: infoProyek(p) };
    }));
    const latarGambar = (p: Proyek, hanya?: string[]) => {
        if (p.menggambar) throw new Error('Ilustrasi sedang digambar. Tunggu sebentar.');
        const c = d.ctx(p.akun), k = c.s.cari(p.kontenId);
        gambarIlustrasi(p, c, k, hanya).catch((e) => { console.warn('[Studio video] ilustrasi:', e?.message || e); p.menggambar = false; simpan(); });
    };
    app.post('/api/kantor/studio-video/:id/ubah', requireToken, r((req) => {
        const p = cariP(String(req.params.id)); terapkan(p, req.body || {}); simpan();
        // Pindah ke gaya gambar 2D & masih ada adegan tanpa ilustrasi → AI langsung menggambar.
        if (p.gaya === 'animasi' && adaKulit(p.tampilan) && !p.menggambar && p.adegan.some((a) => !a.ilustrasi)) try { latarGambar(p); } catch { /* sedang jalan */ }
        return { proyek: infoProyek(p) };
    }));
    /** Gambar (ulang) ilustrasi: semua adegan, atau adegan tertentu. */
    app.post('/api/kantor/studio-video/:id/ilustrasi', requireToken, r((req) => {
        const p = cariP(String(req.params.id));
        if (!adaKulit(p.tampilan) || p.gaya !== 'animasi') throw new Error('Pilih gaya gambar (mis. Whiteboard) dulu.');
        const hanya = Array.isArray(req.body?.adegan) ? req.body.adegan.map(String).slice(0, 60) : p.adegan.map((a) => a.id);
        latarGambar(p, hanya); return { proyek: infoProyek(p) };
    }));
    app.post('/api/kantor/studio-video/:id/hapus', requireToken, r((req) => { const p = cariP(String(req.params.id)); if (p.render?.status === 'jalan') throw new Error('Video ini sedang dirender. Batalkan dulu.'); st.proyek = st.proyek.filter((x) => x.id !== p.id); simpan(); return {}; }));
    app.get('/api/kantor/studio-video/cari-gambar', requireToken, r(async (req) => ({ hasil: await cariGambarOpenverse(teks(req.query.q, 80) || 'business') })));
    app.get('/api/kantor/studio-video/cari-musik', requireToken, r(async (req) => ({ hasil: await cariMusikOpenverse(teks(req.query.q, 80) || 'upbeat') })));
    /** Tambah gambar ke adegan: dari Openverse (diunduh ke folder konten) atau dari Berkas/Gudang (path). */
    app.post('/api/kantor/studio-video/:id/gambar', requireToken, r(async (req) => {
        const p = cariP(String(req.params.id)), b = req.body || {}, a = p.adegan.find((x) => x.id === String(b.adegan));
        if (!a) throw new Error('Adegan tidak ditemukan.');
        const c = d.ctx(p.akun), k = c.s.cari(p.kontenId);
        let media: MediaRef;
        if (b.openverse?.url) media = { ref: await unduhKeBerkas(String(b.openverse.url), folderKonten(c, k), teks(b.openverse.judul, 40) || 'gambar', 15e6), kredit: teks(b.openverse.kredit, 120), lisensi: teks(b.openverse.lisensi, 40), judul: teks(b.openverse.judul, 120) };
        else if (b.path) { const rel = String(b.path); berkas.lokasi(rel); if (!/\.(png|jpe?g|webp|gif)$/i.test(rel)) throw new Error('Pilih berkas gambar (PNG/JPG/WebP).'); media = { ref: `berkas:${rel}`, judul: path.basename(rel) }; }
        else throw new Error('Pilih gambarnya dulu.');
        const dur = perkiraDurasi(a.narasi);
        const g: GambarP = { id: gid(), media, posisi: ['penuh', 'popup', 'bagi', 'latar'].includes(b.posisi) ? b.posisi : 'popup', mulai: angka(b.mulai, 0, 60, Math.min(0.4, dur / 4)), durasi: angka(b.durasi, 0.3, 60, Math.max(1.2, Math.min(3.5, dur - 0.6))) };
        a.gambar = [...a.gambar, g].slice(0, 6); p.diubah = Date.now(); simpan();
        return { proyek: infoProyek(p) };
    }));
    app.post('/api/kantor/studio-video/:id/musik', requireToken, r(async (req) => {
        const p = cariP(String(req.params.id)), b = req.body || {};
        if (!b.openverse?.url) { p.musik = null; simpan(); return { proyek: infoProyek(p) }; }
        const c = d.ctx(p.akun), k = c.s.cari(p.kontenId);
        p.musik = { ref: await unduhKeBerkas(String(b.openverse.url), folderKonten(c, k), 'musik', 30e6), kredit: teks(b.openverse.kredit, 140), lisensi: teks(b.openverse.lisensi, 40), judul: teks(b.openverse.judul, 120), volume: p.musik?.volume ?? 0.5 };
        p.diubah = Date.now(); simpan(); return { proyek: infoProyek(p) };
    }));
    /** Rekaman wajah (sudah diunggah ke Berkas lewat tombol unggah di editor). */
    app.post('/api/kantor/studio-video/:id/rekaman', requireToken, r((req) => {
        const p = cariP(String(req.params.id)), rel = String(req.body?.path || '');
        berkas.lokasi(rel); if (!/\.(mp4|mov|m4v|webm|mkv)$/i.test(rel)) throw new Error('Pilih berkas video (MP4/MOV).');
        p.rekaman = { ref: `berkas:${rel}`, judul: path.basename(rel) }; p.gaya = 'wajah'; p.meta = null; p.diubah = Date.now(); simpan();
        return { proyek: infoProyek(p) };
    }));
    app.post('/api/kantor/studio-video/:id/folder', requireToken, r((req) => { const p = cariP(String(req.params.id)); const c = d.ctx(p.akun); return { folder: folderKonten(c, c.s.cari(p.kontenId)) }; }));
    app.post('/api/kantor/studio-video/:id/render', requireToken, r((req) => {
        const p = cariP(String(req.params.id));
        if (p.status !== 'siap') throw new Error('Proyek masih disiapkan.');
        if (p.render && ['antre', 'jalan'].includes(p.render.status)) throw new Error('Video ini sudah dalam antrean render.');
        if (p.gaya === 'wajah' && !p.rekaman) throw new Error('Gaya wajah butuh rekaman video. Unggah dulu rekamannya.');
        const b = req.body || {};
        if (b.cara === 'browser') {
            const bid = teks(b.browser, 40); if (!bid) throw new Error('Perangkat tidak dikenali.');
            p.render = { id: gid(), status: 'antre', pilih: 'vps', cara: 'browser', tahap: 'bahan', browser: bid, perangkat: teks(b.perangkat, 40) || 'perangkat ini', persen: 0, langkah: 'Menyiapkan suara & subtitle', log: [], dibuat: Date.now() };
        } else {
            const pilih = String(b.pekerja || 'otomatis');
            if (pilih !== 'otomatis' && !st.pekerja.some((w) => w.id === pilih)) throw new Error('Perangkat tidak ditemukan.');
            p.render = { id: gid(), status: 'antre', pilih, cara: 'agen', persen: 0, langkah: 'Menunggu perangkat', log: [], dibuat: Date.now() };
        }
        p.diubah = Date.now(); simpan();
        setTimeout(cekVps, 500);
        return { proyek: infoProyek(p) };
    }));
    app.post('/api/kantor/studio-video/:id/batal-render', requireToken, r((req) => {
        const p = cariP(String(req.params.id));
        if (p.render && ['antre', 'jalan'].includes(p.render.status)) { p.render.status = 'batal'; p.render.selesai = Date.now(); p.render.log.push('Dibatalkan Pak Rico.'); hapusBahan(p.render.id); }
        simpan(); return { proyek: infoProyek(p) };
    }));
    app.post('/api/kantor/studio-video/pekerja/kode', requireToken, r(() => {
        const kode = String(crypto.randomInt(100000, 1000000));
        st.kode = [...st.kode.filter((x) => x.exp > Date.now()), { kode, exp: Date.now() + 15 * 60_000 }].slice(-5); simpan();
        return { kode, exp: Date.now() + 15 * 60_000 };
    }));
    app.post('/api/kantor/studio-video/pekerja/:id/hapus', requireToken, r((req) => {
        const w = st.pekerja.find((x) => x.id === String(req.params.id)); if (!w) throw new Error('Perangkat tidak ditemukan.'); if (w.vps) throw new Error('VPS cadangan tidak bisa dilepas.');
        st.pekerja = st.pekerja.filter((x) => x.id !== w.id); simpan(); return { pekerja: ringkasPekerja() };
    }));
    /** Font untuk komposisi (publik: dipakai pratinjau & browser render; isinya hanya berkas font). */
    app.get('/api/kantor/studio-video/fonta/:nama', (req, res) => {
        const n = String(req.params.nama || '').replace(/[^A-Za-z0-9.-]/g, '');
        const f = path.join(d.fontDir, n);
        if (!/\.ttf$/.test(n) || !fs.existsSync(f)) { res.status(404).end(); return; }
        res.setHeader('Access-Control-Allow-Origin', '*'); res.setHeader('Cache-Control', 'public, max-age=604800');
        res.type('font/ttf').sendFile(f);
    });

    /* ── Rute pekerja (Agen Studio) ── */
    const agen: RequestHandler = (req, res, next) => {
        const t = String(req.headers['x-agen'] || ''); const w = t && st.pekerja.find((x) => x.tokenHash === hash(t));
        if (!w) { res.status(401).json({ ok: false, error: 'Perangkat belum tersambung (token tidak dikenal). Sambungkan ulang dari halaman Konten.' }); return; }
        (req as any).pekerja = w; w.terakhir = Date.now(); next();
    };
    const tugasPekerja = (req: Request) => {
        const w = (req as any).pekerja as Pekerja, rid = String(req.params.rid);
        const p = st.proyek.find((x) => x.render?.id === rid);
        if (!p || !p.render) throw new Error('Tugas tidak ditemukan.');
        if (p.render.pekerja !== w.id) throw new Error('Tugas ini bukan untuk perangkat ini.');
        return { w, p, rd: p.render };
    };
    app.post('/api/kantor/studio-agen/sambung', r((req) => {
        const b = req.body || {}, kode = String(b.kode || '').replace(/\D/g, '');
        const k = st.kode.find((x) => x.kode === kode && x.exp > Date.now());
        if (!k) throw new Error('Kode salah atau sudah kedaluwarsa. Buat kode baru di halaman Konten → Perangkat render.');
        st.kode = st.kode.filter((x) => x !== k);
        const token = crypto.randomBytes(32).toString('base64url');
        const w: Pekerja = { id: gid(), nama: teks(b.nama, 40) || 'Perangkat', os: teks(b.os, 20) || '?', tokenHash: hash(token), terakhir: Date.now(), alat: {}, versi: teks(b.versi, 20), dibuat: Date.now() };
        st.pekerja.push(w); simpan(true);
        d.kabari(`🎬 Perangkat render baru tersambung: ${w.nama} (${w.os}).`).catch(() => {});
        return { id: w.id, token, nama: w.nama };
    }));
    app.post('/api/kantor/studio-agen/detak', agen, r((req) => {
        const w = (req as any).pekerja as Pekerja, b = req.body || {};
        if (b.alat && typeof b.alat === 'object') w.alat = Object.fromEntries(Object.entries(b.alat).slice(0, 20).map(([k, v]) => [teks(k, 30), typeof v === 'string' ? teks(v, 80) : !!v]));
        if (b.versi) w.versi = teks(b.versi, 20);
        if (b.nama) w.nama = teks(b.nama, 40) || w.nama;
        w.sibuk = teks(b.sibuk, 40) || undefined;
        // Render "jalan" yang pekerjanya hilang > 3 menit → antre lagi.
        for (const p of st.proyek) if (p.render?.status === 'jalan' && p.render.pekerja && p.render.tahap !== 'rakit' && Date.now() - (p.render.detak || p.render.mulai || 0) > 180_000) { p.render.status = 'antre'; p.render.log.push(`Perangkat ${p.render.pekerja} tidak memberi kabar 3 menit — diantrekan lagi.`); p.render.pekerja = undefined; }
        let tugas: { id: string } | null = null;
        if (!w.sibuk && b.siap !== false && !w.vps) {
            const t = (st.tugas || []).find((x) => x.status === 'antre' && x.pekerja === w.id);
            if (t) { t.status = 'jalan'; t.detak = Date.now(); t.langkah = 'Dimulai'; simpan(); return { tugas: { id: t.id, jenis: t.jenis }, versi: versiAgen() }; }
        }
        if (!w.sibuk && b.siap !== false) {
            const pcOnline = st.pekerja.some((x) => !x.vps && online(x) && !x.sibuk);
            const calon = st.proyek.filter((p) => p.render?.status === 'antre').sort((a, b2) => a.render!.dibuat - b2.render!.dibuat).find((p) => {
                const rd = p.render!;
                if (rd.pilih === w.id) return true;
                if (rd.pilih === 'vps') return !!w.vps;
                if (rd.pilih !== 'otomatis') return false;
                if (!w.vps) return true;
                // VPS hanya mengambil kalau tidak ada PC yang siap, atau sudah menunggu > 90 detik.
                return !pcOnline || Date.now() - rd.dibuat > 90_000;
            });
            if (calon) { const rd = calon.render!; rd.status = 'jalan'; rd.pekerja = w.id; rd.mulai = Date.now(); rd.detak = Date.now(); rd.langkah = 'Mengambil bahan'; rd.log.push(`Dikerjakan ${w.nama}.`); tugas = { id: rd.id }; }
        }
        simpan();
        return { tugas, versi: versiAgen() };
    }));
    app.get('/api/kantor/studio-agen/tugas/:rid', agen, r((req) => {
        const { p } = tugasPekerja(req);
        const dasar = `${req.protocol}://${req.get('host')}`;
        const pr: any = props(p, (req as any).pekerja.vps ? `http://127.0.0.1:${d.portLokal}` : dasar);
        return {
            proyek: { id: p.id, judul: p.judul }, props: { ...pr, waktu: null, kata: null, _sfx: undefined },
            opsi: { mode: p.render?.cara === 'browser' ? 'bahan' : 'penuh', suara: p.suara, potongJeda: p.potongJeda, sfx: p.sfxAktif ? p.adegan.map((a, i) => (a.sfx ? { adegan: i, nama: a.sfx } : null)).filter(Boolean) : [], namaBerkas: `${p.judul}`.replace(/[\\/:*?"<>|]+/g, ' ').slice(0, 50).trim() || 'video' }
        };
    }));
    app.post('/api/kantor/studio-agen/tugas/:rid/progres', agen, r((req) => {
        const { rd } = tugasPekerja(req), b = req.body || {};
        if (rd.status === 'batal') return { batal: true };
        rd.persen = angka(b.persen, 0, 100, rd.persen); rd.langkah = teks(b.langkah, 80) || rd.langkah; rd.detak = Date.now();
        if (b.log) rd.log = [...rd.log, teks(b.log, 300)].slice(-40);
        simpan(); return { batal: false };
    }));
    app.post('/api/kantor/studio-agen/tugas/:rid/meta', agen, r((req) => {
        const { p, rd } = tugasPekerja(req), b = req.body || {};
        const waktu = Array.isArray(b.waktu) ? b.waktu.slice(0, 60).map((x: any) => ({ mulai: angka(x?.mulai, 0, 3600, 0), durasi: angka(x?.durasi, 0.1, 600, 1) })) : [];
        const kata = Array.isArray(b.kata) ? b.kata.slice(0, 4000).map((x: any) => ({ teks: teks(x?.teks, 40), dari: angka(x?.dari, 0, 3600, 0), sampai: angka(x?.sampai, 0, 3600, 0) })).filter((x: any) => x.teks) : [];
        if (waktu.length === p.adegan.length) p.meta = { waktu, kata, at: Date.now(), renderId: rd.id };
        simpan(); return {};
    }));
    app.post('/api/kantor/studio-agen/tugas/:rid/gagal', agen, r((req) => {
        const { w, p, rd } = tugasPekerja(req);
        rd.status = 'gagal'; rd.galat = teks(req.body?.galat, 400) || 'Gagal tanpa keterangan'; rd.selesai = Date.now(); rd.log.push(`Gagal: ${rd.galat}`); simpan(); hapusBahan(rd.id);
        d.kabari(`⚠️ Render video "${p.judul}" gagal di ${w.nama}: ${rd.galat}`).catch(() => {});
        return {};
    }));
    /** Terima unggahan mentah (stream) ke berkas sementara. */
    function terima(req: Request, ke: string, maks: number): Promise<number> {
        let n = 0;
        return new Promise<number>((ok, gagal) => {
            const out = fs.createWriteStream(ke);
            req.on('data', (x: Buffer) => { n += x.length; if (n > maks) { req.unpipe(out); out.destroy(); gagal(new Error('Berkas terlalu besar.')); } });
            req.pipe(out); out.on('finish', () => ok(n)); out.on('error', gagal); req.on('aborted', () => gagal(new Error('Unggahan terputus')));
        });
    }
    /** ffmpeg di VPS: dari sistem, atau bawaan Remotion yang ikut terpasang bersama pekerja VPS. */
    function cariFfmpeg(): { bin: string; env: NodeJS.ProcessEnv } | null {
        for (const n of ['compositor-linux-x64-gnu', 'compositor-linux-x64-musl', 'compositor-linux-arm64-gnu']) {
            const dir = path.join(dirVps, 'node_modules', '@remotion', n);
            if (fs.existsSync(path.join(dir, 'ffmpeg'))) return { bin: path.join(dir, 'ffmpeg'), env: { ...process.env, LD_LIBRARY_PATH: dir } };
        }
        for (const dir of (process.env.PATH || '').split(':')) if (dir && fs.existsSync(path.join(dir, 'ffmpeg'))) return { bin: path.join(dir, 'ffmpeg'), env: process.env };
        return null;
    }
    /** Video dari browser: suara disamakan −14 LUFS; WebM diubah ke MP4 H.264 supaya diterima semua platform. */
    async function rapikan(masuk: string, keluar: string, webm: boolean): Promise<string> {
        const f = cariFfmpeg();
        if (!f) { fs.renameSync(masuk, keluar); return 'tanpa ffmpeg'; }
        const v = webm ? ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p'] : ['-c:v', 'copy'];
        try {
            await new Promise<void>((ok, gagal) => execFile(f.bin, ['-hide_banner', '-loglevel', 'error', '-y', '-i', masuk, ...v, '-af', 'loudnorm=I=-14:TP=-1.5:LRA=11', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', keluar], { env: f.env, timeout: 20 * 60_000, maxBuffer: 10e6 }, (e, _o, er) => (e ? gagal(new Error(String(er || e.message).slice(-300))) : ok())));
            fs.rmSync(masuk, { force: true }); return 'dirapikan';
        } catch (e: any) { console.warn('[Studio video] rapikan:', e?.message || e); fs.renameSync(masuk, keluar); return 'apa adanya'; }
    }
    function tujuanHasil(p: Proyek, namaQ: string) {
        const c = d.ctx(p.akun), k = c.s.cari(p.kontenId), folder = folderKonten(c, k);
        const nama = `${(k.kode ? `${k.kode} ` : '') + (String(namaQ || p.judul).replace(/[\\/:*?"<>|]+/g, ' ').slice(0, 50).trim() || 'video')}.mp4`;
        let rel = `${folder}/${nama}`;
        for (let i = 2; fs.existsSync(absBerkas(rel)); i++) rel = `${folder}/${nama.replace(/\.mp4$/, '')} (${i}).mp4`;
        return { c, k, rel };
    }
    /** Video selesai: catat, pasang ke konten → "Siap tinjau", kabari Pak Rico. */
    function selesaikan(p: Proyek, rd: RenderSt, rel: string, oleh: string) {
        const c = d.ctx(p.akun), k = c.s.cari(p.kontenId);
        const mb = (() => { try { return fs.statSync(absBerkas(rel)).size / 1e6; } catch { return 0; } })();
        rd.status = 'selesai'; rd.persen = 100; rd.langkah = 'Selesai'; rd.selesai = Date.now(); rd.hasil = rel; rd.bahan = undefined; rd.log.push(`Selesai (${mb.toFixed(1)} MB).`);
        p.riwayat = [...(p.riwayat || []), { at: Date.now(), path: rel, pekerja: oleh }].slice(-10);
        c.s.pasangAset(k.id, rel, false);
        simpan(true); hapusBahan(rd.id);
        const lama = Math.round(((rd.selesai || 0) - (rd.mulai || rd.dibuat || 0)) / 1000);
        d.kabari(`🎬 Video "${p.judul}" selesai dirender di ${oleh} (${Math.floor(lama / 60)}m ${lama % 60}d). Siap ditinjau di Konten — terbit setelah Bapak menekan Setujui.`).catch(() => {});
    }
    /** Hasil MP4 dari Agen Studio (stream). */
    app.post('/api/kantor/studio-agen/tugas/:rid/hasil', agen, async (req: Request, res: Response) => {
        let tmp = '';
        try {
            const { w, p, rd } = tugasPekerja(req);
            const ukuran = Number(req.headers['content-length'] || 0);
            if (berkas.terpakai() + ukuran > berkas.kuota) throw new Error('Kuota Berkas penuh. Hapus berkas lain dulu.');
            const { rel } = tujuanHasil(p, String(req.query.nama || ''));
            tmp = absBerkas(rel) + '.unggah';
            const n = await terima(req, tmp, 2e9);
            if (n < 1000) throw new Error('Video kosong.');
            fs.renameSync(tmp, absBerkas(rel)); tmp = '';
            selesaikan(p, rd, rel, w.nama);
            res.json({ ok: true, path: rel });
        } catch (e: any) {
            if (tmp) try { fs.rmSync(tmp, { force: true }); } catch { /* */ }
            res.status(400).json({ ok: false, error: String(e?.message || e) });
        }
    });

    /* ── Render di perangkat (browser): bahan dari VPS, dirakit di HP/laptop yang menekan Render ── */
    const dirBahan = path.join(d.dataDir, 'studio-bahan');
    const amanNama = (x: any) => String(x || '').replace(/[^A-Za-z0-9._-]/g, '').slice(0, 60);
    function hapusBahan(rid: string) { try { fs.rmSync(path.join(dirBahan, amanNama(rid)), { recursive: true, force: true }); } catch { /* */ } }
    app.post('/api/kantor/studio-agen/tugas/:rid/bahan', agen, async (req: Request, res: Response) => {
        try {
            const { rd } = tugasPekerja(req), nama = amanNama(req.query.nama);
            if (!/\.(wav|mp4|mp3)$/.test(nama)) throw new Error('Jenis bahan tidak dikenal.');
            const dir = path.join(dirBahan, rd.id); fs.mkdirSync(dir, { recursive: true });
            await terima(req, path.join(dir, nama), 2e9);
            rd.detak = Date.now(); res.json({ ok: true });
        } catch (e: any) { res.status(400).json({ ok: false, error: String(e?.message || e) }); }
    });
    app.post('/api/kantor/studio-agen/tugas/:rid/bahan-selesai', agen, r((req) => {
        const { p, rd } = tugasPekerja(req), b = req.body || {};
        const u = (n: any) => `/api/kantor/studio-video/bahan/${rd.id}/${amanNama(n)}`;
        const dasar: any = props(p);
        const waktu = Array.isArray(b.waktu) && b.waktu.length === p.adegan.length ? b.waktu.map((x: any) => ({ mulai: angka(x?.mulai, 0, 3600, 0), durasi: angka(x?.durasi, 0.1, 600, 1) })) : null;
        const kata = Array.isArray(b.kata) ? b.kata.slice(0, 4000).map((x: any) => ({ teks: teks(x?.teks, 40), dari: angka(x?.dari, 0, 3600, 0), sampai: angka(x?.sampai, 0, 3600, 0) })).filter((x: any) => x.teks) : null;
        if (waktu) p.meta = { waktu, kata: kata || [], at: Date.now(), renderId: rd.id };
        rd.bahan = {
            ...dasar, _sfx: undefined, waktu, kata,
            suara: b.suara ? { url: u(b.suara) } : null,
            rekaman: b.rekaman ? { url: u(b.rekaman) } : dasar.rekaman,
            sfx: Array.isArray(b.sfx) ? b.sfx.slice(0, 60).map((x: any) => ({ url: u(x?.nama), detik: angka(x?.detik, 0, 3600, 0), volume: angka(x?.volume, 0, 1, 0.55) })) : []
        };
        rd.tahap = 'rakit'; rd.pekerja = undefined; rd.detak = Date.now(); rd.persen = Math.max(rd.persen, 40);
        rd.langkah = `Merakit video di ${rd.perangkat || 'perangkat Bapak'}`; rd.log.push('Suara & subtitle siap. Video dirakit di perangkat Bapak.');
        simpan(); return {};
    }));
    /** Bahan untuk browser (alamat acak per render, dihapus setelah selesai). */
    app.get('/api/kantor/studio-video/bahan/:rid/:nama', (req, res) => {
        const f = path.join(dirBahan, amanNama(req.params.rid), amanNama(req.params.nama));
        if (!fs.existsSync(f)) { res.status(404).end(); return; }
        res.setHeader('Access-Control-Allow-Origin', '*'); res.sendFile(f);
    });
    const rakitan = (req: Request) => {
        const p = cariP(String(req.params.id)), rd = p.render;
        if (!rd || rd.cara !== 'browser') throw new Error('Tidak ada render di perangkat untuk video ini.');
        if (rd.browser !== teks(req.body?.browser ?? req.query.browser, 40)) throw new Error('Video ini sedang dirakit di perangkat lain.');
        return { p, rd };
    };
    app.post('/api/kantor/studio-video/:id/rakit/progres', requireToken, r((req) => {
        const { rd } = rakitan(req), b = req.body || {};
        if (rd.status !== 'jalan' || rd.tahap !== 'rakit') return { batal: true };
        rd.persen = angka(b.persen, 0, 100, rd.persen); rd.langkah = teks(b.langkah, 80) || rd.langkah; rd.detak = Date.now(); simpan(); return { batal: false };
    }));
    /** Perangkat tidak sanggup / galat → dialihkan otomatis ke render penuh (komputer Bapak atau VPS). */
    function alihkan(p: Proyek, rd: RenderSt, alasan: string) {
        hapusBahan(rd.id);
        p.render = { id: gid(), status: 'antre', pilih: 'otomatis', cara: 'agen', persen: 0, langkah: 'Dialihkan ke VPS', log: [...rd.log, `${alasan} — dialihkan ke render cadangan.`].slice(-40), dibuat: Date.now() };
        simpan(); setTimeout(cekVps, 500);
    }
    app.post('/api/kantor/studio-video/:id/rakit/gagal', requireToken, r((req) => { const { p, rd } = rakitan(req); if (rd.status === 'jalan') alihkan(p, rd, `Perangkat gagal merakit: ${teks(req.body?.galat, 200)}`); return { proyek: infoProyek(p) }; }));
    app.post('/api/kantor/studio-video/:id/rakit/hasil', requireToken, async (req: Request, res: Response) => {
        let tmp = '';
        try {
            const { p, rd } = rakitan(req);
            if (rd.status !== 'jalan' || rd.tahap !== 'rakit') throw new Error('Render ini sudah tidak aktif.');
            const ukuran = Number(req.headers['content-length'] || 0);
            if (berkas.terpakai() + ukuran * 2 > berkas.kuota) throw new Error('Kuota Berkas penuh. Hapus berkas lain dulu.');
            const { rel } = tujuanHasil(p, String(req.query.nama || ''));
            const webm = /webm/.test(String(req.query.jenis || ''));
            tmp = path.join(dirBahan, rd.id, `mentah.${webm ? 'webm' : 'mp4'}`); fs.mkdirSync(path.dirname(tmp), { recursive: true });
            const n = await terima(req, tmp, 2e9);
            if (n < 1000) throw new Error('Video kosong.');
            rd.persen = 97; rd.langkah = 'Menyamakan kerasnya suara'; rd.detak = Date.now(); simpan();
            const cara = await rapikan(tmp, absBerkas(rel), webm); tmp = '';
            rd.log.push(`Diterima dari ${rd.perangkat || 'perangkat'} (${cara}).`);
            selesaikan(p, rd, rel, rd.perangkat || 'perangkat Bapak');
            res.json({ ok: true, path: rel });
        } catch (e: any) {
            if (tmp) try { fs.rmSync(tmp, { force: true }); } catch { /* */ }
            res.status(400).json({ ok: false, error: String(e?.message || e) });
        }
    });
    // Perangkat yang merakit menghilang (tab ditutup / HP terkunci) > 4 menit → dialihkan otomatis.
    setInterval(() => {
        for (const p of st.proyek) { const rd = p.render; if (rd?.status === 'jalan' && rd.tahap === 'rakit' && Date.now() - (rd.detak || 0) > 240_000) alihkan(p, rd, `${rd.perangkat || 'Perangkat'} berhenti memberi kabar`); }
        try { for (const f of fs.existsSync(dirBahan) ? fs.readdirSync(dirBahan) : []) { const x = path.join(dirBahan, f); if (Date.now() - fs.statSync(x).mtimeMs > 86400_000 && !st.proyek.some((p) => p.render?.id === f && p.render.status === 'jalan')) fs.rmSync(x, { recursive: true, force: true }); } } catch { /* */ }
    }, 60_000).unref();

    /* ── Paket & penginstal Agen Studio ── */
    function versiAgen() { try { return JSON.parse(fs.readFileSync(path.join(d.agenDir, 'package.json'), 'utf8')).version || '0'; } catch { return '0'; } }
    let paketCache: { versi: string; file: string } | null = null;
    async function paketTgz(): Promise<string> {
        const v = versiAgen(), f = path.join(d.dataDir, `agen-studio-${v}.tgz`);
        if (paketCache?.versi === v && fs.existsSync(f)) return f;
        if (!fs.existsSync(path.join(d.agenDir, 'agen.js'))) throw new Error('Paket Agen Studio belum ada di rilis ini.');
        await new Promise<void>((ok, gagal) => execFile('tar', ['czf', f, '--exclude=node_modules', '-C', d.agenDir, '.'], (e) => (e ? gagal(e) : ok())));
        paketCache = { versi: v, file: f };
        return f;
    }
    app.get('/api/kantor/studio-agen/paket.tgz', async (_req, res) => {
        try { const f = await paketTgz(); res.setHeader('X-Versi', versiAgen()); res.type('application/gzip').sendFile(f); }
        catch (e: any) { res.status(404).json({ ok: false, error: String(e?.message || e) }); }
    });
    app.get('/api/kantor/studio-agen/versi', (_req, res) => { res.json({ ok: true, versi: versiAgen() }); });
    app.get('/api/kantor/studio-agen/pasang.ps1', (_req, res) => {
        try { res.type('text/plain').send(fs.readFileSync(path.join(d.agenDir, 'pasang.ps1'), 'utf8')); } catch { res.status(404).send('# Agen Studio belum tersedia di rilis ini'); }
    });
    app.get('/api/kantor/studio-agen/pasang.sh', (_req, res) => {
        try { res.type('text/plain').send(fs.readFileSync(path.join(d.agenDir, 'pasang.sh'), 'utf8')); } catch { res.status(404).send('# Agen Studio belum tersedia di rilis ini'); }
    });

    /* ── Pekerja VPS (cadangan): dijalankan saat ada antrean yang tidak diambil perangkat ── */
    let anak: ChildProcess | null = null, memasang = false, galatVps = '';
    const dirVps = path.join(d.dataDir, 'agen-vps');
    async function siapkanVps(): Promise<boolean> {
        const v = versiAgen();
        if (!fs.existsSync(path.join(d.agenDir, 'agen.js'))) { galatVps = 'Paket Agen Studio belum ada di rilis ini.'; return false; }
        let terpasang = ''; try { terpasang = fs.readFileSync(path.join(dirVps, '.versi'), 'utf8').trim(); } catch { /* belum */ }
        if (terpasang === v && fs.existsSync(path.join(dirVps, 'node_modules', '@remotion', 'renderer'))) return true;
        memasang = true;
        try {
            fs.mkdirSync(dirVps, { recursive: true });
            for (const f of fs.readdirSync(d.agenDir)) if (f !== 'node_modules') fs.cpSync(path.join(d.agenDir, f), path.join(dirVps, f), { recursive: true });
            await new Promise<void>((ok, gagal) => execFile('npm', ['install', '--omit=dev', '--no-audit', '--no-fund'], { cwd: dirVps, timeout: 15 * 60_000, maxBuffer: 20e6 }, (e, _o, er) => (e ? gagal(new Error(String(er || e.message).slice(-400))) : ok())));
            fs.writeFileSync(path.join(dirVps, '.versi'), v); galatVps = '';
            return true;
        } catch (e: any) { galatVps = `Memasang Agen Studio di VPS gagal: ${e?.message || e}`; console.warn('[Studio video]', galatVps); return false; }
        finally { memasang = false; }
    }
    async function cekVps() {
        if (anak || memasang) return;
        const pcOnline = st.pekerja.some((x) => !x.vps && online(x) && !x.sibuk);
        const perlu = st.proyek.some((p) => p.render?.status === 'antre' && (p.render.pilih === 'vps' || (p.render.pilih === 'otomatis' && (!pcOnline || Date.now() - p.render.dibuat > 90_000))));
        if (!perlu) return;
        if (!(await siapkanVps())) {
            for (const p of st.proyek) if (p.render?.status === 'antre' && p.render.pilih === 'vps') { p.render.status = 'gagal'; p.render.galat = galatVps; p.render.selesai = Date.now(); }
            for (const p of st.proyek) if (p.render?.status === 'antre' && p.render.pilih === 'otomatis' && !p.render.log.includes(galatVps)) p.render.log.push(`VPS cadangan belum bisa dipakai: ${galatVps}`);
            simpan(); return;
        }
        console.log('[Studio video] menjalankan pekerja VPS');
        anak = spawn(process.execPath, [path.join(dirVps, 'agen.js'), 'jalan', '--server', `http://127.0.0.1:${d.portLokal}`, '--token', tokenVps, '--sekali', '--vps'], { cwd: dirVps, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, AGEN_DIR: path.join(d.dataDir, 'agen-vps-kerja') } });
        mulaiBerat('render-vps');
        anak.stdout?.on('data', (x) => process.stdout.write(`[Agen VPS] ${x}`));
        anak.stderr?.on('data', (x) => process.stderr.write(`[Agen VPS] ${x}`));
        anak.on('exit', (kode) => { console.log(`[Studio video] pekerja VPS berhenti (${kode})`); anak = null; selesaiBerat('render-vps'); if (vps) vps.terakhir = 0; });
    }
    setInterval(() => { cekVps().catch(() => {}); }, 30_000).unref();
    /* ── Tugas lain (riset) ── */
    const penangan: Record<string, (t: TugasLain, hasil: any) => Promise<void> | void> = {};
    const dirTugas = path.join(d.dataDir, 'studio-tugas');
    const tugasAgen = (req: Request) => {
        const w = (req as any).pekerja as Pekerja, t = (st.tugas || []).find((x) => x.id === String(req.params.tid));
        if (!t || t.pekerja !== w.id) throw new Error('Tugas tidak ditemukan untuk perangkat ini.');
        return t;
    };
    app.get('/api/kantor/studio-agen/kerja/:tid', agen, r((req) => { const t = tugasAgen(req); return { jenis: t.jenis, data: t.data }; }));
    app.post('/api/kantor/studio-agen/kerja/:tid/progres', agen, r((req) => {
        const t = tugasAgen(req), b = req.body || {};
        if (t.status !== 'jalan') return { batal: true };
        t.persen = angka(b.persen, 0, 100, t.persen); t.langkah = teks(b.langkah, 120) || t.langkah; t.detak = Date.now(); simpan(); return { batal: false };
    }));
    app.post('/api/kantor/studio-agen/kerja/:tid/berkas', agen, async (req: Request, res: Response) => {
        try {
            const t = tugasAgen(req), nama = String(req.query.nama || '').replace(/[^A-Za-z0-9._-]/g, '').slice(0, 80);
            if (!/\.(jpg|json)$/.test(nama)) throw new Error('Jenis berkas tidak dikenal.');
            const dir = path.join(dirTugas, t.id); fs.mkdirSync(dir, { recursive: true });
            await terima(req, path.join(dir, nama), 30e6); t.detak = Date.now(); res.json({ ok: true });
        } catch (e: any) { res.status(400).json({ ok: false, error: String(e?.message || e) }); }
    });
    app.post('/api/kantor/studio-agen/kerja/:tid/selesai', agen, express.json({ limit: '20mb' }), r(async (req) => {
        const t = tugasAgen(req);
        t.status = 'selesai'; t.persen = 100; t.langkah = 'Selesai'; t.selesai = Date.now(); simpan();
        const fn = penangan[t.jenis];
        if (fn) Promise.resolve(fn(t, req.body?.hasil ?? {})).catch((e: any) => console.warn('[Studio] penangan', t.jenis, e?.message || e));
        return {};
    }));
    app.post('/api/kantor/studio-agen/kerja/:tid/gagal', agen, r((req) => {
        const t = tugasAgen(req); t.status = 'gagal'; t.galat = teks(req.body?.galat, 300) || 'Gagal'; t.selesai = Date.now(); simpan();
        const fn = penangan[`${t.jenis}:gagal`]; if (fn) Promise.resolve(fn(t, {})).catch(() => {});
        return {};
    }));
    // Tugas yang perangkatnya hilang > 10 menit → gagal.
    setInterval(() => {
        let ubah = false;
        for (const t of st.tugas || []) if (t.status === 'jalan' && Date.now() - (t.detak || t.dibuat) > 600_000) { t.status = 'gagal'; t.galat = 'Komputer berhenti memberi kabar (mati / tertidur).'; t.selesai = Date.now(); ubah = true; }
        if (st.tugas && st.tugas.length > 80) { st.tugas = st.tugas.slice(-80); ubah = true; }
        if (ubah) simpan();
    }, 60_000).unref();
    const api = {
        st, versiAgen,
        /** Komputer (bukan VPS) yang tersambung, beserta status alatnya (mis. alat.ig = akun riset yang login). */
        pekerjaPc: () => st.pekerja.filter((w) => !w.vps).map((w) => ({ id: w.id, nama: w.nama, online: online(w), sibuk: !!w.sibuk, alat: w.alat, versi: w.versi || '' })),
        antreTugas(jenis: string, pekerja: string, akun: string, data: any): TugasLain {
            if (!st.pekerja.some((w) => w.id === pekerja && !w.vps)) throw new Error('Komputer tidak ditemukan.');
            const ada = (st.tugas || []).find((x) => x.jenis === jenis && x.akun === akun && ['antre', 'jalan'].includes(x.status));
            if (ada) return ada;
            const t: TugasLain = { id: gid(), jenis, pekerja, akun, status: 'antre', data, persen: 0, langkah: 'Menunggu komputer', dibuat: Date.now() };
            st.tugas = [...(st.tugas || []), t]; simpan(); return t;
        },
        tugas: (akun: string) => (st.tugas || []).filter((x) => x.akun === akun || x.akun === '*').slice(-10),
        dirTugas: (id: string) => path.join(dirTugas, id),
        daftarPenangan(jenis: string, fn: (t: TugasLain, hasil: any) => Promise<void> | void) { penangan[jenis] = fn; }
    };
    return api;
}
