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


/* ── Revisi & konsultasi lewat ketikan ─────────────────────────────────────────────────────────── */
export interface HasilKonsul { jenis: 'ubah' | 'jawab'; jawab: string; baris?: RencanaBaris[]; saran?: RencanaBaris[]; sumber: 'ai' | 'rumus' }
const JENIS_OK = ['kebutuhan', 'keinginan', 'tabungan'];
const rapiBaris = (raw: any[]): RencanaBaris[] => raw.map((b) => ({ kategori: String(b?.kategori || '').replace(/\s+/g, ' ').trim().slice(0, 40), nominal: bulat(Number(b?.nominal) || 0, 1_000), jenis: (JENIS_OK.includes(b?.jenis) ? b.jenis : 'keinginan') as RencanaBaris['jenis'], alasan: b?.alasan ? String(b.alasan).slice(0, 80) : undefined }))
    .filter((b) => b.kategori && b.nominal > 0).slice(0, 16);
/** Selisih terhadap gaji dimasukkan ke pos keinginan terbesar yang tidak disebut Bapak (supaya permintaan Bapak tidak tergeser). */
function seimbangkan(baris: RencanaBaris[], gaji: number, kunci: Set<string>): string {
    const total = baris.reduce((a, b) => a + b.nominal, 0); const selisih = gaji - total;
    if (!selisih) return '';
    const calon = baris.filter((b) => !kunci.has(b.kategori.toLowerCase()));
    const pilih = [...calon].sort((a, b) => (a.jenis === 'keinginan' ? -1 : 0) - (b.jenis === 'keinginan' ? -1 : 0) || b.nominal - a.nominal)[0];
    if (!pilih || pilih.nominal + selisih < 0) return selisih > 0 ? ` Masih ada ${rp(selisih)} belum dialokasikan.` : ` Total lebih ${rp(-selisih)} dari gaji.`;
    pilih.nominal += selisih;
    return ` ${pilih.kategori} ${selisih > 0 ? 'ditambah' : 'dikurangi'} ${rp(Math.abs(selisih))} supaya total tetap ${rp(gaji)}.`;
}
/** Cadangan tanpa AI: "investasi jadi 2jt", "hiburan 500rb", "tambah zakat 250rb", "hapus cuci mobil". */
export function revisiRumus(baris: RencanaBaris[], gaji: number, pesan: string): { baris: RencanaBaris[]; jawab: string } | null {
    const out = baris.map((b) => ({ ...b })); const kunci = new Set<string>(); const catat: string[] = [];
    const t = pesan.toLowerCase();
    for (const b of out) {
        const nama = b.kategori.toLowerCase();
        const i = t.indexOf(nama); if (i < 0) continue;
        const potong = t.slice(i + nama.length, i + nama.length + 40);
        if (/^\s*(dihapus|hapus|gausah|ga usah|nggak usah|ditiadakan)/.test(potong) || /(hapus|buang)\s+$/.test(t.slice(Math.max(0, i - 8), i))) { b.nominal = 0; kunci.add(nama); catat.push(`${b.kategori} dihapus`); continue; }
        const m = /^[^0-9]{0,20}?(\d[\d.,]*\s*(?:jt|juta|rb|ribu|k)?)/.exec(potong); if (!m) continue;
        const n = angka(m[1]); if (!(n > 0)) continue;
        b.nominal = bulat(n, 1_000); kunci.add(nama); catat.push(`${b.kategori} jadi ${rp(b.nominal)}`);
    }
    const tambah = /tambah(?:in|kan)?\s+(?:pos\s+)?([a-z][a-z /&]{1,30}?)\s+(\d[\d.,]*\s*(?:jt|juta|rb|ribu|k)?)/g; let m: RegExpExecArray | null;
    while ((m = tambah.exec(t))) { const nama = m[1].trim(); if (out.some((b) => b.kategori.toLowerCase() === nama)) continue; const n = bulat(angka(m[2]), 1_000); if (!n) continue; const k = nama.replace(/\b\w/g, (c) => c.toUpperCase()); out.push({ kategori: k, nominal: n, jenis: 'keinginan' }); kunci.add(nama); catat.push(`${k} ditambah ${rp(n)}`); }
    if (!catat.length) return null;
    const hasil = out.filter((b) => b.nominal > 0);
    return { baris: hasil, jawab: `Sudah saya ubah: ${catat.join(', ')}.${seimbangkan(hasil, gaji, kunci)}` };
}

export async function konsulRencana(x: { gaji: number; baris: RencanaBaris[]; pesan: string; riwayat: Record<string, number>; percakapan: Array<{ dari: 'saya' | 'ai'; teks: string }>; kategoriAda?: string[] }, llm: Llm): Promise<HasilKonsul> {
    const cadangan = (): HasilKonsul => { const r = revisiRumus(x.baris, x.gaji, x.pesan); return r ? { jenis: 'ubah', jawab: r.jawab, baris: r.baris, sumber: 'rumus' } : { jenis: 'jawab', jawab: 'Maaf Pak, konsultan AI sedang tidak bisa dihubungi. Untuk mengubah angka, tulis misalnya "investasi jadi 2jt" atau "tambah zakat 250rb", atau ketik langsung di kolom angkanya.', sumber: 'rumus' }; };
    if (!llm) return cadangan();
    const sys = 'Kamu perencana keuangan pribadi di Indonesia yang membantu Pak Rico. Jawab HANYA JSON valid, tanpa teks lain.';
    const user = [
        `Gaji bersih per bulan: ${x.gaji}`,
        `Rencana anggaran saat ini: ${JSON.stringify(x.baris.map((b) => ({ kategori: b.kategori, nominal: b.nominal, jenis: b.jenis })))}`,
        `Rata-rata pengeluaran nyata 3 bulan terakhir per kategori: ${Object.entries(x.riwayat).map(([k, v]) => `${k} ${Math.round(v)}`).join('; ') || 'belum ada data'}`,
        x.percakapan.length ? `Percakapan sebelumnya:\n${x.percakapan.slice(-6).map((p) => `${p.dari === 'saya' ? 'Bapak' : 'Kamu'}: ${p.teks}`).join('\n')}` : '',
        `Pesan Bapak sekarang: "${x.pesan}"`,
        '',
        'Tentukan: kalau Bapak MEMINTA mengubah anggaran (naik/turun/tambah/hapus pos), jenis="ubah" dan kembalikan "baris" lengkap yang sudah diubah. Kalau Bapak BERTANYA/minta pendapat, jenis="jawab": jawab 2-4 kalimat berdasarkan angka di atas; kalau ada saran angka konkret, sertakan "saran" berisi baris lengkap versi saran (kalau tidak ada saran angka, jangan isi "saran").',
        'Aturan baris: lakukan PERSIS yang Bapak minta; pos yang tidak disebut jangan diubah kecuali perlu untuk menjaga total = gaji (ambil dari pos keinginan dulu, sebutkan di jawab). Biaya tetap (jenis kebutuhan dengan alasan biaya tetap) jangan diubah kecuali diminta. Bulatkan ke 10.000. Maks 16 pos. Nama pos singkat. Untuk pos BARU, pakai nama kategori yang sudah ada kalau maknanya sama (mis. "Makanan" → "Makan & Minum"), jangan bikin nama kembar.',
        x.kategoriAda?.length ? `Kategori transaksi yang sudah ada: ${x.kategoriAda.join(', ')}` : '',
        'Format: {"jenis":"ubah|jawab","jawab":"bahasa Indonesia santai, sapa Bapak, sebut apa saja yang berubah","baris":[{"kategori":"...","nominal":0,"jenis":"kebutuhan|keinginan|tabungan","alasan":"maks 8 kata"}],"saran":[...]}',
    ].filter(Boolean).join('\n');
    try {
        const j = extractJson((await llm.complete(sys, user, 1400, 2)) || '');
        if (!j || !j.jawab) return cadangan();
        const jawab = String(j.jawab).slice(0, 700);
        const cek = (raw: any): RencanaBaris[] | undefined => {
            if (!Array.isArray(raw)) return undefined; const b = rapiBaris(raw); if (!b.length) return undefined;
            const total = b.reduce((a, y) => a + y.nominal, 0);
            if (Math.abs(total - x.gaji) > x.gaji * 0.03) seimbangkan(b, x.gaji, new Set(b.filter((y) => !x.baris.some((z) => z.kategori === y.kategori && z.nominal === y.nominal)).map((y) => y.kategori.toLowerCase())));
            else { const sel = x.gaji - b.reduce((a, y) => a + y.nominal, 0); if (sel) { const t = b.find((y) => y.jenis === 'keinginan') || b[b.length - 1]; t.nominal += sel; } }
            return b;
        };
        if (j.jenis === 'ubah') { const b = cek(j.baris); if (b) return { jenis: 'ubah', jawab, baris: b, sumber: 'ai' }; return cadangan(); }
        return { jenis: 'jawab', jawab, saran: cek(j.saran), sumber: 'ai' };
    } catch { return cadangan(); }
}
