/**
 * Cadangan harga harian lewat Panggil ("Get Price History", Rp4,15 per saham) — HANYA saat sumber gratis tidak bisa dipakai.
 * Jadwal 2× seminggu (keputusan Pak Rico, 18 Des 2026):
 *   IDX80 + IHSG : Selasa & Jumat 17.00 WIB  (kalau data laptop belum masuk)
 *   AS S&P 500 + watchlist : Rabu & Sabtu 06.00 WIB (kalau semua sumber gratis di server sedang diblokir)
 * Batas khusus per tarikan (bawaan Rp3.000), terpisah dari batas fitur Panggil lain. Tombol "Tarik sekarang" untuk di luar jadwal.
 */
import fs from 'fs';
import path from 'path';
import type { Panggil } from './panggil';
import type { Bar } from './harga';

const ID_HARGA = 'cf0ebcae91cf0f9525cf3303'; // Litescrape · Get Price History
type Pasar = 'us' | 'idx';
interface Catatan { at: number; ok: number; gagal: number; biaya: number; catatan: string; oleh: 'jadwal' | 'manual' }
const JADWAL: Record<Pasar, { hari: number[]; jam: number }> = { idx: { hari: [2, 5], jam: 17 }, us: { hari: [3, 6], jam: 6 } };
const wib = (ms: number) => new Date(ms + 7 * 3600_000);
const NAMA_HARI = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

/** Ubah jawaban Panggil (bentuknya bisa beragam) jadi baris harian. */
export function barisDari(d: any): { rows: Bar[]; nama: string } {
    let arr: any[] | null = null; let nama = '';
    const cari = (o: any, dalam = 0) => {
        if (arr || o == null || dalam > 5) return;
        if (Array.isArray(o)) { if (o.length && o.every((x) => x && typeof x === 'object') && o.some((x) => 'close' in x || 'Close' in x || 'c' in x)) { arr = o; return; } for (const x of o) cari(x, dalam + 1); return; }
        if (typeof o === 'object') { if (!nama && typeof (o.longName || o.shortName || o.name) === 'string') nama = o.longName || o.shortName || o.name; for (const v of Object.values(o)) cari(v, dalam + 1); }
    };
    cari(d);
    const tgl = (x: any) => {
        const v = x.date ?? x.timestamp ?? x.time ?? x.t ?? x.Date;
        if (typeof v === 'number') return new Date((v < 1e12 ? v * 1000 : v) + 7 * 3600_000).toISOString().slice(0, 10);
        const s = String(v || ''); return /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : (Number.isFinite(Date.parse(s)) ? new Date(Date.parse(s)).toISOString().slice(0, 10) : '');
    };
    const n = (v: any) => (v == null ? NaN : Number(v));
    const rows = ((arr || []) as any[]).map((x) => ({ t: tgl(x), o: n(x.open ?? x.Open ?? x.o), h: n(x.high ?? x.High ?? x.h), l: n(x.low ?? x.Low ?? x.l), c: n(x.close ?? x.Close ?? x.c), v: n(x.volume ?? x.Volume ?? x.v) || 0 }))
        .filter((x) => /^\d{4}-\d{2}-\d{2}$/.test(x.t) && [x.o, x.h, x.l, x.c].every((y) => Number.isFinite(y) && y > 0))
        .sort((a, b) => (a.t < b.t ? -1 : 1));
    // Hapus tanggal ganda (ambil yang terakhir).
    const peta = new Map(rows.map((r) => [r.t, r]));
    return { rows: [...peta.values()], nama };
}

export class HargaPanggil {
    private f: string;
    private st: { aktif: boolean; batasRun: number; terakhir: Partial<Record<Pasar, Catatan>>; slot: Partial<Record<Pasar, string>> };
    private jalan: Partial<Record<Pasar, boolean>> = {};
    constructor(dataDir: string, private d: {
        panggil: Panggil;
        simbol: (p: Pasar) => Promise<string[]>;
        perlu: (p: Pasar) => boolean;          // sumber gratis/laptop belum memberi data
        simpan: (p: Pasar, harga: Record<string, { nama: string; rows: Bar[] }>) => void;
        kabari: (t: string) => void;
    }) {
        this.f = path.join(dataDir, 'harga-panggil.json');
        try { this.st = { aktif: true, batasRun: 3000, terakhir: {}, slot: {}, ...JSON.parse(fs.readFileSync(this.f, 'utf8')) }; } catch { this.st = { aktif: true, batasRun: 3000, terakhir: {}, slot: {} }; }
        setInterval(() => this.detak(), 10 * 60_000).unref();
    }
    private simpanSt() { fs.writeFileSync(this.f, JSON.stringify(this.st)); }
    private kunciSlot(p: Pasar, ms: number) { const w = wib(ms); return `${w.toISOString().slice(0, 10)}-${p}`; }
    private jatuhTempo(p: Pasar, ms = Date.now()) { const w = wib(ms); const j = JADWAL[p]; return j.hari.includes(w.getUTCDay()) && w.getUTCHours() >= j.jam && w.getUTCHours() < j.jam + 6; }
    berikut(p: Pasar) {
        const j = JADWAL[p]; const kini = Date.now();
        for (let k = 0; k < 9; k++) { const w = wib(kini + k * 86400_000); const t = Date.UTC(w.getUTCFullYear(), w.getUTCMonth(), w.getUTCDate(), j.jam) - 7 * 3600_000; if (t > kini - 6 * 3600_000 && j.hari.includes(new Date(t + 7 * 3600_000).getUTCDay()) && this.st.slot[p] !== this.kunciSlot(p, t)) return t; }
        return 0;
    }
    status() {
        const p = (x: Pasar) => ({ jadwal: `${JADWAL[x].hari.map((h) => NAMA_HARI[h]).join(' & ')} ${String(JADWAL[x].jam).padStart(2, '0')}.00 WIB`, berikut: this.berikut(x), terakhir: this.st.terakhir[x] || null, berjalan: !!this.jalan[x], perlu: this.d.perlu(x) });
        return { aktif: this.st.aktif, batasRun: this.st.batasRun, kunci: this.d.panggil.ada(), us: p('us'), idx: p('idx') };
    }
    atur(x: { aktif?: boolean; batasRun?: number }) {
        if (typeof x.aktif === 'boolean') this.st.aktif = x.aktif;
        if (x.batasRun != null) this.st.batasRun = Math.max(0, Math.min(20_000, Math.round(Number(x.batasRun) || 0)));
        this.simpanSt(); return this.status();
    }
    private detak() {
        if (!this.st.aktif || !this.d.panggil.ada()) return;
        for (const p of ['idx', 'us'] as Pasar[]) {
            if (this.jalan[p] || !this.jatuhTempo(p)) continue;
            const slot = this.kunciSlot(p, Date.now()); if (this.st.slot[p] === slot) continue;
            this.st.slot[p] = slot; this.simpanSt();
            if (!this.d.perlu(p)) continue; // sumber gratis / laptop sudah memberi data → tidak ada biaya
            void this.tarik(p, 'jadwal').catch((e) => console.warn('[Harga Panggil]', e?.message || e));
        }
    }
    async tarik(p: Pasar, oleh: 'jadwal' | 'manual'): Promise<Catatan> {
        if (this.jalan[p]) throw new Error('Tarikan sedang berjalan.');
        if (!this.d.panggil.ada()) throw new Error('Kunci Panggil belum diisi.');
        this.jalan[p] = true;
        let ok = 0, gagal = 0, biaya = 0; let berhenti = ''; const harga: Record<string, { nama: string; rows: Bar[] }> = {};
        try {
            const simbol = await this.d.simbol(p);
            for (const s of simbol) {
                if (biaya + 5 > this.st.batasRun) { berhenti = `Batas per tarikan Rp${this.st.batasRun.toLocaleString('id-ID')} tercapai — ${simbol.length - ok - gagal} saham tidak ditarik.`; break; }
                try {
                    const r = await this.d.panggil.get(`harga-harian-${p}`, { q: 'daily stock price history', id: ID_HARGA, input: { queryParams: { symbol: s, range: '1y', interval: '1d' } }, label: `Harga harian ${p === 'idx' ? 'IDX' : 'AS'}: ${s}`, batas: 10 });
                    biaya += r.biaya;
                    const b = barisDari(r.data); if (b.rows.length >= 30) { harga[s] = b; ok++; } else gagal++;
                } catch (e: any) {
                    gagal++; const m = String(e?.message || e);
                    if (!ok && gagal >= 3) { berhenti = `Tiga saham pertama gagal (${m.slice(0, 160)}) — tarikan dihentikan supaya tidak buang waktu.`; break; }
                    if (/persetujuan manual|approval|batas belanja|habis|quota|kuota|saldo/i.test(m)) { berhenti = m.slice(0, 220); break; }
                }
                if ((ok + gagal) % 25 === 0 && Object.keys(harga).length) { this.d.simpan(p, harga); for (const k of Object.keys(harga)) delete harga[k]; }
            }
            if (Object.keys(harga).length) this.d.simpan(p, harga);
        } finally {
            this.jalan[p] = false;
            const c: Catatan = { at: Date.now(), ok, gagal, biaya: Math.round(biaya * 100) / 100, catatan: berhenti, oleh };
            this.st.terakhir[p] = c; this.simpanSt();
            this.d.kabari(`💹 Harga ${p === 'idx' ? 'IDX' : 'AS'} lewat Panggil: ${ok} saham, biaya Rp${Math.round(biaya).toLocaleString('id-ID')}${gagal ? `, ${gagal} gagal` : ''}.${berhenti ? ` ${berhenti}` : ''}`);
        }
        return this.st.terakhir[p]!;
    }
}
