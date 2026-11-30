import React, { useEffect, useState } from 'react';

/** Di HP (≤760px) kartu panjang dilipat: tampil judul + ringkasan satu baris, ketuk untuk buka (diingat per kartu). Di desktop selalu terbuka. */
export function Lipat({ id, judul, ringkas, children }: { id: string; judul: string; ringkas?: string; children: React.ReactNode }) {
    const [hp, setHp] = useState(() => typeof window !== 'undefined' && window.matchMedia('(max-width: 760px)').matches);
    const [buka, setBuka] = useState(() => { try { return localStorage.getItem(`kantor:lipat:${id}`) === '1'; } catch { return false; } });
    useEffect(() => { const m = window.matchMedia('(max-width: 760px)'); const f = () => setHp(m.matches); m.addEventListener('change', f); return () => m.removeEventListener('change', f); }, []);
    if (!hp) return <>{children}</>;
    const atur = (v: boolean) => { setBuka(v); try { localStorage.setItem(`kantor:lipat:${id}`, v ? '1' : '0'); } catch { /* */ } };
    return (
        <div className={`lipat ${buka ? 'buka' : ''}`}>
            <button className="lipat-k" onClick={() => atur(!buka)} aria-expanded={buka}>
                <span><b>{judul}</b>{ringkas && !buka && <small>{ringkas}</small>}</span><i aria-hidden>{buka ? '▴' : '▾'}</i>
            </button>
            {buka && <div className="lipat-isi">{children}</div>}
        </div>
    );
}
