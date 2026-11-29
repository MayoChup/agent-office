import React from 'react';
import { useApi } from '../../kantor/api';
import { Info } from './InfoI';

interface Peluang { langkah: number; label: string; p: number }
interface Rapat { tgl: string; tersirat: number; ubahBp: number; peluang: Peluang[] }
interface Fed { at: number; sekarang: { efektif: number; dari: number | null; ke: number | null; tgl: string }; rapat: Rapat[]; sumber: string[]; galat?: string }

const id = (x: number, d = 2) => x.toLocaleString('id-ID', { minimumFractionDigits: d, maximumFractionDigits: d });
const tglId = (t: string) => new Date(`${t}T12:00:00Z`).toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
const hariLagi = (t: string) => Math.round((Date.parse(`${t}T00:00:00Z`) - Date.parse(`${new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10)}T00:00:00Z`)) / 86400_000);
const INFO = 'Peluang ini BUKAN ramalan kantor, tapi "taruhan" pasar: dihitung dari harga kontrak berjangka suku bunga The Fed (fed funds futures 30 hari). Kalau harga kontrak bulan depan menyiratkan suku bunga 0,10% lebih rendah dari sekarang, artinya pasar menilai peluang turun 0,25% sekitar 40%.\n\nRapat kedua dan ketiga dihitung kumulatif: dibanding suku bunga SEKARANG, bukan dibanding rapat sebelumnya.\n\nSumber: suku bunga efektif (EFFR) dari New York Fed, harga kontrak CBOT. Diperbarui ±2 jam.';

/** Fed Odds: peluang keputusan suku bunga The Fed menurut pasar berjangka. */
export function FedOdds() {
    const q = useApi<{ fed: Fed }>('/api/kantor/fed-odds', 1_800_000);
    const f = q.data?.fed;
    if (!f) return q.loading ? <section className="sb-card fo"><div className="pg-skel" style={{ height: 120 }} /></section> : null;
    if (!f.rapat.length) return f.galat ? <section className="sb-card fo"><h3 className="fo-judul">Fed Odds</h3><p className="fo-ket">{f.galat}</p></section> : null;
    const [r0, ...lain] = f.rapat;
    const top = Math.max(...r0.peluang.map((p) => p.p));
    const n = hariLagi(r0.tgl);
    const kis = f.sekarang.dari != null && f.sekarang.ke != null ? `${id(f.sekarang.dari)}–${id(f.sekarang.ke)}%` : `${id(f.sekarang.efektif)}%`;
    return (
        <section className="sb-card fo">
            <header className="fo-kepala">
                <div><h3 className="fo-judul">Fed Odds <Info judul="Fed Odds" teks={INFO} /></h3><small>Suku bunga The Fed sekarang {kis} · efektif {id(f.sekarang.efektif)}%</small></div>
                <div className="fo-rapat"><b>{n <= 0 ? 'Hari ini' : n === 1 ? 'Besok' : `${n} hari lagi`}</b><small>Rapat berikutnya {tglId(r0.tgl)}</small></div>
            </header>
            <div className="fo-batang" role="img" aria-label={r0.peluang.filter((p) => p.p > 0).map((p) => `${p.label} ${p.p}%`).join(', ')}>
                {r0.peluang.filter((p) => p.p > 0).map((p) => (
                    <div key={p.langkah} className={`fo-seg ${p.p === top ? 'top' : ''}`} style={{ flexGrow: Math.max(p.p, 8) }}>
                        <b className="mono">{id(p.p, p.p % 1 ? 1 : 0)}%</b><span>{p.label}</span>
                    </div>
                ))}
            </div>
            <p className="fo-kalimat">{kalimat(r0)}</p>
            {lain.length > 0 && (
                <div className="fo-lanjut">
                    <small>Rapat sesudahnya · dibanding suku bunga sekarang</small>
                    {lain.map((r) => {
                        const t = [...r.peluang].sort((a, b) => b.p - a.p)[0];
                        return <div key={r.tgl} className="fo-baris"><span className="mono">{new Date(`${r.tgl}T12:00:00Z`).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })}</span><span>{r.peluang.filter((p) => p.p > 0).map((p) => `${p.label} ${id(p.p, p.p % 1 ? 1 : 0)}%`).join(' · ')}</span><em className="mono">≈{id(r.tersirat)}%</em><i title={`Paling mungkin: ${t.label}`} /></div>;
                    })}
                </div>
            )}
            {f.galat && <p className="fo-ket">{f.galat}</p>}
        </section>
    );
}

function kalimat(r: Rapat) {
    const urut = [...r.peluang].sort((a, b) => b.p - a.p), a = urut[0], b = urut[1];
    const yakin = a.p >= 85 ? 'Pasar hampir yakin' : a.p >= 65 ? 'Pasar condong ke' : 'Pasar masih terbelah:';
    const isi = a.p >= 65 ? `${yakin} The Fed akan ${a.label === 'Tahan' ? 'menahan suku bunga' : a.label.toLowerCase().replace('turun', 'menurunkan suku bunga').replace('naik', 'menaikkan suku bunga')} (${id(a.p, 0)}%).` : `${yakin} ${a.label.toLowerCase()} ${id(a.p, 0)}% vs ${b ? `${b.label.toLowerCase()} ${id(b.p, 0)}%` : ''}.`;
    return `${isi} Kalau hasil rapat berbeda dari perkiraan pasar, saham biasanya bergerak lebih tajam di hari itu.`;
}
