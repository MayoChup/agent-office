import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

/**
 * Brankas CRM: KTP & nomor rekening nasabah, dienkripsi AES-256-GCM dengan kunci dari PIN brankas (scrypt).
 * PIN tidak pernah disimpan (hanya hash pemeriksa), jadi isi brankas tidak bisa dibuka tanpa PIN, termasuk oleh server.
 * Isi brankas TIDAK PERNAH dikirim ke AI, tidak masuk pencarian, konteks chat, laporan, atau ekspor.
 * Yang tersimpan terbuka hanya samaran 4 angka terakhir.
 */
interface Rekam { salt: string; iv: string; tag: string; data: string; samaran: { ktp?: string; norek: string[] }; setuju: boolean; setujuAt?: number; diubah: number }
interface Isi { pemeriksa?: { salt: string; hash: string }; rekam: Record<string, Rekam>; gagal?: { n: number; sampai: number } }

const kunci = (pin: string, salt: Buffer) => crypto.scryptSync(pin, salt, 32, { N: 16384, r: 8, p: 1 });
const samar = (s: string) => (s ? `••••${s.replace(/\D/g, '').slice(-4)}` : '');

export class Brankas {
    private file: string;
    constructor(dataDir: string) { this.file = path.join(dataDir, 'crm', 'brankas.json'); }
    private baca(): Isi { try { return JSON.parse(fs.readFileSync(this.file, 'utf8')); } catch { return { rekam: {} }; } }
    private tulis(x: Isi) { fs.mkdirSync(path.dirname(this.file), { recursive: true }); fs.writeFileSync(this.file, JSON.stringify(x), { mode: 0o600 }); }
    sudahPin() { return !!this.baca().pemeriksa; }

    private cekPin(x: Isi, pin: string) {
        if (x.gagal && x.gagal.sampai > Date.now()) throw new Error(`Terlalu banyak PIN salah. Coba lagi ${Math.ceil((x.gagal.sampai - Date.now()) / 60000)} menit lagi.`);
        if (!x.pemeriksa) throw new Error('PIN brankas belum dibuat.');
        const h = crypto.scryptSync(pin, Buffer.from(x.pemeriksa.salt, 'hex'), 32).toString('hex');
        if (!crypto.timingSafeEqual(Buffer.from(h, 'hex'), Buffer.from(x.pemeriksa.hash, 'hex'))) {
            const n = (x.gagal?.sampai && x.gagal.sampai > Date.now() ? 0 : x.gagal?.n || 0) + 1;
            x.gagal = { n, sampai: n >= 5 ? Date.now() + 15 * 60_000 : 0 }; this.tulis(x);
            throw new Error(n >= 5 ? 'PIN salah 5 kali. Brankas dikunci 15 menit.' : `PIN salah (${n}/5).`);
        }
        if (x.gagal) { delete x.gagal; this.tulis(x); }
    }

    buatPin(pin: string, pinLama?: string) {
        if (!/^\d{6,8}$/.test(pin)) throw new Error('PIN brankas 6–8 angka.');
        const x = this.baca();
        if (x.pemeriksa) {
            this.cekPin(x, String(pinLama || ''));
            // Enkripsi ulang semua isi dengan PIN baru.
            for (const [id, r] of Object.entries(x.rekam)) { const isi = this.dekrip(r, String(pinLama)); x.rekam[id] = { ...this.enkrip(isi, pin), samaran: r.samaran, setuju: r.setuju, setujuAt: r.setujuAt, diubah: r.diubah }; }
        }
        const salt = crypto.randomBytes(16);
        x.pemeriksa = { salt: salt.toString('hex'), hash: crypto.scryptSync(pin, salt, 32).toString('hex') };
        this.tulis(x);
    }

    private enkrip(isi: { ktp?: string; norek: string[] }, pin: string) {
        const salt = crypto.randomBytes(16), iv = crypto.randomBytes(12);
        const c = crypto.createCipheriv('aes-256-gcm', kunci(pin, salt), iv);
        const data = Buffer.concat([c.update(JSON.stringify(isi), 'utf8'), c.final()]);
        return { salt: salt.toString('hex'), iv: iv.toString('hex'), tag: c.getAuthTag().toString('hex'), data: data.toString('base64') };
    }
    private dekrip(r: Rekam, pin: string): { ktp?: string; norek: string[] } {
        const d = crypto.createDecipheriv('aes-256-gcm', kunci(pin, Buffer.from(r.salt, 'hex')), Buffer.from(r.iv, 'hex'));
        d.setAuthTag(Buffer.from(r.tag, 'hex'));
        return JSON.parse(Buffer.concat([d.update(Buffer.from(r.data, 'base64')), d.final()]).toString('utf8'));
    }

    /** Samaran untuk tampilan (tanpa PIN). */
    samaran(id: string) { const r = this.baca().rekam[id]; return r ? { ...r.samaran, setuju: r.setuju, setujuAt: r.setujuAt } : null; }

    simpan(id: string, pin: string, isi: { ktp?: string; norek?: string[]; setuju?: boolean }) {
        const x = this.baca(); this.cekPin(x, pin);
        const ktp = String(isi.ktp || '').replace(/\D/g, '').slice(0, 16) || undefined;
        if (ktp && ktp.length !== 16) throw new Error('Nomor KTP harus 16 angka.');
        const norek = (isi.norek || []).map((n) => String(n).replace(/\D/g, '').slice(0, 20)).filter((n) => n.length >= 8).slice(0, 5);
        if (!ktp && !norek.length) { delete x.rekam[id]; this.tulis(x); return null; }
        if (!isi.setuju) throw new Error('Centang dulu "nasabah setuju datanya saya simpan".');
        x.rekam[id] = { ...this.enkrip({ ktp, norek }, pin), samaran: { ktp: ktp ? samar(ktp) : undefined, norek: norek.map(samar) }, setuju: true, setujuAt: x.rekam[id]?.setujuAt || Date.now(), diubah: Date.now() };
        this.tulis(x);
        return x.rekam[id].samaran;
    }

    buka(id: string, pin: string) {
        const x = this.baca(); this.cekPin(x, pin);
        const r = x.rekam[id]; if (!r) return { norek: [] as string[] };
        return this.dekrip(r, pin);
    }
    hapus(id: string) { const x = this.baca(); delete x.rekam[id]; this.tulis(x); }
}
