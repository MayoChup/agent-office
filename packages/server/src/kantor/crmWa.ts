import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

/**
 * Jembatan WhatsApp untuk CRM (dipakai proses WA & server kantor, lewat berkas).
 *  - Pesan pribadi baru disimpan per chat (maks 400 pesan terakhir per chat) di data/crm/wa/.
 *  - Kirim pesan HANYA lewat antrean data/wa/kirim/, yang hanya diisi server saat Pak Rico menekan Kirim
 *    (atau balasan otomatis yang Pak Rico nyalakan sendiri per nasabah). Proses WA membaca antrean & mengirim.
 *  - Batas aman: jeda minimal 4 detik antar kiriman, maksimal 150 kiriman per hari.
 */
export interface PesanWa { id: string; jid: string; nama: string; dariSaya: boolean; teks: string; waktu: number; otomatis?: boolean; kantor?: boolean; jenisMedia?: string }
export interface ItemKirim { id: string; jid: string; teks: string; at: number; otomatis?: boolean; tunggu?: number; gambar?: string }

const dirWa = (d: string) => path.join(d, 'crm', 'wa');
const dirKirim = (d: string) => path.join(d, 'wa', 'kirim');
const dirMedia = (d: string) => path.join(d, 'wa', 'kirim-media');
const dirHasil = (d: string) => path.join(d, 'wa', 'kirim-hasil');
const aman = (jid: string) => jid.replace(/[^a-zA-Z0-9@._-]/g, '_');
const fileChat = (d: string, jid: string) => path.join(dirWa(d), `${aman(jid)}.jsonl`);

export function simpanPesan(dataDir: string, p: PesanWa) {
    try {
        fs.mkdirSync(dirWa(dataDir), { recursive: true });
        const f = fileChat(dataDir, p.jid);
        let isi = ''; try { isi = fs.readFileSync(f, 'utf8'); } catch { /* baru */ }
        if (p.id && isi.slice(-40000).includes(`"id":${JSON.stringify(p.id)}`)) return; // sudah ada
        const baris = JSON.stringify({ ...p, teks: String(p.teks).slice(0, 4000) }) + '\n';
        const lines = isi ? isi.split('\n').filter(Boolean) : [];
        if (lines.length >= 400) fs.writeFileSync(f, lines.slice(-350).join('\n') + '\n' + baris);
        else fs.appendFileSync(f, baris);
    } catch { /* jangan sampai mengganggu pembaca WA */ }
}

export function ambilChat(dataDir: string, jid: string, n = 80): PesanWa[] {
    try { return fs.readFileSync(fileChat(dataDir, jid), 'utf8').split('\n').filter(Boolean).slice(-n).map((l) => JSON.parse(l)); } catch { return []; }
}

export function daftarChat(dataDir: string): Array<{ jid: string; nama: string; terakhir: PesanWa; jumlah: number; belumDibalas: boolean }> {
    let files: string[] = []; try { files = fs.readdirSync(dirWa(dataDir)).filter((f) => f.endsWith('.jsonl')); } catch { return []; }
    const out: Array<{ jid: string; nama: string; terakhir: PesanWa; jumlah: number; belumDibalas: boolean }> = [];
    for (const f of files) {
        try {
            const lines = fs.readFileSync(path.join(dirWa(dataDir), f), 'utf8').split('\n').filter(Boolean);
            if (!lines.length) continue;
            const terakhir = JSON.parse(lines[lines.length - 1]) as PesanWa;
            const nama = [...lines].reverse().map((l) => { try { const x = JSON.parse(l); return x.dariSaya ? '' : x.nama; } catch { return ''; } }).find(Boolean) || terakhir.jid.split('@')[0];
            out.push({ jid: terakhir.jid, nama, terakhir, jumlah: lines.length, belumDibalas: !terakhir.dariSaya });
        } catch { /* lewati */ }
    }
    return out.sort((a, b) => b.terakhir.waktu - a.terakhir.waktu);
}

/** Server: masukkan pesan ke antrean kirim. Kembalikan id untuk dicek hasilnya. */
export function antreKirim(dataDir: string, jid: string, teks: string, opsi: { otomatis?: boolean; tundaMs?: number; gambar?: Buffer } = {}): string {
    const t = String(teks || '').trim();
    if (!t && !opsi.gambar) throw new Error('Pesan kosong.');
    if (!/@(s\.whatsapp\.net|lid)$/.test(jid)) throw new Error('Tujuan WhatsApp tidak valid (hanya chat pribadi).');
    fs.mkdirSync(dirKirim(dataDir), { recursive: true });
    const id = `${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
    let gambar: string | undefined;
    if (opsi.gambar) { fs.mkdirSync(dirMedia(dataDir), { recursive: true }); gambar = `${id}.jpg`; fs.writeFileSync(path.join(dirMedia(dataDir), gambar), opsi.gambar); }
    const item: ItemKirim = { id, jid, teks: t.slice(0, 4000), at: Date.now(), otomatis: !!opsi.otomatis, tunggu: opsi.tundaMs ? Date.now() + opsi.tundaMs : undefined, gambar };
    fs.writeFileSync(path.join(dirKirim(dataDir), `${id}.json`), JSON.stringify(item));
    return id;
}

/** Batalkan kiriman yang masih menunggu (mis. balasan otomatis dalam masa jeda). */
export function batalKirim(dataDir: string, id: string): boolean {
    const aman = id.replace(/[^a-z0-9-]/gi, '');
    try { fs.unlinkSync(path.join(dirKirim(dataDir), `${aman}.json`)); try { fs.unlinkSync(path.join(dirMedia(dataDir), `${aman}.jpg`)); } catch { /* tanpa gambar */ } return true; } catch { return false; }
}

export function antreanKirim(dataDir: string): ItemKirim[] {
    try { return fs.readdirSync(dirKirim(dataDir)).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(fs.readFileSync(path.join(dirKirim(dataDir), f), 'utf8'))); } catch { return []; }
}

export function hasilKirim(dataDir: string, id: string): { ok: boolean; error?: string } | null {
    try { return JSON.parse(fs.readFileSync(path.join(dirHasil(dataDir), `${id.replace(/[^a-z0-9-]/gi, '')}.json`), 'utf8')); } catch { return null; }
}

/** Proses WA: kirim isi antrean satu per satu (dipanggil berkala). */
let terakhirKirim = 0;
export async function prosesAntreKirim(dataDir: string, kirim: (jid: string, teks: string, gambar?: Buffer) => Promise<string | null>) {
    const items = antreanKirim(dataDir).sort((a, b) => a.at - b.at);
    if (!items.length) return;
    const hariIni = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
    const fHitung = path.join(dataDir, 'wa', 'kirim-hitung.json');
    let hitung: { tgl: string; n: number } = { tgl: hariIni, n: 0 };
    try { const h = JSON.parse(fs.readFileSync(fHitung, 'utf8')); if (h.tgl === hariIni) hitung = h; } catch { /* */ }
    fs.mkdirSync(dirHasil(dataDir), { recursive: true });
    for (const it of items) {
        if (it.tunggu && Date.now() < it.tunggu) continue;
        if (Date.now() - terakhirKirim < 4000) return;
        const f = path.join(dirKirim(dataDir), `${it.id}.json`);
        try { fs.unlinkSync(f); } catch { continue; } // sudah dibatalkan / diambil
        const tulis = (h: any) => { try { fs.writeFileSync(path.join(dirHasil(dataDir), `${it.id}.json`), JSON.stringify(h)); } catch { /* */ } };
        if (hitung.n >= 150) { tulis({ ok: false, error: 'Batas aman 150 pesan per hari tercapai. Lanjut besok.' }); continue; }
        const fGambar = it.gambar ? path.join(dirMedia(dataDir), path.basename(it.gambar)) : null;
        try {
            let buf: Buffer | undefined;
            if (fGambar) { try { buf = fs.readFileSync(fGambar); } catch { throw new Error('Gambar kartu hilang sebelum terkirim.'); } }
            const idPesan = await kirim(it.jid, it.teks, buf);
            terakhirKirim = Date.now(); hitung.n++;
            simpanPesan(dataDir, { id: idPesan || `kirim-${it.id}`, jid: it.jid, nama: '', dariSaya: true, teks: it.teks || (buf ? '[Gambar]' : ''), waktu: Date.now(), otomatis: it.otomatis, kantor: true, jenisMedia: buf ? 'gambar' : undefined });
            tulis({ ok: true });
        } catch (e: any) { tulis({ ok: false, error: String(e?.message || e) }); }
        if (fGambar) { try { fs.unlinkSync(fGambar); } catch { /* */ } }
        try { fs.writeFileSync(fHitung, JSON.stringify(hitung)); } catch { /* */ }
    }
}

/** Status sambungan WA (ditulis proses WA tiap 30 detik). */
export function statusWa(dataDir: string): boolean {
    try { const s = JSON.parse(fs.readFileSync(path.join(dataDir, 'wa', 'status.json'), 'utf8')); return s.status === 'tersambung' && Date.now() - s.at < 120_000; } catch { return false; }
}
