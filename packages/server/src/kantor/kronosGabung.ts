/**
 * Kronos + skor kantor.
 * Kronos hanya membaca grafik harga, jadi skor fundamental/berita/whales/teknikal tidak bisa "dimasukkan" ke modelnya.
 * Yang dilakukan: setiap jalur harga Kronos diberi BOBOT sesuai kecocokannya dengan skor gabungan kantor
 *   bobot_i = exp(k · skor · z_i),  z_i = imbal hasil jalur i yang dibakukan (rata-rata 0, sebaran 1)
 * lalu jalur di-sampel ulang sesuai bobot → peluang target/stop dihitung ulang dengan cara yang sama.
 * k = kekuatan pengaruh skor. k TIDAK ditebak: dipilih dari data lampau (kalibrasi) yang meminimalkan
 * galat Brier peluang naik. Selama sampel < 30, k memakai nilai kecil yang aman dan ditandai "belum teruji".
 * Kalau kalibrasi menemukan skor tidak membantu, k terpilih = 0 (gabungan = Kronos murni).
 */
import fs from 'fs';
import path from 'path';

export const K_AMAN = 0.4;
const GRID_K = [0, 0.25, 0.5, 0.75, 1, 1.5, 2, 3];
export const SAMPEL_MIN = 30;

/** Bobot tiap jalur dari imbal hasil akhirnya (log) dan skor kantor (−1…1). */
export function bobotJalur(ret: number[], skor: number, k: number): number[] {
    const n = ret.length; if (!n) return [];
    const m = ret.reduce((a, x) => a + x, 0) / n;
    const sd = Math.sqrt(ret.reduce((a, x) => a + (x - m) ** 2, 0) / n) || 1;
    const w = ret.map((x) => Math.exp(Math.max(-8, Math.min(8, k * skor * ((x - m) / sd)))));
    const tot = w.reduce((a, x) => a + x, 0) || 1;
    return w.map((x) => x / tot);
}
/** Peluang naik tertimbang. */
export const pNaikBobot = (ret: number[], w: number[]) => ret.reduce((a, x, i) => a + (x > 0 ? w[i] : 0), 0);

/** Sampel ulang sistematis: jalur berbobot → N jalur setara (urutan stabil, tanpa acak). */
export function sampelUlang(jalur: Float64Array, n: number, P: number, w: number[], keluar = 96): Float64Array {
    const out = new Float64Array(keluar * P * 3);
    let c = w[0], i = 0;
    for (let j = 0; j < keluar; j++) {
        const u = (j + 0.5) / keluar;
        while (u > c && i < n - 1) { i++; c += w[i]; }
        out.set(jalur.subarray(i * P * 3, (i + 1) * P * 3), j * P * 3);
    }
    return out;
}

interface Sampel { s: string; tgl: string; H: number; skor: number; ret: number[]; nyata: number; at: number }
interface StKal { sampel: Sampel[]; k: number; teruji: boolean; at: number; ringkas: any }

export class KalibrasiKronos {
    private file: string;
    private st: StKal;
    constructor(dataDir: string) {
        this.file = path.join(dataDir, 'kronos-kalibrasi.json');
        try { this.st = JSON.parse(fs.readFileSync(this.file, 'utf8')); } catch { this.st = { sampel: [], k: K_AMAN, teruji: false, at: 0, ringkas: null }; }
    }
    private simpan() { try { fs.writeFileSync(this.file, JSON.stringify(this.st)); } catch { /* */ } }
    jumlah() { return this.st.sampel.length; }
    sudah(s: string, tgl: string, H: number) { return this.st.sampel.some((x) => x.s === s && x.tgl === tgl && x.H === H); }
    /** k untuk horison H (satu k untuk semua horison sampai data cukup banyak). */
    k() { return this.st.k; }
    teruji() { return this.st.teruji; }
    tambah(x: Omit<Sampel, 'at'>) {
        if (!x.ret.length || !Number.isFinite(x.nyata) || !Number.isFinite(x.skor)) return;
        this.st.sampel.push({ ...x, ret: x.ret.map((r) => +r.toFixed(5)), at: Date.now() });
        if (this.st.sampel.length > 600) this.st.sampel = this.st.sampel.slice(-600);
        this.hitung();
    }
    /** Pilih k yang meminimalkan galat Brier peluang naik; bandingkan Kronos saja, skor saja, dan gabungan. */
    hitung() {
        const S = this.st.sampel; if (!S.length) return;
        const brier = (k: number) => S.reduce((a, x) => { const p = pNaikBobot(x.ret, bobotJalur(x.ret, x.skor, k)); return a + (p - (x.nyata > 0 ? 1 : 0)) ** 2; }, 0) / S.length;
        const arah = (k: number) => S.filter((x) => { const p = pNaikBobot(x.ret, bobotJalur(x.ret, x.skor, k)); return p !== 0.5 && (p > 0.5) === (x.nyata > 0); }).length / S.length;
        const skorSaja = S.filter((x) => x.skor !== 0 && (x.skor > 0) === (x.nyata > 0)).length / Math.max(1, S.filter((x) => x.skor !== 0).length);
        const per = GRID_K.map((k) => ({ k, brier: +brier(k).toFixed(4) }));
        const terbaik = per.reduce((a, b) => (b.brier < a.brier - 1e-4 ? b : a), per[0]);
        this.st.teruji = S.length >= SAMPEL_MIN;
        this.st.k = this.st.teruji ? terbaik.k : K_AMAN;
        this.st.ringkas = {
            n: S.length, kTerbaik: terbaik.k, per,
            ketepatan: { kronos: +(arah(0) * 100).toFixed(1), skor: +(skorSaja * 100).toFixed(1), gabungan: +(arah(terbaik.k) * 100).toFixed(1) },
            brier: { kronos: per[0].brier, gabungan: terbaik.brier }
        };
        this.st.at = Date.now();
        this.simpan();
    }
    status() { return { k: this.st.k, teruji: this.st.teruji, minimal: SAMPEL_MIN, at: this.st.at, ...(this.st.ringkas || { n: this.st.sampel.length }) }; }
}
