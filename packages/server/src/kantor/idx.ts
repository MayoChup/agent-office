/**
 * Bursa Efek Indonesia (IDX): daftar saham, aturan lot, fraksi harga, dan batas auto rejection (ARA/ARB).
 * Tanpa AI, tanpa jaringan. Aturan disimpan sebagai tabel bertanggal karena BEI sering mengubahnya;
 * pemilik bisa menimpanya lewat data/idx-aturan.json tanpa menunggu pembaruan kode.
 *
 * Sumber aturan (dicek 16 Des 2026):
 *  - IDX80 berlaku 18 Nov 2026–29 Jan 2027 (evaluasi insidental, Peng-00218/BEI.POP/11-2026) — market.bisnis.com 12 Nov 2026.
 *  - Fraksi harga tidak berubah: Rp1, Rp2, Rp5, Rp10, Rp25 per kelompok harga (Peraturan II-A, VI.5).
 *  - ARB asimetris 7% (Kep-00157/BEI/10-2026) 19 Okt–31 Des 2026; Rp11–Rp14 ARB Rp1 sejak 20 Okt 2026;
 *    mulai 1 Jan 2027 ARB kembali simetris dengan ARA (Kep-00136/BEI/09-2026). Harga minimum Rp1 sejak 28 Sep 2026.
 */
import fs from 'fs';
import path from 'path';

export const LOT = 100; // 1 lot = 100 lembar

/** Sektor perkiraan (IDX-IC disederhanakan) untuk pembanding fundamental antar saham sejenis. Bisa ditimpa di data/idx-aturan.json. */
const SEKTOR_IDX: Record<string, string> = {
    AADI: 'Energi', AALI: 'Konsumen primer', ACES: 'Konsumen sekunder', ADMR: 'Energi', ADRO: 'Energi', AKRA: 'Energi', AMMN: 'Bahan baku', AMRT: 'Konsumen primer',
    ANTM: 'Bahan baku', ARTO: 'Keuangan', ASII: 'Industri', BBCA: 'Keuangan', BBNI: 'Keuangan', BBRI: 'Keuangan', BBTN: 'Keuangan', BFIN: 'Keuangan',
    BKSL: 'Properti', BMRI: 'Keuangan', BRMS: 'Bahan baku', BRPT: 'Bahan baku', BSDE: 'Properti', BUKA: 'Teknologi', BUMI: 'Energi', CBDK: 'Properti',
    CMRY: 'Konsumen primer', CPIN: 'Konsumen primer', CTRA: 'Properti', DEWA: 'Energi', DKFT: 'Bahan baku', DSNG: 'Konsumen primer', ELSA: 'Energi', EMTK: 'Teknologi',
    ENRG: 'Energi', ERAA: 'Konsumen sekunder', ESSA: 'Bahan baku', EXCL: 'Infrastruktur', GGRM: 'Konsumen primer', GOTO: 'Teknologi', HRTA: 'Konsumen sekunder', HRUM: 'Energi',
    ICBP: 'Konsumen primer', IMPC: 'Industri', INCO: 'Bahan baku', INDF: 'Konsumen primer', INDY: 'Energi', INKP: 'Bahan baku', ISAT: 'Infrastruktur', ITMG: 'Energi',
    JPFA: 'Konsumen primer', JSMR: 'Infrastruktur', KIJA: 'Properti', KLBF: 'Kesehatan', KPIG: 'Properti', LSIP: 'Konsumen primer', MAPA: 'Konsumen sekunder', MBMA: 'Bahan baku',
    MDKA: 'Bahan baku', MEDC: 'Energi', MYOR: 'Konsumen primer', NICL: 'Bahan baku', PGAS: 'Energi', PNLF: 'Keuangan', PTBA: 'Energi', PTRO: 'Energi',
    PWON: 'Properti', RAJA: 'Energi', RATU: 'Energi', RMKE: 'Energi', SCMA: 'Konsumen sekunder', SMDR: 'Transportasi', SMGR: 'Bahan baku', SSIA: 'Properti',
    TAPG: 'Konsumen primer', TINS: 'Bahan baku', TLKM: 'Infrastruktur', TOWR: 'Infrastruktur', TPIA: 'Bahan baku', UNTR: 'Industri', UNVR: 'Konsumen primer', WIFI: 'Infrastruktur'
};
/** IDX80 periode 18 Nov 2026–29 Jan 2027 (80 saham). */
export const IDX80_BAWAAN = Object.keys(SEKTOR_IDX);

/** Satu baris batas auto rejection: berlaku untuk harga acuan dalam [dari, sampai]. persen ATAU rupiah. */
interface BatasAR { dari: number; sampai: number; araPersen?: number; araRp?: number; arbPersen?: number; arbRp?: number }
interface Periode { mulai: string; akhir?: string; batas: BatasAR[]; sumber: string }
interface AturanIdx { daftar: string[]; sektor: Record<string, string>; periodeDaftar: string; fraksi: Array<{ bawah: number; tick: number }>; ar: Periode[] }

const AWAL: AturanIdx = {
    daftar: IDX80_BAWAAN,
    sektor: SEKTOR_IDX,
    periodeDaftar: 'IDX80 · 18 Nov 2026–29 Jan 2027',
    // harga < 200: Rp1 · 200–<500: Rp2 · 500–<2.000: Rp5 · 2.000–<5.000: Rp10 · ≥5.000: Rp25
    fraksi: [{ bawah: 0, tick: 1 }, { bawah: 200, tick: 2 }, { bawah: 500, tick: 5 }, { bawah: 2000, tick: 10 }, { bawah: 5000, tick: 25 }],
    ar: [
        {
            mulai: '2026-10-20', akhir: '2026-12-31', sumber: 'Kep-00157/BEI/10-2026 (ARB asimetris 7%) + penyesuaian Rp11–Rp14',
            batas: [
                { dari: 1, sampai: 10, araRp: 1, arbRp: 1 },
                { dari: 11, sampai: 14, araPersen: 35, arbRp: 1 },
                { dari: 15, sampai: 200, araPersen: 35, arbPersen: 7 },
                { dari: 201, sampai: 5000, araPersen: 25, arbPersen: 7 },
                { dari: 5001, sampai: Infinity, araPersen: 20, arbPersen: 7 }
            ]
        },
        {
            mulai: '2027-01-01', sumber: 'Kep-00136/BEI/09-2026 (ARB kembali simetris)',
            batas: [
                { dari: 1, sampai: 10, araRp: 1, arbRp: 1 },
                { dari: 11, sampai: 200, araPersen: 35, arbPersen: 35 },
                { dari: 201, sampai: 5000, araPersen: 25, arbPersen: 25 },
                { dari: 5001, sampai: Infinity, araPersen: 20, arbPersen: 20 }
            ]
        }
    ]
};

let aturan: AturanIdx = AWAL;
/** Muat penimpaan dari data/idx-aturan.json (kalau ada). Kunci yang tidak diisi memakai bawaan. */
export function muatAturanIdx(dataDir: string) {
    try {
        const j = JSON.parse(fs.readFileSync(path.join(dataDir, 'idx-aturan.json'), 'utf8'));
        aturan = { ...AWAL, ...j, sektor: { ...AWAL.sektor, ...(j.sektor || {}) } };
        if (Array.isArray(j.ar)) aturan.ar = j.ar.map((p: any) => ({ ...p, batas: (p.batas || []).map((b: any) => ({ ...b, sampai: b.sampai == null ? Infinity : b.sampai })) }));
    } catch { aturan = AWAL; }
}
export const daftarIdx = () => aturan.daftar.slice();
export const periodeDaftarIdx = () => aturan.periodeDaftar;
export const sektorIdx = (kode: string) => aturan.sektor[kodeIdx(kode)] || 'Lainnya';

/** "bbca" / "BBCA.JK" → "BBCA". */
export const kodeIdx = (s: string) => String(s || '').toUpperCase().replace(/\.JK$/, '');
/** Simbol IDX di sistem = KODE.JK (format Yahoo). */
export const simbolIdx = (s: string) => `${kodeIdx(s)}.JK`;
export const adalahIdx = (s: string) => /\.JK$/i.test(String(s || ''));

/** Fraksi (tick) harga untuk harga tertentu. */
export function fraksi(harga: number): number {
    let t = 1;
    for (const f of aturan.fraksi) if (harga >= f.bawah) t = f.tick;
    return t;
}
/** Bulatkan ke harga yang bisa dipasang: target/ARA ke bawah, stop/ARB ke atas (ikut fraksi di harga itu). */
export function bulatFraksi(harga: number, arah: 'bawah' | 'atas' | 'dekat' = 'dekat'): number {
    if (!(harga > 0)) return 0;
    const t = fraksi(harga);
    const f = arah === 'bawah' ? Math.floor : arah === 'atas' ? Math.ceil : Math.round;
    const h = f(harga / t) * t;
    return Math.max(1, t === fraksi(h) ? h : f(harga / fraksi(h)) * fraksi(h));
}

/** Batas ARA/ARB dari harga acuan (penutupan sebelumnya) pada tanggal tertentu (YYYY-MM-DD, WIB). */
export function batasAR(acuan: number, tanggal = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10)) {
    const per = [...aturan.ar].filter((p) => p.mulai <= tanggal && (!p.akhir || tanggal <= p.akhir)).sort((a, b) => (a.mulai < b.mulai ? 1 : -1))[0] || aturan.ar[aturan.ar.length - 1];
    const b = per.batas.find((x) => acuan >= x.dari && acuan <= x.sampai) || per.batas[per.batas.length - 1];
    const ara = b.araRp != null ? acuan + b.araRp : acuan * (1 + (b.araPersen || 0) / 100);
    const arb = b.arbRp != null ? acuan - b.arbRp : acuan * (1 - (b.arbPersen || 0) / 100);
    return {
        ara: bulatFraksi(ara, 'bawah'), arb: Math.max(1, bulatFraksi(arb, 'atas')),
        araKet: b.araRp != null ? `Rp${b.araRp}` : `${b.araPersen}%`, arbKet: b.arbRp != null ? `Rp${b.arbRp}` : `${b.arbPersen}%`,
        sumber: per.sumber
    };
}

/** Ukuran posisi dalam lot dari modal & risiko (rupiah). */
export function ukuranLot(modal: number, risikoPersen: number, masuk: number, stop: number) {
    const rugiPerLembar = Math.max(0, masuk - stop);
    if (!(rugiPerLembar > 0) || !(masuk > 0)) return { lot: 0, nilai: 0, rugiMaks: 0 };
    const lotRisiko = Math.floor((modal * risikoPersen / 100) / (rugiPerLembar * LOT));
    const lotModal = Math.floor(modal / (masuk * LOT));
    const lot = Math.max(0, Math.min(lotRisiko, lotModal));
    return { lot, nilai: lot * LOT * masuk, rugiMaks: lot * LOT * rugiPerLembar };
}
