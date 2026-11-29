import React, { useState } from 'react';
import { useApi } from '../../kantor/api';
import { Info } from './InfoI';

interface Pos { symbol: string; sektor: string; nilai: number; bobot: number; beta: number | null; volTahunan: number | null }
interface XR {
    total: number; nilaiSaham: number; kasPct: number; betaPorto: number | null; volBulan: number | null; hariTerburuk: { t: string; pct: number } | null; efektif: number; jumlah: number;
    periodeHari: number; cukupData: boolean; posisi: Pos[]; sektor: Array<{ nama: string; bobot: number; saham: string[] }>;
    pasangan: Array<{ a: string; b: string; kor: number }>; skenario: Array<{ spy: number; dampak: number; dampakPct: number; terberat: Array<{ symbol: string; dampak: number }> }>;
    catatan: Array<{ tingkat: 'awas' | 'info' | 'baik'; teks: string }>;
}
const usd = (x: number) => `${x < 0 ? '−' : ''}$${Math.abs(x).toLocaleString('en-US', { maximumFractionDigits: 0 })}`;
const id = (x: number, d = 1) => x.toLocaleString('id-ID', { minimumFractionDigits: d, maximumFractionDigits: d });
// Warna sektor: satu rampa biru dengan langkah terang–gelap (bukan pelangi); kas = abu.
const RAMPA = ['#2f5bd3', '#4f7be6', '#7598ee', '#9bb4f3', '#c0d0f8', '#1f3f99', '#5a6b8f', '#8592ad'];

const INFO = {
    beta: 'Beta = seberapa liar portofolio dibanding pasar (S&P 500). 1 = sama dengan pasar. 1,5 = kalau S&P turun 1%, portofolio rata-rata turun 1,5%. Kas dihitung beta 0.',
    vol: 'Rentang naik-turun yang wajar dalam sebulan biasa (sekitar 2 dari 3 bulan ada di dalam rentang ini), dihitung dari gerak harian 6 bulan terakhir dengan porsi saham sekarang.',
    efektif: 'Diversifikasi sesungguhnya. Kalau porsi saham timpang, 6 saham bisa terasa seperti 2 saham saja. Makin dekat ke jumlah saham asli, makin merata.',
    bareng: 'Korelasi harian 6 bulan terakhir. 1 = selalu bergerak searah, 0 = tidak berhubungan. Di atas 0,7 = bergerak bareng: saat satu jatuh, yang lain biasanya ikut.',
    simulasi: 'Perkiraan kasar: dampak tiap saham = beta saham × penurunan S&P × nilai posisi. Saat panik, saham sering turun lebih dalam dari perkiraan ini.',
};

export function RiskXray() {
    const q = useApi<{ xray: XR | null }>('/api/kantor/risk-xray', 600_000);
    const [sk, setSk] = useState(1);
    const x = q.data?.xray;
    if (q.loading && !q.data) return <section className="sb-card xr"><h3 className="xr-judul">Risk X-Ray</h3><div className="pg-skel" style={{ height: 160 }} /></section>;
    if (q.error) return <section className="sb-card xr"><h3 className="xr-judul">Risk X-Ray</h3><div className="error">{q.error}</div></section>;
    if (!x) return null;
    const s = x.skenario[sk] || x.skenario[0];
    const maksDampak = Math.max(1, ...s.terberat.map((t) => Math.abs(t.dampak)));
    const segmen = [...x.sektor.map((g, i) => ({ nama: g.nama, bobot: g.bobot, warna: RAMPA[i % RAMPA.length], sub: g.saham.join(', ') })), ...(x.kasPct > 0 ? [{ nama: 'Kas', bobot: x.kasPct, warna: 'var(--xr-kas)', sub: '' }] : [])];
    return (
        <section className="sb-card xr">
            <header className="xr-kepala">
                <h3 className="xr-judul">Risk X-Ray</h3>
                <small>Risiko portofolio secara keseluruhan · {x.jumlah} saham · data {x.periodeHari} hari bursa</small>
            </header>

            <div className="xr-angka">
                <div><small>Beta vs S&P 500 <Info teks={INFO.beta} /></small><b className="mono">{x.betaPorto != null ? id(x.betaPorto, 2) : '—'}</b><em>{x.betaPorto == null ? 'data kurang' : x.betaPorto >= 1.3 ? 'lebih liar dari pasar' : x.betaPorto <= 0.8 ? 'lebih tenang dari pasar' : 'sejalan dengan pasar'}</em></div>
                <div><small>Naik-turun wajar / bulan <Info teks={INFO.vol} /></small><b className="mono">{x.volBulan != null ? `±${id(x.volBulan)}%` : '—'}</b><em>{x.volBulan != null ? `±${usd(x.total * x.volBulan / 100).replace('−', '')}` : 'data kurang'}</em></div>
                <div><small>Setara berapa saham <Info teks={INFO.efektif} /></small><b className="mono">{id(x.efektif)}</b><em>dari {x.jumlah} saham yang dipegang</em></div>
                <div><small>Hari terburuk (6 bln)</small><b className="mono">{x.hariTerburuk ? `${id(x.hariTerburuk.pct)}%` : '—'}</b><em>{x.hariTerburuk ? new Date(`${x.hariTerburuk.t}T12:00:00Z`).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' }) : 'porsi sekarang'}</em></div>
            </div>

            {x.catatan.length > 0 && (
                <ul className="xr-catatan">
                    {x.catatan.map((c, i) => <li key={i} className={c.tingkat}><i aria-hidden />{c.teks}</li>)}
                </ul>
            )}

            <div className="xr-grid">
                <div className="xr-blok">
                    <h4>Porsi per sektor</h4>
                    <div className="xr-batang" role="img" aria-label={segmen.map((g) => `${g.nama} ${g.bobot}%`).join(', ')}>
                        {segmen.map((g) => <span key={g.nama} style={{ width: `${g.bobot}%`, background: g.warna }} title={`${g.nama} ${g.bobot}%`} />)}
                    </div>
                    <ul className="xr-legenda">
                        {segmen.map((g) => <li key={g.nama}><i style={{ background: g.warna }} /><span>{g.nama}{g.sub && <small>{g.sub}</small>}</span><b className="mono">{id(g.bobot)}%</b></li>)}
                    </ul>
                </div>

                <div className="xr-blok">
                    <h4>Kalau S&P 500 turun… <Info teks={INFO.simulasi} /></h4>
                    <div className="seg xr-seg">{x.skenario.map((z, i) => <button key={z.spy} className={sk === i ? 'on' : ''} onClick={() => setSk(i)}>{z.spy}%</button>)}</div>
                    <div className="xr-dampak"><b className="mono down">{usd(s.dampak)}</b><span className="mono down">{id(s.dampakPct)}%</span><small>perkiraan nilai portofolio yang hilang</small></div>
                    <div className="xr-seret">
                        <small>Paling menyeret</small>
                        {s.terberat.map((t) => (
                            <div key={t.symbol} className="xr-seret-b"><b className="mono">{t.symbol}</b><span><i style={{ width: `${(Math.abs(t.dampak) / maksDampak) * 100}%` }} /></span><em className="mono">{usd(t.dampak)}</em></div>
                        ))}
                    </div>
                </div>
            </div>

            {x.pasangan.length > 0 && (
                <div className="xr-blok">
                    <h4>Bergerak bareng <Info teks={INFO.bareng} /></h4>
                    <div className="xr-pasang">
                        {x.pasangan.slice(0, 6).map((p) => (
                            <div key={`${p.a}-${p.b}`} className={`xr-pasang-b ${p.kor >= 0.7 ? 'tinggi' : ''}`}>
                                <b className="mono">{p.a} · {p.b}</b>
                                <span><i style={{ width: `${Math.max(0, p.kor) * 100}%` }} /></span>
                                <em className="mono">{id(p.kor, 2)}</em>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            <details className="xr-rinci">
                <summary>Rincian per saham</summary>
                <table>
                    <thead><tr><th>Saham</th><th>Porsi</th><th>Beta</th><th>Gerak / tahun</th></tr></thead>
                    <tbody>{x.posisi.map((p) => <tr key={p.symbol}><td><b className="mono">{p.symbol}</b><small>{p.sektor}</small></td><td className="mono">{id(p.bobot)}%</td><td className="mono">{p.beta != null ? id(p.beta, 2) : '—'}</td><td className="mono">{p.volTahunan != null ? `±${id(p.volTahunan, 0)}%` : '—'}</td></tr>)}</tbody>
                </table>
            </details>
        </section>
    );
}
