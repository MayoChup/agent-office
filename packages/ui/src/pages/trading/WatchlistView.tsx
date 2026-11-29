import { PantauFolder } from './PantauFolder';
import { DaftarAlert } from './AlertSaham';
import { LaporanPagiAtur } from './Acara';
import React, { useState } from 'react';
import { useApi } from '../../kantor/api';
import { apiPost } from '../../kantor/connection';
import { FaktorKey, ScreenerData } from './types';
import { Kartu } from './PilihanView';
import { PitaKronos, PanelKronos, PilihUrut, urutkanKronos, useKronos, type UrutK } from './Kronos';

import { Ikon } from '../../components/Ikon';
import { konfirmasi } from '../../components/Konfirmasi';
export interface Folder { id: string; nama: string; ikon: string; simbol: string[] }
export interface FolderData { folders: Folder[]; utama: string[] }
const IKON = ['📁', '⭐', '💰', '🚀', '🏦', '🤖', '⚡', '🛢️', '💊', '🛒', '👀', '🎯'];

export function WatchlistView({ data, faktor, onOpen }: { data: ScreenerData; faktor: FaktorKey; onOpen: (s: string) => void }) {
    const fd = useApi<FolderData>('/api/kantor/watchlist-folder', 0);
    React.useEffect(() => { const f = () => fd.reload(); window.addEventListener('kantor:watchlist', f); return () => window.removeEventListener('kantor:watchlist', f); }, []);
    const [aktif, setAktif] = useState<string>('utama');
    const [baru, setBaru] = useState<{ nama: string; ikon: string } | null>(null);
    const [tambah, setTambah] = useState('');
    const [err, setErr] = useState('');
    const folders = fd.data?.folders || [];
    const cur = folders.find((f) => f.id === aktif);
    const simbolAsli = aktif === 'utama' ? fd.data?.utama || [] : cur?.simbol || [];
    const kd = useKronos();
    const [urut, setUrut] = useState<UrutK>(() => { try { return (localStorage.getItem('kantor:wl-urut') as UrutK) || 'bawaan'; } catch { return 'bawaan'; } });
    const gantiUrut = (u: UrutK) => { setUrut(u); try { localStorage.setItem('kantor:wl-urut', u); } catch { /* */ } };
    const simbol = urutkanKronos(simbolAsli, urut, kd);

    const kirim = async (body: any) => {
        setErr('');
        try { const r = await apiPost<FolderData>('/api/kantor/watchlist-folder', body); fd.reload(); return r; } catch (e: any) { setErr(String(e.message || e)); return null; }
    };
    const tambahSaham = async () => {
        const s = tambah.trim().toUpperCase(); if (!s) return;
        if (aktif === 'utama') { try { await apiPost('/api/kantor/trading/watchlist', { simbol: s, aksi: 'tambah' }); fd.reload(); } catch (e: any) { setErr(String(e.message || e)); } }
        else await kirim({ aksi: 'tambah', id: aktif, simbol: s });
        setTambah('');
    };
    const buang = async (s: string) => {
        if (aktif === 'utama') { await apiPost('/api/kantor/trading/watchlist', { simbol: s, aksi: 'hapus' }).catch(() => undefined); fd.reload(); }
        else await kirim({ aksi: 'buang', id: aktif, simbol: s });
    };

    return (
        <>
            <section className="sb-hero row-hero">
                <div><h1>Watchlist</h1><p>Kelompokkan saham ke folder. Tiap folder bisa <b>dipantau AI</b> dengan jadwal sendiri: Dito mengabari perubahan penting (sinyal, diskon, berita, whales, fundamental, laporan keuangan). Folder <b>Utama</b> juga dibuatkan strategi beli kalau ada setup.</p></div>
            </section>
            <DaftarAlert onOpen={onOpen} />
            <div className="wl-folders">
                <button className={aktif === 'utama' ? 'on' : ''} onClick={() => setAktif('utama')}><span><Ikon e="⭐" /></span>Utama <small>{fd.data?.utama.length ?? 0}</small></button>
                {folders.map((f) => <button key={f.id} className={aktif === f.id ? 'on' : ''} onClick={() => setAktif(f.id)}><span><Ikon e={f.ikon} /></span>{f.nama} <small>{f.simbol.length}</small></button>)}
                <button className="add" onClick={() => setBaru({ nama: '', ikon: '📁' })}>＋ Folder baru</button>
            </div>
            {baru && (
                <section className="sb-card wl-new">
                    <div className="wl-icons">{IKON.map((i) => <button key={i} className={baru.ikon === i ? 'on' : ''} onClick={() => setBaru({ ...baru, ikon: i })}>{i}</button>)}</div>
                    <form className="row" style={{ gap: 8 }} onSubmit={async (e) => { e.preventDefault(); const r = await kirim({ aksi: 'buat', ...baru }); if (r) { setAktif(r.folders[r.folders.length - 1].id); setBaru(null); } }}>
                        <input className="input" autoFocus placeholder="Nama folder, mis. Dividen, AI, Pantau minggu ini" value={baru.nama} onChange={(e) => setBaru({ ...baru, nama: e.target.value })} />
                        <button className="btn primary" disabled={!baru.nama.trim()}>Buat</button>
                        <button type="button" className="btn" onClick={() => setBaru(null)}>Batal</button>
                    </form>
                </section>
            )}
            <div className="sb-tools">
                <form className="sb-search" onSubmit={(e) => { e.preventDefault(); tambahSaham(); }}><span>＋</span><input placeholder={`Tambah saham ke ${aktif === 'utama' ? 'Utama' : cur?.nama || ''} (kode, mis. NVDA)`} value={tambah} onChange={(e) => setTambah(e.target.value.toUpperCase())} /></form>
                {cur && (
                    <>
                        <button className="btn" onClick={() => { const n = prompt('Nama baru folder', cur.nama); if (n) kirim({ aksi: 'ubah', id: cur.id, nama: n }); }}>Ganti nama</button>
                        <button className="btn" onClick={async () => { if ((await konfirmasi(`Hapus folder "${cur.nama}"? Sahamnya tidak terhapus dari data.`))) { kirim({ aksi: 'hapus', id: cur.id }); setAktif('utama'); } }}>Hapus folder</button>
                    </>
                )}
            </div>
            {err && <div className="error">{err}</div>}
            <LaporanPagiAtur />
            <PantauFolder id={aktif} />
            {simbolAsli.length > 0 && <PitaKronos simbol={simbolAsli} />}
            {simbolAsli.length > 1 && <div className="kr-alat"><PilihUrut urut={urut} setUrut={gantiUrut} />{urut === 'belum' && <small className="sb-note">{simbol.length} belum dihitung untuk gaya ini</small>}</div>}
            {simbolAsli.length === 0 && <div className="sb-card fin-empty">Folder ini masih kosong. Tambahkan kode saham di atas, atau dari halaman detail saham (tombol + Watchlist).</div>}
            <div className="sb-grid">
                {simbol.map((s) => {
                    const b = data.baris.find((x) => x.s === s);
                    return (
                        <div key={s} className="wl-item">
                            {b ? <Kartu b={b} faktor={faktor} onOpen={onOpen} kronos="panel" /> : (
                                <article className="sb-cardx" onClick={() => onOpen(s)}><header><div><b className="mono">{s}</b><small>{data.baris.length ? 'Di luar S&P 500 — ketuk untuk grafik & sinyal' : 'Data pasar belum diambil — ketuk untuk grafik'}</small></div></header><PanelKronos s={s} /></article>
                            )}
                            <button className="wl-x" title="Keluarkan dari folder" onClick={() => buang(s)}>✕</button>
                        </div>
                    );
                })}
            </div>
        </>
    );
}
