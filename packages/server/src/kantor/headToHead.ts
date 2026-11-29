/** Head to Head: satu saham dibanding 5–7 pesaing terdekat (industri sama, ukuran mirip). */
type Arah = 1 | -1 | 0; // 1 = makin tinggi makin baik, -1 = makin rendah makin baik
interface Kolom { k: string; label: string; arah: Arah; ambil: (b: any) => number | null; format: 'pct' | 'x' | 'usdB' | 'rasio'; info: string }
const n = (v: any) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const pos = (v: any) => { const x = n(v); return x != null && x > 0 ? x : null; };
const kapJuta = (b: any): number | null => n(b.mcap) ?? (n(b.f?.mcap) != null ? b.f.mcap / 1e6 : null);

export const KOLOM: Kolom[] = [
    { k: 'mcap', label: 'Ukuran', arah: 0, ambil: (b) => kapJuta(b), format: 'usdB', info: 'Kapitalisasi pasar (nilai seluruh saham perusahaan).' },
    { k: 'chg1y', label: 'Harga 1 thn', arah: 1, ambil: (b) => n(b.chg1y), format: 'pct', info: 'Perubahan harga saham dalam setahun.' },
    { k: 'per', label: 'PER', arah: -1, ambil: (b) => pos(b.f?.per), format: 'x', info: 'Harga dibanding laba setahun. Makin kecil = makin murah. Kosong kalau perusahaan rugi.' },
    { k: 'pbv', label: 'PBV', arah: -1, ambil: (b) => pos(b.f?.pbv), format: 'x', info: 'Harga dibanding nilai buku (modal bersih).' },
    { k: 'rev', label: 'Pertumbuhan penjualan', arah: 1, ambil: (b) => (n(b.f?.revGrowth) != null ? b.f.revGrowth * 100 : null), format: 'pct', info: 'Kenaikan penjualan dibanding tahun sebelumnya.' },
    { k: 'npm', label: 'Margin laba', arah: 1, ambil: (b) => (n(b.f?.npm) != null ? b.f.npm * 100 : null), format: 'pct', info: 'Dari tiap $100 penjualan, berapa yang jadi laba bersih.' },
    { k: 'roe', label: 'ROE', arah: 1, ambil: (b) => (n(b.f?.roe) != null ? b.f.roe * 100 : null), format: 'pct', info: 'Laba dibanding modal pemilik: seberapa pintar modal diputar.' },
    { k: 'der', label: 'Utang/modal', arah: -1, ambil: (b) => n(b.f?.der), format: 'rasio', info: 'Utang dibanding modal pemilik (DER). Makin kecil = makin ringan utangnya.' },
];

export function hitungHeadToHead(s: string, semua: any[], maks = 7) {
    const b0 = semua.find((x) => x.s === s);
    if (!b0) return null;
    const ind = semua.filter((x) => x.s !== s && b0.industri && x.industri === b0.industri);
    const kelompok = ind.length >= 3 ? `industri ${b0.industri}` : `sektor ${b0.sektor}`;
    const kandidat = ind.length >= 3 ? ind : semua.filter((x) => x.s !== s && b0.sektor && x.sektor === b0.sektor);
    if (!kandidat.length) return null;
    const k0 = kapJuta(b0) || 1;
    const pesaing = kandidat
        .map((x) => ({ x, jarak: Math.abs(Math.log((kapJuta(x) || 1) / k0)) }))
        .sort((a, b) => a.jarak - b.jarak).slice(0, maks).map((z) => z.x)
        .sort((a, b) => (kapJuta(b) || 0) - (kapJuta(a) || 0));
    const daftar = [b0, ...pesaing];
    const baris = daftar.map((x) => ({ s: x.s, nama: x.nama, utama: x.s === s, sinyal: x.skor?.semua?.label || null, nilai: Object.fromEntries(KOLOM.map((c) => [c.k, c.ambil(x)])) as Record<string, number | null> }));
    // Peringkat tiap kolom (1 = terbaik).
    const peringkat: Record<string, Record<string, number>> = {};
    const median: Record<string, number | null> = {};
    for (const c of KOLOM) {
        const ada = baris.filter((r) => r.nilai[c.k] != null);
        const xs = ada.map((r) => r.nilai[c.k]!).sort((a, b) => a - b);
        median[c.k] = xs.length ? xs[Math.floor(xs.length / 2)] : null;
        if (!c.arah) continue;
        const urut = [...ada].sort((a, b) => (b.nilai[c.k]! - a.nilai[c.k]!) * c.arah);
        peringkat[c.k] = Object.fromEntries(urut.map((r, i) => [r.s, i + 1]));
    }
    // Sorotan bahasa awam untuk saham utama.
    const sorot: Array<{ baik: boolean; teks: string }> = [];
    const total = (k: string) => Object.keys(peringkat[k] || {}).length;
    const frasa: Record<string, [string, string]> = {
        chg1y: ['harga naik paling kencang setahun ini', 'harganya paling tertinggal setahun ini'],
        per: ['paling murah dilihat dari laba (PER)', 'paling mahal dilihat dari laba (PER)'],
        pbv: ['paling murah dilihat dari modal (PBV)', 'paling mahal dilihat dari modal (PBV)'],
        rev: ['penjualannya tumbuh paling cepat', 'penjualannya tumbuh paling lambat'],
        npm: ['margin labanya paling tebal', 'margin labanya paling tipis'],
        roe: ['paling efisien memutar modal (ROE)', 'paling kurang efisien memutar modal (ROE)'],
        der: ['utangnya paling ringan', 'utangnya paling berat'],
    };
    for (const c of KOLOM) {
        if (!c.arah) continue; const r = peringkat[c.k]?.[s], N = total(c.k);
        if (!r || N < 3) continue;
        if (r === 1) sorot.push({ baik: true, teks: `${s} ${frasa[c.k][0]} di antara ${N} saham ini.` });
        else if (r === N) sorot.push({ baik: false, teks: `${s} ${frasa[c.k][1]} di antara ${N} saham ini.` });
    }
    // Pola klasik: mahal tapi tumbuh cepat (wajar) / murah tapi menyusut (jebakan murah).
    const pola: Array<{ baik: boolean; teks: string }> = [];
    const rPer = peringkat.per?.[s], rRev = peringkat.rev?.[s], Nper = total('per'), Nrev = total('rev');
    if (rPer && rRev && Nper >= 3 && Nrev >= 3) {
        if (rPer > Nper / 2 && rRev <= Math.ceil(Nrev / 3)) pola.push({ baik: true, teks: 'Harganya di atas rata-rata pesaing, tapi pertumbuhannya juga di atas — mahalnya masih ada alasannya.' });
        if (rPer <= Math.ceil(Nper / 3) && (baris[0].nilai.rev ?? 0) < 0) pola.push({ baik: false, teks: 'Terlihat murah, tapi penjualannya menyusut — hati-hati, murah bisa karena memang sedang melemah.' });
    }
    return { s, kelompok, kolom: KOLOM.map(({ ambil, ...c }) => c), baris, peringkat, median, sorot: [...pola, ...sorot].slice(0, 5) };
}
