import React, { useEffect, useState } from 'react';
import { useApi } from '../../kantor/api';
import { apiGet } from '../../kantor/connection';
import { Info } from './InfoI';

interface Titik { tgl: string; short: number; hariTutup: number | null }
interface SP { s: string; tgl: string | null; short: number | null; persen: number | null; hariTutup: number | null; ubah: number | null; tingkat: 'rendah' | 'sedang' | 'tinggi' | 'sangat tinggi' | null; squeeze: boolean; alasanSqueeze: string[]; riwayat: Titik[]; catatan?: string }

const id = (x: number, d = 1) => x.toLocaleString('id-ID', { minimumFractionDigits: d, maximumFractionDigits: d });
const jt = (x: number) => (x >= 1e9 ? `${id(x / 1e9, 2)} M` : `${id(x / 1e6, 1)} jt`);
const tgl = (t: string) => new Date(`${t}T12:00:00Z`).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
const INFO = 'Short interest = jumlah saham yang sedang "dipertaruhkan turun": dipinjam, dijual sekarang, dan harus dibeli kembali nanti.\n\nPersen dihitung terhadap total saham beredar. Di bawah 5% = biasa. 10–20% = banyak yang pesimis. Di atas 20% = sangat tinggi.\n\n"Hari untuk menutup" = berapa hari perdagangan (dengan volume rata-rata) yang dibutuhkan kalau semua pelaku short membeli kembali. Makin lama, makin besar dorongan naiknya kalau mereka terpaksa menutup bersamaan (short squeeze).\n\nData FINRA via Nasdaq, diperbarui ±2× sebulan — gambaran umum, bukan angka real-time.';

/** Short Pressure di tab Whales. */
export function ShortPressure({ s }: { s: string }) {
    const q = useApi<{ short: SP }>(`/api/kantor/short/${encodeURIComponent(s)}`, 0);
    const p = q.data?.short;
    if (q.loading && !p) return <section className="sb-card sp"><h3 className="sp-judul">Short Pressure</h3><div className="pg-skel" style={{ height: 120 }} /></section>;
    if (q.error || !p) return null;
    if (!p.short) return <section className="sb-card sp"><h3 className="sp-judul">Short Pressure <Info judul="Short Pressure" teks={INFO} /></h3><p className="sp-kosong">{p.catatan || 'Data belum tersedia.'}</p></section>;
    const maks = Math.max(...p.riwayat.map((r) => r.short), 1);
    const posisiGauge = p.persen != null ? Math.min(100, (p.persen / 30) * 100) : 0;
    return (
        <section className="sb-card sp">
            <header className="sp-kepala">
                <h3 className="sp-judul">Short Pressure <Info judul="Short Pressure" teks={INFO} /></h3>
                <small>Laporan per {p.tgl ? tgl(p.tgl) : '—'} · FINRA via Nasdaq</small>
            </header>
            <div className="sp-utama">
                <div className="sp-besar">
                    <b className="mono">{p.persen != null ? `${id(p.persen)}%` : jt(p.short)}</b>
                    <span>{p.persen != null ? 'saham sedang di-short' : 'lembar di-short'}</span>
                    {p.tingkat && <em className={`sp-tingkat t-${p.tingkat.replace(' ', '-')}`}>{p.tingkat}</em>}
                </div>
                {p.persen != null && (
                    <div className="sp-gauge" aria-hidden>
                        <div className="sp-gauge-bar"><span className="z1" /><span className="z2" /><span className="z3" /><span className="z4" /><i style={{ left: `${posisiGauge}%` }} /></div>
                        <div className="sp-gauge-l mono"><span>0</span><span>5%</span><span>10%</span><span>20%</span><span>30%+</span></div>
                    </div>
                )}
            </div>
            <div className="sp-angka">
                <div><small>Hari untuk menutup</small><b className="mono">{p.hariTutup != null ? `±${id(p.hariTutup)}` : '—'}</b><em>hari perdagangan</em></div>
                <div><small>Dibanding laporan sebelumnya</small><b className={`mono ${p.ubah == null ? '' : p.ubah > 0 ? 'down' : 'up'}`}>{p.ubah != null ? `${p.ubah > 0 ? '+' : '−'}${id(Math.abs(p.ubah))}%` : '—'}</b><em>{p.ubah == null ? '' : p.ubah > 0 ? 'makin banyak yang bertaruh turun' : 'pelaku short mulai mundur'}</em></div>
                <div><small>Jumlah lembar</small><b className="mono">{jt(p.short)}</b><em>lembar di-short</em></div>
            </div>
            {p.squeeze && (
                <div className="sp-squeeze">
                    <b>Potensi short squeeze</b>
                    <span>{p.alasanSqueeze.join(' · ')}. Kalau harga terus naik, pelaku short bisa terpaksa membeli kembali bersamaan dan mendorong harga makin kencang. Pola ini bisa berbalik cepat — bukan saran beli.</span>
                </div>
            )}
            {p.riwayat.length > 1 && (
                <div className="sp-tren">
                    <small>Jumlah short ±6 bulan</small>
                    <div className="sp-tren-bar" role="img" aria-label={p.riwayat.map((r) => `${tgl(r.tgl)} ${jt(r.short)}`).join(', ')}>
                        {p.riwayat.map((r, i) => <div key={r.tgl} title={`${tgl(r.tgl)}: ${jt(r.short)} lembar`}><i className={i === p.riwayat.length - 1 ? 'kini' : ''} style={{ height: `${(r.short / maks) * 100}%` }} /><span className="mono">{i === 0 || i === p.riwayat.length - 1 ? tgl(r.tgl) : ''}</span></div>)}
                    </div>
                </div>
            )}
            <p className="sp-kalimat">{kalimat(p)}</p>
        </section>
    );
}

function kalimat(p: SP) {
    if (p.persen == null) return '';
    const dasar = p.persen < 5 ? `Hanya ${id(p.persen)}% saham yang di-short — normal, tidak ada taruhan turun yang besar.` : p.persen < 10 ? `${id(p.persen)}% saham di-short: ada kelompok yang pesimis, tapi belum ekstrem.` : `${id(p.persen)}% saham di-short: banyak pemain besar bertaruh harganya turun. Hati-hati, tapi ini juga bahan bakar kalau ada kabar bagus.`;
    const arah = p.ubah == null ? '' : p.ubah >= 10 ? ' Jumlahnya naik cukup tajam dari laporan sebelumnya.' : p.ubah <= -10 ? ' Jumlahnya turun dari laporan sebelumnya — sebagian pelaku short sudah menutup posisi.' : '';
    return dasar + arah;
}

/** Tanda kecil "Squeeze?" di kartu sinyal (dari cache server, diperbarui ±6 jam). */
let cache: Record<string, string[]> | null = null; let muat: Promise<void> | null = null;
const dengar = new Set<() => void>();
export function TandaSqueeze({ s }: { s: string }) {
    const [, setV] = useState(0);
    useEffect(() => {
        const f = () => setV((x) => x + 1); dengar.add(f);
        if (!muat) muat = apiGet<{ saham: Record<string, string[]> }>('/api/kantor/short-squeeze').then((r) => { cache = r.saham || {}; dengar.forEach((g) => g()); }).catch(() => { muat = null; });
        return () => { dengar.delete(f); };
    }, []);
    const a = cache?.[s]; if (!a) return null;
    return <span className="sp-tanda" title={`Potensi short squeeze: ${a.join(', ')}`}>Short squeeze?</span>;
}
