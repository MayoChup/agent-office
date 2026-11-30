import React, { useState } from 'react';
import { useApi } from '../../kantor/api';
import { Info } from './InfoI';

interface Ringkas { n: number; berjalan: number; menang: number | null; rata: number | null; rataSpy: number | null; target: number; stop: number; durasi: number; terbaik: { s: string; pct: number; tgl: string } | null; terburuk: { s: string; pct: number; tgl: string } | null }
interface Rekor { hari: number; semua: Ringkas; kuat: Ringkas; perGaya: Array<Ringkas & { H: number }>; at: number }
const GAYA: Record<number, string> = { 1: 'Scalping ±1', 5: 'Swing pendek ±5', 20: 'Swing ±20', 60: 'Posisi ±60' };
const pct = (x: number | null, d = 1) => (x == null ? '—' : `${x > 0 ? '+' : x < 0 ? '−' : ''}${Math.abs(x).toLocaleString('id-ID', { minimumFractionDigits: d, maximumFractionDigits: d })}%`);
const INFO = 'Hasil NYATA sinyal Beli yang pernah dikeluarkan kantor (bukan uji mundur): tiap sinyal dianggap dibeli di harga penutupan hari sinyal, lalu dicek apakah kena target, kena stop, atau lewat durasi gayanya (profil target Moderat).\n\n"Untung" = hasil akhir di atas 0. "vs S&P" = rata-rata kenaikan S&P 500 di rentang tanggal yang sama dengan tiap posisi. Posisi yang masih berjalan belum dihitung.\n\nHasil masa lalu tidak menjamin hasil berikutnya.';

/** Pita "Rekor sinyal": satu baris hasil nyata sinyal kantor vs S&P; ketuk untuk rincian per gaya. */
export function PitaRekor() {
    const [hari, setHari] = useState(90), [buka, setBuka] = useState(false);
    const q = useApi<Rekor>(`/api/kantor/rekor-sinyal?hari=${hari}`, 1_800_000);
    const r = q.data;
    if (!r || !r.semua.n) return r && !r.semua.n ? <div className="pr-pita kosong">Rekor sinyal: belum ada posisi yang selesai dalam {hari} hari terakhir.</div> : null;
    const a = r.kuat.n >= 5 ? r.kuat : r.semua, nama = r.kuat.n >= 5 ? 'Sinyal Sangat kuat' : 'Sinyal Kuat';
    const unggul = a.rata != null && a.rataSpy != null ? a.rata - a.rataSpy : null;
    return (
        <div className={`pr-pita ${unggul == null ? '' : unggul >= 0 ? 'unggul' : 'kalah'}`}>
            <button className="pr-baris" onClick={() => setBuka(!buka)} aria-expanded={buka}>
                <span className="pr-j">Rekor sinyal</span>
                <span>{nama} · {hari} hari: <b className={(a.menang || 0) >= 50 ? 'up' : 'down'}>{a.menang}% untung</b> · rata-rata <b className={(a.rata || 0) >= 0 ? 'up' : 'down'}>{pct(a.rata)}</b> per posisi · S&P {pct(a.rataSpy)} · {a.n} posisi selesai</span>
                {unggul != null && unggul < 0 && <em>belum mengalahkan pasar — hati-hati</em>}
                <i aria-hidden>{buka ? '▴' : '▾'}</i>
            </button>
            {buka && (
                <div className="pr-rinci">
                    <div className="pr-alat"><div className="seg">{[30, 90, 180].map((h) => <button key={h} className={hari === h ? 'on' : ''} onClick={() => setHari(h)}>{h} hari</button>)}</div><Info judul="Rekor sinyal" teks={INFO} /></div>
                    <table>
                        <thead><tr><th>Gaya</th><th>Selesai</th><th>Untung</th><th>Rata-rata</th><th>S&P</th><th>Target / stop / lewat</th></tr></thead>
                        <tbody>
                            {[{ ...r.semua, H: 0 }, ...r.perGaya].filter((g) => g.n > 0).map((g) => (
                                <tr key={g.H} className={g.H === 0 ? 'semua' : ''}>
                                    <td>{g.H === 0 ? 'Semua gaya' : GAYA[g.H]}</td><td className="mono">{g.n}{g.berjalan ? <small> +{g.berjalan} jalan</small> : null}</td>
                                    <td className={`mono ${(g.menang || 0) >= 50 ? 'up' : 'down'}`}>{g.menang}%</td>
                                    <td className={`mono ${(g.rata || 0) >= 0 ? 'up' : 'down'}`}>{pct(g.rata)}</td><td className="mono">{pct(g.rataSpy)}</td>
                                    <td className="mono">{g.target} / {g.stop} / {g.durasi}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                    <p>{r.semua.terbaik && <>Terbaik: <b className="mono">{r.semua.terbaik.s}</b> <span className="up">{pct(r.semua.terbaik.pct)}</span></>}{r.semua.terburuk && <> · terburuk: <b className="mono">{r.semua.terburuk.s}</b> <span className="down">{pct(r.semua.terburuk.pct)}</span></>} · daftar lengkap di Portofolio → History sinyal.</p>
                </div>
            )}
        </div>
    );
}

/** Label kecil rekor satu gaya (dipakai di judul Top 3 Daily Recap). */
export function RekorGaya({ H }: { H: number }) {
    const q = useApi<Rekor>('/api/kantor/rekor-sinyal?hari=90', 1_800_000);
    const g = q.data?.perGaya.find((x) => x.H === H);
    if (!g || g.n < 3) return null;
    return <small className={`pr-gaya ${(g.rata || 0) >= (g.rataSpy || 0) ? 'up' : 'down'}`} title="Hasil nyata sinyal Beli gaya ini 90 hari terakhir">rekor 90 hari: {g.menang}% untung · {pct(g.rata)} vs S&P {pct(g.rataSpy)}</small>;
}
