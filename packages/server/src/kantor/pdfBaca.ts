/**
 * Membaca PDF yang dikirim Pak Rico di chat SEBELUM diberikan ke AI (seperti gambar):
 *  - PDF teks: isi diambil dengan pdftotext (poppler), maks 30 halaman pertama.
 *  - Halaman hasil scan (tanpa teks): diubah jadi gambar (pdftoppm) lalu dibaca model visi = OCR. Maks 10 halaman.
 *  - Terkunci kata sandi: dilaporkan apa adanya (kata sandi tidak pernah diminta).
 *  - Mutasi / rekening koran bank: TIDAK dikirim ke AI (aturan privasi) — dilewati dengan catatan.
 * Teks lengkap disimpan di data/pdf-teks/ supaya AI bisa membuka semuanya dengan alatnya bila perlu.
 * poppler-utils dipasang otomatis sekali (apt) bila kantor berjalan sebagai root dan belum ada.
 */
import fs from 'fs';
import path from 'path';
import os from 'os';
import crypto from 'crypto';
import { execFile } from 'child_process';

const MAKS_HAL = 30, MAKS_SCAN = 10;
const MUTASI_NAMA = /mutasi|rekening[ _-]?koran|e-?statement|estatement|bank[ _-]?statement|account[ _-]?statement/i;
const MUTASI_ISI = /mutasi rekening|rekening koran|saldo awal[\s\S]{0,400}saldo akhir|opening balance[\s\S]{0,400}closing balance|account statement/i;

export const namaMutasi = (nama: string) => MUTASI_NAMA.test(nama);
/** Mutasi / rekening koran: kata kunci jelas, ATAU kop bank + beberapa baris transaksi (tanggal, keterangan, nominal, saldo). */
export function miripMutasi(t: string) {
    if (MUTASI_ISI.test(t)) return true;
    const kop = /\bbank\b|\bbca\b|mandiri|\bbri\b|\bbni\b|livin|tahapan|rekening|periode\s*:|e-?banking|\bsaldo\b/i.test(t.slice(0, 1500));
    const baris = t.split('\n').filter((x) => /^\s*\d{2}[/-]\d{2}(?:[/-]\d{2,4})?\s+\S.*\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{2})?/.test(x) && /\b(DB|CR|QRIS|TRSF|TRANSFER|SALDO|DEBIT|KREDIT|BI-?FAST|TARIK|SETOR|BIAYA ADM)\b/i.test(x)).length;
    return kop && baris >= 2;
}

function jalan(bin: string, args: string[], waktu = 60_000, maxBuffer = 30e6): Promise<{ out: string; err: string; kode: number }> {
    return new Promise((ok) => execFile(bin, args, { timeout: waktu, maxBuffer, env: { ...process.env, LC_ALL: 'C.UTF-8' } }, (e, out, err) => ok({ out: String(out || ''), err: String(err || ''), kode: e ? ((e as any).code ?? 1) : 0 })));
}

let siapPoppler: Promise<boolean> | null = null;
/** true kalau pdftotext & pdftoppm tersedia (dipasang otomatis sekali bila perlu). */
export function poppler(): Promise<boolean> {
    if (siapPoppler) return siapPoppler;
    siapPoppler = (async () => {
        const ada = async () => { const r = await jalan('pdftotext', ['-v'], 10_000); return r.kode === 0 || /pdftotext version/i.test(r.err); };
        if (await ada()) return true;
        if (typeof process.getuid === 'function' && process.getuid() === 0) {
            console.log('[PDF] pdftotext belum ada → memasang poppler-utils (sekali)…');
            const r = await new Promise<number>((ok) => execFile('apt-get', ['install', '-y', '-q', 'poppler-utils'], { timeout: 5 * 60_000, env: { ...process.env, DEBIAN_FRONTEND: 'noninteractive' } }, (e) => ok(e ? 1 : 0)));
            if (r !== 0) await new Promise<number>((ok) => execFile('bash', ['-lc', 'apt-get update -q && DEBIAN_FRONTEND=noninteractive apt-get install -y -q poppler-utils'], { timeout: 8 * 60_000 }, (e) => ok(e ? 1 : 0)));
            if (await ada()) { console.log('[PDF] poppler-utils terpasang.'); return true; }
        }
        console.warn('[PDF] pdftotext tidak tersedia. Jalankan sekali: sudo apt-get install -y poppler-utils');
        siapPoppler = null; // coba lagi lain kali
        return false;
    })();
    return siapPoppler;
}

export interface HasilPdf { status: 'ok' | 'mutasi' | 'terkunci' | 'gagal'; halaman: number; dibaca: number; scan: number; teks: string; fileTeks?: string; catatan: string }
type Lihat = (prompt: string, gambar: Array<{ mime: string; data: Buffer }>) => Promise<{ teks: string; model: string }>;

const cache = new Map<string, HasilPdf>();
export async function bacaPdf(abs: string, dataDir: string, lihat: Lihat | null, catatScan?: (n: number) => void): Promise<HasilPdf> {
    const st = fs.statSync(abs);
    const kunci = `${abs}|${st.size}|${st.mtimeMs}`; const c = cache.get(kunci); if (c) return c;
    const nama = path.basename(abs);
    const hasil = (h: HasilPdf) => { cache.set(kunci, h); if (cache.size > 100) cache.delete(cache.keys().next().value as string); return h; };
    if (MUTASI_NAMA.test(nama)) return hasil({ status: 'mutasi', halaman: 0, dibaca: 0, scan: 0, teks: '', catatan: 'Nama file menunjukkan mutasi/rekening koran bank — tidak dikirim ke AI (aturan privasi). Gunakan jalur Pencatat keuangan.' });
    if (!(await poppler())) return hasil({ status: 'gagal', halaman: 0, dibaca: 0, scan: 0, teks: '', catatan: 'Pembaca PDF (poppler-utils) belum terpasang di server.' });
    const info = await jalan('pdfinfo', [abs], 30_000);
    if (/incorrect password|encrypted/i.test(info.err) || (/Encrypted:\s*yes/i.test(info.out) && info.kode !== 0)) return hasil({ status: 'terkunci', halaman: 0, dibaca: 0, scan: 0, teks: '', catatan: 'PDF terkunci kata sandi, tidak bisa dibuka.' });
    const halaman = Number(/Pages:\s*(\d+)/.exec(info.out)?.[1]) || 0;
    const sampai = Math.min(halaman || MAKS_HAL, MAKS_HAL);
    const t = await jalan('pdftotext', ['-layout', '-f', '1', '-l', String(sampai), '-enc', 'UTF-8', abs, '-'], 120_000);
    if (t.kode !== 0 && !t.out) {
        if (/password/i.test(t.err)) return hasil({ status: 'terkunci', halaman, dibaca: 0, scan: 0, teks: '', catatan: 'PDF terkunci kata sandi, tidak bisa dibuka.' });
        return hasil({ status: 'gagal', halaman, dibaca: 0, scan: 0, teks: '', catatan: `PDF tidak bisa dibaca (${t.err.trim().split('\n').pop()?.slice(0, 120) || 'rusak'}).` });
    }
    const hal = t.out.split('\f').slice(0, sampai).map((x) => x.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim());
    if (miripMutasi(hal.slice(0, 3).join('\n'))) return hasil({ status: 'mutasi', halaman, dibaca: 0, scan: 0, teks: '', catatan: 'Isinya terlihat seperti mutasi/rekening koran bank — tidak dikirim ke AI (aturan privasi). Gunakan jalur Pencatat keuangan.' });
    // Halaman tanpa teks (scan/foto) → OCR lewat model visi.
    const kosong = hal.map((x, i) => ({ i, n: x.replace(/\s/g, '').length })).filter((x) => x.n < 15).map((x) => x.i);
    let scan = 0; const catatan: string[] = [];
    if (kosong.length && lihat) {
        const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pdfscan-'));
        try {
            for (const i of kosong.slice(0, MAKS_SCAN)) {
                const pref = path.join(tmp, `h${i + 1}`);
                const r = await jalan('pdftoppm', ['-r', '170', '-png', '-f', String(i + 1), '-l', String(i + 1), '-singlefile', abs, pref], 60_000);
                const f = `${pref}.png`; if (r.kode !== 0 || !fs.existsSync(f)) continue;
                try {
                    const o = await lihat('Salin SEMUA teks di halaman dokumen ini persis apa adanya (OCR), termasuk angka, tanggal, nama, dan isi tabel (tulis tabel sebagai baris dengan pemisah |). Pertahankan urutan baca. Kalau ada bagian yang tidak terbaca, tulis [tidak terbaca]. Jangan menambah komentar.', [{ mime: 'image/png', data: fs.readFileSync(f) }]);
                    hal[i] = `[OCR · ${o.model}]\n${o.teks.trim()}`; scan++;
                } catch (e: any) { catatan.push(`OCR halaman ${i + 1} gagal: ${String(e?.message || e).slice(0, 100)}`); break; }
            }
        } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
        if (scan) catatScan?.(scan);
        if (kosong.length > MAKS_SCAN) catatan.push(`${kosong.length - MAKS_SCAN} halaman scan lain tidak dibaca (batas ${MAKS_SCAN} halaman per file).`);
    } else if (kosong.length) catatan.push(`${kosong.length} halaman berupa scan dan belum bisa dibaca (belum ada model visi).`);
    if (halaman > MAKS_HAL) catatan.push(`Hanya ${MAKS_HAL} dari ${halaman} halaman yang dibaca.`);
    const teks = hal.map((x, i) => `--- Halaman ${i + 1} ---\n${x || '(kosong)'}`).join('\n\n');
    const dir = path.join(dataDir, 'pdf-teks'); fs.mkdirSync(dir, { recursive: true });
    const fileTeks = path.join(dir, `${crypto.createHash('sha1').update(kunci).digest('hex').slice(0, 16)}-${nama.replace(/[^\w.-]+/g, '_').slice(0, 60)}.txt`);
    fs.writeFileSync(fileTeks, teks);
    return hasil({ status: 'ok', halaman: halaman || hal.length, dibaca: hal.length, scan, teks, fileTeks, catatan: catatan.join(' ') });
}
