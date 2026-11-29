import React from 'react';
import { useApi } from '../../kantor/api';
import { Info } from './InfoI';

interface Kuartal { tgl: string; reaksi: number | null; lanjut5: number | null; eps: number | null; perkiraan: number | null; kejutan: number | null }
interface Pulse {
    s: string; at: number; berikut: { tgl: string; waktu: string; hari: number } | null; kuartal: Kuartal[];
    ringkas: { n: number; rataGerak: number | null; rataArah: number | null; naik: number; terbesar: number | null; beat: number; nBeat: number; rataLanjut: number | null };
    sumber: string[]; catatan?: string;
}
const id = (x: number, d = 1) => x.toLocaleString('id-ID', { minimumFractionDigits: d, maximumFractionDigits: d });
const pct = (x: number | null, d = 1) => (x == null ? '—' : `${x > 0 ? '+' : x < 0 ? '−' : ''}${id(Math.abs(x), d)}%`);
const bln = (t: string) => new Date(`${t}T12:00:00Z`).toLocaleDateString('id-ID', { month: 'short', year: '2-digit' });
const tglPanjang = (t: string) => new Date(`${t}T12:00:00Z`).toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric', month: 'short' });
const waktuId = (w: string) => (/before|pre/i.test(w) ? 'sebelum bursa buka' : /after|post/i.test(w) ? 'sesudah bursa tutup' : '');
const INFO = 'Reaksi = perubahan harga dari penutupan sehari sebelum laporan sampai penutupan sehari sesudahnya (2 hari, supaya laporan pagi maupun sore sama-sama tertangkap). "Sesudahnya" = gerak 5 hari bursa berikutnya.\n\nMelebihi perkiraan = laba per saham (EPS) di atas rata-rata perkiraan analis.\n\nTanggal laporan dari SEC (8-K item 2.02), EPS & perkiraan dari Nasdaq.';

/** Earnings Pulse: reaksi harga di 8 laporan laba terakhir + hitung mundur ke laporan berikutnya. */
export function EarningsPulse({ s }: { s: string }) {
    const q = useApi<{ pulse: Pulse }>(`/api/kantor/earnings-pulse/${encodeURIComponent(s)}`, 0);
    const p = q.data?.pulse;
    if (q.loading && !p) return <section className="sb-card ep"><h3 className="ep-judul">Earnings Pulse</h3><div className="pg-skel" style={{ height: 180 }} /></section>;
    if (q.error) return <section className="sb-card ep"><h3 className="ep-judul">Earnings Pulse</h3><div className="error">{q.error}</div></section>;
    if (!p) return null;
    const r = p.ringkas;
    const urut = [...p.kuartal].reverse(); // lama → baru
    const maks = Math.max(4, ...urut.map((k) => Math.abs(k.reaksi || 0)));
    const b = p.berikut;
    return (
        <section className="sb-card ep">
            <header className="ep-kepala">
                <div><h3 className="ep-judul">Earnings Pulse <Info judul="Earnings Pulse" teks={INFO} /></h3><small>Bagaimana harga {s} bereaksi di sekitar laporan laba</small></div>
                {b && b.hari >= 0 && (
                    <div className={`ep-mundur ${b.hari <= 7 ? 'dekat' : ''}`}>
                        <b className="mono">{b.hari === 0 ? 'Hari ini' : b.hari === 1 ? 'Besok' : `${b.hari} hari lagi`}</b>
                        <small>Laporan berikutnya {tglPanjang(b.tgl)}{waktuId(b.waktu) ? `, ${waktuId(b.waktu)}` : ''}</small>
                    </div>
                )}
            </header>
            {p.catatan && !p.kuartal.length ? <p className="ep-kosong">{p.catatan}</p> : (
                <>
                    <div className="ep-angka">
                        <div><small>Rata-rata gerak</small><b className="mono">{r.rataGerak != null ? `±${id(r.rataGerak)}%` : '—'}</b><em>dalam 2 hari sekitar laporan</em></div>
                        <div><small>Arah sesudah laporan</small><b className="mono">{r.naik}<span>/{r.n}</span></b><em>kali naik</em></div>
                        <div><small>Melebihi perkiraan</small><b className="mono">{r.nBeat ? <>{r.beat}<span>/{r.nBeat}</span></> : '—'}</b><em>{r.nBeat ? 'laporan terakhir' : 'data perkiraan belum ada'}</em></div>
                        <div><small>Gerak terbesar</small><b className={`mono ${(r.terbesar || 0) >= 0 ? 'up' : 'down'}`}>{pct(r.terbesar)}</b><em>dalam {r.n} laporan</em></div>
                    </div>
                    <p className="ep-kalimat">{kalimat(p)}</p>
                    <div className="ep-grafik" role="img" aria-label={urut.map((k) => `${bln(k.tgl)} ${pct(k.reaksi)}`).join(', ')}>
                        {urut.map((k) => {
                            const v = k.reaksi || 0, h = (Math.abs(v) / maks) * 50;
                            return (
                                <div key={k.tgl} className="ep-kol">
                                    <div className="ep-atas">{v > 0 && <><span className="mono up">{pct(v)}</span><i className="up" style={{ height: `${h}%` }} /></>}</div>
                                    <div className="ep-bawah">{v < 0 && <><i className="down" style={{ height: `${h}%` }} /><span className="mono down">{pct(v)}</span></>}</div>
                                    <small className="mono">{bln(k.tgl).split(' ')[0]}<br />'{k.tgl.slice(2, 4)}</small>
                                    {k.kejutan != null ? <em className={k.kejutan > 0 ? 'beat' : 'miss'} title={`EPS ${k.kejutan > 0 ? 'melebihi' : 'di bawah'} perkiraan ${pct(k.kejutan)}`}>{k.kejutan > 0 ? 'beat' : 'miss'}</em> : <em />}
                                </div>
                            );
                        })}
                    </div>
                    <details className="ep-rinci">
                        <summary>Rincian per laporan</summary>
                        <table>
                            <thead><tr><th>Tanggal</th><th>EPS</th><th>Perkiraan</th><th>Kejutan</th><th>Reaksi</th><th>5 hari sesudahnya</th></tr></thead>
                            <tbody>{p.kuartal.map((k) => (
                                <tr key={k.tgl}><td className="mono">{new Date(`${k.tgl}T12:00:00Z`).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })}</td>
                                    <td className="mono">{k.eps != null ? `$${id(k.eps, 2)}` : '—'}</td><td className="mono">{k.perkiraan != null ? `$${id(k.perkiraan, 2)}` : '—'}</td>
                                    <td className={`mono ${(k.kejutan || 0) > 0 ? 'up' : (k.kejutan || 0) < 0 ? 'down' : ''}`}>{pct(k.kejutan)}</td>
                                    <td className={`mono ${(k.reaksi || 0) >= 0 ? 'up' : 'down'}`}>{pct(k.reaksi)}</td><td className="mono">{pct(k.lanjut5)}</td></tr>
                            ))}</tbody>
                        </table>
                    </details>
                    <small className="ep-sumber">Sumber: {p.sumber.join(', ') || '—'} · data lampau, bukan jaminan reaksi berikutnya</small>
                </>
            )}
        </section>
    );
}

/** Satu kalimat awam yang merangkum pola. */
function kalimat(p: Pulse) {
    const r = p.ringkas; if (!r.n || r.rataGerak == null) return '';
    const arah = r.naik >= r.n * 0.75 ? `cenderung naik (${r.naik} dari ${r.n} kali)` : r.naik <= r.n * 0.25 ? `cenderung turun (${r.n - r.naik} dari ${r.n} kali)` : `tidak punya arah tetap (naik ${r.naik}, turun ${r.n - r.naik})`;
    const liar = r.rataGerak >= 8 ? 'Ini termasuk liar — ' : r.rataGerak <= 3 ? 'Ini termasuk tenang — ' : '';
    const beat = r.nBeat && r.beat === r.nBeat ? ' Menariknya, laba selalu melebihi perkiraan, tapi harga tetap tidak selalu naik: pasar sering sudah "memasang harga" lebih dulu.' : '';
    return `Di ${r.n} laporan terakhir, harga rata-rata bergerak ±${id(r.rataGerak)}% dalam 2 hari dan ${arah}. ${liar}${liar ? 'pertimbangkan ukuran posisi lebih kecil menjelang laporan.' : 'Pertimbangkan ukuran posisi menjelang laporan.'}${beat}`;
}
