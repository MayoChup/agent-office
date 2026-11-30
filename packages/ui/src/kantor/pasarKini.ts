/** Angka pasar yang dipakai banyak kartu (mis. VIX untuk Putusan). Diisi TradingPage setiap data pasar diperbarui. */
let vix: number | null = null;
export const setVixKini = (v: number | null) => { vix = v; };
export const vixKini = () => vix;
/** Batas laporan laba yang dianggap "di dalam masa pegang": ±H hari bursa → kalender (×1,4), minimal 3, maksimal 14 hari. */
export const jendelaLaba = (H: number | null | undefined) => Math.max(3, Math.min(14, Math.ceil((H ?? 3) * 1.4)));
