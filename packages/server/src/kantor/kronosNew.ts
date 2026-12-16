/**
 * Kronos New — bagan sinyal tersendiri, diperbarui tiap 3 hari per bursa (AS & IDX).
 * Alur: kandidat dari Trend Signal + Reversal Signal → verdict per industri memilih gaya (3–5 hari atau Swing)
 * → Kronos menyimulasikan jalur harga, jalur diberi bobot skor verdict → hanya yang edge bersihnya (setelah biaya,
 * setengah spread, dan galat model) positif yang lolos → diurutkan menurut hasil per tahun → maksimal 10.
 * Rekor: tiap sinyal dinilai sesudah horisonnya lewat (kena target / stop / waktu habis), lalu Monte Carlo dari rekor itu.
 * Prediksi statistik, bukan saran beli/jual.
 */
import fs from 'fs';
import path from 'path';
import type { Pasar } from './verdict';

export interface SinyalKN {
    s: string; nama: string; pasar: Pasar; sektor: string; asal: string[]; gaya: string; H: number; tgl: string; tutup: string;
    harga: number; verdict: { skor: number; putusan: string; pNaik: number; exPct: number; v: number };
    kronos: { pNaikMurni: number; pNaik: number; ePct: number; medianPct: number; jalur: number; k: number; teruji: boolean };
    target: { harga: number; pct: number }; stop: { harga: number; pct: number }; pTarget: number; pStop: number; rr: number;
    biayaPct: number; galatPct: number; edgePct: number; tahunanPct: number; kelly: number; porsi: number; alasan: string[];
}
export interface BatchKN { id: string; at: number; tgl: string; pasar: Pasar; kandidat: number; dinilai: number; lolos: SinyalKN[]; ditolak: Array<{ s: string; alasan: string }>; galat?: string; berikut: number }
export interface RekorKN { s: string; pasar: Pasar; tgl: string; H: number; masuk: number; target: number; stop: number; pNaik: number; ePct: number; tutupTgl?: string; keluar?: number; hasilPct?: number; acuanPct?: number; kena?: 'target' | 'stop' | 'waktu'; selesai: boolean }

export interface DepsKN {
    kandidat: (p: Pasar) => Array<{ s: string; asal: string[] }>;
    verdict: (s: string) => Promise<{ nama: string; sektor: string; v: number; gaya: Array<{ id: string; nama: string; H: number; skor: number; putusan: string; pNaik: number; exPct: number }> } | null>;
    kronos: (s: string, H: number, skor01: number) => Promise<{ harga: number; tgl: string; tutup: string; ret: number[]; w: number[]; profil: any; jalur: number; k: number; teruji: boolean }>;
    harga: (s: string) => Promise<Array<{ t: string; h: number; l: number; c: number }>>;
    acuan: (p: Pasar) => Promise<Array<{ t: string; c: number }>>;
    fraksi: (harga: number, p: Pasar) => number;
    siap: () => boolean;
    papan: (judul: string, fn: () => Promise<any>) => Promise<any>;
}
const HARI_BATCH = 3, MAKS = 10, MAKS_KANDIDAT = 15;
const r2 = (x: number, d = 2) => +x.toFixed(d);
const tglWib = (ms = Date.now()) => new Date(ms + 7 * 3600_000).toISOString().slice(0, 10);

export class KronosNew {
    private dir: string; jalan: Partial<Record<Pasar, string>> = {};
    constructor(dataDir: string, private d: DepsKN) { this.dir = path.join(dataDir, 'kronos-new'); fs.mkdirSync(this.dir, { recursive: true }); }
    private f = (n: string) => path.join(this.dir, n);
    private baca<T>(n: string, awal: T): T { try { return JSON.parse(fs.readFileSync(this.f(n), 'utf8')); } catch { return awal; } }
    private tulis(n: string, v: any) { const t = this.f(`${n}.tmp`); fs.writeFileSync(t, JSON.stringify(v)); fs.renameSync(t, this.f(n)); }
    batch(p: Pasar): BatchKN[] { return this.baca<BatchKN[]>(`batch-${p}.json`, []); }
    rekor(p: Pasar): RekorKN[] { return this.baca<RekorKN[]>(`rekor-${p}.json`, []); }
    terakhir(p: Pasar) { return this.batch(p)[0] || null; }
    perluJalan(p: Pasar) { const b = this.terakhir(p); return !b || Date.now() - b.at > (HARI_BATCH * 24 - 2) * 3600_000; }

    /** Biaya pulang-pergi (%): AS ±0,02% komisi/biaya regulator + 1 fraksi spread; IDX 0,15% beli + 0,25% jual + 1 fraksi. */
    private biaya(p: Pasar, harga: number) { const spread = (this.d.fraksi(harga, p) / harga) * 100; return p === 'idx' ? 0.4 + spread : 0.02 + Math.max(0.02, spread); }
    /** Galat model (%): dari rekor (rata-rata selisih perkiraan vs kenyataan) bila ≥ 10 sinyal selesai; sebelum itu angka hati-hati. */
    private galat(p: Pasar, H: number, sdPath: number, nEff: number) {
        const sel = this.rekor(p).filter((x) => x.selesai && x.hasilPct != null);
        const se = sdPath / Math.sqrt(Math.max(1, nEff));
        if (sel.length >= 10) { const bias = sel.reduce((a, x) => a + (x.ePct - x.hasilPct!), 0) / sel.length; return Math.max(se, Math.abs(bias)); }
        return Math.max(se, 0.3 * Math.sqrt(H / 5));
    }

    async jalankan(p: Pasar, sebab = 'otomatis'): Promise<BatchKN> {
        if (this.jalan[p]) throw new Error('Kronos New sedang berjalan.');
        this.jalan[p] = 'mengumpulkan kandidat…';
        const batch: BatchKN = { id: `${p}-${Date.now()}`, at: Date.now(), tgl: tglWib(), pasar: p, kandidat: 0, dinilai: 0, lolos: [], ditolak: [], berikut: Date.now() + HARI_BATCH * 86400_000 };
        try {
            await this.nilaiRekor(p).catch(() => undefined);
            if (!this.d.siap()) throw new Error('Kronos belum terpasang di VPS (tombol Pasang Kronos di halaman Trading).');
            const kand = this.d.kandidat(p); batch.kandidat = kand.length;
            // Pilih gaya per kandidat dari verdict (perkiraan selisih per tahun, setelah biaya), ambil 15 teratas untuk disimulasikan Kronos.
            const nilai: Array<{ s: string; asal: string[]; v: NonNullable<Awaited<ReturnType<DepsKN['verdict']>>>; g: any; skorTahun: number }> = [];
            for (const k of kand) {
                this.jalan[p] = `verdict ${k.s}`;
                const v = await this.d.verdict(k.s).catch(() => null); if (!v) { batch.ditolak.push({ s: k.s, alasan: 'Verdict belum bisa dihitung' }); continue; }
                const opsi = v.gaya.filter((g) => g.H === 5 || g.H === 20).map((g) => ({ g, th: Math.pow(1 + Math.max(-0.99, g.exPct / 100), 252 / g.H) - 1 }));
                const best = opsi.sort((a, b) => b.th - a.th)[0]; if (!best) continue;
                if (best.g.skor < 55) { batch.ditolak.push({ s: k.s, alasan: `Skor verdict ${best.g.skor} (< 55)` }); continue; }
                nilai.push({ s: k.s, asal: k.asal, v, g: best.g, skorTahun: best.th });
            }
            nilai.sort((a, b) => b.skorTahun - a.skorTahun);
            for (const x of nilai.slice(MAKS_KANDIDAT)) batch.ditolak.push({ s: x.s, alasan: 'Di luar 15 kandidat verdict teratas' });
            const hasil: SinyalKN[] = [];
            for (const x of nilai.slice(0, MAKS_KANDIDAT)) {
                this.jalan[p] = `Kronos ${x.s} (${hasil.length + batch.ditolak.length}/${nilai.length})`;
                batch.dinilai++;
                try {
                    const kr = await this.d.kronos(x.s, x.g.H, (x.g.skor - 50) / 50);
                    const n = kr.ret.length, W = kr.w.reduce((a, b) => a + b, 0) || 1;
                    const pNaikMurni = (kr.ret.filter((r) => r > 0).length / n) * 100;
                    const pNaik = (kr.ret.reduce((a, r, i) => a + (r > 0 ? kr.w[i] : 0), 0) / W) * 100;
                    const eLog = kr.ret.reduce((a, r, i) => a + r * kr.w[i], 0) / W; const ePct = (Math.exp(eLog) - 1) * 100;
                    const sd = Math.sqrt(kr.ret.reduce((a, r, i) => a + kr.w[i] * (r - eLog) ** 2, 0) / W) * 100;
                    const nEff = W * W / kr.w.reduce((a, b) => a + b * b, 0);
                    const urut = kr.ret.map((r, i) => ({ r, w: kr.w[i] })).sort((a, b) => a.r - b.r); let acc = 0, med = urut.at(-1)!.r; for (const z of urut) { acc += z.w / W; if (acc >= 0.5) { med = z.r; break; } }
                    const pr = (kr.profil?.profil || []).find((q: any) => q.nama === 'Moderat') || kr.profil?.profil?.[0];
                    if (!pr) throw new Error('Profil target/stop tidak terbentuk');
                    const biaya = this.biaya(p, kr.harga), galat = this.galat(p, x.g.H, sd, nEff), edge = ePct - biaya - galat;
                    const tahunan = (Math.pow(1 + Math.max(-0.99, edge / 100), 252 / x.g.H) - 1) * 100;
                    const pT = pr.pTarget / 100, b = (pr.target - kr.harga) / Math.max(1e-9, kr.harga - pr.stop);
                    const kelly = Math.max(0, pT - (1 - pT) / Math.max(0.05, b));
                    const alasan: string[] = [];
                    if (x.asal.length) alasan.push(`Muncul di ${x.asal.join(' & ')}`);
                    alasan.push(`Verdict ${x.g.skor}/100 (${x.g.putusan}) untuk gaya ${x.g.nama}`);
                    alasan.push(`Kronos + verdict: peluang naik ${Math.round(pNaik)}% (Kronos murni ${Math.round(pNaikMurni)}%)`);
                    alasan.push(`Perkiraan hasil ${ePct >= 0 ? '+' : ''}${ePct.toFixed(2)}% − biaya ${biaya.toFixed(2)}% − galat model ${galat.toFixed(2)}% = edge ${edge >= 0 ? '+' : ''}${edge.toFixed(2)}%`);
                    const sig: SinyalKN = {
                        s: x.s, nama: x.v.nama, pasar: p, sektor: x.v.sektor, asal: x.asal, gaya: x.g.nama, H: x.g.H, tgl: kr.tgl, tutup: kr.tutup, harga: kr.harga,
                        verdict: { skor: x.g.skor, putusan: x.g.putusan, pNaik: x.g.pNaik, exPct: x.g.exPct, v: x.v.v },
                        kronos: { pNaikMurni: r2(pNaikMurni, 1), pNaik: r2(pNaik, 1), ePct: r2(ePct), medianPct: r2((Math.exp(med) - 1) * 100), jalur: kr.jalur, k: kr.k, teruji: kr.teruji },
                        target: { harga: pr.target, pct: r2((pr.target / kr.harga - 1) * 100) }, stop: { harga: pr.stop, pct: r2((pr.stop / kr.harga - 1) * 100) },
                        pTarget: pr.pTarget, pStop: pr.pStop, rr: pr.rr, biayaPct: r2(biaya), galatPct: r2(galat), edgePct: r2(edge), tahunanPct: r2(tahunan, 1),
                        kelly: r2(kelly, 3), porsi: 0, alasan
                    };
                    if (pNaik < 55) batch.ditolak.push({ s: x.s, alasan: `Peluang naik Kronos + verdict ${Math.round(pNaik)}% (< 55%)` });
                    else if (edge <= 0) batch.ditolak.push({ s: x.s, alasan: `Edge setelah biaya & galat ${edge.toFixed(2)}% (≤ 0)` });
                    else hasil.push(sig);
                } catch (e: any) { batch.ditolak.push({ s: x.s, alasan: `Kronos gagal: ${String(e?.message || e).slice(0, 120)}` }); }
            }
            hasil.sort((a, b) => b.tahunanPct - a.tahunanPct);
            const lolos = hasil.slice(0, MAKS);
            for (const x of hasil.slice(MAKS)) batch.ditolak.push({ s: x.s, alasan: 'Di luar 10 teratas (hasil per tahun)' });
            // Porsi modal: ¼ Kelly, maks 10% per saham, maks 25% per sektor.
            for (const x of lolos) x.porsi = Math.min(0.1, x.kelly / 4);
            const perSek = new Map<string, number>(); for (const x of lolos) perSek.set(x.sektor, (perSek.get(x.sektor) || 0) + x.porsi);
            for (const x of lolos) { const t = perSek.get(x.sektor)!; if (t > 0.25) x.porsi = x.porsi * (0.25 / t); x.porsi = r2(x.porsi, 4); }
            batch.lolos = lolos;
            const rek = this.rekor(p);
            for (const x of lolos) if (!rek.some((r) => r.s === x.s && r.tgl === x.tgl)) rek.unshift({ s: x.s, pasar: p, tgl: x.tgl, H: x.H, masuk: x.harga, target: x.target.harga, stop: x.stop.harga, pNaik: x.kronos.pNaik, ePct: x.kronos.ePct, selesai: false });
            this.tulis(`rekor-${p}.json`, rek.slice(0, 1000));
        } catch (e: any) { batch.galat = String(e?.message || e); }
        finally { this.jalan[p] = undefined; }
        const semua = this.batch(p); semua.unshift(batch); this.tulis(`batch-${p}.json`, semua.slice(0, 30));
        console.log(`[Kronos New] ${p.toUpperCase()} (${sebab}): ${batch.lolos.length} lolos dari ${batch.kandidat} kandidat${batch.galat ? ` — ${batch.galat}` : ''}`);
        return batch;
    }

    /** Nilai sinyal yang horisonnya sudah lewat: kena target / stop dulu (pakai high/low harian), atau keluar di penutupan hari ke-H. */
    async nilaiRekor(p: Pasar) {
        const rek = this.rekor(p); let ubah = false;
        const ac = await this.d.acuan(p).catch(() => []); const acM = new Map(ac.map((x) => [x.t, x.c]));
        for (const x of rek) {
            if (x.selesai) continue;
            const rows = await this.d.harga(x.s).catch(() => []); const i0 = rows.findIndex((r) => r.t > x.tgl); if (i0 < 0) continue;
            const ke = rows.slice(i0, i0 + x.H); if (ke.length < x.H) continue;
            let keluar = ke[ke.length - 1].c, kena: RekorKN['kena'] = 'waktu', tTutup = ke[ke.length - 1].t;
            for (const r of ke) { if (r.l <= x.stop) { keluar = x.stop; kena = 'stop'; tTutup = r.t; break; } if (r.h >= x.target) { keluar = x.target; kena = 'target'; tTutup = r.t; break; } }
            const a0 = acM.get(rows[i0 - 1]?.t ?? x.tgl), a1 = acM.get(tTutup);
            Object.assign(x, { selesai: true, keluar, kena, tutupTgl: tTutup, hasilPct: r2((keluar / x.masuk - 1) * 100), acuanPct: a0 && a1 ? r2((a1 / a0 - 1) * 100) : null });
            ubah = true;
        }
        if (ubah) this.tulis(`rekor-${p}.json`, rek);
    }

    /** Statistik rekor: rata-rata, t, peluang menang vs patokan, Brier, dan Monte Carlo (10.000 kali, 100 sinyal, porsi 10%). */
    statistik(p: Pasar) {
        const sel = this.rekor(p).filter((x) => x.selesai && x.hasilPct != null);
        const n = sel.length, aktif = this.rekor(p).filter((x) => !x.selesai).length;
        if (!n) return { n, aktif };
        const r = sel.map((x) => x.hasilPct!), ex = sel.filter((x) => x.acuanPct != null).map((x) => x.hasilPct! - x.acuanPct!);
        const m = r.reduce((a, b) => a + b, 0) / n, sd = Math.sqrt(r.reduce((a, b) => a + (b - m) ** 2, 0) / Math.max(1, n - 1));
        const mEx = ex.length ? ex.reduce((a, b) => a + b, 0) / ex.length : null, sdEx = ex.length > 1 ? Math.sqrt(ex.reduce((a, b) => a + (b - mEx!) ** 2, 0) / (ex.length - 1)) : null;
        const brier = sel.reduce((a, x) => a + (x.pNaik / 100 - (x.hasilPct! > 0 ? 1 : 0)) ** 2, 0) / n;
        const base = sel.filter((x) => x.hasilPct! > 0).length / n; // patokan: selalu menebak frekuensi naik rata-rata
        let mc: any = null;
        if (n >= 10) {
            const N = 10000, L = 100, akhir: number[] = [], dd: number[] = []; let rugi = 0;
            for (let s = 0; s < N; s++) { let v = 1, pk = 1, md = 0; for (let k = 0; k < L; k++) { v *= 1 + 0.1 * (r[Math.floor(Math.random() * n)] / 100); pk = Math.max(pk, v); md = Math.max(md, 1 - v / pk); } akhir.push(v); dd.push(md); if (v < 1) rugi++; }
            akhir.sort((a, b) => a - b); dd.sort((a, b) => a - b); const q = (a: number[], x: number) => a[Math.floor(x * (a.length - 1))];
            mc = { p5: r2(q(akhir, 0.05)), p50: r2(q(akhir, 0.5)), p95: r2(q(akhir, 0.95)), ddMedian: r2(q(dd, 0.5) * 100, 1), dd95: r2(q(dd, 0.95) * 100, 1), rugiPct: r2((rugi / N) * 100, 1), sinyal: L, porsi: 10 };
        }
        const tStat = sd > 0 ? m / (sd / Math.sqrt(n)) : 0, tEx = mEx != null && sdEx ? mEx / (sdEx / Math.sqrt(ex.length)) : null;
        const level = n < 10 ? 'belum' : tEx != null && tEx >= 3 ? 'kuat' : (mEx ?? 0) > 0 ? 'sedang' : 'lemah';
        return {
            n, aktif, menang: r2((r.filter((x) => x > 0).length / n) * 100, 1), target: sel.filter((x) => x.kena === 'target').length, stop: sel.filter((x) => x.kena === 'stop').length,
            rata: r2(m), rataEx: mEx != null ? r2(mEx) : null, t: r2(tStat), tEx: tEx != null ? r2(tEx) : null, brier: r2(brier, 4), brierBase: r2(base * (1 - base), 4), level, mc,
            perlu: mEx && sdEx ? Math.ceil(((2.33 * sdEx) / Math.max(0.05, Math.abs(mEx))) ** 2) : null
        };
    }
    status(p: Pasar) {
        const b = this.batch(p);
        return { terakhir: b[0] || null, riwayat: b.slice(1, 10).map((x) => ({ id: x.id, at: x.at, tgl: x.tgl, lolos: x.lolos.map((y) => y.s), galat: x.galat })), jalan: this.jalan[p] || null, statistik: this.statistik(p), rekor: this.rekor(p).slice(0, 60) };
    }
}
