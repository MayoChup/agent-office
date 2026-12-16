/**
 * Penyimpanan versi verdict (data/verdict/<pasar>/) + sumber data untuk kalibrasi mingguan.
 * aktif.json = versi yang dipakai; riwayat.json = semua percobaan (diterima / ditolak) + jumlah uji kumulatif;
 * v<N>.json = salinan lengkap 8 versi terakhir yang pernah diterima (untuk menampilkan skor saham di tiap versi).
 */
import fs from 'fs';
import path from 'path';
import type { Versi, RiwayatVersi, Pasar, BarV } from './verdict';
import { kalibrasiVerdict, type SumberUji, type RasioPada } from './verdictUji';
import { hargaPanjang } from './harga';
import { bangunFundHistori } from './fundHistori';
import { DataIdx, fundamentalIdx, type FundIdx } from './idxData';
import { daftarIdx, simbolIdx, sektorIdx, kodeIdx, muatAturanIdx } from './idx';

export class SimpananVerdict {
    private cache = new Map<string, { at: number; v: any }>();
    constructor(private dataDir: string) {}
    dir(p: Pasar) { const d = path.join(this.dataDir, 'verdict', p); fs.mkdirSync(d, { recursive: true }); return d; }
    private baca<T>(f: string): T | null {
        try { const st = fs.statSync(f); const c = this.cache.get(f); if (c && c.at === st.mtimeMs) return c.v; const v = JSON.parse(fs.readFileSync(f, 'utf8')); this.cache.set(f, { at: st.mtimeMs, v }); return v; } catch { return null; }
    }
    aktif(p: Pasar): Versi | null { return this.baca<Versi>(path.join(this.dir(p), 'aktif.json')); }
    versi(p: Pasar, v: number): Versi | null { return this.baca<Versi>(path.join(this.dir(p), `v${v}.json`)); }
    riwayat(p: Pasar): { ujiTotal: number; daftar: RiwayatVersi[] } { return this.baca(path.join(this.dir(p), 'riwayat.json')) || { ujiTotal: 0, daftar: [] }; }
    simpan(p: Pasar, h: { versi: Versi; diterima: boolean; alasan: string; uji: number }) {
        const d = this.dir(p), rw = this.riwayat(p);
        const aktif = this.aktif(p);
        // nomor versi hanya naik untuk versi yang diterima; penantang yang ditolak dicatat dengan nomor versi aktif + "ditolak"
        const v = h.diterima ? (aktif?.v || 0) + 1 : aktif?.v || 0;
        const versi = { ...h.versi, v };
        rw.ujiTotal = versi.ujiTotal;
        rw.daftar.unshift({ v, at: versi.at, diterima: h.diterima, alasan: h.alasan, ringkas: versi.ringkas, uji: h.uji, nSampel: versi.nSampel });
        rw.daftar = rw.daftar.slice(0, 60);
        const tulis = (f: string, isi: any) => { const t = path.join(d, `${f}.tmp`); fs.writeFileSync(t, JSON.stringify(isi)); fs.renameSync(t, path.join(d, f)); };
        if (h.diterima) {
            tulis(`v${v}.json`, versi); tulis('aktif.json', versi);
            for (const f of fs.readdirSync(d)) { const m = /^v(\d+)\.json$/.exec(f); if (m && +m[1] <= v - 8) try { fs.unlinkSync(path.join(d, f)); } catch { /* */ } }
        }
        tulis('riwayat.json', rw);
    }
}

/* ── Sumber data untuk thread kalibrasi ── */
const r6 = (x: number) => Math.round(x * 1e6) / 1e6;
function cacheHarga(dir: string, ambil: (s: string) => Promise<BarV[]>) {
    fs.mkdirSync(dir, { recursive: true });
    return async (s: string) => {
        const f = path.join(dir, `${s.replace(/[^A-Z0-9^.-]/gi, '_')}.json`);
        try { const j = JSON.parse(fs.readFileSync(f, 'utf8')); if (Date.now() - j.at < 5 * 86400_000) return j.rows as BarV[]; } catch { /* */ }
        const rows = await ambil(s); await new Promise((ok) => setTimeout(ok, 150));
        fs.writeFileSync(f, JSON.stringify({ at: Date.now(), rows: rows.map((b) => ({ t: b.t, o: r6(b.o), h: r6(b.h), l: r6(b.l), c: r6(b.c), v: b.v })) }));
        return rows;
    };
}
export function sumberAs(dataDir: string, simbol: Array<{ s: string; grup: string }>, progres?: (t: string) => void): SumberUji {
    const ambil = cacheHarga(path.join(dataDir, 'verdict', 'harga-us'), (s) => hargaPanjang(s, 6.5) as Promise<BarV[]>);
    const src: SumberUji = { pasar: 'us', simbol, namaGrup: {}, progres, harga: ambil, fundPada: null, acuan: async () => ambil('SPY') };
    // Fundamental per tanggal (SEC XBRL) disiapkan sebelum sampel dikumpulkan.
    src.acuan = async () => {
        try { const f = await bangunFundHistori(dataDir, new Date().getUTCFullYear() - 8, progres); src.fundPada = f ? (s, t, h) => f(s, t, h) : null; } catch { src.fundPada = null; }
        return ambil('SPY');
    };
    return src;
}
/** Laporan Yahoo yang SUDAH terbit pada tgl: tahunan dianggap terbit 90 hari, kuartalan 60 hari setelah akhir periode. */
export function fundIdxPada(f: FundIdx | null, tgl: string, harga: number): RasioPada | null {
    if (!f) return null;
    const batas = (k: string) => { const d = new Date(`${tgl}T00:00:00Z`); d.setUTCDate(d.getUTCDate() - (k.startsWith('annual') ? 90 : 60)); return d.toISOString().slice(0, 10); };
    const seri: FundIdx['seri'] = {};
    for (const [k, a] of Object.entries(f.seri || {})) { const b = batas(k); const x = a.filter((z) => z.t <= b); if (x.length) seri[k] = x; }
    const r = fundamentalIdx({ at: f.at, seri }, harga) as any;
    if (!r) return null;
    const out = { per: r.per, pbv: r.pbv, roe: r.roe, der: r.der, npm: r.npm, revGrowth: r.revGrowth };
    return Object.values(out).filter((v) => v != null).length >= 3 ? out : null;
}
export function sumberIdx(dataDir: string, progres?: (t: string) => void): SumberUji {
    muatAturanIdx(dataDir);
    const st = new DataIdx(dataDir);
    const kode = daftarIdx();
    const fundC = new Map<string, FundIdx | null>();
    return {
        pasar: 'idx', progres, namaGrup: {},
        simbol: kode.map((k) => ({ s: simbolIdx(k), grup: sektorIdx(k) })),
        acuan: async () => st.harga('^JKSE') as BarV[],
        harga: async (s) => st.harga(s) as BarV[],
        fundPada: (s, tgl, harga) => { const k = kodeIdx(s); if (!fundC.has(k)) fundC.set(k, st.fund(k)); return fundIdxPada(fundC.get(k)!, tgl, harga); },
        asing: (s, rows) => {
            const seri = st.asingSeri(kodeIdx(s)); if (seri.length < 20) return null;
            const vol = new Map(rows.map((r) => [r.t, r.v || 0]));
            const out = new Map<string, number>();
            for (let i = 19; i < seri.length; i++) {
                let net = 0, v = 0; for (let k = i - 19; k <= i; k++) { net += seri[k].beli - seri[k].jual; v += vol.get(seri[k].t) || 0; }
                if (v > 0) out.set(seri[i].t, net / v);
            }
            return out;
        }
    };
}
export async function jalankanKalibrasi(dataDir: string, pasar: Pasar, simbolAs: Array<{ s: string; grup: string }>, progres?: (t: string) => void) {
    const simp = new SimpananVerdict(dataDir);
    const src = pasar === 'us' ? sumberAs(dataDir, simbolAs, progres) : sumberIdx(dataDir, progres);
    const h = await kalibrasiVerdict(src, simp.aktif(pasar), simp.riwayat(pasar).ujiTotal);
    if (pasar === 'idx') h.versi.catatan.push('Daftar saham = IDX80 periode sekarang; saham yang dulu keluar indeks tidak ikut diuji, jadi hasil lampau cenderung sedikit terlalu bagus.');
    else h.versi.catatan.push('Daftar saham = S&P 500 + pilihan hari ini; saham yang dulu keluar indeks tidak ikut diuji, jadi hasil lampau cenderung sedikit terlalu bagus.');
    h.versi.catatan.push('Berita dan insider belum punya riwayat uji; dipakai dengan bobot dikecilkan sampai arsip cukup.');
    simp.simpan(pasar, h);
    return h;
}
