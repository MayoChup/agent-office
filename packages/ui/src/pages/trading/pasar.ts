import { useEffect, useState } from 'react';

/** Bursa yang sedang dilihat di halaman Trading: saham AS (bawaan) atau Bursa Efek Indonesia. */
export type Pasar = 'us' | 'idx';
let aktif: Pasar = (() => { try { return localStorage.getItem('kantor:pasar') === 'idx' ? 'idx' : 'us'; } catch { return 'us'; } })();
export const pasarAktif = () => aktif;
export function aturPasar(p: Pasar) {
    if (p === aktif) return;
    aktif = p;
    try { localStorage.setItem('kantor:pasar', p); } catch { /* */ }
    window.dispatchEvent(new Event('kantor:pasar'));
}
export function usePasar(): [Pasar, (p: Pasar) => void] {
    const [p, setP] = useState<Pasar>(aktif);
    useEffect(() => { const f = () => setP(aktif); window.addEventListener('kantor:pasar', f); return () => window.removeEventListener('kantor:pasar', f); }, []);
    return [p, aturPasar];
}
/** Kode yang diketik (BBCA) → simbol sistem (BBCA.JK) saat sedang melihat IDX. */
export const simbolPasar = (k: string) => (aktif === 'idx' && /^[A-Z0-9]{4}$/i.test(k) ? `${k.toUpperCase()}.JK` : k);
/** Simbol untuk ditampilkan: BBCA.JK → BBCA. */
export const tampilKode = (s: string) => String(s || '').replace(/\.JK$/i, '');
export const adalahIdx = (s?: string | null) => /\.JK$/i.test(String(s || ''));
