import { extractJson } from './freeLlm';
import type { RencanaAnggaran, RencanaBaris } from './anggaran';

/**
 * Konsultan anggaran: dari gaji, biaya tetap, cicilan, target tabungan & riwayat pengeluaran → rencana per kategori.
 * Dasar rumus 50/30/20 (kebutuhan / keinginan / tabungan), disesuaikan dengan biaya tetap yang memang harus dibayar.
 * AI hanya menerima angka & nama pos (tanpa nama orang, rekening, atau merchant). Kalau AI gagal, rumus tetap jalan.
 */
export interface MasukanRencana {
    gaji: number;
    tetap: Array<{ nama: string; nominal: number }>;
    cicilan: number;
    targetTabung: number | null;
    danaDarurat: number | null;
    /** Rata-rata pengeluaran per bulan per kategori (3 periode terakhir). */
    riwayat: Record<string, number>;
    kategoriAda: string[];
}

const bulat = (n: number, ke = 10_000) => Math.max(0, Math.round(n / ke) * ke);
const rp = (n: number) => `Rp${Math.round(n).toLocaleString('id-ID')}`;

/** Ubah "kos 1,7jt, laundry 160k, bensin mobil 400rb" → daftar pos. */
export function bacaDaftarBiaya(teks: string): Array<{ nama: string; nominal: number }> {
    const out: Array<{ nama: string; nominal: number }> = [];
    for (const bagian of String(teks || '').split(/[;\n]+|,(?!\d)/)) {
        const m = bagian.trim().match(/^(.*?)[\s:=]*(?:rp\.?\s*)?([\d.,]+)\s*(jt|juta|rb|ribu|k|m)?\s*$/i);
        if (!m) continue;
        const nama = m[1].replace(/[-–:]+$/, '').trim();
        const n = angka(`${m[2]}${m[3] || ''}`);
        if (nama && n > 0) out.push({ nama: nama.charAt(0).toUpperCase() + nama.slice(1), nominal: n });
    }
    return out.slice(0, 15);
}

/** "8,5jt" → 8500000 · "160k" → 160000 · "1.700.000" → 1700000. */
export function angka(t: string): number {
    const s = String(t || '').toLowerCase().replace(/rp\.?/g, '').replace(/\s/g, '');
    const m = s.match(/^([\d.,]+)(jt|juta|rb|ribu|k|m)?$/);
    if (!m) return 0;
    let x = m[1];
    const kali = m[2] === 'jt' || m[2] === 'juta' || m[2] === 'm' ? 1e6 : m[2] ? 1e3 : 1;
    if (kali > 1) x = x.replace(',', '.'); // 1,7jt → 1.7
    else x = x.replace(/[.,](?=\d{3}(\D|$))/g, '').replace(',', '.');
    let n = parseFloat(x) * kali;
    // Tanpa satuan & angka kecil: "1,7" = 1,7 juta, "160" = 160 ribu (kebiasaan menulis nominal bulanan).
    if (kali === 1 && n > 0 && n < 100) n *= 1e6; else if (kali === 1 && n >= 100 && n < 1000) n *= 1e3;
    return Number.isFinite(n) ? Math.round(n) : 0;
}

/** Rencana dari rumus saja (tanpa AI). Total selalu = gaji. */
export function rencanaRumus(x: MasukanRencana): RencanaAnggaran {
    const G = x.gaji;
    const baris: RencanaBaris[] = [];
    const tambah = (kategori: string, nominal: number, jenis: RencanaBaris['jenis'], alasan: string) => { if (nominal > 0) baris.push({ kategori, nominal: Math.round(nominal), jenis, alasan }); };
    const totalTetap = x.tetap.reduce((a, b) => a + b.nominal, 0);
    for (const t of x.tetap) tambah(t.nama, t.nominal, 'kebutuhan', 'biaya tetap tiap bulan');
    if (x.cicilan > 0) tambah('Cicilan', x.cicilan, 'kebutuhan', 'kewajiban tiap bulan');
    let sisa = G - totalTetap - x.cicilan;
    // Tabungan & investasi: target Bapak, minimal 20% kalau masih muat.
    const tabung = Math.min(Math.max(x.targetTabung ?? 0, bulat(G * 0.2)), Math.max(0, sisa * 0.6));
    // Dana darurat: kalau belum ada ±3× pengeluaran bulanan, sisihkan 10%.
    const pengeluaranBulan = G - tabung;
    const perluDarurat = (x.danaDarurat ?? 0) < pengeluaranBulan * 3;
    const darurat = perluDarurat ? Math.min(bulat(G * 0.1), Math.max(0, (sisa - tabung) * 0.25)) : 0;
    sisa -= tabung + darurat;
    // Makan: dari riwayat kalau ada, kalau tidak ±20% gaji, tidak lebih dari separuh sisa.
    const histMakan = x.riwayat['Makan & Minum'] || 0;
    const makan = Math.min(bulat(histMakan || G * 0.2), Math.max(0, sisa * 0.6));
    sisa -= makan;
    // Sisa: kebutuhan lain (kesehatan, belanja rumah) & keinginan.
    const lain = bulat(sisa * 0.4), keinginan = Math.max(0, sisa - lain);
    tambah('Makan & Minum', makan, 'kebutuhan', histMakan ? `rata-rata 3 bulan terakhir ${rp(histMakan)}` : '±20% gaji');
    tambah('Belanja', lain, 'kebutuhan', 'kebutuhan rumah, kesehatan, tak terduga kecil');
    tambah('Hiburan', keinginan, 'keinginan', 'jalan-jalan, nongkrong, hobi');
    tambah('Investasi', tabung, 'tabungan', x.targetTabung ? 'sesuai target Bapak' : 'minimal 20% gaji');
    tambah('Dana darurat', darurat, 'tabungan', 'sampai terkumpul ±3× pengeluaran bulanan');
    const pct = (j: RencanaBaris['jenis']) => Math.round((baris.filter((b) => b.jenis === j).reduce((a, b) => a + b.nominal, 0) / Math.max(1, G)) * 100);
    return { gaji: G, baris, ringkas: `Kebutuhan ${pct('kebutuhan')}% · keinginan ${pct('keinginan')}% · tabungan ${pct('tabungan')}% dari gaji ${rp(G)}.` };
}

type Llm = { complete(system: string, user: string, maxTokens?: number, attempts?: number): Promise<string | null> } | null;

/** Rencana dengan AI (merapikan & memberi alasan), divalidasi; kalau gagal pakai rumus. */
export async function susunRencana(x: MasukanRencana, llm: Llm): Promise<RencanaAnggaran & { sumber: 'ai' | 'rumus' }> {
    const dasar = rencanaRumus(x);
    if (!llm) return { ...dasar, sumber: 'rumus' };
    const sys = 'Kamu perencana keuangan pribadi di Indonesia. Jawab HANYA JSON valid, tanpa teks lain.';
    const user = [
        `Gaji bersih per bulan: ${x.gaji}`,
        `Biaya tetap: ${x.tetap.map((t) => `${t.nama} ${t.nominal}`).join('; ') || '-'}`,
        `Cicilan: ${x.cicilan || 0}`,
        `Target tabungan/investasi per bulan: ${x.targetTabung ?? 'belum ditentukan'}`,
        `Dana darurat yang sudah ada: ${x.danaDarurat ?? 'tidak tahu'}`,
        `Rata-rata pengeluaran 3 bulan terakhir per kategori: ${Object.entries(x.riwayat).map(([k, v]) => `${k} ${Math.round(v)}`).join('; ') || 'belum ada data'}`,
        `Kategori yang sudah ada: ${x.kategoriAda.join(', ')}`,
        `Draf dari rumus 50/30/20: ${JSON.stringify(dasar.baris.map((b) => ({ kategori: b.kategori, nominal: b.nominal, jenis: b.jenis })))}`,
        '',
        'Perbaiki draf itu bila perlu. Aturan: biaya tetap & cicilan WAJIB masuk apa adanya. Total semua nominal = gaji. Pakai nama kategori yang sudah ada kalau cocok, nama baru boleh (singkat, maks 3 kata). Bulatkan ke 10.000. Maksimal 12 pos.',
        'Format: {"baris":[{"kategori":"...","nominal":0,"jenis":"kebutuhan|keinginan|tabungan","alasan":"maks 10 kata"}],"ringkas":"1-2 kalimat saran dalam bahasa Indonesia santai, sapa Bapak"}',
    ].join('\n');
    try {
        const j = extractJson((await llm.complete(sys, user, 1200, 2)) || '');
        const raw: any[] = Array.isArray(j?.baris) ? j.baris : [];
        const baris: RencanaBaris[] = raw.map((b) => ({ kategori: String(b?.kategori || '').replace(/\s+/g, ' ').trim().slice(0, 40), nominal: Math.round(Number(b?.nominal) || 0), jenis: (['kebutuhan', 'keinginan', 'tabungan'].includes(b?.jenis) ? b.jenis : 'kebutuhan') as RencanaBaris['jenis'], alasan: String(b?.alasan || '').slice(0, 80) }))
            .filter((b) => b.kategori && b.nominal > 0).slice(0, 14);
        const total = baris.reduce((a, b) => a + b.nominal, 0);
        const tetapMasuk = x.tetap.every((t) => baris.some((b) => b.nominal === t.nominal));
        if (!baris.length || Math.abs(total - x.gaji) > x.gaji * 0.03 || !tetapMasuk) return { ...dasar, sumber: 'rumus' };
        // Selisih kecil karena pembulatan → masukkan ke pos keinginan/terakhir.
        const selisih = x.gaji - total; if (selisih) { const t = baris.find((b) => b.jenis === 'keinginan') || baris[baris.length - 1]; t.nominal += selisih; }
        return { gaji: x.gaji, baris, ringkas: String(j?.ringkas || dasar.ringkas).slice(0, 300), sumber: 'ai' };
    } catch { return { ...dasar, sumber: 'rumus' }; }
}
