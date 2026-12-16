/**
 * Data saham IDX yang dikumpulkan Agen Studio di laptop Pak Rico.
 * Alasan: Yahoo membatasi (HTTP 429) dan situs IDX memblokir (HTTP 403) server pusat data, sedangkan
 * internet rumah biasanya lolos. Data IDX hanya berubah sekali sehari (setelah bursa tutup ±16.00 WIB),
 * jadi cukup dikumpulkan saat laptop menyala; hari yang terlewat dikejar otomatis.
 *
 * Disimpan di data/idx/: harga/<KODE>.json (candle harian), fund/<KODE>.json (laporan tahunan Yahoo),
 * asing.json (beli/jual asing per hari dari ringkasan IDX), meta.json (nama, waktu, galat).
 * Hanya data pasar publik — tidak ada data pribadi.
 */
import fs from 'fs';
import path from 'path';
import type { Bar } from './harga';
import { daftarIdx, simbolIdx, kodeIdx } from './idx';

export const INDEKS_IDX: Array<[string, string]> = [['^JKSE', 'IHSG'], ['^JKLQ45', 'LQ45']];
interface Meta { nama: Record<string, string>; hargaAt: number; fundAt: number; asingAt: number; tugasAt: number; tugasKosongAt: number; galat: string; ringkas: string; asingGagal?: string }
export interface FundIdx { at: number; seri: Record<string, Array<{ t: string; v: number }>> }

const hariWib = (ms = Date.now()) => new Date(ms + 7 * 3600_000);
/** Hari bursa terakhir yang SEHARUSNYA sudah ada datanya (Senin–Jumat, sesudah 16.30 WIB). Hari libur bursa tidak diketahui → ditangani lewat jeda "tugas kosong". */
export function hariBursaTerakhir(ms = Date.now()): string {
    const d = hariWib(ms);
    if (d.getUTCHours() * 60 + d.getUTCMinutes() < 16 * 60 + 30) d.setUTCDate(d.getUTCDate() - 1);
    while ([0, 6].includes(d.getUTCDay())) d.setUTCDate(d.getUTCDate() - 1);
    return d.toISOString().slice(0, 10);
}
/** n hari kerja terakhir (YYYYMMDD) sampai hari bursa terakhir, terbaru dulu. */
function hariKerja(n: number): string[] {
    const out: string[] = [], d = new Date(`${hariBursaTerakhir()}T00:00:00Z`);
    while (out.length < n) { if (![0, 6].includes(d.getUTCDay())) out.push(d.toISOString().slice(0, 10).replace(/-/g, '')); d.setUTCDate(d.getUTCDate() - 1); }
    return out;
}

export class DataIdx {
    private dir: string;
    private meta: Meta;
    private asing: Record<string, Record<string, [number, number]>> = {}; // kode → YYYYMMDD → [beli lembar, jual lembar]
    private asingTgl: Record<string, number> = {}; // YYYYMMDD → 1 (sudah dicoba & ada data) / -1 (libur / tidak ada)
    private cache = new Map<string, Bar[]>();
    /** Dipanggil setelah data baru masuk (mis. untuk menghitung ulang penyaring IDX). */
    onBaru: () => void = () => {};

    constructor(dataDir: string) {
        this.dir = path.join(dataDir, 'idx');
        for (const s of ['harga', 'fund']) fs.mkdirSync(path.join(this.dir, s), { recursive: true });
        try { this.meta = JSON.parse(fs.readFileSync(path.join(this.dir, 'meta.json'), 'utf8')); } catch { this.meta = { nama: {}, hargaAt: 0, fundAt: 0, asingAt: 0, tugasAt: 0, tugasKosongAt: 0, galat: '', ringkas: '' }; }
        try { const j = JSON.parse(fs.readFileSync(path.join(this.dir, 'asing.json'), 'utf8')); this.asing = j.data || {}; this.asingTgl = j.tgl || {}; } catch { /* belum ada */ }
    }
    private tulis(f: string, isi: any) { const p = path.join(this.dir, f), tmp = `${p}.tmp`; fs.writeFileSync(tmp, JSON.stringify(isi)); fs.renameSync(tmp, p); }
    private simpanMeta() { this.tulis('meta.json', this.meta); }
    private fileSim = (sim: string) => sim.replace(/[^A-Z0-9^.]/gi, '_');

    /** Candle harian tersimpan untuk simbol (BBCA.JK, ^JKSE). */
    harga(sim: string): Bar[] {
        if (this.cache.has(sim)) return this.cache.get(sim)!;
        let rows: Bar[] = [];
        try { rows = JSON.parse(fs.readFileSync(path.join(this.dir, 'harga', `${this.fileSim(sim)}.json`), 'utf8')).rows || []; } catch { /* belum ada */ }
        this.cache.set(sim, rows);
        return rows;
    }
    nama(sim: string) { return this.meta.nama[sim] || ''; }
    fund(kode: string): FundIdx | null { try { return JSON.parse(fs.readFileSync(path.join(this.dir, 'fund', `${kodeIdx(kode)}.json`), 'utf8')); } catch { return null; } }
    /** Beli & jual asing (lembar) per hari, lama → baru. */
    asingSeri(kode: string): Array<{ t: string; beli: number; jual: number }> {
        const m = this.asing[kodeIdx(kode)] || {};
        return Object.keys(m).sort().map((t) => ({ t: `${t.slice(0, 4)}-${t.slice(4, 6)}-${t.slice(6, 8)}`, beli: m[t][0], jual: m[t][1] }));
    }

    /** Simbol yang dikumpulkan: IDX80 + saham IDX di watchlist + indeks. */
    simbol(watch: string[] = []): string[] { return Array.from(new Set([...daftarIdx().map(simbolIdx), ...watch.filter((s) => /\.JK$/i.test(s)).map((s) => s.toUpperCase()), ...INDEKS_IDX.map(([s]) => s)])); }

    /** Pekerjaan yang perlu dikerjakan laptop sekarang (null = data sudah lengkap). */
    butuh(watch: string[] = []): any | null {
        const target = hariBursaTerakhir();
        const sim = this.simbol(watch);
        const penuh = sim.filter((s) => this.harga(s).length < 200);
        const basi = sim.filter((s) => !penuh.includes(s) && (this.harga(s).at(-1)?.t || '') < target);
        const fundJatuh = Date.now() - (this.meta.fundAt || 0) > 7 * 86400_000;
        const fundamental = fundJatuh ? daftarIdx().concat(watch.filter((s) => /\.JK$/i.test(s)).map(kodeIdx)) : daftarIdx().filter((k) => !this.fund(k));
        // Aliran asing: 60 hari kerja terakhir; yang belum pernah dicoba, maks 20 per tugas.
        const asing = hariKerja(60).filter((t) => !this.asingTgl[t]).slice(0, 20);
        // Hari libur bursa: kalau tugas terakhir tidak membawa candle baru, jangan diulang terus (tunggu 6 jam).
        const tungguLibur = this.meta.tugasKosongAt && Date.now() - this.meta.tugasKosongAt < 6 * 3600_000;
        const perluHarga = penuh.length || (basi.length && !tungguLibur);
        if (!perluHarga && !fundamental.length && !asing.length) return null;
        return { penuh, baru: tungguLibur ? [] : basi, fundamental: Array.from(new Set(fundamental)), asing, target };
    }

    /** Hasil dari laptop: { harga: {sim: {nama, rows}}, fund: {kode: seri}, asing: {YYYYMMDD: {kode: [beli, jual]} | null}, galat: [] }. */
    terima(h: any): string {
        let nH = 0, baruCandle = 0, nF = 0, nA = 0;
        for (const [sim, v] of Object.entries<any>(h?.harga || {})) {
            if (!/^[\^A-Z0-9.]{2,12}$/.test(sim) || !Array.isArray(v?.rows)) continue;
            const rows: Bar[] = v.rows.filter((r: any) => /^\d{4}-\d{2}-\d{2}$/.test(r?.t) && [r.o, r.h, r.l, r.c].every((x: any) => Number.isFinite(x) && x > 0))
                .map((r: any) => ({ t: r.t, o: +r.o, h: +r.h, l: +r.l, c: +r.c, v: Number.isFinite(+r.v) ? +r.v : 0 }));
            if (!rows.length) continue;
            const lama = this.harga(sim), peta = new Map(lama.map((r) => [r.t, r]));
            const akhirLama = lama.at(-1)?.t || '';
            for (const r of rows) peta.set(r.t, r);
            const gabung = [...peta.values()].sort((a, b) => (a.t < b.t ? -1 : 1));
            if ((gabung.at(-1)?.t || '') > akhirLama) baruCandle++;
            this.tulis(path.join('harga', `${this.fileSim(sim)}.json`), { at: Date.now(), rows: gabung });
            this.cache.delete(sim);
            if (v.nama) this.meta.nama[sim] = String(v.nama).slice(0, 80);
            nH++;
        }
        for (const [kode, seri] of Object.entries<any>(h?.fund || {})) {
            if (!/^[A-Z0-9]{2,6}$/.test(kode) || !seri || typeof seri !== 'object') continue;
            this.tulis(path.join('fund', `${kode}.json`), { at: Date.now(), seri }); nF++;
        }
        for (const [tgl, isi] of Object.entries<any>(h?.asing || {})) {
            if (!/^\d{8}$/.test(tgl)) continue;
            if (!isi || !Object.keys(isi).length) { this.asingTgl[tgl] = -1; continue; }
            this.asingTgl[tgl] = 1; nA++;
            for (const [kode, bj] of Object.entries<any>(isi)) {
                if (!Array.isArray(bj)) continue;
                (this.asing[kode] ||= {})[tgl] = [Math.max(0, +bj[0] || 0), Math.max(0, +bj[1] || 0)];
            }
        }
        // Simpan aliran asing 250 hari kerja terakhir saja.
        const simpanT = new Set(hariKerja(250));
        for (const k of Object.keys(this.asing)) for (const t of Object.keys(this.asing[k])) if (!simpanT.has(t)) delete this.asing[k][t];
        for (const t of Object.keys(this.asingTgl)) if (!simpanT.has(t)) delete this.asingTgl[t];
        if (nA || Object.keys(h?.asing || {}).length) this.tulis('asing.json', { data: this.asing, tgl: this.asingTgl });
        const kini = Date.now();
        if (nH) this.meta.hargaAt = kini;
        if (nF) this.meta.fundAt = kini;
        if (nA) this.meta.asingAt = kini;
        this.meta.tugasAt = kini;
        this.meta.tugasKosongAt = nH && !baruCandle ? kini : 0;
        this.meta.galat = Array.isArray(h?.galat) ? h.galat.slice(0, 5).map((x: any) => String(x).slice(0, 160)).join(' · ') : '';
        this.meta.asingGagal = h?.asingGagal ? String(h.asingGagal).slice(0, 200) : '';
        this.meta.ringkas = `${nH} saham/indeks (${baruCandle} candle baru), ${nF} laporan keuangan, ${nA} hari aliran asing`;
        this.simpanMeta();
        if (nH || nF || nA) setTimeout(() => this.onBaru(), 1000);
        return this.meta.ringkas;
    }

    status(watch: string[] = []) {
        const sim = this.simbol(watch).filter((s) => !s.startsWith('^'));
        const ada = sim.filter((s) => this.harga(s).length >= 60);
        const terakhir = ada.map((s) => this.harga(s).at(-1)!.t).sort().at(-1) || '';
        return {
            saham: sim.length, adaHarga: ada.length, tanggalTerakhir: terakhir, targetTanggal: hariBursaTerakhir(),
            fund: daftarIdx().filter((k) => this.fund(k)).length, hariAsing: Object.values(this.asingTgl).filter((x) => x === 1).length,
            hargaAt: this.meta.hargaAt, fundAt: this.meta.fundAt, asingAt: this.meta.asingAt, tugasAt: this.meta.tugasAt,
            ringkas: this.meta.ringkas, galat: this.meta.galat, asingGagal: this.meta.asingGagal || ''
        };
    }
}

/* ── Turunan untuk penyaring ── */
const nilaiTerakhir = (f: FundIdx | null, ...k: string[]) => {
    for (const key of k) { const s = f?.seri?.[key]; if (s?.length) { const x = [...s].sort((a, b) => (a.t < b.t ? -1 : 1)); return { v: x.at(-1)!.v, sebelum: x.at(-2)?.v ?? null, t: x.at(-1)!.t }; } }
    return null;
};
/** Rasio fundamental (bentuk sama dengan saham AS) dari laporan tahunan Yahoo + harga terakhir. mcap dalam juta Rupiah. */
export function fundamentalIdx(f: FundIdx | null, harga: number) {
    if (!f) return null;
    const ni = nilaiTerakhir(f, 'annualNetIncome', 'annualNetIncomeCommonStockholders');
    const rev = nilaiTerakhir(f, 'annualTotalRevenue', 'annualOperatingRevenue');
    const eq = nilaiTerakhir(f, 'quarterlyStockholdersEquity', 'annualStockholdersEquity');
    const as = nilaiTerakhir(f, 'quarterlyTotalAssets', 'annualTotalAssets');
    const li = nilaiTerakhir(f, 'quarterlyTotalLiabilitiesNetMinorityInterest', 'annualTotalLiabilitiesNetMinorityInterest');
    const sh = nilaiTerakhir(f, 'quarterlyOrdinarySharesNumber', 'annualOrdinarySharesNumber', 'annualShareIssued');
    const pct = (a: number | undefined | null, b: number | undefined | null) => (a != null && b ? +((a / b) * 100).toFixed(1) : null);
    const mcap = sh?.v && harga ? harga * sh.v : null;
    const out = {
        roe: eq?.v && eq.v > 0 && ni ? pct(ni.v, eq.v) : null,
        roa: ni && as?.v ? pct(ni.v, as.v) : null,
        pbv: mcap && eq?.v && eq.v > 0 ? +(mcap / eq.v).toFixed(2) : null,
        per: mcap && ni?.v && ni.v > 0 ? +(mcap / ni.v).toFixed(1) : null,
        der: li && eq?.v && eq.v > 0 ? +(li.v / eq.v).toFixed(2) : null,
        npm: ni && rev?.v ? pct(ni.v, rev.v) : null,
        revGrowth: rev?.v && rev.sebelum ? +((rev.v / rev.sebelum - 1) * 100).toFixed(1) : null,
        mcap: mcap ? Math.round(mcap / 1e6) : null,
        tahun: ni?.t?.slice(0, 4) || ''
    };
    return Object.values(out).some((v) => v != null && v !== '') ? out : null;
}
/** Aliran asing bersih (Rupiah, perkiraan = lembar × harga penutupan hari itu) 5 & 20 hari bursa terakhir. */
export function asingBersih(seri: Array<{ t: string; beli: number; jual: number }>, rows: Bar[]) {
    if (!seri.length) return null;
    const c = new Map(rows.map((r) => [r.t, r.c]));
    const nilai = seri.map((x) => ({ t: x.t, n: (x.beli - x.jual) * (c.get(x.t) ?? rows.at(-1)?.c ?? 0) }));
    const jum = (k: number) => nilai.slice(-k).reduce((a, x) => a + x.n, 0);
    return { net5: jum(5), net20: jum(20), hari: Math.min(20, nilai.length), terakhir: nilai.at(-1)!.t };
}
