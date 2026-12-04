import type { PropsVideo, WaktuAdegan, KataV } from './tipe';

/** Kecepatan bicara rata-rata voice over Indonesia (±155 kata/menit). */
export const KATA_PER_DETIK = 2.6;
export const DURASI_AKHIR = 2;

export const pecahKata = (t: string) => String(t || '').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);

/** Perkiraan lama satu adegan dari jumlah kata (dipakai sebelum suara asli dibuat). */
export function perkiraDurasi(narasi: string): number {
    const n = pecahKata(narasi).length;
    return Math.min(30, Math.max(1.5, n / KATA_PER_DETIK + 0.4));
}

/** Lama baca adegan tanpa suara (teks layar + narasi tampil di layar, ±3,2 kata/detik). */
export function durasiBaca(teksLayar: string, narasi: string): number {
    const n = pecahKata(teksLayar).length + pecahKata(narasi).length;
    return Math.min(30, Math.max(2.5, n / 3.2 + 1.2));
}
/** Waktu tiap adegan: dari pekerja kalau ada & cocok jumlahnya, kalau tidak diperkirakan. */
export function susunWaktu(p: Pick<PropsVideo, 'adegan' | 'waktu' | 'akhir'> & { bisu?: boolean }): { adegan: WaktuAdegan[]; isi: number; total: number } {
    let adegan: WaktuAdegan[];
    if (p.waktu && p.waktu.length === p.adegan.length && p.waktu.every((w) => w.durasi > 0)) adegan = p.waktu.map((w) => ({ mulai: w.mulai, durasi: w.durasi }));
    else { let t = 0; adegan = p.adegan.map((a) => { const d = p.bisu ? durasiBaca(a.teksLayar, a.narasi) : perkiraDurasi(a.narasi); const w = { mulai: t, durasi: d }; t += d; return w; }); }
    const isi = adegan.length ? adegan[adegan.length - 1].mulai + adegan[adegan.length - 1].durasi : 3;
    return { adegan, isi, total: isi + (p.akhir?.teks ? DURASI_AKHIR : 0) };
}

/** Caption per kata: dari whisper kalau ada, kalau tidak dibagi rata dalam waktu tiap adegan (pratinjau). */
export function susunKata(p: Pick<PropsVideo, 'adegan' | 'kata'>, waktu: WaktuAdegan[]): KataV[] {
    if (p.kata && p.kata.length) return p.kata;
    const out: KataV[] = [];
    p.adegan.forEach((a, i) => {
        const w = waktu[i]; if (!w) return;
        const kata = pecahKata(a.narasi); if (!kata.length) return;
        // bobot per kata ~ panjang huruf (kata panjang diucapkan lebih lama)
        const bobot = kata.map((k) => 0.6 + Math.min(12, k.length) * 0.12), jumlah = bobot.reduce((x, y) => x + y, 0);
        const pakai = Math.max(0.5, w.durasi - 0.3);
        let t = w.mulai + 0.1;
        kata.forEach((k, j) => { const d = (bobot[j] / jumlah) * pakai; out.push({ teks: k, dari: t, sampai: t + d }); t += d; });
    });
    return out;
}

/** Halaman caption: maks 3 kata (atau berhenti di tanda baca / jeda > 0,35 dtk). */
export function halamanCaption(kata: KataV[], maks = 3): KataV[][] {
    const out: KataV[][] = []; let cur: KataV[] = [];
    for (let i = 0; i < kata.length; i++) {
        const k = kata[i], sebelum = cur[cur.length - 1];
        if (cur.length && (cur.length >= maks || (sebelum && k.dari - sebelum.sampai > 0.35))) { out.push(cur); cur = []; }
        cur.push(k);
        if (/[.!?,;:]$/.test(k.teks)) { out.push(cur); cur = []; }
    }
    if (cur.length) out.push(cur);
    return out;
}
