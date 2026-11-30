import { naikL, turunL } from '../../kantor/label';
import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { useApi } from '../../kantor/api';
import { GantiSaham } from './Splc';
import { useAcara, hariLagi } from './Acara';
import { hitungPutusan } from './putusanLogic';
import { skorBar, usd, rrTeks } from './types';

const BARIS: Array<[string, string]> = [['putusan', 'Putusan'], ['harga', 'Harga'], ['semua', 'Skor gabungan'], ['fundamental', 'Fundamental'], ['teknikal', 'Teknikal'], ['berita', 'Berita'], ['whales', 'Whales'], ['target', 'Target ★ · peluang'], ['rr', 'R:R · harapan'], ['chg', '1 bulan · 1 tahun'], ['rsi', 'RSI'], ['val', 'PER · ROE'], ['laba', 'Laporan laba'], ['ep', 'Gerak saat laporan'], ['short', 'Short interest']];
const pct = (x: number | null | undefined, d = 1) => (x == null ? '—' : `${x > 0 ? '+' : x < 0 ? '−' : ''}${Math.abs(x).toLocaleString('id-ID', { maximumFractionDigits: d })}%`);
const kls = (l?: string) => (!l ? '' : naikL(l) ? 'up' : turunL(l) ? 'down' : '');

/** Lembar perbandingan 2–3 saham berdampingan. */
export function Bandingkan({ awal, onTutup, onOpen }: { awal: string; onTutup: () => void; onOpen: (s: string) => void }) {
    const [daftar, setDaftar] = useState<string[]>([awal]);
    const tambah = (s: string) => setDaftar((d) => (d.includes(s) || d.length >= 3 ? d : [...d, s]));
    return createPortal(
        <div className="k-sheet interactive" onClick={onTutup}>
            <div className="k-sheet-in bd" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Bandingkan saham">
                <div className="k-sheet-h"><b>Bandingkan saham</b><button onClick={onTutup} aria-label="Tutup">✕</button></div>
                <div className="bd-alat">{daftar.length < 3 ? <GantiSaham onPilih={tambah} placeholder="Tambah saham…" /> : <small>Maksimal 3 saham.</small>}<small>Ketuk kode saham untuk membuka halamannya.</small></div>
                <div className="bd-gulir">
                    <div className="bd-grid" style={{ gridTemplateColumns: `128px repeat(${daftar.length}, minmax(150px, 1fr))` }}>
                        <div className="bd-kol label"><div className="bd-sel kepala" />{BARIS.map(([k, l]) => <div key={k} className="bd-sel">{l}</div>)}</div>
                        {daftar.map((s) => <Kolom key={s} s={s} hapus={daftar.length > 1 ? () => setDaftar((d) => d.filter((x) => x !== s)) : undefined} onOpen={onOpen} />)}
                    </div>
                </div>
                <p className="sb-note">Prediksi statistik, bukan saran beli/jual.</p>
            </div>
        </div>, document.body);
}

function Kolom({ s, hapus, onOpen }: { s: string; hapus?: () => void; onOpen: (s: string) => void }) {
    const d = useApi<any>(`/api/kantor/saham-detail/${encodeURIComponent(s)}`, 0);
    const ep = useApi<any>(`/api/kantor/earnings-pulse/${encodeURIComponent(s)}`, 0);
    const sh = useApi<any>(`/api/kantor/short/${encodeURIComponent(s)}`, 0);
    const ac = useAcara();
    const b = d.data?.baris, sk = d.data?.skor || {};
    const pr = b?.x?.proyeksi, best = pr?.target?.find((t: any) => t.nama === pr.terbaik);
    const l = ac.data?.laba?.[s], nL = l ? hariLagi(l.tgl) : null;
    const h = b ? hitungPutusan({ label: sk.semua?.label, labelFund: sk.fundamental?.label, rsi: b.rsi, peluang: best?.peluang ?? null, harapan: best?.harapan ?? null, stopPct: pr?.stop?.pct ?? null, labaHari: nL, pantul: (d.data as any)?.diskon?.tahap || b.diskon?.tahap || null, H: pr?.horizon ?? null, cmf: b.x?.cmf ?? null, obv: b.x?.obv ?? null, pantulJenis: (d.data as any)?.diskon?.jenis || b.diskon?.jenis || null }) : null;
    const f = b?.f;
    const sel = (k: string): React.ReactNode => {
        if (!b) return d.error ? '—' : '…';
        switch (k) {
            case 'putusan': return <b className={h!.putus === 'masuk' ? 'up' : h!.putus === 'hindari' ? 'down' : 'bd-tunggu'}>{h!.putus === 'masuk' ? '✅ Layak masuk' : h!.putus === 'hindari' ? '⛔ Hindari' : '⏸ Tunggu dulu'}{h!.pantul ? ' · pantul' : ''}</b>;
            case 'harga': return <span className="mono">{usd(b.harga)} <small className={b.chg1d >= 0 ? 'up' : 'down'}>{pct(b.chg1d, 2)}</small></span>;
            case 'semua': case 'fundamental': case 'teknikal': case 'berita': case 'whales': { const x = sk[k]; return x ? <span className={kls(x.label)}>{x.label} <small className="mono">{skorBar(x.skor)}</small></span> : '—'; }
            case 'target': return best ? <span className="mono">{usd(best.harga)} <small>{best.peluang}%</small></span> : '—';
            case 'rr': return best ? <span className="mono">{rrTeks(best.rr) || '—'} <small>{best.harapan != null ? pct(best.harapan) : ''}</small></span> : '—';
            case 'chg': return <span className="mono">{pct(b.chg1m)} · {pct(b.chg1y)}</span>;
            case 'rsi': return <span className="mono">{b.rsi != null ? Math.round(b.rsi) : '—'}</span>;
            case 'val': return <span className="mono">{f?.per != null ? `${f.per.toFixed(1)}×` : '—'} · {f?.roe != null ? `${Math.round(f.roe * 100)}%` : '—'}</span>;
            case 'laba': return nL != null && nL >= 0 ? <span className={nL <= 3 ? 'bd-tunggu' : ''}>{nL === 0 ? 'hari ini' : `${nL} hari lagi`}</span> : '—';
            case 'ep': { const r = ep.data?.pulse?.ringkas; return r?.rataGerak != null ? <span className="mono">±{r.rataGerak.toLocaleString('id-ID', { maximumFractionDigits: 1 })}% <small>naik {r.naik}/{r.n}</small></span> : ep.loading ? '…' : '—'; }
            case 'short': { const x = sh.data?.short; return x?.persen != null ? <span className={`mono ${x.persen >= 10 ? 'down' : ''}`}>{x.persen.toLocaleString('id-ID', { maximumFractionDigits: 1 })}%{x.squeeze ? <small> squeeze?</small> : null}</span> : sh.loading ? '…' : '—'; }
        }
        return '—';
    };
    return (
        <div className="bd-kol">
            <div className="bd-sel kepala"><button className="bd-kode" onClick={() => onOpen(s)}><b className="mono">{s}</b><small>{b?.nama || ''}</small></button>{hapus && <button className="bd-hapus" onClick={hapus} aria-label={`Hapus ${s}`}>✕</button>}</div>
            {BARIS.map(([k]) => <div key={k} className={`bd-sel ${k === 'putusan' ? 'putusan' : ''}`}>{sel(k)}</div>)}
        </div>
    );
}
