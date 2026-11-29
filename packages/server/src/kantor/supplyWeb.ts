import fs from 'fs';
import path from 'path';

/**
 * Supply Web: peta pemasok & pelanggan utama tiap perusahaan, disusun AI dari pengetahuan umum laporan tahunan (10-K).
 * Selalu ditandai "perkiraan AI". Dipakai di halaman saham dan langkah ke-4 News Radar (rambatan berita ke mitra bisnis).
 */
type Llm = { complete(system: string, user: string, maxTokens?: number, attempts?: number, race?: boolean, cek?: (t: string) => boolean): Promise<string | null> } | null | undefined;
export interface Mitra { kode: string | null; nama: string; apa: string; penting?: 'tinggi' | 'sedang' | 'kecil' | null; persen?: number | null }
export interface Rantai { s: string; at: number; pemasok: Mitra[]; pelanggan: Mitra[]; oleh: string }

const UMUR = 30 * 86400_000;
const SISTEM = [
    'Kamu analis rantai pasok. Tugas: untuk tiap perusahaan AS yang diberikan, sebutkan PEMASOK utama dan PELANGGAN utama yang memang dikenal publik (dari laporan tahunan 10-K, berita besar, atau pengetahuan industri yang mapan).',
    'Aturan:',
    '- Maks 8 pemasok & 8 pelanggan per perusahaan, urut dari yang paling penting. Lebih baik sedikit tapi benar daripada banyak tapi menebak.',
    '- "penting" = seberapa besar ketergantungan: "tinggi" (sulit diganti / porsi besar), "sedang", atau "kecil".',
    '- "persen" = HANYA kalau angkanya diungkap resmi (mis. pelanggan yang disebut di 10-K menyumbang ≥10% pendapatan). Selain itu null. JANGAN menebak persen.',
    '- "kode" = kode saham di bursa AS (termasuk ADR, mis. TSM, ASML) kalau perusahaannya tercatat; null kalau tidak tercatat di AS atau tidak yakin.',
    '- "apa" = apa yang dipasok/dibeli, maks 6 kata, bahasa Indonesia sederhana (mis. "pembuatan chip", "kartu grafis untuk pusat data").',
    '- Untuk perusahaan yang menjual ke konsumen umum (mis. ritel, makanan), pelanggan boleh kosong.',
    '- Jangan mengarang hubungan. Kalau tidak tahu, kosongkan.',
    'Jawab HANYA JSON: {"KODE":{"pemasok":[{"kode":"TSM","nama":"TSMC","apa":"pembuatan chip","penting":"tinggi","persen":null}],"pelanggan":[...]}, ...}',
].join('\n');

export class SupplyWeb {
    private file: string; private data: Record<string, Rantai> = {}; private antre = new Set<string>(); private depan: string[] = []; private jalan = false;
    private galat = new Map<string, { pesan: string; at: number }>(); private mulai = new Map<string, number>();
    constructor(dataDir: string, private llm: () => Llm, private namaDari: (s: string) => string, private kodeSah: () => Set<string>, private cadangan?: (prompt: string) => Promise<string>) {
        this.file = path.join(dataDir, 'supply-web.json');
        try { this.data = JSON.parse(fs.readFileSync(this.file, 'utf8')); } catch { /* kosong */ }
    }
    private simpan() { try { fs.writeFileSync(this.file, JSON.stringify(this.data)); } catch { /* */ } }
    ada(s: string) { const r = this.data[s]; return r && Date.now() - r.at < UMUR ? r : null; }
    lama(s: string) { return this.data[s] || null; }
    /** Gagal baru-baru ini (≤10 menit) → jangan diantre ulang terus; tampilkan pesannya. */
    galatUntuk(s: string) { const g = this.galat.get(s); return g && Date.now() - g.at < 10 * 60_000 ? g : null; }
    status(s: string) { return { antre: this.antre.has(s) || this.depan.includes(s), sejak: this.mulai.get(s) || null, galat: this.galatUntuk(s)?.pesan || null }; }
    /** Antrean latar (berita ramai) — diproses per 3 saham. */
    minta(simbol: string[]) { for (const s of simbol) if (!this.ada(s) && !this.galatUntuk(s)) { this.antre.add(s); if (!this.mulai.has(s)) this.mulai.set(s, Date.now()); } void this.proses(); }
    /** Dibuka langsung oleh Bapak → diproses paling depan, sendirian (lebih cepat). */
    mintaSegera(s: string, ulang = false) {
        if (ulang) this.galat.delete(s);
        if (this.ada(s) || this.galatUntuk(s)) return;
        if (!this.depan.includes(s)) this.depan.push(s);
        this.antre.delete(s); if (!this.mulai.has(s)) this.mulai.set(s, Date.now());
        void this.proses();
    }
    sedangDisusun() { return [...this.depan, ...this.antre]; }

    private async proses() {
        if (this.jalan) return; this.jalan = true;
        try {
            while (this.depan.length || this.antre.size) {
                const batch = this.depan.length ? [this.depan[0]] : [...this.antre].slice(0, 3);
                try { await this.susun(batch); }
                catch (e: any) { const pesan = String(e?.message || e); console.warn('[SPLC]', batch.join(','), pesan); for (const x of batch) this.galat.set(x, { pesan, at: Date.now() }); }
                for (const x of batch) { this.antre.delete(x); this.depan = this.depan.filter((y) => y !== x); this.mulai.delete(x); }
            }
        } finally { this.jalan = false; }
    }

    async susun(simbol: string[]): Promise<void> {
        const llm = this.llm(); if (!llm && !this.cadangan) throw new Error('AI belum siap');
        const daftar = simbol.map((s) => `${s} (${this.namaDari(s) || s})`).join('\n');
        const cek = (t: string) => { try { const j = JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1)); return simbol.some((s) => j[s]); } catch { return false; } };
        // AI gratis dulu (dibatasi 75 detik); kalau gagal/lama → AI kantor (Hermes) sebagai cadangan.
        const batas = <T,>(p: Promise<T>, ms: number) => Promise.race([p, new Promise<null>((r) => setTimeout(() => r(null), ms))]);
        let teks: string | null = null;
        try { if (llm) teks = await batas(llm.complete(SISTEM, `Perusahaan:\n${daftar}`, 700 * simbol.length + 300, 1, true, cek), 75_000); } catch { teks = null; }
        if (!teks || !cek(teks)) {
            if (!this.cadangan) throw new Error('AI tidak menjawab');
            teks = await this.cadangan(`${SISTEM}\n\nPerusahaan:\n${daftar}`).catch(() => null);
            if (!teks || !cek(teks)) throw new Error('AI tidak berhasil menyusun peta (AI gratis & AI kantor sama-sama gagal). Coba lagi sebentar lagi.');
        }
        const j = JSON.parse(teks.slice(teks.indexOf('{'), teks.lastIndexOf('}') + 1));
        const bersih = (xs: any[]): Mitra[] => (Array.isArray(xs) ? xs : []).slice(0, 8).map((m) => {
            const kode = typeof m?.kode === 'string' ? m.kode.toUpperCase().replace(/[^A-Z.\-]/g, '').replace('.', '-').slice(0, 6) : '';
            return { kode: kode && /^[A-Z][A-Z\-]{0,5}$/.test(kode) ? kode : null, nama: String(m?.nama || kode || '').slice(0, 60), apa: String(m?.apa || '').slice(0, 60), penting: ['tinggi', 'sedang', 'kecil'].includes(m?.penting) ? m.penting : null, persen: typeof m?.persen === 'number' && m.persen > 0 && m.persen <= 100 ? Math.round(m.persen * 10) / 10 : null };
        }).filter((m) => m.nama);
        for (const s of simbol) {
            const x = j[s]; if (!x) continue;
            const pem = bersih(x.pemasok).filter((m) => m.kode !== s), pel = bersih(x.pelanggan).filter((m) => m.kode !== s);
            // Tandai: kode yang dikenal kantor tetap, kode asing (bukan di daftar) tetap disimpan tapi tidak bisa dibuka.
            this.data[s] = { s, at: Date.now(), pemasok: pem, pelanggan: pel, oleh: 'AI' };
        }
        this.simpan();
    }
}

/** Rambatan News Radar: saham yang kena berita → mitra bisnisnya ikut ditandai (arah sama, bobot setengah). */
export function rambatan(hit: Array<{ s: string; pos: number; neg: number }>, rantai: (s: string) => Rantai | null, kodeSah: Set<string>) {
    const simpul = new Map<string, { s: string; nama?: string; jenis: 'kena' | 'mitra'; net: number; dari: Array<{ s: string; hubungan: 'pemasok' | 'pelanggan'; apa: string; arah: number }> }>();
    const sisi: Array<{ dari: string; ke: string; hubungan: 'pemasok' | 'pelanggan'; apa: string; arah: number }> = [];
    for (const h of hit) {
        const net = Math.sign(h.pos - h.neg);
        simpul.set(h.s, { s: h.s, jenis: 'kena', net, dari: simpul.get(h.s)?.dari || [] });
    }
    for (const h of hit) {
        const r = rantai(h.s); if (!r) continue;
        const net = Math.sign(h.pos - h.neg);
        for (const [hub, list] of [['pemasok', r.pemasok], ['pelanggan', r.pelanggan]] as Array<['pemasok' | 'pelanggan', Mitra[]]>) {
            for (const m of list) {
                const id = m.kode && kodeSah.has(m.kode) ? m.kode : `~${m.nama}`;
                const ada = simpul.get(id) || { s: id, nama: m.nama, jenis: 'mitra' as const, net: 0, dari: [] };
                if (ada.jenis === 'mitra') ada.net += net;
                ada.dari.push({ s: h.s, hubungan: hub, apa: m.apa, arah: net });
                simpul.set(id, ada);
                sisi.push({ dari: h.s, ke: id, hubungan: hub, apa: m.apa, arah: net });
            }
        }
    }
    return { simpul: [...simpul.values()], sisi };
}
