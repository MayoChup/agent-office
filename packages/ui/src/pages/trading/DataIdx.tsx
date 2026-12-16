import React from 'react';
import { Ikon } from '../../components/Ikon';

export interface StatusIdx {
    saham: number; adaHarga: number; tanggalTerakhir: string; targetTanggal: string; fund: number; hariAsing: number;
    hargaAt: number; fundAt: number; asingAt: number; tugasAt: number; ringkas: string; galat: string; asingGagal: string; periode?: string;
}
const tgl = (t: string) => (t ? new Date(`${t}T12:00:00Z`).toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric', month: 'short' }) : '–');
const kapan = (ms: number) => (ms ? new Date(ms).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'belum pernah');

/** Ringkas di atas halaman IDX: muncul hanya kalau data belum lengkap / tertinggal. */
export function PitaIdx({ st }: { st?: StatusIdx | null }) {
    if (!st) return null;
    const belum = st.adaHarga < Math.min(10, st.saham);
    const tertinggal = !belum && st.tanggalTerakhir && st.tanggalTerakhir < st.targetTanggal;
    if (!belum && !tertinggal) return null;
    return (
        <div className={`hz-bukti ${belum ? 'warn' : ''}`} style={{ margin: '0 0 12px' }}>
            <Ikon e={belum ? '💻' : '🕑'} />
            <span>{belum
                ? <>Data saham IDX dikumpulkan oleh <b>Agen Studio di laptop</b> (server kantor diblokir sumber data IDX). Nyalakan laptop sebentar — pengambilan pertama ±15–30 menit, lalu halaman ini terisi sendiri.</>
                : <>Data IDX terakhir <b>{tgl(st.tanggalTerakhir)}</b>. Data {tgl(st.targetTanggal)} diambil otomatis begitu laptop dengan Agen Studio menyala.</>}</span>
        </div>
    );
}

/** Tab "Data IDX": isi data yang sudah terkumpul dari laptop. */
export function DataIdxView({ st }: { st?: StatusIdx | null }) {
    if (!st) return <div className="fin-empty">Memuat status data IDX…</div>;
    const baris: Array<[string, string, string]> = [
        ['Daftar saham', st.periode || 'IDX80', `${st.saham} saham`],
        ['Harga harian', `${st.adaHarga}/${st.saham} saham`, st.tanggalTerakhir ? `sampai ${tgl(st.tanggalTerakhir)}` : 'belum ada'],
        ['Laporan keuangan', `${st.fund}/${st.saham} saham`, `diambil ${kapan(st.fundAt)}`],
        ['Aliran asing', `${st.hariAsing} hari bursa`, st.asingGagal || `diambil ${kapan(st.asingAt)}`],
        ['Kiriman terakhir laptop', kapan(st.tugasAt), st.ringkas || '–']
    ];
    return (
        <section className="sb-card">
            <div className="sd-h"><h3><Ikon e="🇮🇩" /> Data saham IDX</h3></div>
            <p className="sb-note">Server kantor diblokir Yahoo (HTTP 429) dan situs IDX (HTTP 403), jadi datanya diambil <b>Agen Studio di laptop</b> lewat internet rumah, lalu dikirim ke kantor. Data IDX hanya berubah sekali sehari setelah bursa tutup, jadi cukup laptop menyala sebentar tiap hari — hari yang terlewat dikejar otomatis.</p>
            <table className="sb-tabel">
                <tbody>{baris.map(([a, b, c]) => <tr key={a}><td>{a}</td><td className="mono">{b}</td><td>{c}</td></tr>)}</tbody>
            </table>
            {st.galat && <div className="error" style={{ marginTop: 10 }}><Ikon e="⚠" /> {st.galat}</div>}
            <p className="sb-note">Aturan bursa yang dipakai: 1 lot = 100 lembar, fraksi harga Rp1/2/5/10/25 sesuai rentang harga, batas ARA/ARB per tanggal (ARB 7% sampai 31 Des 2026, simetris dengan ARA mulai 1 Jan 2027). Prediksi statistik, bukan saran beli/jual.</p>
        </section>
    );
}
