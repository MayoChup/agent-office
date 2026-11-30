import { nmL, naikL, turunL } from './namaLabel';
import fs from 'fs';
import path from 'path';

/** Alert per saham: harga tembus, gerak tajam harian, sinyal berubah, berita penting. Hanya memberi kabar — tidak pernah beli/jual. */
export type JenisAlert = 'harga_atas' | 'harga_bawah' | 'gerak' | 'sinyal' | 'berita';
export interface Alert {
    id: string; s: string; jenis: JenisAlert;
    /** harga (harga_atas/bawah) atau persen (gerak) */
    nilai?: number;
    /** sinyal: jadi 'beli' (Beli/Beli kuat) atau 'jual' (Jual/Jual kuat) */
    arah?: 'beli' | 'jual';
    ulang: boolean; catatan?: string; aktif: boolean;
    dibuat: string; terakhir?: string; kirim: number;
    /** status internal: label sinyal terakhir, url berita yang sudah dilihat */
    labelLalu?: string; lihat?: string[];
}
export interface RiwayatAlert { id: string; s: string; jenis: JenisAlert; teks: string; at: string }
interface Simpan { alert: Alert[]; riwayat: RiwayatAlert[] }

export interface SumberAlert {
    harga: (s: string) => Promise<{ harga: number; tutupLalu: number | null }>;
    sinyal: (s: string) => { label: string; skor: number } | null;
    berita: (s: string) => Array<{ t: string; s: number; url: string; tgl: string }>;
    pasarBuka: () => boolean;
    kabar: (teks: string) => Promise<void>;
}

const r2 = (x: number) => Math.round(x * 100) / 100;
const hariWib = (ms = Date.now()) => new Date(ms + 7 * 3600_000).toISOString().slice(0, 10);
export const NAMA_JENIS: Record<JenisAlert, string> = { harga_atas: 'Harga tembus ke atas', harga_bawah: 'Harga tembus ke bawah', gerak: 'Gerak tajam harian', sinyal: 'Sinyal berubah', berita: 'Berita penting' };
const AMBANG_BERITA = 0.5;

export class AlertStore {
    private file: string;
    private jalan = false;
    constructor(dataDir: string, private src: SumberAlert) { this.file = path.join(dataDir, 'alert.json'); }

    private baca(): Simpan { try { const j = JSON.parse(fs.readFileSync(this.file, 'utf8')); return { alert: j.alert || [], riwayat: j.riwayat || [] }; } catch { return { alert: [], riwayat: [] }; } }
    private tulis(d: Simpan) { fs.writeFileSync(this.file, JSON.stringify(d, null, 1)); }

    daftar() { const d = this.baca(); return { alert: d.alert.map(({ lihat, ...a }) => a), riwayat: d.riwayat.slice(0, 60) }; }

    buat(x: any): Alert {
        const s = String(x?.s || '').toUpperCase().replace(/[^A-Z0-9.\-]/g, '').slice(0, 10);
        const jenis = x?.jenis as JenisAlert;
        if (!s) throw new Error('Kode saham kosong');
        if (!NAMA_JENIS[jenis]) throw new Error('Jenis alert tidak dikenal');
        const nilai = x?.nilai != null && x.nilai !== '' ? Number(x.nilai) : undefined;
        if ((jenis === 'harga_atas' || jenis === 'harga_bawah') && !(nilai! > 0)) throw new Error('Isi harga yang valid');
        if (jenis === 'gerak' && !(nilai! > 0 && nilai! <= 50)) throw new Error('Isi persen gerak antara 0,1–50');
        const arah = jenis === 'sinyal' ? (x?.arah === 'jual' ? 'jual' : 'beli') : undefined;
        const d = this.baca();
        if (d.alert.filter((a) => a.aktif).length >= 100) throw new Error('Maksimal 100 alert aktif');
        const a: Alert = { id: `al${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`, s, jenis, nilai: nilai != null ? r2(nilai) : undefined, arah, ulang: !!x?.ulang, catatan: x?.catatan ? String(x.catatan).slice(0, 200) : undefined, aktif: true, dibuat: new Date().toISOString(), kirim: 0 };
        // Titik awal: sinyal & berita yang sudah ada sekarang tidak memicu alert.
        if (jenis === 'sinyal') a.labelLalu = this.src.sinyal(s)?.label;
        if (jenis === 'berita') a.lihat = this.src.berita(s).map((b) => b.url || b.t).slice(0, 40);
        d.alert.unshift(a); this.tulis(d);
        return a;
    }

    ubah(id: string, x: any) {
        const d = this.baca(); const a = d.alert.find((z) => z.id === id); if (!a) throw new Error('Alert tidak ditemukan');
        if (x?.aktif != null) {
            a.aktif = !!x.aktif;
            if (a.aktif) { if (a.jenis === 'sinyal') a.labelLalu = this.src.sinyal(a.s)?.label; if (a.jenis === 'berita') a.lihat = this.src.berita(a.s).map((b) => b.url || b.t).slice(0, 40); }
        }
        if (x?.catatan != null) a.catatan = String(x.catatan).slice(0, 200) || undefined;
        this.tulis(d); return a;
    }

    hapus(id: string) { const d = this.baca(); d.alert = d.alert.filter((a) => a.id !== id); this.tulis(d); }

    /** Satu putaran pemeriksaan. Harga & gerak hanya saat bursa buka; sinyal & berita kapan saja (berubah saat data diperbarui). */
    async cek(paksa = false): Promise<number> {
        if (this.jalan) return 0; this.jalan = true;
        try {
            const d = this.baca();
            const aktif = d.alert.filter((a) => a.aktif && (!a.ulang || !a.terakhir || hariWib(Date.parse(a.terakhir)) !== hariWib()));
            if (!aktif.length) return 0;
            const buka = paksa || this.src.pasarBuka();
            const harga = new Map<string, { harga: number; tutupLalu: number | null } | null>();
            for (const s of new Set(aktif.filter((a) => buka && ['harga_atas', 'harga_bawah', 'gerak'].includes(a.jenis)).map((a) => a.s))) {
                try { harga.set(s, await this.src.harga(s)); } catch { harga.set(s, null); }
                await new Promise((r) => setTimeout(r, 300));
            }
            const kena: Array<{ a: Alert; teks: string }> = [];
            for (const a of aktif) {
                const sig = this.src.sinyal(a.s);
                let pemicu = '';
                if (a.jenis === 'harga_atas' || a.jenis === 'harga_bawah' || a.jenis === 'gerak') {
                    const h = harga.get(a.s); if (!h) continue;
                    const chg = h.tutupLalu ? (h.harga / h.tutupLalu - 1) * 100 : null;
                    const chgTxt = chg != null ? `, ${chg >= 0 ? '+' : ''}${chg.toFixed(1)}% hari ini` : '';
                    if (a.jenis === 'harga_atas' && h.harga >= a.nilai!) pemicu = `harga tembus di atas $${a.nilai} (sekarang $${r2(h.harga)}${chgTxt})`;
                    if (a.jenis === 'harga_bawah' && h.harga <= a.nilai!) pemicu = `harga tembus di bawah $${a.nilai} (sekarang $${r2(h.harga)}${chgTxt})`;
                    if (a.jenis === 'gerak' && chg != null && Math.abs(chg) >= a.nilai!) pemicu = `${chg > 0 ? 'naik' : 'turun'} ${Math.abs(chg).toFixed(1)}% hari ini, melewati batas ±${a.nilai}% (sekarang $${r2(h.harga)})`;
                } else if (a.jenis === 'sinyal') {
                    if (!sig) continue;
                    const cocok = (l?: string) => !!l && (a.arah === 'jual' ? turunL(l) : naikL(l));
                    if (cocok(sig.label) && !cocok(a.labelLalu)) pemicu = `sinyal berubah dari ${nmL(a.labelLalu) || '—'} jadi **${nmL(sig.label)}**`;
                    a.labelLalu = sig.label;
                } else if (a.jenis === 'berita') {
                    const lihat = new Set(a.lihat || []);
                    const semua = this.src.berita(a.s);
                    const baru = semua.filter((b) => !lihat.has(b.url || b.t));
                    const kuat = baru.filter((b) => Math.abs(b.s) >= AMBANG_BERITA);
                    a.lihat = semua.map((b) => b.url || b.t).slice(0, 40);
                    if (kuat.length) pemicu = `berita baru bernada ${kuat[0].s > 0 ? 'positif' : 'negatif'} kuat:\n${kuat.slice(0, 3).map((b) => `- ${b.s > 0 ? '▲' : '▼'} ${b.t}${b.url ? ` ([sumber](${b.url}))` : ''}`).join('\n')}`;
                }
                if (!pemicu) continue;
                const baris = [`🔔 **Alert ${a.s}**: ${pemicu}`];
                if (a.catatan) baris.push(`Catatan Bapak: ${a.catatan}`);
                if (sig) baris.push(`Sinyal saat ini: ${nmL(sig.label)} (skor ${sig.skor.toFixed(2)}). Prediksi statistik, bukan saran beli/jual.`);
                baris.push(a.ulang ? 'Alert ini berulang (maks. 1× sehari).' : 'Alert ini sekali bunyi dan sekarang nonaktif.');
                kena.push({ a, teks: baris.join('\n') });
                a.terakhir = new Date().toISOString(); a.kirim++;
                if (!a.ulang) a.aktif = false;
            }
            // Simpan status (label/berita/terakhir) tanpa menimpa alert yang baru dibuat/dihapus selama pemeriksaan.
            const segar = this.baca();
            for (const z of segar.alert) { const m = aktif.find((a) => a.id === z.id); if (m) Object.assign(z, { aktif: z.aktif && m.aktif, terakhir: m.terakhir, kirim: m.kirim, labelLalu: m.labelLalu, lihat: m.lihat }); }
            for (const k of kena) segar.riwayat.unshift({ id: k.a.id, s: k.a.s, jenis: k.a.jenis, teks: k.teks, at: new Date().toISOString() });
            segar.riwayat = segar.riwayat.slice(0, 100);
            this.tulis(segar);
            for (const k of kena) await this.src.kabar(k.teks).catch(() => {});
            return kena.length;
        } finally { this.jalan = false; }
    }

    start() { setInterval(() => { this.cek().catch((e) => console.warn('[Alert]', e?.message || e)); }, 5 * 60_000); }
}
