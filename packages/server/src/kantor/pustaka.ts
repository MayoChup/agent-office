/**
 * Pustaka berkas bersama: semua file yang Pak Rico kirim di chat (ke AI mana pun) dan file buatan AI
 * tercatat di satu katalog. Tiap AI melihat katalog ini (yang relevan) di prompt-nya, lengkap dengan lokasi file
 * di VPS — jadi file cukup diunggah sekali, AI lain langsung tahu dan bisa membukanya sendiri.
 *
 * Batas privasi: hanya folder Berkas "Chat/" dan "Dari AI/" yang dikatalog (bukan Pribadi/, Keuangan/, CRM, dsb).
 * Ringkasan isi: teks dibaca langsung, .docx/.xlsx/.pptx dibuka (zip), PDF lewat pdftotext bila terpasang,
 * gambar memakai hasil baca model visi yang sudah ada di chat (tidak memanggil AI tambahan).
 */
import { miripMutasi, namaMutasi } from './pdfBaca';
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import { execFile } from 'child_process';

export interface ItemPustaka { rel: string; nama: string; ukuran: number; jenis: 'gambar' | 'berkas'; at: number; dari: string; thread: string; ringkas: string; dibaca: boolean; rahasia?: boolean }
const BOLEH = /^(Chat|Dari AI)\//;
const TEKS = /\.(txt|md|csv|tsv|json|log|html?|xml|ya?ml|ini|py|js|ts|tsx|jsx|sql|sh|css)$/i;
const OFFICE = /\.(docx|xlsx|pptx)$/i;
const GAMBAR = /\.(png|jpe?g|gif|webp)$/i;
const bersih = (s: string) => s.replace(/\s+/g, ' ').trim();
const KATA_UMUM = new Set('yang dan atau untuk dari dengan ini itu ke di pada tolong buat bikin saya kamu bapak pak apa ada mau bisa coba dong ya juga sudah belum lagi aja the of to in a an'.split(' '));

/** Isi teks sederhana dari dokumen Office (zip): ambil semua teks XML. Tanpa pustaka tambahan. */
function teksOffice(buf: Buffer): string {
    const out: string[] = [];
    let i = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
    if (i < 0) return '';
    const n = buf.readUInt16LE(i + 10); let p = buf.readUInt32LE(i + 16);
    for (let k = 0; k < n && p > 0 && p < buf.length - 46; k++) {
        if (buf.readUInt32LE(p) !== 0x02014b50) break;
        const metode = buf.readUInt16LE(p + 10), ukZip = buf.readUInt32LE(p + 20), panjangNama = buf.readUInt16LE(p + 28), ext = buf.readUInt16LE(p + 30), kom = buf.readUInt16LE(p + 32), lok = buf.readUInt32LE(p + 42);
        const nama = buf.toString('utf8', p + 46, p + 46 + panjangNama);
        p += 46 + panjangNama + ext + kom;
        if (!/^(word\/document|xl\/sharedStrings|ppt\/slides\/slide\d+)\.xml$/.test(nama)) continue;
        try {
            const mulai = lok + 30 + buf.readUInt16LE(lok + 26) + buf.readUInt16LE(lok + 28);
            const isi = buf.subarray(mulai, mulai + ukZip);
            const xml = (metode === 8 ? zlib.inflateRawSync(isi) : isi).toString('utf8');
            out.push(xml.replace(/<\/(w:p|a:p|si)>/g, '\n').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"'));
        } catch { /* bagian rusak: lewati */ }
        if (out.join('').length > 6000) break;
    }
    return out.join('\n');
}

export class Pustaka {
    private file: string; private daftar: ItemPustaka[] = []; private simpanTunda?: NodeJS.Timeout;
    constructor(dataDir: string, private root: string) {
        this.file = path.join(dataDir, 'pustaka-berkas.json');
        try { this.daftar = JSON.parse(fs.readFileSync(this.file, 'utf8')); } catch { this.daftar = []; }
        setTimeout(() => this.pindai(), 20_000).unref?.();
    }
    private simpan() { clearTimeout(this.simpanTunda); this.simpanTunda = setTimeout(() => { try { fs.writeFileSync(this.file, JSON.stringify(this.daftar.slice(-2000))); } catch { /* */ } }, 500); }
    boleh(rel: string) { return BOLEH.test(rel.replace(/\\/g, '/')); }
    abs(rel: string) { return path.join(this.root, rel); }
    /** Catat file baru (atau perbarui asal-usulnya). Isi dibaca di latar belakang. */
    catat(x: { rel: string; nama: string; ukuran: number; jenis: 'gambar' | 'berkas' }, thread: string, dari: string) {
        const rel = x.rel.replace(/\\/g, '/'); if (!this.boleh(rel)) return;
        let it = this.daftar.find((y) => y.rel === rel);
        if (!it) { it = { rel, nama: x.nama, ukuran: x.ukuran, jenis: x.jenis, at: Date.now(), dari, thread, ringkas: '', dibaca: false }; this.daftar.push(it); }
        this.simpan();
        if (!it.dibaca) void this.baca(it);
    }
    /** Hasil baca gambar dari model visi chat → jadi ringkasan pustaka (tidak memanggil AI lagi). */
    rahasia(rel: string) { return !!this.daftar.find((y) => y.rel === rel.replace(/\\/g, '/'))?.rahasia; }
    tandaiRahasia(rel: string) { const it = this.daftar.find((y) => y.rel === rel.replace(/\\/g, '/')); if (it && !it.rahasia) { it.rahasia = true; it.ringkas = 'Dokumen bank (mutasi/rekening koran) — tidak dibagikan ke AI.'; this.simpan(); } }
    isiGambar(rel: string, teks: string) { const it = this.daftar.find((y) => y.rel === rel.replace(/\\/g, '/')); if (it && teks && !it.rahasia) { it.ringkas = bersih(teks).slice(0, 600); it.dibaca = true; this.simpan(); } }
    private async baca(it: ItemPustaka) {
        const f = this.abs(it.rel);
        try {
            const st = fs.statSync(f); it.ukuran = st.size;
            if (GAMBAR.test(it.nama)) { it.ringkas ||= 'Gambar (isi dibaca model visi saat pertama kali dibahas di chat).'; it.dibaca = !!it.ringkas && !/^Gambar \(isi/.test(it.ringkas); }
            else if (TEKS.test(it.nama) && st.size < 20e6) { const fd = fs.openSync(f, 'r'); const b = Buffer.alloc(Math.min(st.size, 4000)); fs.readSync(fd, b, 0, b.length, 0); fs.closeSync(fd); it.ringkas = bersih(b.toString('utf8')).slice(0, 600); it.dibaca = true; }
            else if (OFFICE.test(it.nama) && st.size < 30e6) { it.ringkas = bersih(teksOffice(fs.readFileSync(f))).slice(0, 600) || 'Dokumen Office (isi tidak terbaca otomatis).'; it.dibaca = true; }
            else if (/\.pdf$/i.test(it.nama)) {
                const mentah = namaMutasi(it.nama) ? '' : await new Promise<string>((ok) => execFile('pdftotext', ['-layout', '-l', '3', '-q', f, '-'], { timeout: 20_000, maxBuffer: 4e6 }, (e, out) => ok(e ? '' : String(out))));
                // Mutasi / rekening koran bank tidak pernah dibagikan ke AI (aturan privasi).
                if (namaMutasi(it.nama) || miripMutasi(mentah)) { it.rahasia = true; it.ringkas = 'Dokumen bank (mutasi/rekening koran) — tidak dibagikan ke AI.'; }
                else { it.rahasia = false; it.ringkas = bersih(mentah).slice(0, 600); }
                if (!it.ringkas) it.ringkas = 'PDF (isi belum diringkas — buka berkasnya untuk membaca).';
                it.dibaca = true;
            } else { it.ringkas ||= `Berkas ${path.extname(it.nama).slice(1).toUpperCase() || 'tanpa ekstensi'}.`; it.dibaca = true; }
        } catch { it.ringkas ||= '(berkas sudah tidak ada)'; it.dibaca = true; }
        this.simpan();
    }
    /** Katalog file lama di Chat/ dan Dari AI/ yang belum tercatat (sekali saat mulai, lalu tiap 6 jam). */
    pindai() {
        const jalan = (dir: string, depth: number) => {
            if (depth > 4) return;
            let isi: fs.Dirent[] = []; try { isi = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
            for (const e of isi) {
                if (e.name.startsWith('.')) continue;
                const p = path.join(dir, e.name);
                if (e.isDirectory()) jalan(p, depth + 1);
                else if (e.isFile()) {
                    const rel = path.relative(this.root, p).split(path.sep).join('/');
                    if (this.daftar.some((y) => y.rel === rel)) continue;
                    const st = fs.statSync(p); const thread = rel.split('/')[1] || '';
                    this.daftar.push({ rel, nama: e.name, ukuran: st.size, jenis: GAMBAR.test(e.name) ? 'gambar' : 'berkas', at: st.mtimeMs, dari: rel.startsWith('Dari AI/') ? thread : 'owner', thread, ringkas: '', dibaca: false });
                }
            }
        };
        jalan(path.join(this.root, 'Chat'), 0); jalan(path.join(this.root, 'Dari AI'), 0);
        // PDF lama yang belum dicek apakah mutasi bank → baca ulang sekali.
        for (const y of this.daftar) if (/\.pdf$/i.test(y.nama) && y.rahasia === undefined) y.dibaca = false;
        // buang yang filenya sudah dihapus
        this.daftar = this.daftar.filter((y) => { try { return fs.statSync(this.abs(y.rel)).isFile(); } catch { return false; } });
        this.daftar.sort((a, b) => a.at - b.at);
        this.simpan();
        void (async () => { for (const it of this.daftar.filter((y) => !y.dibaca).slice(0, 300)) await this.baca(it); })();
    }
    cari(q = '', batas = 60): ItemPustaka[] {
        const kata = bersih(q.toLowerCase()).split(' ').filter((k) => k.length > 1);
        const skor = (y: ItemPustaka) => kata.reduce((s, k) => s + (y.nama.toLowerCase().includes(k) ? 3 : 0) + (y.ringkas.toLowerCase().includes(k) ? 1 : 0), 0);
        const list = kata.length ? this.daftar.map((y) => ({ y, s: skor(y) })).filter((x) => x.s > 0).sort((a, b) => b.s - a.s || b.y.at - a.y.at).map((x) => x.y) : [...this.daftar].sort((a, b) => b.at - a.at);
        return list.slice(0, batas);
    }
    jumlah() { return this.daftar.length; }
    /**
     * Potongan katalog untuk prompt AI: file yang paling relevan dengan pesan terakhir + 5 terbaru (maks 15).
     * namaAi = pemberi label siapa pengirim file (owner = Pak Rico).
     */
    untukPrompt(pesan: string, owner: string, namaAi: (id: string) => string): string {
        if (!this.daftar.length) return '';
        const kata = bersih(pesan.toLowerCase().replace(/[^\p{L}\p{N}. ]+/gu, ' ')).split(' ').filter((k) => k.length > 2 && !KATA_UMUM.has(k));
        const skor = (y: ItemPustaka) => kata.reduce((s, k) => s + (y.nama.toLowerCase().includes(k) ? 4 : 0) + (y.ringkas.toLowerCase().includes(k) ? 1 : 0), 0);
        const boleh = this.daftar.filter((y) => !y.rahasia);
        const relevan = boleh.map((y) => ({ y, s: skor(y) })).filter((x) => x.s > 0).sort((a, b) => b.s - a.s || b.y.at - a.y.at).slice(0, 10).map((x) => x.y);
        const terbaru = [...boleh].sort((a, b) => b.at - a.at).slice(0, 5);
        const pilih = [...relevan, ...terbaru.filter((y) => !relevan.includes(y))].slice(0, 15);
        const umur = (t: number) => { const h = Math.floor((Date.now() - t) / 86400_000); return h <= 0 ? 'hari ini' : h === 1 ? 'kemarin' : `${h} hari lalu`; };
        const uk = (n: number) => (n > 1e6 ? `${(n / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1e3))} KB`);
        return [
            `PUSTAKA BERKAS BERSAMA kantor (${this.daftar.length} file; file yang pernah dikirim ${owner} ke AI mana pun atau dibuat AI ada di komputer ini). JANGAN minta ${owner} mengunggah ulang file yang sudah ada di sini — buka sendiri lewat lokasinya bila relevan:`,
            ...pilih.map((y) => `- ${y.nama} (${uk(y.ukuran)}, ${umur(y.at)}, dari ${y.dari === 'owner' ? owner : namaAi(y.dari)}) → ${this.abs(y.rel)}${y.ringkas ? `\n  isi: ${y.ringkas.slice(0, 220)}` : ''}`),
            this.daftar.length > pilih.length ? `(Masih ada ${this.daftar.length - pilih.length} file lain di ${path.join(this.root, 'Chat')}/ dan ${path.join(this.root, 'Dari AI')}/.)` : ''
        ].filter(Boolean).join('\n');
    }
}
