import { apiPost } from '../../kantor/connection';
import { PerangkatRender } from '../sosmed/StudioVideo';
import React, { useState } from 'react';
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
            <LaptopIdx st={st} />
            <p className="sb-note">Aturan bursa yang dipakai: 1 lot = 100 lembar, fraksi harga Rp1/2/5/10/25 sesuai rentang harga, batas ARA/ARB per tanggal (ARB 7% sampai 31 Des 2026, simetris dengan ARA mulai 1 Jan 2027). Prediksi statistik, bukan saran beli/jual.</p>
        </section>
    );
}

/** Status laptop Agen Studio untuk pengumpulan IDX + cara memasangnya bila belum ada. */
function LaptopIdx({ st }: { st: StatusIdx }) {
    const x = st as any; const agen: Array<{ nama: string; online: boolean; versi: string; sibuk: boolean }> = x.agen || [];
    const [pasang, setPasang] = useState(false); const [pesan, setPesan] = useState('');
    const siap = agen.find((w) => w.online && w.versi >= '1.3.0'), lama = agen.find((w) => w.online && !(w.versi >= '1.3.0'));
    const t = x.tugasIdx as { status: string; galat: string; dibuat: number; selesai: number; langkah: string } | null;
    const status = siap ? (t && ['antre', 'jalan'].includes(t.status) ? `Sedang mengumpulkan data${t.langkah ? ` — ${t.langkah}` : ''}` : `Menyala (versi ${siap.versi}) — tugas dikirim paling lambat 5 menit`)
        : lama ? `Menyala tapi versi ${lama.versi || 'lama'} — sedang memperbarui diri ke ${x.versiAgen || '1.3.0'}, tunggu ±3 menit`
            : agen.length ? 'Tidak menyala — buka laptop dan pastikan Agen Studio berjalan' : 'Belum ada laptop yang tersambung';
    return (
        <div className="kn-laptop">
            <table className="sb-tabel"><tbody>
                <tr><td>Laptop Agen Studio</td><td>{agen.length ? agen.map((w) => <span key={w.nama} style={{ marginRight: 12 }}><span className={`sv-dot ${w.online ? 'on' : ''}`} aria-hidden /> {w.nama}{w.versi ? ` · ${w.versi}` : ''}</span>) : '—'}</td><td>{status}</td></tr>
                {t && <tr><td>Tugas IDX terakhir</td><td className="mono">{t.status}</td><td>{t.galat || (t.selesai ? new Date(t.selesai).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' }) : '')}</td></tr>}
            </tbody></table>
            <TombolAmbilIdx />
            {!siap && !lama && <>
                <button className="btn small" onClick={() => setPasang(!pasang)}>{pasang ? 'Tutup' : agen.length ? 'Pasang ulang / tambah laptop' : 'Pasang Agen Studio di laptop ini'}</button>
                {pasang && <PerangkatRender pekerja={[]} kabar={setPesan} muat={() => undefined} />}
                {pesan && <small className="sb-note">{pesan}</small>}
            </>}
        </div>
    );
}

/** Kirim tugas pengumpulan IDX ke laptop sekarang + tampilkan jawabannya (berhasil atau alasan gagal). */
export function TombolAmbilIdx({ onSelesai }: { onSelesai?: () => void }) {
    const [jalan, setJalan] = useState(false); const [hasil, setHasil] = useState<{ ok: boolean; pesan: string } | null>(null);
    const klik = async () => {
        setJalan(true); setHasil(null);
        try { setHasil(await apiPost<{ ok: boolean; pesan: string }>('/api/kantor/idx/kumpul', {})); onSelesai?.(); }
        catch (e: any) { setHasil({ ok: false, pesan: String(e?.message || e) }); }
        setJalan(false);
    };
    return (
        <div className="idx-ambil">
            <button className="btn primary" disabled={jalan} onClick={() => void klik()}><Ikon e="↻" /> {jalan ? 'Menghubungi laptop…' : 'Ambil data IDX sekarang'}</button>
            {hasil && <div className={hasil.ok ? 'hz-bukti' : 'hz-bukti warn'} style={{ marginTop: 10 }}><span>{hasil.pesan}</span></div>}
        </div>
    );
}
