/**
 * Data trading mingguan dari Panggil (panggil.net) — ditarik kantor seminggu sekali (Minggu 08.00 WIB) atau saat Bapak menekan
 * "Tarik sekarang". Batas belanja per tarikan (bawaan Rp2.000) — endpoint gratis tidak memotong batas.
 *  - IDX80: keuangan emiten (pertumbuhan laba/pendapatan, margin) & kepemilikan lokal/asing — Oyenza Trade, GRATIS.
 *  - AS: kalender laporan keuangan (earnings) — endpoint murah (≤ Rp100 per panggilan).
 * Hasil disimpan di data/panggil-trading/ + ringkasan di Berkas "Dari AI/Dito/Data Panggil/" supaya semua AI bisa membacanya.
 * Kalau Panggil meminta persetujuan manual (formulir) untuk kunci API, tarikan berhenti dan Bapak diberi tahu cara mengaktifkan
 * persetujuan otomatis di panggil.net — kantor tidak pernah menyetujui atas nama Bapak.
 */
import fs from 'fs';
import path from 'path';
import type { Panggil } from './panggil';
import { daftarIdx } from './idx';

export interface StatusTarik { aktif: boolean; batasRun: number; terakhir?: { at: number; ok: number; gagal: number; biaya: number; catatan: string }; berjalan: boolean; berikut: number; idx: number; us: boolean }

const wib = (ms: number) => { const d = new Date(ms + 7 * 3600_000); return { y: d.getUTCFullYear(), m: d.getUTCMonth(), d: d.getUTCDate(), w: d.getUTCDay(), h: d.getUTCHours() }; };
/** Minggu berikutnya jam 08.00 WIB. */
function mingguBerikut(dari: number) { const w = wib(dari); for (let k = 0; k < 8; k++) { const t = Date.UTC(w.y, w.m, w.d + k, 1, 0); if (t > dari && new Date(t + 7 * 3600_000).getUTCDay() === 0) return t; } return dari + 7 * 86400_000; }

export class PanggilTrading {
    private dir: string; private fSt: string;
    private st: { aktif: boolean; batasRun: number; terakhir?: StatusTarik['terakhir']; berikut: number };
    private berjalan = false;
    constructor(dataDir: string, private p: Panggil, private berkasRoot: string, private kabari: (t: string) => void) {
        this.dir = path.join(dataDir, 'panggil-trading'); fs.mkdirSync(this.dir, { recursive: true });
        this.fSt = path.join(this.dir, 'status.json');
        try { this.st = JSON.parse(fs.readFileSync(this.fSt, 'utf8')); } catch { this.st = { aktif: true, batasRun: 2000, berikut: mingguBerikut(Date.now()) }; }
        setInterval(() => { if (this.st.aktif && !this.berjalan && Date.now() >= this.st.berikut && this.p.ada()) void this.tarik('jadwal'); }, 10 * 60_000).unref();
    }
    private simpan() { fs.writeFileSync(this.fSt, JSON.stringify(this.st)); }
    status(): StatusTarik {
        return { aktif: this.st.aktif, batasRun: this.st.batasRun, terakhir: this.st.terakhir, berjalan: this.berjalan, berikut: this.st.berikut, idx: fs.readdirSync(this.dir).filter((f) => /^idx-/.test(f)).length, us: fs.existsSync(path.join(this.dir, 'us-earnings.json')) };
    }
    atur(x: { aktif?: boolean; batasRun?: number }) {
        if (typeof x.aktif === 'boolean') this.st.aktif = x.aktif;
        if (x.batasRun != null) this.st.batasRun = Math.max(0, Math.min(20_000, Math.round(Number(x.batasRun) || 0)));
        this.simpan(); return this.status();
    }
    /** Daftar emiten IDX yang datanya tersimpan + kalender earnings AS. */
    daftar(): { idx: Array<{ kode: string; at: number }>; us: { at: number; data: any } | null } {
        const idx = fs.readdirSync(this.dir).filter((f) => /^idx-[A-Z]+\.json$/.test(f)).map((f) => ({ kode: f.slice(4, -5), at: fs.statSync(path.join(this.dir, f)).mtimeMs })).sort((a, b) => a.kode.localeCompare(b.kode));
        let us = null; try { us = JSON.parse(fs.readFileSync(path.join(this.dir, 'us-earnings.json'), 'utf8')); } catch { /* */ }
        return { idx, us };
    }
    /** Data tersimpan satu emiten IDX (mentah dari Panggil) — untuk AI & halaman saham. */
    idx(kode: string): { at: number; keuangan?: any; kepemilikan?: any } | null { if (!/^[A-Za-z]{3,6}$/.test(kode)) return null; try { return JSON.parse(fs.readFileSync(path.join(this.dir, `idx-${kode.toUpperCase()}.json`), 'utf8')); } catch { return null; } }
    async tarik(oleh: 'jadwal' | 'manual'): Promise<StatusTarik['terakhir']> {
        if (this.berjalan) throw new Error('Tarikan sedang berjalan.');
        if (!this.p.ada()) throw new Error('Kunci Panggil belum diisi.');
        this.berjalan = true;
        let ok = 0, gagal = 0, biaya = 0; const catatan: string[] = [];
        const sisa = () => Math.max(0, this.st.batasRun - biaya);
        let berhenti = '';
        const coba = async (nama: string, args: any, label: string, batas: number) => {
            if (!berhenti && biaya >= this.st.batasRun) berhenti = `Batas per tarikan ${'Rp' + this.st.batasRun.toLocaleString('id-ID')} tercapai — sisa data ditarik minggu depan.`;
            if (berhenti) return null;
            try { const r = await this.p.jalankan(nama, args, label, batas); biaya += r.biaya; ok++; return r.data; }
            catch (e: any) {
                gagal++; const m = String(e?.message || e);
                if (/persetujuan manual|approval/i.test(m)) berhenti = 'Panggil meminta persetujuan manual untuk setiap panggilan dari kunci API. Aktifkan "persetujuan otomatis" untuk kunci API kantor di panggil.net (pengaturan kunci), lalu tekan Tarik sekarang.';
                else if (/batas belanja|habis|quota|kuota/i.test(m)) berhenti = m.slice(0, 200);
                return null;
            }
        };
        const ringkas: string[] = []; const ringkasAS: string[] = [];
        try {
            // AS — kalender earnings (endpoint murah, maks Rp100 per panggilan & dalam sisa batas tarikan).
            if (!berhenti && sisa() >= 20) {
                try {
                    const r = await this.p.get('trading-us-earnings', { q: 'US stock earnings calendar next 2 weeks (DefiLlama equities earnings-calendar)', label: 'Data trading mingguan: kalender earnings AS', batas: Math.min(100, sisa()) });
                    biaya += r.biaya; ok++;
                    fs.writeFileSync(path.join(this.dir, 'us-earnings.json'), JSON.stringify({ at: Date.now(), data: r.data }));
                    ringkasAS.push(`## Kalender earnings AS\n${JSON.stringify(r.data).slice(0, 6000)}`);
                } catch (e: any) { gagal++; catatan.push(`Kalender earnings AS: ${String(e?.message || e).slice(0, 160)}`); }
            }
            // IDX80 — gratis (Rp0). maxChargeIdr 0 → hanya dijalankan kalau memang gratis.
            const kode = daftarIdx();
            for (const k of kode) {
                if (berhenti) break;
                const keuangan = await coba('panggil_idx_financials', { q: k }, `Data trading mingguan: keuangan ${k}`, 0);
                const kepemilikan = await coba('panggil_idx_ownership', { q: k }, `Data trading mingguan: kepemilikan ${k}`, 0);
                if (keuangan || kepemilikan) {
                    fs.writeFileSync(path.join(this.dir, `idx-${k}.json`), JSON.stringify({ at: Date.now(), keuangan, kepemilikan }));
                    ringkas.push(`## ${k}\n${JSON.stringify({ keuangan, kepemilikan }).slice(0, 1500)}`);
                }
                await new Promise((r) => setTimeout(r, 800));
            }
            ringkas.push(...ringkasAS);
            if (ringkas.length) {
                try {
                    const tgl = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
                    const f = path.join(this.berkasRoot, 'Dari AI', 'Dito', 'Data Panggil', `data-trading-${tgl}.md`);
                    fs.mkdirSync(path.dirname(f), { recursive: true });
                    fs.writeFileSync(f, `# Data trading mingguan dari Panggil — ${tgl}\nSumber: Oyenza Trade (IDX, gratis) & kalender earnings AS. Data mentah; cantumkan periode dari data saat mengutip.\n\n${ringkas.join('\n\n')}\n`);
                } catch { /* */ }
            }
            if (berhenti) catatan.unshift(berhenti);
        } finally {
            this.berjalan = false;
            this.st.terakhir = { at: Date.now(), ok, gagal, biaya: Math.round(biaya * 100) / 100, catatan: catatan.join(' · ').slice(0, 600) };
            if (oleh === 'jadwal' || !this.st.berikut || this.st.berikut <= Date.now()) this.st.berikut = mingguBerikut(Date.now());
            this.simpan();
            this.kabari(`📊 Data trading mingguan dari Panggil: ${ok} berhasil, ${gagal} gagal, biaya Rp${Math.round(biaya).toLocaleString('id-ID')}.${catatan.length ? ` ${catatan[0]}` : ''}`);
        }
        return this.st.terakhir;
    }
}
