import { naikL, turunL } from '../../kantor/label';
import React from 'react';
import { useApi } from '../../kantor/api';
import { eventBus } from '../../events';
import { Info } from './InfoI';

interface Kolom { k: string; label: string; arah: 1 | -1 | 0; format: 'pct' | 'x' | 'usdB' | 'rasio'; info: string }
interface Baris { s: string; nama: string; utama: boolean; sinyal: string | null; nilai: Record<string, number | null> }
interface H2H { s: string; kelompok: string; kolom: Kolom[]; baris: Baris[]; peringkat: Record<string, Record<string, number>>; median: Record<string, number | null>; sorot: Array<{ baik: boolean; teks: string }> }

const id = (x: number, d = 1) => x.toLocaleString('id-ID', { minimumFractionDigits: d, maximumFractionDigits: d });
function fmt(v: number | null, f: Kolom['format']) {
    if (v == null) return '—';
    if (f === 'pct') return `${v > 0 ? '+' : v < 0 ? '−' : ''}${id(Math.abs(v), Math.abs(v) >= 100 ? 0 : 1)}%`;
    if (f === 'x') return `${id(v, v >= 100 ? 0 : 1)}×`;
    if (f === 'rasio') return id(v, 2);
    return v >= 1e6 ? `$${id(v / 1e6, 2)} T` : v >= 1e3 ? `$${id(v / 1e3, 0)} M` : `$${id(v, 0)} jt`;
}
const kelasSinyal = (l: string | null) => (!l ? '' : naikL(l) ? 'up' : turunL(l) ? 'down' : '');

/** Head to Head: tabel satu saham vs pesaing terdekat di industrinya. Terbaik per kolom ditandai, sel saham utama disorot. */
export function HeadToHead({ s }: { s: string }) {
    const q = useApi<{ h2h: H2H | null }>(`/api/kantor/head-to-head/${encodeURIComponent(s)}`, 0);
    const h = q.data?.h2h;
    if (q.loading && !q.data) return <section className="sb-card h2h"><h3 className="h2h-judul">Head to Head</h3><div className="pg-skel" style={{ height: 200 }} /></section>;
    if (q.error || !h || h.baris.length < 2) return null;
    const buka = (x: string) => { if (x !== s) eventBus.dispatchEvent(new CustomEvent('buka-saham', { detail: { s: x } })); };
    const tanda = (k: string, x: string) => { const p = h.peringkat[k]; if (!p || !p[x]) return ''; const N = Object.keys(p).length; return N < 3 ? '' : p[x] === 1 ? 'terbaik' : p[x] === N ? 'terburuk' : ''; };
    return (
        <section className="sb-card h2h">
            <header className="h2h-kepala">
                <h3 className="h2h-judul">Head to Head <Info judul="Head to Head" teks={`${s} dibanding ${h.baris.length - 1} pesaing di ${h.kelompok} dengan ukuran paling mirip.\n\nTitik hijau = terbaik di kolom itu, titik merah = terburuk. Baris "Median" = nilai tengah kelompok ini.\n\n${h.kolom.filter((c) => c.arah).map((c) => `${c.label}: ${c.info}`).join('\n')}`} /></h3>
                <small>{s} vs {h.baris.length - 1} pesaing · {h.kelompok}</small>
            </header>
            {h.sorot.length > 0 && <ul className="h2h-sorot">{h.sorot.map((x, i) => <li key={i} className={x.baik ? 'baik' : 'awas'}><i aria-hidden />{x.teks}</li>)}</ul>}
            <div className="h2h-gulir">
                <table>
                    <thead><tr><th>Saham</th>{h.kolom.map((c) => <th key={c.k} title={c.info}>{c.label}</th>)}<th>Sinyal</th></tr></thead>
                    <tbody>
                        {h.baris.map((r) => (
                            <tr key={r.s} className={r.utama ? 'utama' : ''} onClick={() => buka(r.s)} style={{ cursor: r.utama ? 'default' : 'pointer' }}>
                                <td><b className="mono">{r.s}</b><small>{r.nama}</small></td>
                                {h.kolom.map((c) => { const t = tanda(c.k, r.s); return <td key={c.k} className={`mono ${t}`}>{t && <i aria-label={t} />}{fmt(r.nilai[c.k], c.format)}</td>; })}
                                <td className={kelasSinyal(r.sinyal)}>{r.sinyal || '—'}</td>
                            </tr>
                        ))}
                        <tr className="median"><td>Median</td>{h.kolom.map((c) => <td key={c.k} className="mono">{fmt(h.median[c.k], c.format)}</td>)}<td /></tr>
                    </tbody>
                </table>
            </div>
            <small className="h2h-ket">Ketuk baris pesaing untuk membuka halamannya. Di HP, geser tabel ke samping untuk kolom lain. Data fundamental dari laporan resmi terakhir.</small>
        </section>
    );
}
