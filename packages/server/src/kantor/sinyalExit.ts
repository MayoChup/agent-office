/**
 * Sinyal exit untuk posisi yang DIPEGANG: menggabungkan aturan otomatis yang sudah ada (stop ke impas di 70%, trailing ATR,
 * masa pegang) dengan tanda baru: alasan beli hilang (skor turun ke Jual), laporan laba dekat, ambil untung sebagian, dekat stop.
 * Hanya kabar — kantor tidak menjual apa pun.
 */
export type Tingkat = 'aman' | 'waspada' | 'keluar';
export interface Tanda { kode: string; tingkat: Tingkat; judul: string; teks: string }
export interface ExitPosisi { symbol: string; openedAt: string; harga: number | null; entry: number; stop: number; target: number; pnlPct: number | null; tingkat: Tingkat; tanda: Tanda[]; labelBeli: string | null; labelKini: string | null; ringkas: string }

const r1 = (x: number) => Math.round(x * 10) / 10;
const naik = (l?: string | null) => !!l && /^beli/i.test(l), turun = (l?: string | null) => !!l && /^jual/i.test(l);

export function nilaiExit(p: { symbol: string; openedAt: string; entry: number; stop: number; target: number; stopAwal?: number; trail?: { n: number } ; ai?: { label?: string; H?: number } },
    k: { harga: number | null; labelKini: string | null; skorKini: number | null; rsi: number | null; labaHari: number | null; ambilUntung: boolean; masa: { hari: number; H: number; status: string } | null }): ExitPosisi {
    const t: Tanda[] = [];
    const h = k.harga;
    const pnl = h != null ? r1((h / p.entry - 1) * 100) : null;
    // 1. Alasan beli hilang
    if (naik(p.ai?.label) && turun(k.labelKini)) t.push({ kode: 'alasanHilang', tingkat: 'keluar', judul: 'Alasan beli sudah hilang', teks: `Saat beli skornya ${p.ai!.label}, sekarang ${k.labelKini}. Data yang dulu mendukung sudah berbalik — pertimbangkan keluar atau perketat stop.` });
    else if (naik(p.ai?.label) && k.labelKini && !naik(k.labelKini)) t.push({ kode: 'melemah', tingkat: 'waspada', judul: 'Skor melemah', teks: `Skor turun dari ${p.ai!.label} ke ${k.labelKini}. Belum alasan keluar, tapi jangan tambah posisi.` });
    // 2. Laporan laba dekat
    if (k.labaHari != null && k.labaHari >= 0 && k.labaHari <= 3) t.push({ kode: 'laba', tingkat: 'waspada', judul: `Laporan laba ${k.labaHari === 0 ? 'hari ini' : k.labaHari === 1 ? 'besok' : `${k.labaHari} hari lagi`}`, teks: pnl != null && pnl > 0 ? `Posisi sedang untung ${pnl}%. Banyak trader mengamankan sebagian sebelum laporan, karena harga bisa melompat ke dua arah.` : 'Harga bisa melompat ke dua arah sesudah laporan. Pastikan stop terpasang, atau kurangi ukuran posisi.' });
    // 3. Ambil untung sebagian (tanda kantor yang sudah terbukti) / RSI sangat panas saat untung
    if (pnl != null && pnl > 0 && (k.ambilUntung || (k.rsi != null && k.rsi >= 78))) t.push({ kode: 'untungSebagian', tingkat: 'waspada', judul: 'Ambil untung sebagian?', teks: k.ambilUntung ? 'Tanda "ambil untung sebagian" kantor menyala (harga jauh di atas rata-ratanya). Menjual ⅓–½ mengunci hasil, sisanya tetap ikut naik.' : `RSI ${Math.round(k.rsi!)}: sudah sangat panas. Menjual sebagian mengunci hasil, sisanya tetap ikut naik.` });
    // 4. Dekat stop
    if (h != null && p.stop > 0 && h > p.stop && (h - p.stop) / h < 0.02) t.push({ kode: 'dekatStop', tingkat: 'waspada', judul: 'Hampir kena stop', teks: `Harga $${h.toFixed(2)} tinggal ${r1(((h - p.stop) / h) * 100)}% di atas stop $${p.stop}. Pastikan order stop di broker terpasang.` });
    // 5. Masa pegang
    if (k.masa?.status === 'lewat') t.push({ kode: 'durasi', tingkat: 'waspada', judul: 'Lewat masa pegang', teks: `Sudah ${k.masa.hari} hari bursa (rencana ${k.masa.H}). Sinyal awalnya untuk jangka itu — evaluasi ulang: tetap pegang dengan alasan baru, atau keluar.` });
    // 6. Info aturan otomatis yang sudah berjalan (bukan peringatan)
    if (p.stop >= p.entry) t.push({ kode: 'impas', tingkat: 'aman', judul: p.trail?.n ? `Stop berjalan aktif (dinaikkan ${p.trail.n}×)` : 'Stop sudah di harga beli', teks: `Stop sekarang $${p.stop}${p.stopAwal != null ? ` (awal $${p.stopAwal})` : ''}: paling buruk posisi ini ${p.stop > p.entry ? `untung ${r1((p.stop / p.entry - 1) * 100)}%` : 'impas'}. Naik otomatis mengikuti harga (ATR).` });
    else if (pnl != null && pnl > 0) {
        const jalan = (h! - p.entry) / Math.max(1e-9, p.target - p.entry);
        t.push({ kode: 'menuju', tingkat: 'aman', judul: `${Math.round(jalan * 100)}% jalan ke target`, teks: 'Stop otomatis dinaikkan ke harga beli saat sudah 70% jalan ke target, lalu ikut naik mengikuti harga.' });
    }
    const tingkat: Tingkat = t.some((x) => x.tingkat === 'keluar') ? 'keluar' : t.some((x) => x.tingkat === 'waspada') ? 'waspada' : 'aman';
    const utama = t.find((x) => x.tingkat === tingkat);
    return { symbol: p.symbol, openedAt: p.openedAt, harga: h, entry: p.entry, stop: p.stop, target: p.target, pnlPct: pnl, tingkat, tanda: t, labelBeli: p.ai?.label || null, labelKini: k.labelKini, ringkas: tingkat === 'aman' ? 'Pegang — tidak ada tanda keluar' : utama?.judul || '' };
}
