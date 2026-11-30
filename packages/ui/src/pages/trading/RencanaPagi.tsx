import React from 'react';
import { useApi } from '../../kantor/api';
import { usd } from './types';

interface R {
    at: number; posisi: Array<{ s: string; tingkat: 'waspada' | 'keluar'; ringkas: string; pnl: number | null }>; jumlahPosisi: number;
    alert: Array<{ s: string; jenis: string; nilai: number; harga: number; jarak: number }>;
    kandidat: Array<{ s: string; nama: string; pantul: boolean; label: string; harga: number; target: number | null; peluang: number | null; rr: number | null }>;
    pasar: { naik: number | null; turun: number | null; sektor: Array<{ nama: string; chg: number }> }; fed: string;
}
const pct = (x: number) => `${x > 0 ? '+' : x < 0 ? '−' : ''}${Math.abs(x).toLocaleString('id-ID', { maximumFractionDigits: 1 })}%`;

/** Rencana hari ini: satu layar untuk memulai hari trading (juga dikirim AI Trading ±06.35 WIB). */
export function RencanaPagi({ onOpen }: { onOpen: (s: string) => void }) {
    const q = useApi<R>('/api/kantor/rencana-pagi', 600_000);
    const r = q.data;
    if (!r) return q.loading ? <section className="sb-card rp"><div className="pg-skel" style={{ height: 120 }} /></section> : null;
    const [atas, bawah] = [r.pasar.sektor[0], r.pasar.sektor[1]];
    return (
        <section className="sb-card rp">
            <header className="rp-kepala"><h3>☀️ Rencana hari ini</h3><small>dirangkum dari posisi, alert, sinyal, dan pasar · juga dikirim lewat chat tiap pagi</small></header>
            <div className="rp-grid">
                <div className="rp-blok">
                    <h4>Posisi perlu perhatian</h4>
                    {r.posisi.length ? r.posisi.map((p) => (
                        <button key={p.s} className={`rp-baris ${p.tingkat}`} onClick={() => onOpen(p.s)}><b className="mono">{p.s}</b><span>{p.ringkas}</span>{p.pnl != null && <em className={`mono ${p.pnl >= 0 ? 'up' : 'down'}`}>{pct(p.pnl)}</em>}</button>
                    )) : <p className="rp-kosong">{r.jumlahPosisi ? `Semua ${r.jumlahPosisi} posisi aman — tidak ada tanda keluar.` : 'Belum ada posisi yang dipegang.'}</p>}
                    {r.alert.length > 0 && <>
                        <h4>Alert hampir kena</h4>
                        {r.alert.map((a) => <button key={`${a.s}${a.nilai}`} className="rp-baris" onClick={() => onOpen(a.s)}><b className="mono">{a.s}</b><span>{a.jenis === 'harga_atas' ? 'tembus ke atas' : 'tembus ke bawah'} {usd(a.nilai)} · sekarang {usd(a.harga)}</span><em className="mono">{pct(a.jarak)} lagi</em></button>)}
                    </>}
                </div>
                <div className="rp-blok">
                    <h4>Kandidat Layak masuk</h4>
                    {r.kandidat.length ? r.kandidat.map((k) => (
                        <button key={k.s} className="rp-baris kandidat" onClick={() => onOpen(k.s)}>
                            <b className="mono">{k.s}</b><span>{k.nama}{k.pantul ? ' · pola pantul' : ''}<small>{k.label}{k.target ? ` · target ${usd(k.target)}` : ''}{k.peluang != null ? ` · peluang ${k.peluang}%` : ''}</small></span><em>buka ›</em>
                        </button>
                    )) : <p className="rp-kosong">Belum ada saham yang Putusannya Layak masuk hari ini. Menunggu juga keputusan.</p>}
                    <h4>Pasar</h4>
                    <p className="rp-pasar">{r.pasar.naik != null ? <>Kemarin <b className="up">{r.pasar.naik} naik</b> · <b className="down">{r.pasar.turun} turun</b>. </> : null}{atas && <>Terkuat: {atas.nama} {pct(atas.chg)}. </>}{bawah && bawah !== atas && <>Terlemah: {bawah.nama} {pct(bawah.chg)}.</>}</p>
                    {r.fed && <p className="rp-pasar">{r.fed}</p>}
                </div>
            </div>
        </section>
    );
}
