import React, { useEffect, useRef, useState } from 'react';
import { IkonWarna, type NamaIkonWarna } from '../../components/IkonWarna';
import { Ikon } from '../../components/Ikon';
import { useAcara } from './Acara';
import { putusanBaris } from './PilihanView';
import { useExit } from './SinyalExit';
import { RencanaPagi } from './RencanaPagi';
import type { ScreenerData } from './types';
import type { TradingData } from '../../kantor/api';

type Ke = 'pilihan' | 'diskon' | 'watchlist' | 'posisi' | 'panas' | 'berita' | 'rekap' | 'penyaring';
interface Slide { k: string; ikon: NamaIkonWarna; kecil: string; judul: string; isi: string; chips?: string[]; ke: Ke; cta: string }

/** Beranda Trading: kartu sorotan (data hari ini) + Akses cepat + Rencana hari ini. */
export function BerandaTrading({ sc, data, ke, onOpen }: { sc: ScreenerData | null; data: TradingData | null; ke: (t: Ke) => void; onOpen: (s: string) => void }) {
    const acara = useAcara(); const ex = useExit();
    const baris = sc?.baris || [];
    const layak = baris.filter((b) => putusanBaris(b, acara.data?.laba).putus === 'masuk').sort((a, b) => (b.skor?.semua?.skor ?? 0) - (a.skor?.semua?.skor ?? 0));
    const balik = baris.filter((b) => b.diskon?.tahap === 'balik'), zona = baris.filter((b) => b.diskon?.tahap === 'zona');
    const pos = data?.positions || []; const exits = ex.data?.posisi || [];
    const perlu = exits.filter((x) => x.tingkat !== 'aman').length;
    const wl = new Set([...(data?.watchlist || [])]).size;
    const siap = !!sc && baris.length > 0;

    const slides: Slide[] = [
        { k: 'trend', ikon: 'trend', kecil: 'Trend Signal', judul: siap ? (layak.length ? `${layak.length} saham layak masuk` : 'Belum ada yang layak masuk') : 'Menyiapkan sinyal', isi: siap ? (layak.length ? 'Skor searah & tidak ada rem. Urut dari skor tertinggi.' : 'Semua kandidat masih tertahan rem atau skornya belum Beli.') : 'Data pasar sedang diambil.', chips: layak.slice(0, 3).map((b) => b.s), ke: 'pilihan', cta: 'Lihat Trend Signal' },
        { k: 'reversal', ikon: 'reversal', kecil: 'Reversal Signal', judul: balik.length ? `${balik.length} saham mulai berbalik` : zona.length ? `${zona.length} saham di zona beli` : 'Belum ada pola pantul', isi: `${balik.length} mulai berbalik · ${zona.length} di zona beli. Fundamental sehat, harga sempat jatuh.`, chips: balik.slice(0, 3).map((b) => b.s), ke: 'diskon', cta: 'Lihat Reversal Signal' },
        { k: 'porto', ikon: 'portofolio', kecil: 'Portofolio', judul: pos.length ? `${pos.length} posisi dipegang` : 'Belum ada posisi', isi: pos.length ? (perlu ? `${perlu} posisi perlu dilihat — ada sinyal exit.` : 'Semua posisi aman, tidak ada tanda keluar.') : 'Catat posisi dari halaman saham setelah membeli di broker.', chips: exits.filter((x) => x.tingkat !== 'aman').slice(0, 3).map((x) => x.symbol), ke: 'posisi', cta: 'Buka Portofolio' },
    ];
    const [i, setI] = useState(0);
    const rel = useRef<HTMLDivElement>(null);
    const ke2 = (n: number) => { const el = rel.current; if (el) el.scrollTo({ left: n * el.clientWidth, behavior: 'smooth' }); };
    useEffect(() => { const el = rel.current; if (!el) return; const f = () => setI(Math.round(el.scrollLeft / Math.max(1, el.clientWidth))); el.addEventListener('scroll', f, { passive: true }); return () => el.removeEventListener('scroll', f); }, []);

    const AKSES: Array<{ ikon: NamaIkonWarna; label: string; badge?: string; ke: Ke }> = [
        { ikon: 'trend', label: 'Trend Signal', badge: siap ? `${layak.length} layak` : undefined, ke: 'pilihan' },
        { ikon: 'reversal', label: 'Reversal Signal', badge: siap ? `${balik.length} berbalik` : undefined, ke: 'diskon' },
        { ikon: 'watchlist', label: 'Watchlist & Alert', badge: wl ? `${wl} dipantau` : undefined, ke: 'watchlist' },
        { ikon: 'portofolio', label: 'Portofolio', badge: pos.length ? (perlu ? `${perlu} perlu dilihat` : `${pos.length} posisi`) : undefined, ke: 'posisi' },
        { ikon: 'heatmap', label: 'Heatmap', ke: 'panas' },
        { ikon: 'radar', label: 'News Radar', ke: 'berita' },
        { ikon: 'recap', label: 'Daily Recap', ke: 'rekap' },
        { ikon: 'riset', label: 'Penyaring', ke: 'penyaring' },
    ];

    return (
        <div className="bt">
            <section className="bt-sorot" aria-roledescription="carousel" aria-label="Sorotan hari ini">
                <div className="bt-rel" ref={rel}>
                    {slides.map((s) => (
                        <article key={s.k} className="bt-slide">
                            <div className="bt-teks">
                                <small>{s.kecil}</small>
                                <h2>{s.judul}</h2>
                                <p>{s.isi}</p>
                                {s.chips && s.chips.length > 0 && <div className="bt-chips">{s.chips.map((c) => <button key={c} className="mono" onClick={() => onOpen(c)}>{c}</button>)}</div>}
                                <button className="bt-cta" onClick={() => ke(s.ke)}>{s.cta} <Ikon n="arrow-right" /></button>
                            </div>
                            <div className="bt-gambar" aria-hidden><IkonWarna n={s.ikon} size={112} /></div>
                        </article>
                    ))}
                </div>
                <div className="bt-titik" role="tablist" aria-label="Pilih sorotan">{slides.map((s, n) => <button key={s.k} role="tab" aria-selected={i === n} aria-label={s.kecil} className={i === n ? 'on' : ''} onClick={() => ke2(n)} />)}</div>
            </section>

            <section className="sb-card bt-akses">
                <h3>Akses cepat</h3>
                <div className="bt-grid">
                    {AKSES.map((a) => (
                        <button key={a.label} onClick={() => ke(a.ke)}>
                            <span className="bt-ik"><IkonWarna n={a.ikon} size={40} /></span>
                            <b>{a.label}</b>
                            {a.badge ? <small>{a.badge}</small> : <small className="bt-kosong" aria-hidden>&nbsp;</small>}
                        </button>
                    ))}
                </div>
            </section>

            <RencanaPagi onOpen={onOpen} />
        </div>
    );
}
