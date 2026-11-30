/**
 * Putusan versi server (untuk Rencana pagi & urutan). HARUS sama aturannya dengan ui/src/pages/trading/Putusan.tsx (hitungPutusan).
 * masuk = Layak masuk, tunggu = Tunggu dulu, hindari = Hindari.
 */
export type HasilPutusan = 'masuk' | 'tunggu' | 'hindari';
const naik = (l?: string | null) => !!l && /^beli/i.test(l), turun = (l?: string | null) => !!l && /^jual/i.test(l);
export function hitungPutusan(x: { label?: string | null; labelFund?: string | null; rsi?: number | null; peluang?: number | null; harapan?: number | null; stopPct?: number | null; labaHari?: number | null; pantul?: string | null }): { putus: HasilPutusan; rem: string[]; pantul: boolean } {
    const rem: string[] = [];
    if (x.labaHari != null && x.labaHari >= 0 && x.labaHari <= 3) rem.push('laba');
    if (x.rsi != null && x.rsi >= 75) rem.push('rsi');
    if (x.peluang != null && (x.peluang < 35 || (x.harapan != null && x.harapan < 0))) rem.push('peluang');
    if (x.stopPct != null && x.stopPct <= -15) rem.push('stop');
    const pantul = !!x.pantul && !turun(x.labelFund);
    if (pantul) return { putus: x.pantul === 'balik' && !rem.filter((r) => r !== 'rsi').length ? 'masuk' : 'tunggu', rem, pantul };
    return { putus: turun(x.label) ? 'hindari' : naik(x.label) ? (rem.length ? 'tunggu' : 'masuk') : 'tunggu', rem, pantul };
}
