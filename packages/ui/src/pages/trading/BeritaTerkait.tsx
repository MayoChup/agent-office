import React, { useEffect, useState } from 'react';
import { useApi } from '../../kantor/api';
import { apiPost } from '../../kantor/connection';
import { useInterval } from '../../kantor/aktif';
import { FunnelBerita, bagian, type Related, type Fokus } from './FunnelBerita';
import { Info as InfoI } from './InfoI';
import { DaftarRelated } from './DaftarRelated';

import { Ikon } from '../../components/Ikon';
type Dampak = { jenis: 'sektor' | 'industri' | 'saham'; nama: string; arah: number; alasan: string };
type Tema = { judul: string; ringkas: string; bukti: string[]; dampak: Dampak[] };
interface Data { data: { at: number; oleh: string; tema: Tema[]; berita: Array<{ id: string; t: string; sumber: string; tgl: string; url: string; topik: string }>; galat?: string } | null; atur: { aktif: boolean; porsi: number }; sibuk: boolean }
const waktu = (t: number) => new Date(t).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' });

/** Berita terkait: berita dunia yang tidak menyebut sahamnya tapi bisa berefek domino. Dipetakan Nina; bisa dimatikan & diatur porsinya. */
export function BeritaTerkaitKartu({ onUbah, rentangLuar, fokusSaham }: { onUbah?: () => void; rentangLuar?: number; fokusSaham?: string | null }) {
    const d = useApi<Data>('/api/kantor/berita-terkait', 0);
    const peta = useApi<{ related: Related | null; pantau: string[] }>('/api/kantor/peta-berita', 600_000);
    const [fokus, setFokus] = useState<Fokus | null>(null);
    const [rentangDalam, setRentangS] = useState<number>(() => { try { const v = +(localStorage.getItem('kantor:funnel-rentang') || 7); return [1, 3, 7, 30].includes(v) ? v : 3; } catch { return 7; } });
    const setRentang = (v: number) => { setRentangS(v); setFokus(null); try { localStorage.setItem('kantor:funnel-rentang', String(v)); } catch { /* */ } };
    const rentang = rentangLuar ?? rentangDalam;
    const petaR = useApi<{ related: Related | null; pantau: string[] }>(rentang !== 3 ? `/api/kantor/peta-related?hari=${rentang}` : '', 0);
    const [semuaBagian, setSemuaBagian] = useState(false);
    const [msg, setMsg] = useState('');
    useInterval(() => { d.reload(); if (!d.data?.sibuk) peta.reload(); }, d.data?.sibuk ? 5000 : null);
    const atur = d.data?.atur, x = d.data?.data, r = rentang !== 3 ? petaR.data?.related : peta.data?.related;
    const set = (v: Partial<{ aktif: boolean; porsi: number }>) => apiPost('/api/kantor/berita-terkait/atur', v).then(() => { d.reload(); peta.reload(); onUbah?.(); }).catch((e) => setMsg(String(e.message || e)));
    // News Radar: saham yang sedang diikuti otomatis jadi fokus funnel (arah dampak terbanyak).
    useEffect(() => {
        if (fokusSaham === undefined) return;
        if (!fokusSaham || !r) { setFokus(null); return; }
        let n = 0; for (const i of r.info) for (const dm of i.dampak) if (dm.nama === fokusSaham || dm.saham.includes(fokusSaham)) n += Math.sign(dm.arah) || 0;
        const ada = r.info.some((i) => i.dampak.some((dm) => dm.nama === fokusSaham || dm.saham.includes(fokusSaham)));
        setFokus(ada ? { nama: fokusSaham, arah: n >= 0 ? 1 : -1 } : null);
    }, [fokusSaham, r]);
    if (!d.data) return null;
    const sek = r ? bagian(r, peta.data?.pantau || []) : [];
    const tampil = semuaBagian ? sek : sek.slice(0, 12);
    return (
        <section className="sb-card bt">
            <div className="bt-h">
                <div>
                    <h3><Ikon e="🌍" /> News related <InfoI teks="Berita dunia yang TIDAK menyebut sahamnya langsung (suku bunga, minyak, tarif, perang, aturan chip, dll.), tapi diperkirakan merembet ke sektor/industri/saham lewat efek domino. Dipetakan oleh Nina. Kebalikannya: News direct = berita yang memang menyebut saham itu." /></h3>
                    <p className="sb-note">Alurnya seperti corong: semua berita dunia dipindai → berita yang sama dari banyak media digabung jadi satu info → info itu dipetakan dampaknya. Ketuk sebuah bagian (mis. <b>AMZN positif</b>) untuk melihat alasannya.</p>
                </div>
                <label className="bt-saklar"><input type="checkbox" checked={!!atur?.aktif} onChange={(e) => set({ aktif: e.target.checked })} /><span>{atur?.aktif ? 'Aktif' : 'Mati'}</span></label>
            </div>
            {atur?.aktif && (
                <div className="bt-porsi">
                    <span>Porsi di faktor Berita</span>
                    <input type="range" min={0} max={70} step={5} defaultValue={Math.round(atur.porsi * 100)} key={atur.porsi} onPointerUp={(e) => set({ porsi: +(e.target as HTMLInputElement).value / 100 })} onKeyUp={(e) => set({ porsi: +(e.target as HTMLInputElement).value / 100 })} aria-label="Porsi news related" />
                    <b className="mono">direct {100 - Math.round(atur.porsi * 100)}% · related {Math.round(atur.porsi * 100)}%</b>
                </div>
            )}
            <div className="bt-meta">
                {x ? <span>Dipetakan <b>{x.oleh}</b> · {waktu(x.at)} · dari {x.berita.length} judul berita dunia</span> : <span>Belum pernah dipetakan.</span>}
                <button className="btn small" disabled={d.data.sibuk} onClick={() => apiPost('/api/kantor/berita-terkait/perbarui', {}).then(() => { setMsg('Nina sedang memetakan — lihat Kantor → Papan kerja.'); d.reload(); }).catch((e) => setMsg(String(e.message || e)))}>{d.data.sibuk ? 'Sedang memetakan…' : <><Ikon e="↻" /> {'Petakan ulang'}</>}</button>
            </div>
            {msg && <div className="fin-alert">{msg}</div>}
            {x?.galat && <div className="error">Pembaruan terakhir gagal: {x.galat}</div>}
            {atur?.aktif && r && (
                <>
                    <div className="fb-bagian">
                        <button className={!fokus ? 'on' : ''} onClick={() => setFokus(null)}>Semua</button>
                        {tampil.map((b) => (
                            <button key={`${b.f.nama}|${b.f.arah}`} className={`${b.f.arah > 0 ? 'pos' : 'neg'} ${fokus?.nama === b.f.nama && fokus.arah === b.f.arah ? 'on' : ''}`} onClick={() => setFokus(b.f)}>
                                <b>{b.f.arah > 0 ? '▲' : '▼'} {b.f.nama}</b><small>{b.f.arah > 0 ? 'positif' : 'negatif'} · {b.info.size} info · {b.artikel.size} berita</small>
                            </button>
                        ))}
                        {sek.length > 12 && <button onClick={() => setSemuaBagian(!semuaBagian)}>{semuaBagian ? 'Ringkas' : `+${sek.length - 12} lainnya`}</button>}
                    </div>
                    <FunnelBerita key={`${rentang}|${fokus ? `${fokus.nama}|${fokus.arah}` : 'semua'}`} r={r} fokus={fokus} kepala={rentangLuar == null ? <RentangFunnel v={rentang} set={setRentang} /> : undefined} />
                </>
            )}
            {atur?.aktif && !r && rentang !== 3 && (
                <div className="fb"><div className="fb-judul"><b>News Related Funnel</b>{rentangLuar == null && <RentangFunnel v={rentang} set={setRentang} />}</div><p className="sb-note">{petaR.error ? `Gagal memuat: ${petaR.error}` : petaR.data ? 'Belum ada arsip news related untuk rentang ini.' : 'Memuat…'}</p></div>
            )}
            {atur?.aktif && <DaftarRelated />}
            <p className="sb-note">Peta dampak adalah <b>penilaian AI atas judul berita</b>: bisa salah, dan belum bisa diuji mundur. Diperbarui otomatis ±sekali sehari. Kalau ragu, matikan saklarnya — skor Berita kembali hanya dari news direct.</p>
        </section>
    );
}

/** Rentang funnel: 3 hari = peta terbaru; Hari ini / 7 / 30 hari = dari arsip info. */
function RentangFunnel({ v, set }: { v: number; set: (v: number) => void }) {
    return (
        <div className="fb-rentang">
            <div className="seg">{([[1, 'Hari ini'], [3, '3 hari'], [7, '7 hari'], [30, '30 hari']] as Array<[number, string]>).map(([k, l]) => <button key={k} className={v === k ? 'on' : ''} onClick={() => set(k)}>{l}</button>)}</div>
            <small>{v === 3 ? 'peta terbaru · berita ±3 hari terakhir' : `dari arsip ${v === 1 ? 'hari ini' : `${v} hari`} · info dengan berita terbanyak (maks 40)`}</small>
        </div>
    );
}
