import React from 'react';
import { useApi } from '../../kantor/api';
import { Ikon } from '../../components/Ikon';

interface Aturan { lot: number; fraksi: number | null; ara?: number; arb?: number; araKet?: string; arbKet?: string; sumber?: string }
const rp = (n?: number | null) => (n == null ? '–' : `Rp${Math.round(n).toLocaleString('id-ID')}`);
/** Kartu aturan Bursa Efek Indonesia untuk satu saham: lot, fraksi harga, batas ARA/ARB hari ini, target/stop dibulatkan ke fraksi. */
export function AturanIdx({ harga, target, stop }: { harga: number; target?: number | null; stop?: number | null }) {
    const a = useApi<Aturan>(`/api/kantor/idx/aturan?harga=${encodeURIComponent(String(harga))}`, 3600_000).data;
    if (!a) return null;
    const bulat = (x: number | null | undefined, arah: 'bawah' | 'atas') => (x == null || !a.fraksi ? null : (arah === 'bawah' ? Math.floor : Math.ceil)(x / a.fraksi) * a.fraksi);
    return (
        <section className="sb-card">
            <div className="sd-h"><h3><Ikon e="🇮🇩" /> Aturan bursa (BEI)</h3></div>
            <div className="sim-kronos">
                <div><small>1 lot</small><b className="mono">{a.lot} lembar = {rp(harga * a.lot)}</b></div>
                <div><small>Fraksi harga</small><b className="mono">{rp(a.fraksi)}</b></div>
                <div><small>Batas naik hari ini (ARA {a.araKet})</small><b className="mono up">{rp(a.ara)}</b></div>
                <div><small>Batas turun hari ini (ARB {a.arbKet})</small><b className="mono down">{rp(a.arb)}</b></div>
            </div>
            {(target || stop) && <p className="sb-note">Harga yang bisa dipasang (dibulatkan ke fraksi): target {rp(bulat(target, 'bawah'))} · stop {rp(bulat(stop, 'atas'))}.</p>}
            <p className="sb-note">Batas ARA/ARB dihitung dari harga penutupan terakhir. Sumber aturan: {a.sumber || 'BEI'}.</p>
        </section>
    );
}
