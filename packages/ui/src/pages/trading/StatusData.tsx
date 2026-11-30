import React from 'react';
import { useApi } from '../../kantor/api';

interface Sumber { nama: string; ok: number; gagal: number; terakhirOk: number | null; terakhirGagal: number | null; pesan: string | null }
interface Data { sekarang: number; sumber: Sumber[]; data: Array<{ nama: string; at: number | null; galat?: string | null }>; sibuk: string | null }

/** Sumber data luar → fitur yang memakainya (supaya kalau ada yang mati, jelas apa yang terdampak). */
const PAKAI: Record<string, string> = {
    SEC: 'Arus kas (utama), tanggal laporan laba, orang dalam, fundamental cadangan',
    Nasdaq: 'Fundamental, arus kas (cadangan), Earnings Pulse, Short Pressure, kalender laba',
    Yahoo: 'Harga & grafik, Fed Odds (kontrak berjangka), harga portofolio',
    'Yahoo (curl)': 'Cadangan Yahoo bila jalur utama diblokir',
    CNBC: 'Harga & grafik (cadangan)',
    'NY Fed': 'Fed Odds (suku bunga efektif)',
};
const lalu = (t: number | null, kini: number) => {
    if (!t) return 'belum pernah';
    const m = Math.round((kini - t) / 60000);
    return m < 1 ? 'baru saja' : m < 60 ? `${m} menit lalu` : m < 48 * 60 ? `${Math.round(m / 60)} jam lalu` : `${Math.round(m / 1440)} hari lalu`;
};

/** Halaman Status data: sumber mana yang jalan, kapan terakhir berhasil, dan mana yang gagal. */
export function StatusData() {
    const q = useApi<Data>('/api/kantor/status-data', 60_000);
    const d = q.data;
    if (q.error) return <div className="error">Gagal memuat: {q.error}</div>;
    if (!d) return <div className="pg-skel" style={{ height: 300 }} />;
    const kondisi = (x: Sumber) => (!x.terakhirOk && x.terakhirGagal ? 'mati' : x.terakhirGagal && x.terakhirOk && x.terakhirGagal > x.terakhirOk ? 'gagal' : x.terakhirOk && d.sekarang - x.terakhirOk > 26 * 3600_000 ? 'lama' : 'ok');
    const urut = [...d.sumber].sort((a, b) => ['mati', 'gagal', 'lama', 'ok'].indexOf(kondisi(a)) - ['mati', 'gagal', 'lama', 'ok'].indexOf(kondisi(b)));
    const bermasalah = urut.filter((x) => kondisi(x) === 'mati' || kondisi(x) === 'gagal').length;
    const LABEL = { ok: 'Jalan', lama: 'Jarang dipakai', gagal: 'Gagal terakhir', mati: 'Tidak bisa diakses' } as const;
    return (
        <>
            <section className="sb-hero row-hero"><div><h1>Status data</h1><p>Sumber data luar yang dipakai kantor: mana yang jalan, kapan terakhir berhasil, dan mana yang gagal. Kalau ada yang merah, fitur di kolom "dipakai untuk" bisa kosong atau memakai cadangan.</p></div></section>
            <section className={`sb-card sd-ringkas ${bermasalah ? 'buruk' : 'baik'}`}>
                <b>{bermasalah ? `${bermasalah} sumber bermasalah` : 'Semua sumber yang tercatat berjalan'}</b>
                <span>{d.sumber.length ? `${d.sumber.length} sumber tercatat sejak server berjalan` : 'Belum ada catatan — sumber dicatat saat pertama dipakai.'}{d.sibuk ? ` · sedang: ${d.sibuk}` : ''}</span>
            </section>
            <section className="sb-card sdt">
                <h3>Sumber luar</h3>
                <div className="sdt-gulir">
                    <table>
                        <thead><tr><th>Sumber</th><th>Status</th><th>Terakhir berhasil</th><th>Terakhir gagal</th><th>Dipakai untuk</th></tr></thead>
                        <tbody>{urut.map((x) => { const k = kondisi(x); return (
                            <tr key={x.nama}>
                                <td><b>{x.nama}</b><small>{x.ok} ok · {x.gagal} gagal</small></td>
                                <td><span className={`sdt-st ${k}`}><i />{LABEL[k]}</span></td>
                                <td>{lalu(x.terakhirOk, d.sekarang)}</td>
                                <td>{x.terakhirGagal ? <>{lalu(x.terakhirGagal, d.sekarang)}{x.pesan && <small>{x.pesan}</small>}</> : '—'}</td>
                                <td className="sdt-pakai">{PAKAI[x.nama] || '—'}</td>
                            </tr>
                        ); })}</tbody>
                    </table>
                </div>
            </section>
            <section className="sb-card sdt">
                <h3>Umur data kantor</h3>
                <div className="sdt-umur">{d.data.map((x) => { const jam = x.at ? (d.sekarang - x.at) / 3600_000 : null; const k = x.galat ? 'gagal' : jam == null ? 'mati' : jam > 30 ? 'lama' : 'ok'; return (
                    <div key={x.nama}><span className={`sdt-st ${k}`}><i /></span><b>{x.nama}</b><span>{x.at ? `diperbarui ${lalu(x.at, d.sekarang)}` : 'belum ada'}</span>{x.galat && <small>{x.galat}</small>}</div>
                ); })}</div>
            </section>
        </>
    );
}
