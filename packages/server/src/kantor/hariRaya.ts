import * as A from 'astronomy-engine';

/**
 * Tanggal hari raya dihitung otomatis setiap tahun — tidak perlu diisi manual.
 *  - Idulfitri & Iduladha: hisab kriteria MABIMS (tinggi hilal ≥ 3°, elongasi ≥ 6,4° saat matahari terbenam,
 *    dicek di Banda Aceh & Jakarta) — kriteria yang dipakai Kemenag. Cocok dengan tanggal pemerintah 2023–2027.
 *  - Imlek: bulan baru pertama (waktu Beijing) antara 21 Januari–20 Februari.
 *  - Waisak: purnama bulan ke-4 kalender Imlek. Nyepi: tilem pertama mulai 1 Maret (tanggal waktu Bali).
 *  - Tanggal resmi SKB yang sudah terbit disimpan di RESMI dan selalu didahulukan.
 */
export const NAMA_RAYA: Record<string, string> = { natal: 'Natal', tahunbaru: 'Tahun Baru', imlek: 'Imlek', nyepi: 'Nyepi', idulfitri: 'Idulfitri', iduladha: 'Iduladha', waisak: 'Waisak' };

const RESMI: Record<number, Record<string, string>> = {
    2026: { imlek: '2026-02-17', nyepi: '2026-03-19', idulfitri: '2026-03-21', iduladha: '2026-05-27', waisak: '2026-05-31' },
    2027: { imlek: '2027-02-06', nyepi: '2027-03-08', idulfitri: '2027-03-10', iduladha: '2027-05-17', waisak: '2027-05-20' },
};

const LOKASI = [new A.Observer(5.55, 95.32, 0), new A.Observer(-6.2, 106.82, 0)];
const tglZona = (d: Date, jam: number) => new Date(d.getTime() + jam * 3600_000).toISOString().slice(0, 10);
const geser = (tgl: string, hari: number) => new Date(Date.parse(`${tgl}T00:00:00Z`) + hari * 86400_000).toISOString().slice(0, 10);
const bagian = (kal: string, d: Date, zona: string) => Object.fromEntries(new Intl.DateTimeFormat(`en-u-ca-${kal}`, { month: 'numeric', day: 'numeric', timeZone: zona }).formatToParts(d).map((p) => [p.type, p.value]));

/** Cari tanggal pertama di tahun itu yang memenuhi syarat kalender (Umm al-Qura/Imlek) — hanya sebagai titik awal pencarian. */
function cariTanggal(tahun: number, kal: string, zona: string, bulan: string, hari: string, mulaiBulan = 0): Date | null {
    for (let t = Date.UTC(tahun, mulaiBulan, 1, 5); t < Date.UTC(tahun + 1, 0, 1); t += 86400_000) {
        const b = bagian(kal, new Date(t), zona);
        if (b.month === bulan && b.day === hari) return new Date(t);
    }
    return null;
}

/** Awal bulan hijriah menurut kriteria MABIMS. */
function awalBulanHijriah(perkiraan: Date): string {
    const ijtimak = A.SearchMoonPhase(0, new Date(perkiraan.getTime() - 5 * 86400_000), 10)!.date;
    const hari = tglZona(ijtimak, 7);
    const terlihat = LOKASI.some((o) => {
        const terbenam = A.SearchRiseSet(A.Body.Sun, o, -1, new Date(Date.parse(`${hari}T00:00:00Z`) - 7 * 3600_000), 1);
        if (!terbenam || terbenam.date < ijtimak) return false;
        const eq = A.Equator(A.Body.Moon, terbenam, o, true, true);
        const hor = A.Horizon(terbenam, o, eq.ra, eq.dec, 'normal');
        return hor.altitude >= 3 && A.AngleFromSun(A.Body.Moon, terbenam) >= 6.4;
    });
    return geser(hari, terlihat ? 1 : 2);
}

function hitung(tahun: number): Record<string, string> {
    const out: Record<string, string> = { tahunbaru: `${tahun}-01-01`, natal: `${tahun}-12-25` };
    try {
        const syawal = cariTanggal(tahun, 'islamic-umalqura', 'Asia/Jakarta', '10', '1');
        if (syawal) out.idulfitri = awalBulanHijriah(syawal);
        const zulhijah = cariTanggal(tahun, 'islamic-umalqura', 'Asia/Jakarta', '12', '1');
        if (zulhijah) out.iduladha = geser(awalBulanHijriah(zulhijah), 9);
        out.imlek = tglZona(A.SearchMoonPhase(0, new Date(Date.UTC(tahun, 0, 20, 16)), 32)!.date, 8);
        out.nyepi = tglZona(A.SearchMoonPhase(0, new Date(Date.UTC(tahun, 1, 28, 16)), 35)!.date, 8);
        const bulan4 = cariTanggal(tahun, 'chinese', 'Asia/Shanghai', '4', '1', 3);
        if (bulan4) out.waisak = tglZona(A.SearchMoonPhase(180, bulan4, 30)!.date, 7);
    } catch (e: any) { console.warn('[CRM] hitung hari raya:', e?.message || e); }
    return out;
}

const simpanan = new Map<number, Record<string, string>>();
/** Tanggal semua hari raya pada satu tahun (resmi bila sudah ada, selain itu hasil hitungan). */
export function hariRayaTahun(tahun: number): Record<string, string> {
    let x = simpanan.get(tahun);
    if (!x) { x = { ...hitung(tahun), ...(RESMI[tahun] || {}) }; simpanan.set(tahun, x); }
    return x;
}
/** Hari raya yang jatuh pada tanggal (TTTT-BB-HH) itu. */
export function hariRayaPada(tgl: string): string[] {
    const t = hariRayaTahun(Number(tgl.slice(0, 4)));
    return Object.keys(t).filter((k) => t[k] === tgl);
}
/** Untuk tampilan: dua tanggal terdekat yang akan datang per hari raya. */
export function daftarHariRaya(tahun: number): Record<string, string[]> {
    const hariIni = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
    const th = [hariRayaTahun(tahun), hariRayaTahun(tahun + 1), hariRayaTahun(tahun + 2)];
    return Object.fromEntries(Object.keys(NAMA_RAYA).map((k) => [k, th.map((t) => t[k]).filter((x) => x && x >= hariIni).slice(0, 2)]));
}
