import fs from 'fs';
import { GAYA_MANUSIA, PAGAR_SISTEM } from './gayaManusia';
import path from 'path';
import { execFile, spawn, type ChildProcess } from 'child_process';
import type { Pustaka } from './pustaka';
import type { ProfilAi } from './profilAi';
import { extractJson } from './freeLlm';
import type { ModelRouter } from './model';
import type { Rem } from './rem';
import { bacaPdf, namaMutasi } from './pdfBaca';

/**
 * Chat ala WhatsApp dengan AI Hermes yang ASLI (pakai SOUL, ingatan, dan skill masing-masing).
 *  - Thread pribadi: satu per profil Hermes ("default" = Joni).
 *  - Thread "grup": semua AI membaca; yang membalas hanya yang di-@mention atau yang paling relevan.
 * Balasan dibuat dengan `hermes [-p profil] -z "<prompt>"` (sekali jalan, tanpa token Telegram).
 */

/** Lampiran: berkas di Berkas (cloud pribadi) — rel = path relatif di Berkas. */
export interface Lampiran { rel: string; nama: string; ukuran: number; jenis: 'gambar' | 'berkas' }
/** Kartu interaktif di chat (usulan skill/ingatan, jadwal, target, delegasi, perubahan berkas). */
export interface Kartu { jenis: 'skill' | 'ingat' | 'jadwal' | 'target' | 'delegasi' | 'berkas' | 'panggil' | 'info'; status?: 'menunggu' | 'disetujui' | 'ditolak' | 'selesai' | 'dipulihkan' | 'proses' | 'gagal'; data: any }
export interface Pesan { id: string; dari: string; nama: string; teks: string; at: number; status?: 'gagal'; berat?: boolean; lampiran?: Lampiran[]; sesi?: boolean; detik?: number; otak?: string; kartu?: Kartu; tok?: number; usd?: number; terjadwal?: string }
/** Balasan yang sedang dikerjakan (ditampilkan langsung di chat: waktu berjalan, aktivitas, teks sementara). */
export interface Live { ai: string; nama: string; mulai: number; teks: string; aktivitas: string[]; log: string[]; otak: string; proses?: ChildProcess; henti?: boolean; alih?: boolean }
/** Ringkasan satu kali kerja AI (untuk usulan skill, pemakaian skill, cadangan berkas). */
export interface SelesaiJalan { thread: string; ai: string; nama: string; detik: number; log: string[]; prompt: string; out: string; ok: boolean; permintaan: string }
export const TANDA_SESI = '— Sesi baru —';
/** Grup buatan Pak Rico (seperti grup WhatsApp): nama, ikon emoji, anggota AI. */
export interface GrupChat { id: string; nama: string; ikon: string; anggota: string[]; dibuat: number }
export interface Anggota { id: string; nama: string; peran: string; deskripsi: string }
type Llm = { complete(system: string, user: string, maxTokens?: number, attempts?: number): Promise<string | null> } | null;

const MAX_SIMPAN = 300;
const RIWAYAT_PROMPT = 14;
const RIWAYAT_LAMA = 6 * 3600_000;
const BATAS_WAKTU = 6 * 60_000;
/** Prompt yang menyuruh memakai skill / web harus tetap lewat Hermes (punya alat). */
const BUTUH_ALAT = /pakai skill|buka web|cari di web|\/ig-[a-z]|\/reels-cepat|\/video-edit/i;

/** Batas harian pemakaian model berbayar ("berat") supaya tagihan tidak kebablasan. */
export class KuotaBerat {
    private file: string;
    constructor(dataDir: string, public model: string, public perHari: number) {
        try { fs.mkdirSync(dataDir, { recursive: true }); } catch { /* */ }
        this.file = path.join(dataDir, 'kantor-berat.json');
    }
    private hari() { return new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10); }
    terpakai(): number {
        try { const j = JSON.parse(fs.readFileSync(this.file, 'utf8')); return j.hari === this.hari() ? Number(j.n) || 0 : 0; } catch { return 0; }
    }
    /** true = boleh pakai model berbayar (dan langsung dihitung). */
    ambil(): boolean {
        const n = this.terpakai();
        if (n >= this.perHari) return false;
        try { fs.writeFileSync(this.file, JSON.stringify({ hari: this.hari(), n: n + 1 })); } catch { /* */ }
        return true;
    }
}

/** Jalankan satu AI Hermes sekali. berat = pakai model berbayar (Claude) untuk tugas sulit. */
export async function hermesSekali(run: (bin: string, args: string[]) => Promise<string>, bin: string, profil: string, prompt: string, modelBerat?: string): Promise<string> {
    const prof = profil === 'default' ? [] : ['-p', profil];
    const model = modelBerat ? ['-m', modelBerat, '--provider', 'openrouter'] : [];
    try { return bersihkan(await run(bin, [...prof, ...model, '-z', prompt])); }
    catch (e: any) {
        // Hermes versi lama belum punya -z (oneshot) → pakai "chat -Q -q".
        if (!/unrecognized|invalid choice|no such option|unknown option/i.test(String(e?.message))) throw e;
        return bersihkan(await run(bin, [...prof, ...model, 'chat', '-Q', '-q', prompt]));
    }
}

export class Percakapan {
    private dir: string;
    private menulis = new Map<string, Set<string>>(); // thread → id AI yang sedang mengetik
    private antrean = new Map<string, Promise<void>>(); // satu proses Hermes per profil
    private jalan = 0;
    private seq = Date.now();
    private live = new Map<string, Map<string, Live>>();
    private henti = new Map<string, number>(); // thread → waktu Bapak menekan Stop
    /** Pustaka berkas bersama (diisi index.ts). */
    pustaka?: Pustaka;
    /** Instruksi khusus, skill buatan Bapak, dan pilihan otak per AI (diisi index.ts). */
    profil?: ProfilAi;
    /** Papan kerja AI (opsional): tiap kali AI bekerja dicatat To do → Proses → Selesai. */
    papan?: { catat: (x: { ai: string; nama: string; judul: string; detail?: string; sumber: 'chat' | 'trading' | 'tugas'; status?: 'todo' | 'proses' }) => string; ubah: (id: string | undefined, status: 'proses' | 'selesai' | 'gagal', hasil?: string) => void };
    private catatKerja(thread: string, aiId: string): string | undefined {
        if (!this.papan) return undefined;
        const ai = this.roster().find((a) => a.id === aiId);
        const trading = thread.startsWith('trading-');
        const terakhir = [...this.baca(thread)].reverse().find((m) => m.dari === 'owner')?.teks || '';
        return this.papan.catat({ ai: aiId, nama: ai?.nama || aiId, judul: trading ? 'Konsultasi di halaman Trading' : thread === 'grup' || this.grupCari(thread) ? `Membalas di grup ${this.infoThread(thread).nama}` : 'Membalas chat pribadi', detail: terakhir, sumber: trading ? 'trading' : 'chat', status: 'todo' });
    }

    /** R8 · catatan serah-terima nyata (Joni menugaskan → anggota melapor balik), untuk amplop di peta kantor. */
    serah: Array<{ id: number; dari: string; ke: string; judul: string; jenis: 'tugas' | 'laporan'; at: number }> = [];
    private serahSeq = 0;
    catatSerah(dari: string, ke: string, judul: string, jenis: 'tugas' | 'laporan') {
        this.serah.push({ id: ++this.serahSeq, dari, ke, judul: judul.replace(/\s+/g, ' ').slice(0, 100), jenis, at: Date.now() });
        this.serah = this.serah.slice(-100);
    }
    /** Otak berat dari langganan Claude Pak Rico (diisi index.ts). */
    claude?: { boleh(): boolean; jalankan(aiId: string, prompt: string): Promise<{ teks: string; usd: number }> };
    /** R5 · potongan ingatan rekan setim yang relevan dengan pesan terakhir (diisi index.ts). */
    ingatanRekan?: (aiId: string, teks: string) => string;
    private dataDir: string;
    constructor(
        dataDir: string,
        private hermesBin: string,
        private ownerName: string,
        private roster: () => Anggota[],
        private llm: () => Llm,
        private kuota: KuotaBerat | null = null,
        private run: (bin: string, args: string[]) => Promise<string> = jalankan
    ) {
        this.dataDir = dataDir;
        this.dir = path.join(dataDir, 'percakapan');
        fs.mkdirSync(this.dir, { recursive: true });
    }

    private rekanUntuk(aiId: string, thread: string) {
        try { const t = [...this.baca(thread)].reverse().find((m) => m.dari === 'owner')?.teks || ''; return t ? this.ingatanRekan?.(aiId, t) || '' : ''; } catch { return ''; }
    }

    /* ── Penyimpanan ── */
    private file(thread: string) { return path.join(this.dir, `${thread.replace(/[^a-z0-9_-]/gi, '_')}.json`); }
    /** Cache isi thread per waktu ubah berkas: daftar chat & polling tidak lagi membaca+mengurai berkas penuh berulang kali. */
    private cacheBaca = new Map<string, { m: number; list: Pesan[] }>();
    /** Versi thread (waktu ubah berkas) — klien yang sudah punya versi ini tidak perlu dikirimi ulang. */
    versi(thread: string): number { try { return fs.statSync(this.file(thread)).mtimeMs; } catch { return 0; } }
    baca(thread: string): Pesan[] {
        const m = this.versi(thread); if (!m) return [];
        const c = this.cacheBaca.get(thread); if (c && c.m === m) return c.list.slice();
        try { const list = JSON.parse(fs.readFileSync(this.file(thread), 'utf8')); this.cacheBaca.set(thread, { m, list }); return list.slice(); } catch { return []; }
    }
    private tulis(thread: string, list: Pesan[]) {
        fs.writeFileSync(this.file(thread), JSON.stringify(list.slice(-MAX_SIMPAN)));
    }
    private tambah(thread: string, p: Omit<Pesan, 'id'>): Pesan {
        const list = this.baca(thread);
        const msg = { ...p, id: (this.seq++).toString(36) };
        list.push(msg);
        this.tulis(thread, list);
        if (msg.dari !== 'owner') try { this.onPesan?.(thread, msg); } catch (e: any) { console.warn('[Chat] notifikasi:', e?.message || e); }
        return msg;
    }
    /** Dipanggil tiap ada pesan baru dari AI (untuk notifikasi HP). */
    onPesan?: (thread: string, p: Pesan) => void;

    /* ── Grup buatan sendiri ── */
    private fileGrup() { return path.join(this.dir, '_grup.json'); }
    grupList(): GrupChat[] { try { return JSON.parse(fs.readFileSync(this.fileGrup(), 'utf8')); } catch { return []; } }
    private grupSimpan(g: GrupChat[]) { fs.writeFileSync(this.fileGrup(), JSON.stringify(g)); }
    grupCari(id: string) { return this.grupList().find((g) => g.id === id); }
    /** Info judul untuk thread mana pun (dipakai notifikasi & tampilan). */
    infoThread(id: string): { nama: string; ikon: string; grup: boolean } {
        if (id === 'grup') return { nama: 'Grup Kantor', ikon: '👥', grup: true };
        const g = this.grupCari(id); if (g) return { nama: g.nama, ikon: g.ikon, grup: true };
        const a = this.roster().find((x) => x.id === id); return { nama: a ? a.nama : id, ikon: '🤖', grup: false };
    }
    private anggotaThread(thread: string): Anggota[] {
        const r = this.roster();
        if (thread === 'grup') return r;
        const g = this.grupCari(thread); if (g) return r.filter((a) => g.anggota.includes(a.id));
        return r.filter((a) => a.id === thread);
    }
    grupSimpanSatu(x: { id?: string; nama: string; ikon: string; anggota: string[] }): GrupChat {
        const ids = new Set(this.roster().map((a) => a.id));
        const nama = String(x.nama || '').trim().slice(0, 50), ikon = Array.from(String(x.ikon || '👥').trim()).slice(0, 2).join('') || '👥';
        const anggota = [...new Set((x.anggota || []).map(String))].filter((a) => ids.has(a)).slice(0, 30);
        if (!nama) throw new Error('Nama grup wajib diisi.');
        if (!anggota.length) throw new Error('Pilih minimal satu anggota.');
        const list = this.grupList();
        if (x.id) {
            const g = list.find((y) => y.id === x.id); if (!g) throw new Error('Grup tidak ditemukan.');
            const lama = new Set(g.anggota);
            Object.assign(g, { nama, ikon, anggota }); this.grupSimpan(list);
            const masuk = anggota.filter((a) => !lama.has(a)).map((a) => this.roster().find((r) => r.id === a)?.nama).filter(Boolean);
            const keluar = [...lama].filter((a) => !anggota.includes(a)).map((a) => this.roster().find((r) => r.id === a)?.nama).filter(Boolean);
            if (masuk.length || keluar.length) this.tambahSistem(g.id, [masuk.length ? `${this.ownerName} menambahkan ${masuk.join(', ')}` : '', keluar.length ? `${this.ownerName} mengeluarkan ${keluar.join(', ')}` : ''].filter(Boolean).join(' · '));
            return g;
        }
        const g: GrupChat = { id: `g-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`, nama, ikon, anggota, dibuat: Date.now() };
        list.push(g); this.grupSimpan(list);
        this.tambahSistem(g.id, `${this.ownerName} membuat grup "${nama}" dan menambahkan ${anggota.map((a) => this.roster().find((r) => r.id === a)?.nama || a).join(', ')}`);
        return g;
    }
    grupHapus(id: string) { this.grupSimpan(this.grupList().filter((g) => g.id !== id)); try { fs.rmSync(this.file(id), { force: true }); } catch { /* */ } }
    private tambahSistem(thread: string, teks: string) { const list = this.baca(thread); list.push({ id: (this.seq++).toString(36), dari: 'sistem', nama: 'info', teks, at: Date.now() }); this.tulis(thread, list); }

    /* ── Lampiran ── */
    /** Folder Berkas tempat AI menaruh file untuk Pak Rico (diisi index.ts). */
    berkasRoot?: string;
    private teksLampiran(l0?: Lampiran[]) {
        // Mutasi / rekening koran bank tidak diberikan ke AI (aturan privasi) — lokasinya pun tidak disebut.
        const l = (l0 || []).filter((x) => !(/\.pdf$/i.test(x.nama) && (namaMutasi(x.nama) || this.pustaka?.rahasia(x.rel))));
        if (!l.length || !this.berkasRoot) return '';
        return `\nLampiran dari ${this.ownerName} (bisa kamu buka/baca di komputer ini${l.some((x) => x.jenis === 'gambar') ? '; gambar bisa kamu lihat dengan alat visi bila ada' : ''}):\n${l.map((x) => `- ${path.join(this.berkasRoot!, x.rel)} (${x.nama})`).join('\n')}`;
    }
    /** Hasil baca gambar per berkas (supaya gambar yang sama tidak dibaca ulang tiap balasan). */
    private cacheGambar = new Map<string, string>();
    /**
     * Gambar dari Pak Rico dibaca dulu dengan model visi ATAS NAMA AI yang menjawab (gotong royong, tercatat di papan),
     * lalu isinya dimasukkan ke prompt — jadi AI mana pun (termasuk lewat Hermes) bisa "melihat" gambarnya.
     */
    private async bacaGambar(aiId: string, nama: string, l?: Lampiran[]): Promise<string> {
        const gb = (l || []).filter((x) => x.jenis === 'gambar').slice(0, 3);
        const root = this.berkasRoot, router = this.router;
        if (!gb.length || !router?.visiAda() || !root) return '';
        const hasil: string[] = [];
        const belum = gb.filter((x) => !this.cacheGambar.has(x.rel));
        if (belum.length) {
            const kerja = this.papan?.catat({ ai: aiId, nama, judul: `Melihat ${belum.length} gambar dari ${this.ownerName}`, detail: belum.map((x) => x.nama).join(', '), sumber: 'chat', status: 'proses' });
            try {
                const data = belum.map((x) => {
                    const abs = path.join(root, x.rel);
                    if (!abs.startsWith(root) || x.ukuran > 8 * 1024 * 1024) throw new Error(`${x.nama} terlalu besar (maks 8 MB).`);
                    const ext = path.extname(x.nama).toLowerCase();
                    const mime = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : ext === '.gif' ? 'image/gif' : 'image/jpeg';
                    return { mime, data: fs.readFileSync(abs) };
                });
                const r = await router.lihat(aiId, nama, `Salin dulu SEMUA teks yang terlihat persis apa adanya (huruf hias, miring, kecil, tulisan di gambar/logo/grafik juga; tulis [tidak terbaca] bila ragu, jangan menebak). Lalu jelaskan isi ${belum.length > 1 ? 'tiap gambar (beri nomor sesuai urutan)' : 'gambar ini'} selengkap mungkin untuk rekan kerja yang tidak bisa melihatnya: teks yang terbaca (salin persis angka, nama, tanggal), objek, grafik (judul, sumbu, tren, nilai penting), tabel. Jangan menebak hal yang tidak terlihat.`, data, 4000, true);
                const bagian = r.teks;
                for (const x of belum) { this.cacheGambar.set(x.rel, belum.length > 1 ? `(gabungan ${belum.map((y) => y.nama).join(', ')}) ${bagian}` : bagian); this.pustaka?.isiGambar(x.rel, bagian); }
                if (this.cacheGambar.size > 200) this.cacheGambar.delete(this.cacheGambar.keys().next().value as string);
                this.papan?.ubah(kerja, 'selesai', `[${r.model}] ${r.teks.slice(0, 300)}`);
            } catch (e: any) {
                this.papan?.ubah(kerja, 'gagal', String(e?.message || e));
                return `\n(Gambar dari ${this.ownerName} belum bisa dibaca otomatis: ${String(e?.message || e).slice(0, 160)}. Kalau kamu punya alat visi, buka berkasnya langsung.)`;
            }
        }
        const sudah = new Set<string>();
        for (const x of gb) { const t = this.cacheGambar.get(x.rel); if (t && !sudah.has(t)) { sudah.add(t); hasil.push(`- ${x.nama}: ${t.slice(0, 3000)}`); } }
        return hasil.length ? `\nISI GAMBAR yang dikirim ${this.ownerName} (sudah kamu lihat dengan model visi):\n${hasil.join('\n')}` : '';
    }
    /**
     * PDF dari Pak Rico dibaca kantor dulu (teks + OCR halaman scan) lalu isinya masuk prompt — AI tidak perlu membuka sendiri.
     * PDF yang dikirim lebih awal di sesi ini ikut diingatkan secara ringkas (isi lengkap ada di berkas teks).
     */
    private async bacaPdfLampiran(thread: string, aiId: string, nama: string): Promise<string> {
        const root = this.berkasRoot; if (!root) return '';
        const semua = this.baca(thread); const iSesi = semua.map((p) => !!p.sesi).lastIndexOf(true);
        const owner = semua.slice(iSesi + 1).filter((m) => m.dari === 'owner').slice(-10);
        const akhir = owner[owner.length - 1];
        const baru = (akhir?.lampiran || []).filter((x) => /\.pdf$/i.test(x.nama)).slice(0, 3);
        const lama = owner.slice(0, -1).flatMap((m) => m.lampiran || []).filter((x) => /\.pdf$/i.test(x.nama) && !baru.some((y) => y.rel === x.rel)).slice(-2);
        if (!baru.length && !lama.length) return '';
        const router = this.router;
        const lihat = router?.visiAda() ? (p: string, g: Array<{ mime: string; data: Buffer }>) => router.lihat(aiId, nama, p, g, 4000, true) : null;
        const kerja = baru.length ? this.papan?.catat({ ai: aiId, nama, judul: `Membaca ${baru.length} PDF dari ${this.ownerName}`, detail: baru.map((x) => x.nama).join(', '), sumber: 'chat', status: 'proses' }) : undefined;
        const out: string[] = []; const jatah = Math.floor(60_000 / Math.max(1, baru.length));
        for (const [i, x] of [...baru, ...lama].entries()) {
            const abs = path.resolve(root, x.rel); if (!abs.startsWith(path.resolve(root) + path.sep)) continue;
            const ringkas = i >= baru.length;
            try {
                const r = await bacaPdf(abs, this.dataDir, lihat);
                if (r.status === 'mutasi') this.pustaka?.tandaiRahasia(x.rel);
                if (r.status !== 'ok') { out.push(`(PDF "${x.nama}": ${r.catatan})`); continue; }
                if (!ringkas) this.pustaka?.isiGambar(x.rel, r.teks.replace(/--- Halaman \d+ ---|\[OCR[^\]]*\]/g, ' '));
                const maks = ringkas ? 5000 : jatah;
                const isi = r.teks.length > maks ? `${r.teks.slice(0, maks)}\n… (terpotong — teks lengkap ada di ${r.fileTeks}, buka dengan alatmu bila perlu)` : r.teks;
                out.push(`=== ${ringkas ? 'PDF yang dikirim sebelumnya' : 'ISI PDF'} "${x.nama}" (${r.dibaca} dari ${r.halaman} halaman${r.scan ? `, ${r.scan} halaman scan dibaca dengan OCR` : ''}) ===\n${isi}\n=== AKHIR PDF ===${r.catatan ? `\n(Catatan: ${r.catatan})` : ''}`);
            } catch (e: any) { out.push(`(PDF "${x.nama}" gagal dibaca: ${String(e?.message || e).slice(0, 160)})`); }
        }
        this.papan?.ubah(kerja, 'selesai', out.join('\n').slice(0, 300));
        return out.length ? `\nPDF dari ${this.ownerName} SUDAH DIBACA kantor untukmu (jangan bilang tidak bisa membuka file; kutip angka persis dari sini):\n${out.join('\n\n')}` : '';
    }
    private blokPustaka(thread: string) {
        try { return this.pustaka?.untukPrompt(this.terakhirDari(thread), this.ownerName, (id) => this.roster().find((a) => a.id === id)?.nama || id) || ''; } catch { return ''; }
    }
    private petunjukKirimFile(aiNama: string) {
        if (!this.berkasRoot) return '';
        const dir = path.join(this.berkasRoot, 'Dari AI', aiNama.replace(/[^\w .-]+/g, ''));
        return `Kalau kamu membuat file/gambar untuk ${this.ownerName}, simpan di folder ${dir}/ lalu tulis satu baris per file: [[lampiran: Dari AI/${aiNama.replace(/[^\w .-]+/g, '')}/nama-file.ext]] — file itu akan muncul sebagai lampiran di chat.`;
    }
    /** Ambil penanda [[lampiran: ...]] dari jawaban AI → lampiran sungguhan (hanya file yang benar-benar ada di Berkas). */
    private ambilLampiran(out: string): { teks: string; lampiran: Lampiran[] } {
        const lampiran: Lampiran[] = [];
        const teks = out.replace(/\[\[\s*lampiran\s*:\s*([^\]]+?)\s*\]\]/gi, (_m, p: string) => {
            if (!this.berkasRoot) return '';
            let rel = p.trim().replace(/^\/+/, '');
            if (path.isAbsolute(p.trim()) && p.trim().startsWith(this.berkasRoot)) rel = path.relative(this.berkasRoot, p.trim());
            const abs = path.resolve(this.berkasRoot, rel);
            if (!abs.startsWith(path.resolve(this.berkasRoot) + path.sep)) return '';
            try { const st = fs.statSync(abs); if (st.isFile() && lampiran.length < 10) lampiran.push({ rel: path.relative(this.berkasRoot, abs), nama: path.basename(abs), ukuran: st.size, jenis: /\.(png|jpe?g|gif|webp)$/i.test(abs) ? 'gambar' : 'berkas' }); } catch { /* file tidak ada */ }
            return '';
        }).replace(/\n{3,}/g, '\n\n').trim();
        return { teks, lampiran };
    }

    /** Daftar thread untuk layar depan chat. */
    daftar() {
        const roster = this.roster();
        const item = (id: string, nama: string, peran: string) => {
            const list = this.baca(id);
            const last = list[list.length - 1];
            return { id, nama, peran, terakhir: last ? { nama: last.nama, teks: last.teks.slice(0, 120), at: last.at } : null, menulis: Array.from(this.menulis.get(id) || []) };
        };
        const grup = this.grupList().map((g) => ({ ...item(g.id, g.nama, `${g.anggota.length} anggota`), grup: true, ikon: g.ikon, anggota: g.anggota }));
        return [{ ...item('grup', 'Grup Kantor', `${roster.length} anggota`), grup: true, ikon: '👥', anggota: roster.map((a) => a.id) }, ...grup, ...roster.map((a) => item(a.id, a.nama, a.peran))];
    }

    thread(id: string, sudahV?: number) {
        const v = this.versi(id), menulis = Array.from(this.menulis.get(id) || []);
        const live = this.liveThread(id);
        if (sudahV && v && sudahV === v) return { id, sama: true, v, menulis, live };
        return { id, v, pesan: this.baca(id).slice(-150), menulis, live };
    }

    /* ── Kirim pesan dari Pak Rico ── */
    /** Perintah garis miring (/baru, /ulang, /jadwal …). null = bukan perintah kantor → diteruskan ke AI. Diisi hermesPlus. */
    slash?: (thread: string, teks: string) => Promise<string | void> | null;
    kirim(thread: string, teks: string, lampiran: Lampiran[] = [], mode: 'alih' | 'antre' = 'alih'): Pesan {
        const roster = this.roster();
        const kustom = this.grupCari(thread);
        if (thread !== 'grup' && !kustom && !roster.some((a) => a.id === thread)) throw new Error('Chat tidak ditemukan.');
        const t = teks.trim().slice(0, 2000);
        if (!t && !lampiran.length) throw new Error('Pesan kosong.');
        const msg = this.tambah(thread, { dari: 'owner', nama: this.ownerName, teks: t, at: Date.now(), ...(lampiran.length ? { lampiran: lampiran.slice(0, 10) } : {}) });
        for (const l of lampiran) try { this.pustaka?.catat(l, thread, 'owner'); } catch { /* */ }
        // Perintah garis miring dikerjakan kantor langsung.
        const sl = t.startsWith('/') && !lampiran.length ? this.slash?.(thread, t) : null;
        if (sl) {
            sl.then((jawab) => { if (jawab) this.tambahSistem(thread, jawab); }).catch((e) => this.tambahSistem(thread, `⚠️ ${String(e?.message || e).slice(0, 300)}`));
            return msg;
        }
        // Pesan baru saat AI masih bekerja → hentikan lalu alihkan ke pesan ini (seperti Hermes "interrupt & redirect").
        if (mode === 'alih' && this.sibuk(thread)) {
            this.hentikan(thread, true); this.dialihkan.add(thread);
            this.picu(thread, t, 30);
            return msg;
        }
        // Perintah jadwal ("laporan pagi jam 06.30", "matikan pantauan folder X") dikerjakan kantor langsung, tanpa AI.
        const jawabJadwal = t && !lampiran.length ? this.perintahJadwal?.(t) : null;
        if (jawabJadwal) {
            const ai = roster.find((a) => a.id === thread) || roster.find((a) => a.id === 'trading') || roster.find((a) => a.id === 'default') || roster[0];
            setTimeout(() => this.tambah(thread, { dari: ai.id, nama: ai.nama, teks: jawabJadwal, at: Date.now() }), 400);
            return msg;
        }
        this.picu(thread, t);
        return msg;
    }

    /** Chat konsultasi dengan data terlampir (mis. halaman Trading): thread terpisah, jawaban HANYA dari data. */
    kirimDenganData(thread: string, aiId: string, teks: string, data: string, aturan: string): Pesan {
        if (!this.roster().some((a) => a.id === aiId)) throw new Error('AI tidak ditemukan.');
        const t = teks.trim().slice(0, 2000);
        if (!t) throw new Error('Pesan kosong.');
        const msg = this.tambah(thread, { dari: 'owner', nama: this.ownerName, teks: t, at: Date.now() });
        this.balas(thread, aiId, { data, aturan }).catch((e) => console.warn('[Chat data]', e?.message || e));
        return msg;
    }

    /**
     * Beri pekerjaan langsung ke satu AI (lewat Hermes, antre per AI) tanpa menulis ke chat.
     * Tercatat di papan kerja atas nama AI itu. Mengembalikan teks hasilnya.
     */
    tugas(aiId: string, judul: string, prompt: string, detail?: string, sumber: 'tugas' | 'trading' = 'tugas', alat = false): Promise<string> {
        const ai = this.roster().find((a) => a.id === aiId);
        if (!ai) return Promise.reject(new Error(`AI "${aiId}" tidak ada di kantor.`));
        const kerja = this.papan?.catat({ ai: aiId, nama: ai.nama, judul, detail, sumber, status: 'todo' });
        const prev = this.antrean.get(aiId) || Promise.resolve();
        const hasil = prev.then(() => this.jalankanTugas(aiId, ai.nama, prompt, kerja, alat || BUTUH_ALAT.test(prompt)));
        this.antrean.set(aiId, hasil.then(() => undefined, () => undefined));
        return hasil;
    }
    /** Pengatur model (hemat token): tugas teks tanpa alat dicoba dulu di model langsung (Gemini/Groq), lalu Hermes. */
    router?: ModelRouter;
    private langsungJalan = 0;
    private async jalankanTugas(aiId: string, nama: string, prompt: string, kerja: string | undefined, alat: boolean): Promise<string> {
        const r = this.router;
        if (r && !alat) {
            const sigT = `tugas:${prompt.replace(/\s+/g, ' ').slice(0, 80)}`;
            await this.remCek(aiId, sigT, kerja);
            for (const o of r.rute(aiId)) {
                if (o.cara === 'hermes') break;
                while (this.langsungJalan >= 4) await new Promise((res) => setTimeout(res, 800));
                this.langsungJalan++; this.papan?.ubah(kerja, 'proses');
                try {
                    const out = bersihkan(await r.langsung(o, aiId, nama, prompt));
                    r.catat(aiId, o.id, prompt.length, out.length, true);
                    this.rem?.catat(aiId, prompt.length, out.length, true, sigT);
                    this.papan?.ubah(kerja, 'selesai', `[${o.label}] ${out}`);
                    return out;
                } catch (e: any) { r.catat(aiId, o.id, prompt.length, 0, false); console.warn(`[Model] ${aiId} via ${o.id} gagal:`, e?.message || e); }
                finally { this.langsungJalan--; }
            }
        }
        return this.jalankanAi(`kerja-${aiId}`, aiId, prompt, false, kerja);
    }
    /** Pesan dari AI/sistem ke sebuah thread tanpa memicu balasan (mis. laporan HR, permintaan persetujuan Joni). */
    pesan(thread: string, dari: string, nama: string, teks: string): Pesan {
        return this.tambah(thread, { dari, nama, teks: teks.slice(0, 6000), at: Date.now() });
    }
    /** Kapan terakhir Pak Rico menulis di chat mana pun (untuk "minggu ini belum ada perintah"). */
    terakhirOwner(): number {
        let t = 0;
        for (const id of ['grup', ...this.grupList().map((g) => g.id), ...this.roster().map((a) => a.id)]) for (const m of this.baca(id)) if (m.dari === 'owner' && m.at > t) t = m.at;
        return t;
    }

    /** Anggota yang di-@sebut (atau @semua = para kepala). Kosong = Joni yang menentukan. */
    disebut(teks: string, thread = 'grup'): string[] {
        const roster = this.anggotaThread(thread);
        if (/@(semua|all)\b/i.test(teks)) return roster.filter((a) => a.id === 'default' || !a.id.includes('-')).map((a) => a.id);
        return roster.filter((a) => new RegExp(`@(${esc(a.nama)}|${esc(a.id)})\\b`, 'i').test(teks)).slice(0, 4).map((a) => a.id);
    }

    /** Riwayat untuk prompt: tiap pesan berjam; yang lebih lama dari 6 jam ditandai "sudah lewat" supaya tidak dibahas ulang. */
    private riwayat(thread: string) {
        const semua = this.baca(thread); const iSesi = semua.map((p) => !!p.sesi).lastIndexOf(true);
        const list = semua.slice(iSesi + 1).filter((p) => p.dari !== 'sistem').slice(-RIWAYAT_PROMPT);
        const kini = Date.now();
        const jam = (t: number) => new Date(t + 7 * 3600_000).toISOString().slice(5, 16).replace('T', ' ');
        const satu = (p: Pesan, maks: number) => `[${jam(p.at)}] ${p.dari === 'owner' ? this.ownerName : p.nama}: ${p.teks.slice(0, maks)}${p.lampiran?.length ? ` [lampiran: ${p.lampiran.map((l) => l.nama).join(', ')}]` : ''}`;
        const lama = list.filter((p) => kini - p.at > RIWAYAT_LAMA), baru = list.filter((p) => kini - p.at <= RIWAYAT_LAMA);
        const out: string[] = [];
        if (lama.length) out.push(`(Percakapan LAMA — lebih dari 6 jam lalu, SUDAH LEWAT. Jangan dibahas, ditagih, atau dilaporkan lagi kecuali ${this.ownerName} menanyakannya sekarang.)`, ...lama.map((p) => satu(p, 300)));
        if (baru.length) out.push(lama.length ? '(Percakapan sekarang:)' : '', ...baru.map((p) => satu(p, 1200)));
        return out.filter(Boolean).join('\n');
    }
    /** Pesan terakhir Pak Rico di thread — ditulis ulang di akhir prompt sebagai satu-satunya yang harus dijawab. */
    private terakhirDari(thread: string) { return [...this.baca(thread)].reverse().find((m) => m.dari === 'owner')?.teks || ''; }
    private fokus(thread: string) {
        const t = this.terakhirDari(thread);
        return t ? `PESAN TERAKHIR ${this.ownerName} yang harus kamu jawab SEKARANG (jawab ini saja, bukan topik lama): "${t.slice(0, 1500)}"` : '';
    }
    /** Data Sinyal terbaru untuk pertanyaan soal saham (diisi index.ts). null = bukan soal saham / AI ini bukan tim trading. */
    dataSaham?: (aiId: string, teks: string) => { data: string; aturan: string } | null;
    /** Perintah jadwal laporan lewat chat (diisi index.ts). Mengembalikan balasan, atau null kalau bukan perintah jadwal. */
    perintahJadwal?: (teks: string) => string | null;
    /** Blok tambahan di prompt: target aktif, ringkasan sesi lama yang relevan, cara membuat jadwal/target/ingatan. Diisi hermesPlus. */
    blokTambahan?: (aiId: string, thread: string, teks: string) => string;
    /** Olah penanda dari jawaban AI. Diisi hermesPlus. */
    olahPenanda?: (thread: string, aiId: string, out: string) => { teks: string; lanjut?: () => void } | null;
    /** AI yang paling tepat menjawab soal saham di grup (diisi index.ts). */
    ahliSaham?: string;

    private async balasGrup(teks: string, thread = 'grup') {
        const sebut = this.disebut(teks, thread);
        if (sebut.length) { for (const id of sebut) await this.balas(thread, id); return; }
        const roster = this.anggotaThread(thread);
        const namaGrup = this.infoThread(thread).nama;
        // Grup kecil berisi satu AI → langsung dia yang menjawab.
        if (roster.length === 1) { await this.balas(thread, roster[0].id); return; }
        // Tanpa tag: moderator (Joni kalau ada di grup; kalau tidak, kepala divisi pertama / anggota pertama) membaca, lalu menjawab atau menugaskan.
        const joni = roster.find((a) => a.id === 'default') || roster.find((a) => !a.id.includes('-')) || roster[0];
        if (!joni) return;
        const ahli = this.ahliSaham && joni.id !== this.ahliSaham && this.dataSaham?.(this.ahliSaham, teks) ? roster.find((a) => a.id === this.ahliSaham) : undefined;
        // Pertanyaan soal saham → langsung ke ahli trading (dia menerima data Sinyal terbaru), tanpa perantara.
        if (ahli) { await this.balas(thread, ahli.id); return; }
        const daftar = roster.filter((a) => a.id !== joni.id).map((a) => `- ${a.id}: ${a.nama} (${a.peran}) — ${a.deskripsi}`.slice(0, 220)).join('\n');
        const prompt = [
            `[Grup chat "${namaGrup}" di aplikasi Kantor Virtual. Kamu ${joni.nama} (${joni.peran}), moderator grup ini.]`,
            'Riwayat terakhir:', this.riwayat(thread), '',
            'Anggota & jobdesk:', daftar, '',
            this.fokus(thread), '',
            `Tentukan cara terbaik menanggapi pesan terakhir ${this.ownerName}:`,
            '- Kalau sapaan/umum/koordinasi atau tidak cocok untuk siapa pun → jawab sendiri.',
            '- Kalau cocok dengan jobdesk anggota → tugaskan 1–3 anggota (urut: yang hasilnya dibutuhkan yang lain lebih dulu), beri instruksi lengkap & jelas.',
            '- "berat": true HANYA kalau tugas butuh analisis panjang/berlapis, dokumen penting, atau model gratis kemungkinan gagal. Selain itu false (gratis).',
            'Jawab HANYA JSON tanpa teks lain:',
            '{"pesan":"kalimat singkatmu di grup, mis. \\"Uang, tolong cek pengeluaran bulan ini ya.\\"","jawaban":"isi jawabanmu kalau kamu menjawab sendiri; kosongkan kalau menugaskan","tugaskan":[{"id":"<id-profil>","instruksi":"...","berat":false}]}'
        ].join('\n');
        const out = await this.jalankanAi(thread, joni.id, prompt, false).catch((e) => { this.gagal(thread, joni, e); return null; });
        if (out === null) return;
        const j = extractJson(out);
        // Id anggota dicocokkan longgar (id persis, nama, atau "Nama - Peran") supaya penyerahan tidak terbuang.
        const cari = (x: string) => { const k = x.toLowerCase().trim(); return roster.find((a) => a.id.toLowerCase() === k) || roster.find((a) => a.nama.toLowerCase() === k) || roster.find((a) => k.includes(a.nama.toLowerCase()) || (a.id.length >= 5 && k.includes(a.id.toLowerCase()))); };
        const tugas: Array<{ id: string; instruksi: string; berat: boolean }> = (Array.isArray(j?.tugaskan) ? j.tugaskan : [])
            .map((t: any) => ({ id: cari(String(t?.id || t?.nama || ''))?.id || '', instruksi: String(t?.instruksi || '').slice(0, 1500), berat: t?.berat === true }))
            .filter((t: any) => t.id && t.id !== joni.id).slice(0, 3);
        const ownerT = this.terakhirDari(thread);
        const jawaban = String(j?.jawaban || '').trim(), pengantar = String(j?.pesan || '').trim();
        if (!tugas.length) {
            const isi = j ? jawaban || pengantar : String(out || '').trim();
            // Jangan pernah memantulkan pertanyaan Pak Rico / pengantar kosong: minta Joni menjawab langsung.
            if (!isi || samaDengan(isi, ownerT) || (!jawaban && j && pengantar.length < 80)) { await this.balas(thread, joni.id); return; }
            this.tambah(thread, { dari: joni.id, nama: joni.nama, teks: isi, at: Date.now() });
            return;
        }
        if (j) j.pesan = samaDengan(pengantar, ownerT) ? '' : pengantar;
        const nama = (id: string) => roster.find((a) => a.id === id)?.nama || id;
        this.tambah(thread, { dari: joni.id, nama: joni.nama, teks: String(j?.pesan || '').trim() || `${tugas.map((t) => nama(t.id)).join(' & ')}, tolong ditangani ya.`, at: Date.now() });
        for (const t of tugas) this.catatSerah(joni.id, t.id, t.instruksi, 'tugas');
        // Kartu delegasi: siapa mengerjakan apa, statusnya diperbarui langsung.
        const kd = this.kartu(thread, { jenis: 'delegasi', status: 'menunggu', data: { oleh: joni.nama, tugas: tugas.map((t) => ({ ai: t.id, nama: nama(t.id), instruksi: t.instruksi.slice(0, 400), status: 'antre', berat: t.berat })) } }, `${joni.nama} membagi tugas ke ${tugas.map((t) => nama(t.id)).join(', ')}`);
        const setSt = (i: number, st: string, extra: any = {}) => this.ubahPesan(thread, kd.id, (p) => { const d = p.kartu!.data; d.tugas[i] = { ...d.tugas[i], status: st, ...extra }; if (d.tugas.every((x: any) => x.status === 'selesai' || x.status === 'gagal')) p.kartu!.status = 'selesai'; });
        const mulaiG = Date.now();
        for (const [i, t] of tugas.entries()) {
            if ((this.henti.get(thread) || 0) >= mulaiG) { for (let j = i; j < tugas.length; j++) setSt(j, 'gagal', { batal: true }); break; }
            setSt(i, 'proses', { mulai: Date.now() });
            await this.balas(thread, t.id, { instruksi: t.instruksi, berat: t.berat });
            const akhir = [...this.baca(thread)].reverse().find((m) => m.dari === t.id);
            setSt(i, akhir?.status === 'gagal' ? 'gagal' : 'selesai', { selesai: Date.now() });
            this.catatSerah(t.id, joni.id, t.instruksi, 'laporan');
        }
    }

    /** Minta satu AI membalas di thread tertentu. */
    balas(thread: string, aiId: string, opts: { instruksi?: string; berat?: boolean; data?: string; aturan?: string } = {}): Promise<void> {
        const prev = this.antrean.get(aiId) || Promise.resolve();
        const kerja = this.catatKerja(thread, aiId); // masuk antrean → "To do"
        const t0 = Date.now();
        const next = prev.then(() => {
            if ((this.henti.get(thread) || 0) >= t0) { this.papan?.ubah(kerja, 'gagal', `Dihentikan ${this.ownerName} sebelum mulai.`); return; }
            return this.balasSekarang(thread, aiId, { ...opts, kerja });
        }).catch(() => undefined);
        this.antrean.set(aiId, next);
        return next;
    }

    private gagal(thread: string, ai: Anggota, e: any) {
        this.tambah(thread, { dari: ai.id, nama: ai.nama, teks: `⚠️ ${ai.nama} gagal membalas: ${String(e?.message || e).slice(0, 200)}`, at: Date.now(), status: 'gagal' });
    }

    /** Jalankan Hermes untuk satu AI sambil menampilkan "mengetik…". Mengembalikan teks jawaban. */
    /** Rem otonomi (pemutus sirkuit) per AI. Diisi index.ts. */
    rem?: Rem;
    private async remCek(aiId: string, sig: string, idK?: string) {
        if (!this.rem) return;
        const iz = this.rem.izin(aiId, sig);
        if (!iz.boleh) {
            const nama = this.roster().find((a) => a.id === aiId)?.nama || aiId;
            const msg = `Rem otonomi: ${nama} dihentikan sementara (${iz.sebab}). Bapak bisa menekan "Lanjutkan" di Kantor → Tim AI.`;
            this.papan?.ubah(idK, 'gagal', msg);
            throw new Error(msg);
        }
        if (iz.tundaMs > 0) await new Promise((r) => setTimeout(r, Math.min(iz.tundaMs, 10 * 60_000)));
    }
    /** Satu permintaan sekali jalan ke AI Hermes (di luar chat), mis. Weekly Insight saat AI gratis penuh. */
    sekali(aiId: string, prompt: string): Promise<string> { return this.jalankanAi(`insight-${aiId}`, aiId, prompt, false, ''); }

    /** Dipanggil sebelum/sesudah AI bekerja (cadangan berkas, pemakaian skill, usulan skill). Diisi hermesPlus. */
    sebelumJalan?: (aiId: string, thread: string) => Promise<void>;
    setelahJalan?: (x: SelesaiJalan) => void;
    /** Pemakaian terakhir per thread|ai (perkiraan token & biaya) untuk ditempel di pesan balasan. */
    private pakai = new Map<string, { tok: number; usd?: number }>();
    private async jalankanAi(thread: string, aiId: string, prompt: string, berat: boolean, kerja?: string): Promise<string> {
        const idK = kerja ?? this.catatKerja(thread, aiId);
        const sig = thread.startsWith('kerja-') ? `tugas:${prompt.replace(/\s+/g, ' ').slice(0, 80)}` : `chat:${thread}`;
        await this.remCek(aiId, sig, idK);
        while (this.jalan >= 3) await new Promise((r) => setTimeout(r, 1500)); // maks 3 AI berpikir bersamaan
        this.jalan++;
        const set = this.menulis.get(thread) || new Set<string>();
        set.add(aiId); this.menulis.set(thread, set);
        this.papan?.ubah(idK, 'proses');
        const permintaan = this.terakhirDari(thread);
        // Instruksi khusus & skill buatan Bapak selalu ikut di awal prompt AI ini.
        const blok = this.profil?.blokPrompt(aiId, this.ownerName); if (blok) prompt = `${blok}\n\n${prompt}`;
        const chatLangsung = !/^(kerja-|insight-)/.test(thread);
        const pilihClaude = chatLangsung && this.profil?.atur(aiId).otak === 'claude' && !!this.claude?.boleh();
        const nama = this.roster().find((a) => a.id === aiId)?.nama || aiId;
        const lv: Live | null = chatLangsung ? { ai: aiId, nama, mulai: Date.now(), teks: '', aktivitas: [], log: [], otak: berat || pilihClaude ? 'Claude' : 'Hermes' } : null;
        if (lv) { const m = this.live.get(thread) || new Map<string, Live>(); m.set(aiId, lv); this.live.set(thread, m); }
        const t0 = Date.now();
        try { await this.sebelumJalan?.(aiId, thread); } catch (e: any) { console.warn('[Chat] sebelum jalan:', e?.message || e); }
        const selesai = (out: string, usd: number | undefined, ok: boolean) => {
            this.pakai.set(`${thread}|${aiId}`, { tok: Math.round((prompt.length + out.length) / 3.8), ...(usd ? { usd } : {}) });
            try { this.setelahJalan?.({ thread, ai: aiId, nama, detik: Math.round((Date.now() - t0) / 1000), log: lv?.log || [], prompt, out, ok, permintaan }); } catch (e: any) { console.warn('[Chat] setelah jalan:', e?.message || e); }
        };
        try {
            if (lv?.henti) throw new Error('DIHENTIKAN'); // disela/Stop sebelum sempat mulai
            // Otak chat dipilih Bapak di profil AI: Claude langganan.
            if (pilihClaude && !berat) {
                try {
                    const r = await this.claude!.jalankan(aiId, prompt);
                    if (lv?.henti) throw new Error('DIHENTIKAN');
                    this.router?.catat(aiId, 'claude-langganan', prompt.length, r.teks.length, true);
                    this.rem?.catat(aiId, prompt.length, r.teks.length, true, sig);
                    this.papan?.ubah(idK, 'selesai', r.teks);
                    selesai(r.teks, r.usd, true);
                    return r.teks;
                } catch (e: any) { if (String(e?.message) === 'DIHENTIKAN') throw e; console.warn('[Chat] Claude (pilihan profil) gagal, pindah ke Hermes:', String(e?.message || e).slice(0, 160)); if (lv) lv.otak = 'Hermes'; }
            }
            // Tugas berat: 1) Claude dari langganan Pak Rico (kredit bulanan, hangus tiap bulan) → 2) model berbayar OpenRouter (kuota harian) → 3) gratis.
            if (berat && this.claude?.boleh()) {
                try {
                    const r = await this.claude.jalankan(aiId, prompt);
                    this.router?.catat(aiId, 'claude-langganan', prompt.length, r.teks.length, true);
                    this.rem?.catat(aiId, prompt.length, r.teks.length, true, sig);
                    this.papan?.ubah(idK, 'selesai', r.teks);
                    selesai(r.teks, r.usd, true);
                    return r.teks;
                } catch (e: any) { console.warn('[Chat] Claude langganan gagal, pindah ke OpenRouter:', String(e?.message || e).slice(0, 160)); }
            }
            const bayar = berat && !!this.kuota?.ambil();
            const out = lv && this.run === jalankan ? await this.hermesLive(lv, aiId, prompt, bayar ? this.kuota?.model : undefined) : await hermesSekali(this.run, this.hermesBin, aiId, prompt, bayar ? this.kuota?.model : undefined);
            this.router?.catat(aiId, bayar ? 'berat' : 'hermes', prompt.length, out.length, true);
            this.rem?.catat(aiId, prompt.length, out.length, true, sig);
            this.papan?.ubah(idK, 'selesai', out);
            selesai(out, undefined, true);
            return out;
        } catch (e: any) {
            this.router?.catat(aiId, berat ? 'berat' : 'hermes', prompt.length, 0, false);
            this.rem?.catat(aiId, prompt.length, 0, false, sig);
            this.papan?.ubah(idK, 'gagal', String(e?.message || e));
            selesai('', undefined, false);
            if (lv?.alih && String(e?.message) === 'DIHENTIKAN') throw new Error('DIALIHKAN');
            throw e;
        } finally {
            this.jalan--;
            set.delete(aiId);
            if (lv) { const m = this.live.get(thread); if (m?.get(aiId) === lv) m.delete(aiId); if (m && !m.size) this.live.delete(thread); }
        }
    }

    /** Hermes dijalankan dengan keluaran mengalir: teks & aktivitas tampil langsung di chat, dan bisa dihentikan. */
    private hermesLive(lv: Live, aiId: string, prompt: string, modelBerat?: string): Promise<string> {
        const prof = aiId === 'default' ? [] : ['-p', aiId];
        const model = modelBerat ? ['-m', modelBerat, '--provider', 'openrouter'] : [];
        const sekali = (args: string[]) => new Promise<string>((ok, gagal) => {
            // Grup proses sendiri: Stop/batas waktu mematikan Hermes BESERTA alat yang dijalankannya.
            const pr = spawn(this.hermesBin, args, { env: { ...process.env, NO_COLOR: '1' }, detached: true }); lv.proses = pr;
            let beres = false; const selesai = (f: () => void) => { if (!beres) { beres = true; f(); } };
            let out = '', err = '', sisa = '';
            const t = setTimeout(() => bunuhGrup(pr), BATAS_WAKTU);
            pr.stdout.on('data', (d: Buffer) => { out += d.toString(); if (out.length > 4e6) out = out.slice(-4e6); lv.teks = bersihkan(out).slice(-3000); });
            pr.stderr.on('data', (d: Buffer) => {
                err += d.toString(); if (err.length > 2e5) err = err.slice(-2e5);
                const baris = (sisa + d.toString()).split(/\r?\n/); sisa = baris.pop() || '';
                for (const b of baris) { const x = bersihkan(b).replace(/\s+/g, ' ').trim(); if (x.length > 2 && !/^(warning|deprecat)/i.test(x)) { lv.aktivitas.push(x.slice(0, 160)); if (lv.aktivitas.length > 12) lv.aktivitas.shift(); if (lv.log.length < 300) lv.log.push(x.slice(0, 240)); } }
            });
            pr.on('error', (e) => { clearTimeout(t); selesai(() => gagal(e)); });
            pr.on('exit', () => { if (lv.henti) { clearTimeout(t); lv.proses = undefined; bunuhGrup(pr); selesai(() => gagal(new Error('DIHENTIKAN'))); } });
            pr.on('close', (kode, sinyal) => {
                clearTimeout(t); lv.proses = undefined;
                if (lv.henti) { selesai(() => gagal(new Error('DIHENTIKAN'))); return; }
                if (kode === 0) { selesai(() => ok(bersihkan(out))); return; }
                selesai(() => gagal(new Error(sinyal === 'SIGTERM' ? 'terlalu lama (lebih dari 6 menit)' : (String(err).trim().split('\n').pop() || `keluar dengan kode ${kode}`))));
            });
        });
        return sekali([...prof, ...model, '-z', prompt]).catch((e) => {
            if (!/unrecognized|invalid choice|no such option|unknown option/i.test(String(e?.message))) throw e;
            return sekali([...prof, ...model, 'chat', '-Q', '-q', prompt]); // Hermes versi lama belum punya -z
        });
    }
    /** Balasan yang sedang dikerjakan di thread ini (untuk tampilan langsung). */
    liveThread(thread: string) {
        const m = this.live.get(thread); if (!m) return [];
        return Array.from(m.values()).map((x) => ({ ai: x.ai, nama: x.nama, mulai: x.mulai, teks: x.teks.slice(-1500), aktivitas: x.aktivitas.slice(-8), otak: x.otak }));
    }
    /** Tombol Stop: hentikan semua AI yang sedang membalas di thread ini + batalkan yang masih antre. */
    hentikan(thread: string, alih = false) {
        this.henti.set(thread, Date.now());
        let n = 0;
        for (const lv of this.live.get(thread)?.values() || []) { lv.henti = true; lv.alih = alih; if (lv.proses) bunuhGrup(lv.proses); n++; }
        return n;
    }
    /** true kalau ada AI yang sedang membalas di thread ini. */
    sibuk(thread: string) { return (this.live.get(thread)?.size || 0) > 0; }
    /** Thread yang baru disela Bapak (AI diberi tahu supaya mengutamakan arahan terbaru). */
    private dialihkan = new Set<string>();
    /** Pemicu balasan untuk pesan terakhir Bapak (dipakai kirim, ulang, edit). */
    private picu(thread: string, teks: string, tunda = 0) {
        const jalan = () => {
            if (thread === 'grup' || this.grupCari(thread)) this.balasGrup(teks || '(mengirim lampiran)', thread).catch((e) => console.warn('[Chat] grup:', e?.message || e));
            else this.balas(thread, thread).catch((e) => console.warn('[Chat]', e?.message || e));
        };
        if (tunda) setTimeout(jalan, tunda); else jalan();
    }
    /** Ubah satu pesan (mis. status kartu). */
    ubahPesan(thread: string, id: string, f: (p: Pesan) => void): Pesan | null {
        const list = this.baca(thread); const p = list.find((x) => x.id === id); if (!p) return null;
        f(p); this.tulis(thread, list); return p;
    }
    cariPesan(thread: string, id: string) { return this.baca(thread).find((x) => x.id === id) || null; }
    /** Kartu interaktif dari kantor (tidak ikut riwayat prompt AI). */
    kartu(thread: string, k: Kartu, teks: string): Pesan {
        const list = this.baca(thread); const msg: Pesan = { id: (this.seq++).toString(36), dari: 'sistem', nama: 'kantor', teks: teks.slice(0, 2000), at: Date.now(), kartu: k };
        list.push(msg); this.tulis(thread, list); return msg;
    }
    info(thread: string, teks: string) { this.tambahSistem(thread, teks); }
    /** Buat ulang balasan terakhir: hapus balasan AI sesudah pesan terakhir Bapak, lalu minta ulang. */
    ulang(thread: string) {
        const list = this.baca(thread); const i = list.map((m) => m.dari).lastIndexOf('owner');
        if (i < 0) throw new Error('Belum ada pesan untuk diulang.');
        if (this.sibuk(thread)) this.hentikan(thread);
        const sisa = list.slice(0, i + 1).concat(list.slice(i + 1).filter((m) => m.dari === 'sistem' && !!m.kartu && m.kartu.status === 'menunggu'));
        this.tulis(thread, sisa);
        this.picu(thread, list[i].teks, 50);
    }
    /** Edit pesan terakhir Bapak lalu kirim ulang (balasan lama dibuang). */
    editKirim(thread: string, id: string, teks: string) {
        const list = this.baca(thread); const i = list.findIndex((m) => m.id === id);
        if (i < 0 || list[i].dari !== 'owner') throw new Error('Pesan tidak ditemukan.');
        if (list.slice(i + 1).some((m) => m.dari === 'owner')) throw new Error('Hanya pesan terakhir Bapak yang bisa diedit.');
        const t = teks.trim().slice(0, 2000); if (!t && !list[i].lampiran?.length) throw new Error('Pesan kosong.');
        if (this.sibuk(thread)) this.hentikan(thread);
        list[i] = { ...list[i], teks: t, at: Date.now() };
        this.tulis(thread, list.slice(0, i + 1));
        this.picu(thread, t, 50);
    }
    /**
     * Tugas terjadwal / laporan target: AI bekerja di chat pribadinya (tampil langsung), hasilnya diposting sebagai pesan AI.
     * Mengembalikan teks hasil.
     */
    jalankanTerjadwal(thread: string, aiId: string, label: string, perintah: string): Promise<string> {
        const ai = this.roster().find((a) => a.id === aiId);
        if (!ai) return Promise.reject(new Error(`AI "${aiId}" tidak ada di kantor.`));
        const prev = this.antrean.get(aiId) || Promise.resolve();
        const kerja = this.papan?.catat({ ai: aiId, nama: ai.nama, judul: label, detail: perintah.slice(0, 300), sumber: 'tugas', status: 'todo' });
        const hasil = prev.then(async () => {
            const prompt = [
                `[${label} — dijalankan otomatis oleh kantor untuk ${this.ownerName}. ${this.ownerName} tidak sedang menunggu di chat; jangan bertanya balik, langsung kerjakan.]`,
                perintah, '',
                `Kerjakan dengan alat/skill-mu bila perlu, lalu tulis laporannya untuk ${this.ownerName} dalam Bahasa Indonesia: singkat, jelas, dengan angka/sumber kalau ada.`,
                GAYA_MANUSIA, PAGAR_SISTEM,
                this.blokPustaka(thread), this.petunjukKirimFile(ai.nama)
            ].filter(Boolean).join('\n');
            const mulai = Date.now();
            try {
                const out = await this.jalankanAi(thread, aiId, prompt, false, kerja);
                const { teks, lampiran } = this.ambilLampiran(out || '');
                const p = this.pakai.get(`${thread}|${aiId}`);
                this.tambah(thread, { dari: aiId, nama: ai.nama, teks: teks || '(tidak ada hasil)', at: Date.now(), terjadwal: label, detik: Math.round((Date.now() - mulai) / 1000), ...(p ? { tok: p.tok, ...(p.usd ? { usd: p.usd } : {}) } : {}), ...(lampiran.length ? { lampiran } : {}) });
                return teks;
            } catch (e: any) {
                if (/DIHENTIKAN|DIALIHKAN/.test(String(e?.message))) { this.tambahSistem(thread, `⏹ ${label} dihentikan oleh ${this.ownerName}`); throw e; }
                this.gagal(thread, ai, e); throw e;
            }
        });
        this.antrean.set(aiId, hasil.then(() => undefined, () => undefined));
        return hasil;
    }
    /** Mulai sesi baru: pesan sebelum penanda ini tidak lagi dibawa ke ingatan percakapan AI (tetap tersimpan & terlihat). */
    sesiBaru(thread: string) {
        const list = this.baca(thread); list.push({ id: (this.seq++).toString(36), dari: 'sistem', nama: 'info', teks: TANDA_SESI, at: Date.now(), sesi: true }); this.tulis(thread, list);
    }
    /** Cari di semua chat (isi pesan & nama lampiran). */
    cariSemua(q: string, batas = 40) {
        const k = q.toLowerCase().trim(); if (k.length < 2) return [];
        const thread = ['grup', ...this.grupList().map((g) => g.id), ...this.roster().map((a) => a.id)];
        const out: Array<{ thread: string; nama: string; id: string; dari: string; teks: string; at: number }> = [];
        for (const t of thread) {
            const info = this.infoThread(t);
            for (const p of this.baca(t)) {
                if (p.dari === 'sistem') continue;
                if (p.dari === 'owner' && /^\/[a-z]+\b/i.test(p.teks)) continue; // perintah garis miring
                const isi = `${p.teks} ${(p.lampiran || []).map((l) => l.nama).join(' ')}`;
                const i = isi.toLowerCase().indexOf(k); if (i < 0) continue;
                out.push({ thread: t, nama: info.nama, id: p.id, dari: p.dari === 'owner' ? this.ownerName : p.nama, teks: isi.slice(Math.max(0, i - 60), i + 140).replace(/\s+/g, ' '), at: p.at });
            }
        }
        return out.sort((a, b) => b.at - a.at).slice(0, batas);
    }

    private async balasSekarang(thread: string, aiId: string, opts: { instruksi?: string; berat?: boolean; data?: string; aturan?: string; kerja?: string; bebas?: boolean }) {
        const ai = this.roster().find((a) => a.id === aiId);
        if (!ai) { this.papan?.ubah(opts.kerja, 'gagal', 'AI tidak ditemukan.'); return; }
        const grup = thread === 'grup' || !!this.grupCari(thread);
        const info = this.infoThread(thread);
        const lampOwner = [...this.baca(thread)].reverse().find((m) => m.dari === 'owner')?.lampiran;
        const isiGambar = await this.bacaGambar(aiId, ai.nama, lampOwner);
        const isiPdf = await this.bacaPdfLampiran(thread, aiId, ai.nama).catch(() => '');
        if (!opts.data) { const ds = this.dataSaham?.(aiId, this.terakhirDari(thread)); if (ds) opts = { ...opts, data: ds.data, aturan: ds.aturan, bebas: true }; }
        const disela = this.dialihkan.delete(thread)
            ? `(${this.ownerName} baru saja MENYELA jawabanmu yang belum selesai dengan pesan terbaru. Utamakan arahan terbaru; kalau permintaan sebelumnya masih relevan, gabungkan.)` : '';
        const tambahan = [this.blokTambahan?.(aiId, thread, this.terakhirDari(thread)) || '', disela].filter(Boolean).join('\n');
        const berat = Boolean(opts.berat); // jalur berat dipilih di jalankanAi (langganan Claude → OpenRouter → gratis)
        const prompt = opts.data ? [
            opts.aturan || '',
            '', '=== DATA (satu-satunya sumber yang boleh dipakai) ===', opts.data, '=== AKHIR DATA ===', '',
            'Riwayat chat ini:', this.riwayat(thread), '',
            opts.instruksi ? `Instruksi dari ${this.roster().find((a) => a.id === 'default')?.nama || 'kepala kantor'} untukmu: ${opts.instruksi}` : '',
            opts.bebas ? `${grup ? `[Ini grup chat "${info.nama}".] ` : ''}Kalau ${this.ownerName} memintamu MENGERJAKAN sesuatu (bukan bertanya soal saham), kerjakan dengan alat/skill-mu seperti biasa lalu laporkan; data di atas tetap acuan fakta saham.` : '',
            this.fokus(thread), '',
            this.blokPustaka(thread), tambahan, isiGambar, isiPdf,
            `Balas pesan terakhir ${this.ownerName} sebagai ${ai.nama} (${ai.peran}) dalam Bahasa Indonesia, singkat & jelas.`, GAYA_MANUSIA, PAGAR_SISTEM
        ].join('\n') : [
            grup
                ? `[Grup chat "${info.nama}" di aplikasi Kantor Virtual. Anggota: ${this.anggotaThread(thread).map((a) => `${a.nama} (${a.peran})`).join(', ')}. Semua membaca; kamu diminta menjawab.]`
                : `[Chat pribadi dengan ${this.ownerName} di aplikasi Kantor Virtual (bukan Telegram).]`,
            'Riwayat terakhir:',
            this.riwayat(thread),
            '',
            this.fokus(thread),
            opts.instruksi ? `Instruksi dari ${this.roster().find((a) => a.id === 'default')?.nama || 'kepala kantor'} untukmu: ${opts.instruksi}` : '',
            `Balas sebagai ${ai.nama} (${ai.peran}) dalam Bahasa Indonesia. Gaya chat: singkat, jelas, tanpa basa-basi.`,
            GAYA_MANUSIA,
            PAGAR_SISTEM,
            grup ? 'Jawab hanya bagian yang sesuai keahlianmu; jangan mengulang jawaban anggota lain. Kalau perlu orang lain, sebut namanya.' : '',
            'Kalau diminta mengerjakan sesuatu, kerjakan dengan alat/skill-mu seperti biasa, lalu laporkan hasilnya di sini.',
            this.teksLampiran(lampOwner),
            isiGambar,
            isiPdf,
            this.rekanUntuk(aiId, thread),
            this.blokPustaka(thread),
            this.petunjukKirimFile(ai.nama),
            tambahan
        ].filter(Boolean).join('\n');
        const mulai = Date.now();
        try {
            const out0 = await this.jalankanAi(thread, aiId, prompt, berat, opts.kerja);
            // Penanda [[jadwal: …]] / [[target: …]] / [[ingat: …]] dari AI → dikerjakan kantor (kartu konfirmasi di chat).
            const ol = this.olahPenanda?.(thread, aiId, out0 || '');
            const out = ol ? ol.teks : out0;
            const { teks, lampiran } = this.ambilLampiran(out || '');
            for (const l of lampiran) try { this.pustaka?.catat(l, thread, aiId); } catch { /* */ }
            const otak = berat ? undefined : this.profil?.atur(aiId).otak === 'claude' && this.claude?.boleh() ? 'Claude' : undefined;
            const pk = this.pakai.get(`${thread}|${aiId}`);
            this.tambah(thread, { dari: aiId, nama: ai.nama, teks: teks || (lampiran.length ? '' : '(tidak ada jawaban)'), at: Date.now(), detik: Math.round((Date.now() - mulai) / 1000), ...(pk ? { tok: pk.tok, ...(pk.usd ? { usd: pk.usd } : {}) } : {}), ...(otak ? { otak } : {}), ...(berat ? { berat: true } : {}), ...(lampiran.length ? { lampiran } : {}) });
            ol?.lanjut?.(); // kartu jadwal/target/ingat tampil SESUDAH balasan AI
        } catch (e: any) {
            if (String(e?.message) === 'DIALIHKAN') { this.tambahSistem(thread, `↪ ${ai.nama} dialihkan ke pesan terbaru ${this.ownerName}`); this.papan?.ubah(opts.kerja, 'gagal', 'Dialihkan ke pesan baru.'); return; }
            if (String(e?.message) === 'DIHENTIKAN') { this.tambahSistem(thread, `⏹ ${ai.nama} dihentikan oleh ${this.ownerName}`); this.papan?.ubah(opts.kerja, 'gagal', `Dihentikan ${this.ownerName}.`); return; }
            this.gagal(thread, ai, e);
        }
    }
}

/** Matikan proses beserta semua anak prosesnya (grup proses). */
function bunuhGrup(pr: ChildProcess) {
    try { if (pr.pid) process.kill(-pr.pid, 'SIGTERM'); } catch { try { pr.kill('SIGTERM'); } catch { /* sudah mati */ } }
    setTimeout(() => { try { if (pr.pid) process.kill(-pr.pid, 'SIGKILL'); } catch { /* sudah mati */ } }, 3000).unref?.();
}

/** true kalau teks (praktis) sama dengan pesan Pak Rico — tanda AI hanya memantulkan pertanyaan. */
export function samaDengan(a: string, b: string) {
    const n = (x: string) => x.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    const x = n(a), y = n(b);
    return !!x && !!y && (x === y || (x.includes(y) && x.length <= y.length + 12));
}

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function bersihkan(s: string) {
    // eslint-disable-next-line no-control-regex
    return s.replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '').replace(/\r/g, '').trim().slice(0, 8000);
}

export function jalankan(bin: string, args: string[]): Promise<string> {
    return new Promise((resolve, reject) => {
        execFile(bin, args, { timeout: BATAS_WAKTU, maxBuffer: 4 * 1024 * 1024, env: { ...process.env, NO_COLOR: '1' } }, (err, stdout, stderr) => {
            if (err) {
                const killed = (err as any).killed || (err as any).signal === 'SIGTERM';
                reject(new Error(killed ? 'terlalu lama (lebih dari 6 menit)' : (String(stderr || '').trim().split('\n').pop() || err.message)));
                return;
            }
            resolve(String(stdout));
        });
    });
}
