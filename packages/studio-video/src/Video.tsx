import React, { useEffect, useMemo, useState } from 'react';
import { Audio, Video } from '@remotion/media';
import { AbsoluteFill, Img, Sequence, continueRender, delayRender, interpolate, spring, useCurrentFrame, useVideoConfig, Easing } from 'remotion';
import type { AdeganV, GambarV, PropsVideo, Tema, KataV, Tampilan, VisualV } from './tipe';
import { KULIT, adaKulit, temaKulit } from './kulit';
import { LatarKulit, OverlayKulit, IlustrasiAdegan } from './Ilustrasi';
import { DURASI_AKHIR, halamanCaption, pecahKata, susunKata, susunWaktu } from './waktu';

/* ── Font dari server kantor (ditunggu sebelum frame digambar) ── */
const fontSiap = new Map<string, Promise<void>>();
function useFont(t: Tema) {
    const [h] = useState(() => (t.fontUrl ? delayRender(`font ${t.fontNama || ''}`, { timeoutInMilliseconds: 20_000 }) : null));
    useEffect(() => {
        if (!t.fontUrl || h == null) return;
        const kunci = `${t.fontNama}|${t.fontUrl}`;
        if (!fontSiap.has(kunci)) {
            fontSiap.set(kunci, (async () => {
                try { const f = new FontFace(t.fontNama || 'KontenFont', `url(${t.fontUrl})`); await f.load(); (document.fonts as any).add(f); } catch { /* font sistem */ }
            })());
        }
        fontSiap.get(kunci)!.finally(() => continueRender(h));
    }, [t.fontUrl, t.fontNama, h]);
}

const fontKeluarga = (t: Tema) => `${t.fontNama ? `"${t.fontNama}", ` : ''}"Plus Jakarta Sans", "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif`;
const bersih = (k: string) => k.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

/* ── Latar bergerak (gaya animasi) ── */
/** Tema disesuaikan gaya visual (papan tulis & kolase berlatar kertas terang). */
export function temaTampilan(t: Tema, v?: Tampilan): Tema {
    if (adaKulit(v)) return temaKulit(t, v);
    if (v === 'papantulis') return { ...t, latar: '#f7f5ef', latar2: '#ecebe4', teks: '#1d1d1f' };
    if (v === 'kolase') return { ...t, latar: '#eee3cf', latar2: '#e2d3b8', teks: '#1d1d1f' };
    return t;
}
function Latar({ t, v }: { t: Tema; v?: Tampilan }) {
    const f = useCurrentFrame(), { width, height } = useVideoConfig();
    if (adaKulit(v)) return <LatarKulit v={v} />;
    if (v === 'kinetik') return <AbsoluteFill style={{ background: t.latar }} />;
    if (v === 'motion2d') {
        const s = Math.min(width, height);
        const bentuk = [
            { x: 0.12, y: 0.1, r: 0.06, k: 'o', w: t.aksen, op: 1, p: 0 }, { x: 0.82, y: 0.3, r: 0.12, k: 'kotak', w: t.teks, op: 0.12, p: 1 },
            { x: 0.8, y: 0.86, r: 0.16, k: 'segitiga', w: t.teks, op: 0.1, p: 2 }, { x: 0.15, y: 0.78, r: 0.09, k: 'o', w: t.teks, op: 0.14, p: 3 }
        ];
        return (
            <AbsoluteFill style={{ background: t.latar2 }}>
                {bentuk.map((b, i) => {
                    const d = s * b.r * 2, x = width * b.x + Math.sin(f / 50 + b.p) * s * 0.03, y = height * b.y + Math.cos(f / 60 + b.p) * s * 0.03, rot = (f * (i % 2 ? -0.4 : 0.3)) % 360;
                    return (
                        <svg key={i} width={d} height={d} viewBox="0 0 100 100" style={{ position: 'absolute', left: x - d / 2, top: y - d / 2, transform: `rotate(${rot}deg)`, opacity: b.op }}>
                            {b.k === 'o' ? <circle cx="50" cy="50" r="50" fill={b.w} /> : b.k === 'kotak' ? <rect x="5" y="5" width="90" height="90" rx="16" fill={b.w} /> : <polygon points="50,4 96,92 4,92" fill={b.w} />}
                        </svg>
                    );
                })}
            </AbsoluteFill>
        );
    }
    if (v === 'papantulis') return (
        <AbsoluteFill style={{ background: t.latar }}>
            <svg width={width} height={height} style={{ position: 'absolute', inset: 0 }}>
                <defs><pattern id="kotak" width="60" height="60" patternUnits="userSpaceOnUse"><path d="M60 0H0V60" fill="none" stroke="#1d1d1f" strokeOpacity="0.06" strokeWidth="2" /></pattern></defs>
                <rect width="100%" height="100%" fill="url(#kotak)" />
            </svg>
        </AbsoluteFill>
    );
    if (v === 'kolase') return (
        <AbsoluteFill style={{ background: t.latar }}>
            <svg width={width} height={height} style={{ position: 'absolute', inset: 0 }}>
                <defs><pattern id="titik" width="22" height="22" patternUnits="userSpaceOnUse"><circle cx="11" cy="11" r="2.4" fill="#1d1d1f" fillOpacity="0.07" /></pattern></defs>
                <rect width="100%" height="100%" fill="url(#titik)" />
                <rect x={width * 0.62} y={height * 0.06} width={width * 0.5} height={height * 0.16} fill={t.aksen} opacity={0.55} transform={`rotate(-6 ${width * 0.8} ${height * 0.14})`} />
                <rect x={-width * 0.1} y={height * 0.8} width={width * 0.55} height={height * 0.14} fill={t.latar2} transform={`rotate(4 ${width * 0.2} ${height * 0.86})`} />
            </svg>
        </AbsoluteFill>
    );
    return <LatarAnimasi t={t} />;
}
function LatarAnimasi({ t }: { t: Tema }) {
    const f = useCurrentFrame(), { width, height } = useVideoConfig();
    const sudut = 135 + Math.sin(f / 90) * 25;
    const bola = [0, 1, 2].map((i) => ({
        x: width * (0.2 + 0.6 * ((Math.sin(f / (140 + i * 40) + i * 2) + 1) / 2)),
        y: height * (0.15 + 0.7 * ((Math.cos(f / (170 + i * 30) + i) + 1) / 2)),
        r: Math.min(width, height) * (0.35 + i * 0.08)
    }));
    return (
        <AbsoluteFill style={{ background: `linear-gradient(${sudut}deg, ${t.latar} 0%, ${t.latar2} 100%)` }}>
            {/* Bola cahaya lembut: gradasi radial SVG (bukan filter blur) supaya sama persis di render server & render di browser. */}
            {bola.map((b, i) => {
                const d = b.r * 2.2, warna = i === 1 ? t.aksen : t.latar2, op = i === 1 ? 0.16 : 0.42;
                return (
                    <svg key={i} width={d} height={d} viewBox="0 0 100 100" style={{ position: 'absolute', left: b.x - d / 2, top: b.y - d / 2 }}>
                        <defs><radialGradient id={`bola${i}`}><stop offset="0%" stopColor={warna} stopOpacity={op} /><stop offset="45%" stopColor={warna} stopOpacity={op * 0.55} /><stop offset="100%" stopColor={warna} stopOpacity={0} /></radialGradient></defs>
                        <circle cx="50" cy="50" r="50" fill={`url(#bola${i})`} />
                    </svg>
                );
            })}
        </AbsoluteFill>
    );
}

/* ── Video wajah: zoom bergantian tiap adegan, pindah ke separuh bawah saat ada gambar "bagi" ── */
function Wajah({ src, mulaiAdegan, bagi, bisu }: { src: string; mulaiAdegan: number[]; bagi: boolean; bisu?: boolean }) {
    const f = useCurrentFrame(), { fps } = useVideoConfig(), t = f / fps;
    let idx = 0; for (let i = 0; i < mulaiAdegan.length; i++) if (t >= mulaiAdegan[i]) idx = i;
    const sejak = Math.max(0, f - Math.round(mulaiAdegan[idx] * fps));
    const tuju = idx % 2 === 1 ? 1.12 : 1;
    const dari = idx % 2 === 1 ? 1 : 1.12;
    const s = idx === 0 ? 1 : interpolate(spring({ frame: sejak, fps, config: { damping: 200 }, durationInFrames: 8 }), [0, 1], [dari, tuju]);
    return (
        <AbsoluteFill style={{ top: bagi ? '50%' : 0, overflow: 'hidden' }}>
            <Video src={src} muted={bisu} loop={bisu} objectFit="cover" style={{ width: '100%', height: '100%', transform: `scale(${s})` }} />
        </AbsoluteFill>
    );
}

/* ── Gambar ilustrasi ── */
function Kredit({ m }: { m: GambarV['media'] }) {
    if (!m.kredit) return null;
    return <div style={{ position: 'absolute', left: 18, bottom: 14, fontSize: 22, color: 'rgba(255,255,255,0.85)', textShadow: '0 1px 4px rgba(0,0,0,0.8)', maxWidth: '80%', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{m.kredit}{m.lisensi ? ` · ${m.lisensi}` : ''}</div>;
}
function Gambar({ g, t }: { g: GambarV; t: Tema }) {
    const f = useCurrentFrame(), { fps, width, height, durationInFrames } = useVideoConfig();
    const masuk = spring({ frame: f, fps, config: { damping: 14, mass: 0.7 } });
    const keluar = interpolate(f, [durationInFrames - 6, durationInFrames], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
    const vertikal = height > width;
    if (g.posisi === 'latar') return <AbsoluteFill style={{ opacity: Math.min(interpolate(f, [0, 10], [0, 1], { extrapolateRight: 'clamp' }), keluar) }}><Img src={g.media.url} style={{ width: '100%', height: '100%', objectFit: 'cover', transform: 'scale(1.1)' }} /><AbsoluteFill style={{ background: 'rgba(0,0,0,0.6)' }} /></AbsoluteFill>;
    if (g.posisi === 'penuh') {
        const z = interpolate(f, [0, durationInFrames], [1.04, 1.16]);
        return (
            <AbsoluteFill style={{ opacity: Math.min(interpolate(f, [0, 6], [0, 1], { extrapolateRight: 'clamp' }), keluar) }}>
                <Img src={g.media.url} style={{ width: '100%', height: '100%', objectFit: 'cover', transform: `scale(${z})` }} />
                <AbsoluteFill style={{ background: 'linear-gradient(to bottom, rgba(0,0,0,0) 45%, rgba(0,0,0,0.55) 100%)' }} />
                <Kredit m={g.media} />
            </AbsoluteFill>
        );
    }
    if (g.posisi === 'bagi') {
        const y = interpolate(masuk, [0, 1], [-60, 0]);
        return (
            <AbsoluteFill style={{ height: '50%', overflow: 'hidden', opacity: keluar, transform: `translateY(${y}px)`, borderBottom: `8px solid ${t.aksen}` }}>
                <Img src={g.media.url} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                <Kredit m={g.media} />
            </AbsoluteFill>
        );
    }
    // popup: kartu melayang
    const lebar = vertikal ? width * 0.66 : width * 0.4;
    const s = interpolate(masuk, [0, 1], [0.55, 1]) * (0.85 + 0.15 * keluar);
    const r = interpolate(masuk, [0, 1], [-6, -1.5]);
    return (
        <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'flex-start', paddingTop: vertikal ? height * 0.08 : height * 0.07, opacity: keluar }}>
            <div style={{ width: lebar, transform: `scale(${s}) rotate(${r}deg)`, background: '#fff', padding: 12, borderRadius: 30, boxShadow: '0 30px 80px rgba(0,0,0,0.45)', position: 'relative' }}>
                <Img src={g.media.url} style={{ width: '100%', aspectRatio: '4 / 3', objectFit: 'cover', borderRadius: 20, display: 'block' }} />
                <Kredit m={g.media} />
            </div>
        </AbsoluteFill>
    );
}

/* ── Teks besar adegan (animasi: kata per kata) ── */
function TeksLayar({ a, t, gaya, turun = 0, v, atas = 0, susut = 0.4 }: { a: AdeganV; t: Tema; gaya: PropsVideo['gaya']; turun?: number; v?: Tampilan; atas?: number; susut?: number }) {
    const f = useCurrentFrame(), { fps, width, height } = useVideoConfig(), vertikal = height > width;
    const kata = pecahKata(a.teksLayar); if (!kata.length) return null;
    const sorot = new Set((a.sorot?.length ? a.sorot : sorotOtomatis(a.teksLayar)).map(bersih));
    if (gaya === 'wajah') {
        const m = spring({ frame: f, fps, config: { damping: 16 } });
        return (
            <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'flex-start', paddingTop: height * 0.07 }}>
                <div style={{ transform: `translateY(${interpolate(m, [0, 1], [-40, 0])}px)`, opacity: m, background: t.aksen, color: '#111', fontWeight: 800, fontSize: vertikal ? 54 : 46, padding: '14px 30px', borderRadius: 18, maxWidth: '86%', textAlign: 'center', lineHeight: 1.15, boxShadow: '0 12px 30px rgba(0,0,0,0.35)' }}>{a.teksLayar}</div>
            </AbsoluteFill>
        );
    }
    const ukuran = (vertikal ? 1 : 0.8) * (kata.length <= 3 ? 118 : kata.length <= 6 ? 96 : 76) * (v === 'kinetik' ? 1.22 : v === 'papantulis' ? 1.35 : 1);
    const terang = v === 'papantulis' || v === 'kolase' || (adaKulit(v) && KULIT[v].terang);
    const ikonM = spring({ frame: f, fps, config: { damping: 9, mass: 0.6 } });
    return (
        <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center', padding: vertikal ? '0 70px' : '0 160px', paddingBottom: vertikal ? height * 0.18 : height * 0.12, flexDirection: 'column', gap: 30, transform: `translateY(${turun * height * (vertikal ? 0.19 : 0.24) - atas * height * (vertikal ? 0.27 : 0.3)}px) scale(${(1 - turun * 0.12) * (1 - atas * susut) * (1 + Math.min(f, 240) / 240 * 0.05)})` }}>
            {a.ikon && turun < 0.5 && atas < 0.05 && !a.visual && <div style={{ fontSize: ukuran * 1.5, transform: `scale(${ikonM}) translateY(${Math.sin(f / 12) * 6}px)` }}>{a.ikon}</div>}
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: `0 ${ukuran * 0.28}px`, fontSize: ukuran, fontWeight: 800, lineHeight: 1.1, textAlign: 'center', letterSpacing: -1 }}>
                {kata.map((k, i) => {
                    const m = spring({ frame: f - i * 3, fps, config: { damping: 13, mass: 0.6 } });
                    const on = sorot.has(bersih(k));
                    if (v === 'kinetik') {
                        const m2 = spring({ frame: f - i * 5, fps, config: { damping: 11, mass: 0.5 } });
                        return <span key={i} style={{ display: 'inline-block', color: on ? '#111' : t.teks, background: on ? t.aksen : 'transparent', padding: on ? '0 0.14em' : 0, borderRadius: 10, opacity: Math.min(1, m2 * 1.5), transform: `scale(${interpolate(m2, [0, 1], [1.7, 1])})`, textTransform: 'uppercase', letterSpacing: -2 }}>{k}</span>;
                    }
                    if (v === 'papantulis') {
                        const buka = interpolate(f - i * 5, [0, 12], [100, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
                        return <span key={i} style={{ display: 'inline-block', position: 'relative', color: t.teks, clipPath: `inset(-10% ${buka}% -30% -5%)` }}>{k}{on && <svg viewBox="0 0 100 12" preserveAspectRatio="none" style={{ position: 'absolute', left: 0, bottom: -ukuran * 0.08, width: '100%', height: ukuran * 0.16 }}><path d="M2 8 Q 30 2 55 7 T 98 5" fill="none" stroke={t.aksen} strokeWidth="5" strokeLinecap="round" /></svg>}</span>;
                    }
                    if (v === 'kolase') {
                        const rot = (i % 2 ? 1 : -1) * (2 + (i % 3));
                        return <span key={i} style={{ display: 'inline-block', margin: '0.06em 0', color: '#1d1d1f', background: on ? t.aksen : '#ffffff', padding: '0.02em 0.16em', boxShadow: '0 8px 0 rgba(0,0,0,0.12)', opacity: m, transform: `rotate(${rot}deg) scale(${interpolate(m, [0, 1], [0.6, 1])})` }}>{k}</span>;
                    }
                    // Kata sorotan: blok warna aksen menyapu di belakang kata, teks berubah gelap.
                    const sapu = on ? spring({ frame: f - 12 - i * 3, fps, config: { damping: 18 } }) : 0;
                    const isi = on ? <span style={{ position: 'relative', display: 'inline-block', padding: '0 0.12em' }}><span style={{ position: 'absolute', inset: '8% 0 4% 0', background: t.aksen, borderRadius: 12, transform: `scaleX(${sapu})`, transformOrigin: 'left center', zIndex: 0 }} /><span style={{ position: 'relative', zIndex: 1, color: sapu > 0.5 ? '#111' : t.teks }}>{k}</span></span> : k;
                    if (v === 'motion2d') return <span key={i} style={{ display: 'inline-block', color: t.teks, opacity: m, transform: `translateX(${interpolate(m, [0, 1], [-80, 0])}px)` }}>{isi}</span>;
                    return <span key={i} style={{ display: 'inline-block', color: t.teks, opacity: m, transform: `translateY(${interpolate(m, [0, 1], [50, 0])}px) rotate(${interpolate(m, [0, 1], [i % 2 ? 4 : -4, 0])}deg)`, textShadow: terang || on ? 'none' : '0 6px 24px rgba(0,0,0,0.35)' }}>{isi}</span>;
                })}
            </div>
        </AbsoluteFill>
    );
}

/** Kata yang disorot otomatis kalau AI tidak mengisi: angka, kalau tidak ada kata terpanjang. */
function sorotOtomatis(teks: string): string[] {
    const k = pecahKata(teks); const n = k.filter((x) => /\d/.test(x));
    if (n.length) return n.slice(0, 2);
    const p = [...k].sort((x, y) => bersih(y).length - bersih(x).length)[0];
    return p && bersih(p).length >= 4 ? [p] : [];
}
/** Warna aksen yang pasti kelihatan: berwarna (jenuh) & beda dari warna teks. */
export function aksenAman(t: Tema): Tema {
    const rgb = (h: string) => { const n = parseInt((h || '#000000').replace('#', '').slice(0, 6), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
    const [r, g, b] = rgb(t.aksen), mx = Math.max(r, g, b), mn = Math.min(r, g, b), jenuh = mx ? (mx - mn) / mx : 0;
    const [r2, g2, b2] = rgb(t.teks), beda = Math.abs(r - r2) + Math.abs(g - g2) + Math.abs(b - b2);
    return jenuh < 0.35 || beda < 120 ? { ...t, aksen: '#facc15' } : t;
}

function Adegan({ a, t, gaya, v, bisu, i = 0, durasi }: { a: AdeganV; t: Tema; gaya: PropsVideo['gaya']; v?: Tampilan; bisu?: boolean; i?: number; durasi: number }) {
    const f = useCurrentFrame(), { fps, width, height } = useVideoConfig();
    // Kartu gambar "popup" muncul → teks besar turun memberi ruang (tidak saling menutupi).
    const popup = a.gambar.filter((g) => g.posisi === 'popup');
    let turun = 0;
    for (const g of popup) {
        const m = Math.round(g.mulai * fps), s = m + Math.round(g.durasi * fps);
        if (f >= m - 2 && f <= s + 8) turun = Math.max(turun, Math.min(spring({ frame: f - m + 2, fps, config: { damping: 200 }, durationInFrames: 10 }), interpolate(f, [s - 4, s + 8], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })));
    }
    // Ketukan kedua di tengah adegan: judul naik mengecil, visual pendukung (angka/daftar/…/ikon besar) muncul.
    // Gaya gambar 2D dengan ilustrasi: judul di atas sejak awal, gambar digambar di tengah.
    const gambar2d = gaya === 'animasi' && adaKulit(v) && !!a.ilustrasi?.elemen?.length && !popup.length;
    const adaKetukan = gaya === 'animasi' && !bisu && !gambar2d && (!!a.visual || (!!a.ikon && durasi > fps * 3.2)) && !popup.length;
    const ketuk = Math.min(Math.round(durasi * 0.3), Math.round(fps * 1.7));
    const atas = gambar2d ? 1 : adaKetukan ? spring({ frame: f - ketuk, fps, config: { damping: 18 } }) : 0;
    // Transisi masuk bergantian & keluar halus.
    const masuk = spring({ frame: f, fps, config: { damping: 15, mass: 0.7 } });
    const keluar = interpolate(f, [durasi - 7, durasi], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
    const pola = i % 3;
    const geser = i === 0 ? '' : pola === 0 ? `translateX(${interpolate(masuk, [0, 1], [width * 0.35, 0])}px)` : pola === 1 ? `scale(${interpolate(masuk, [0, 1], [1.25, 1])})` : `translateY(${interpolate(masuk, [0, 1], [height * 0.18, 0])}px)`;
    const seq = (g: GambarV) => <Sequence key={g.id} from={Math.round(g.mulai * fps)} durationInFrames={Math.max(1, Math.round(g.durasi * fps))} layout="absolute-fill"><Gambar g={g} t={t} /></Sequence>;
    return (
        <AbsoluteFill>
            {a.gambar.filter((g) => g.posisi === 'latar').map(seq)}
            <AbsoluteFill style={{ opacity: Math.min(i === 0 ? 1 : masuk * 1.4, keluar), transform: `${geser} scale(${interpolate(keluar, [0, 1], [0.94, 1])})` }}>
                <TeksLayar a={a} t={t} gaya={gaya} turun={gaya === 'animasi' ? turun : 0} v={gaya === 'animasi' ? v : undefined} atas={atas} susut={gambar2d ? 0.2 : 0.4} />
                {gambar2d && <IlustrasiAdegan il={a.ilustrasi!} v={v as any} durasi={durasi} />}
                {adaKetukan && f >= ketuk - 1 && (a.visual ? <Visual vis={a.visual} t={t} v={v} mulai={ketuk} /> : <IkonBesar ikon={a.ikon!} mulai={ketuk} />)}
                {gaya === 'wajah' && a.visual && f >= ketuk && <AbsoluteFill style={{ transform: `translateY(${height * 0.12}px) scale(0.78)` }}><Visual vis={a.visual} t={t} v={v} mulai={ketuk} kartu /></AbsoluteFill>}
            </AbsoluteFill>
            {bisu && gaya === 'animasi' && turun < 0.5 && <TeksIsi a={a} t={t} v={v} />}
            {a.gambar.filter((g) => g.posisi !== 'latar').map(seq)}
            {i > 0 && gaya === 'animasi' && !adaKulit(v) && <Sapuan t={t} i={i} />}
        </AbsoluteFill>
    );
}

/** Transisi: panel warna menyapu layar di awal adegan. */
function Sapuan({ t, i }: { t: Tema; i: number }) {
    const f = useCurrentFrame(), { width, height } = useVideoConfig();
    if (f > 14) return null;
    const x = interpolate(f, [0, 14], [-1.3, 1.3], { easing: Easing.inOut(Easing.cubic) });
    const arah = i % 2 ? 1 : -1;
    return <AbsoluteFill style={{ pointerEvents: 'none' }}><div style={{ position: 'absolute', top: -height * 0.2, left: 0, width: width * 0.9, height: height * 1.4, background: i % 2 ? t.aksen : t.latar2, transform: `translateX(${arah * x * width}px) skewX(${-14 * arah}deg)`, opacity: 0.95 }} /></AbsoluteFill>;
}

/** Emoji besar sebagai stiker di tengah, memantul & bergoyang. */
function IkonBesar({ ikon, mulai }: { ikon: string; mulai: number }) {
    const f = useCurrentFrame() - mulai, { fps, width, height } = useVideoConfig();
    const m = spring({ frame: f, fps, config: { damping: 8, mass: 0.6 } });
    const s = Math.min(width, height);
    return (
        <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center', paddingTop: height * 0.1 }}>
            <div style={{ width: s * 0.5, height: s * 0.5, borderRadius: '50%', background: 'rgba(255,255,255,0.1)', border: '3px solid rgba(255,255,255,0.18)', display: 'grid', placeItems: 'center', transform: `scale(${m}) rotate(${Math.sin(f / 9) * 6}deg) translateY(${Math.sin(f / 14) * 10}px)` }}>
                <span style={{ fontSize: s * 0.26 }}>{ikon}</span>
            </div>
        </AbsoluteFill>
    );
}

const fmtAngka = (n: number) => (Math.abs(n) >= 1e9 ? `${(n / 1e9).toLocaleString('id-ID', { maximumFractionDigits: 1 })} M` : Math.abs(n) >= 1e6 ? `${(n / 1e6).toLocaleString('id-ID', { maximumFractionDigits: 1 })} jt` : n.toLocaleString('id-ID', { maximumFractionDigits: 1 }));

/** Visual pendukung: angka bergerak, daftar, perbandingan, grafik batang, kutipan. */
function Visual({ vis, t, v, mulai, kartu }: { vis: VisualV; t: Tema; v?: Tampilan; mulai: number; kartu?: boolean }) {
    const f = useCurrentFrame() - mulai, { fps, width, height } = useVideoConfig(), vertikal = height > width;
    const terang = v === 'papantulis' || v === 'kolase' || (adaKulit(v) && KULIT[v].terang);
    const bgKartu = terang ? '#ffffff' : kartu ? 'rgba(10,14,25,0.82)' : 'rgba(255,255,255,0.09)';
    const garis = terang ? '2px solid rgba(0,0,0,0.12)' : '2px solid rgba(255,255,255,0.16)';
    const teks = terang ? '#1d1d1f' : '#ffffff';
    const m = spring({ frame: f, fps, config: { damping: 14 } });
    const lebar = vertikal ? width * 0.84 : width * 0.62;
    const wadah = (isi: React.ReactNode) => <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center', paddingBottom: vertikal ? height * 0.12 : height * 0.1 }}><div style={{ width: lebar, opacity: m, transform: `translateY(${interpolate(m, [0, 1], [60, 0])}px)` }}>{isi}</div></AbsoluteFill>;
    if (vis.jenis === 'angka') {
        const p = interpolate(f, [0, fps * 1.1], [0, 1], { extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic) });
        const nilai = vis.nilai * p, bulat = Number.isInteger(vis.nilai);
        return wadah(
            <div style={{ textAlign: 'center', color: teks }}>
                <div style={{ fontSize: vertikal ? 190 : 150, fontWeight: 900, lineHeight: 1, letterSpacing: -4, color: t.aksen, fontVariantNumeric: 'tabular-nums', transform: `scale(${1 + Math.max(0, 1 - Math.abs(f - fps * 1.1) / 6) * 0.08})` }}>
                    {vis.awalan ? <span style={{ fontSize: '0.45em', marginRight: 10 }}>{vis.awalan}</span> : null}{fmtAngka(bulat ? Math.round(nilai) : Math.round(nilai * 10) / 10)}{vis.akhiran ? <span style={{ fontSize: '0.45em', marginLeft: 6 }}>{vis.akhiran}</span> : null}
                </div>
                <div style={{ height: 10, margin: '26px auto 18px', width: `${p * 70}%`, background: t.aksen, borderRadius: 6 }} />
                {vis.label && <div style={{ fontSize: vertikal ? 48 : 40, fontWeight: 700, color: teks, opacity: interpolate(f, [fps * 0.6, fps * 1.1], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }) }}>{vis.label}</div>}
            </div>);
    }
    if (vis.jenis === 'daftar') return wadah(
        <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
            {vis.butir.map((b, i) => { const mi = spring({ frame: f - 6 - i * 9, fps, config: { damping: 15 } }); return (
                <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 24, background: bgKartu, border: garis, borderRadius: 26, padding: '22px 30px', opacity: mi, transform: `translateX(${interpolate(mi, [0, 1], [i % 2 ? 120 : -120, 0])}px)` }}>
                    <span style={{ flex: 'none', width: 64, height: 64, borderRadius: 18, background: t.aksen, color: '#111', display: 'grid', placeItems: 'center', fontSize: 36, fontWeight: 900 }}>{i + 1}</span>
                    <span style={{ fontSize: vertikal ? 46 : 38, fontWeight: 700, color: teks, lineHeight: 1.2 }}>{b}</span>
                </div>); })}
        </div>);
    if (vis.jenis === 'banding') {
        const k = (sisi: { judul: string; isi?: string }, i: number) => { const mi = spring({ frame: f - i * 8, fps, config: { damping: 14 } }); return (
            <div style={{ flex: 1, background: i ? t.aksen : bgKartu, color: i ? '#111' : teks, border: i ? 'none' : garis, borderRadius: 30, padding: '34px 26px', textAlign: 'center', opacity: mi, transform: `translateX(${interpolate(mi, [0, 1], [i ? 160 : -160, 0])}px) rotate(${interpolate(mi, [0, 1], [i ? 6 : -6, 0])}deg)` }}>
                <div style={{ fontSize: vertikal ? 50 : 42, fontWeight: 900, lineHeight: 1.1 }}>{sisi.judul}</div>
                {sisi.isi && <div style={{ fontSize: vertikal ? 34 : 28, fontWeight: 600, marginTop: 14, opacity: 0.85, lineHeight: 1.25 }}>{sisi.isi}</div>}
            </div>); };
        const vs = spring({ frame: f - 16, fps, config: { damping: 8 } });
        return wadah(
            <div style={{ position: 'relative', display: 'flex', gap: 26, alignItems: 'stretch' }}>
                {k(vis.kiri, 0)}{k(vis.kanan, 1)}
                <div style={{ position: 'absolute', left: '50%', top: '50%', width: 110, height: 110, marginLeft: -55, marginTop: -55, borderRadius: '50%', background: terang ? '#1d1d1f' : '#ffffff', color: terang ? '#fff' : '#111', display: 'grid', placeItems: 'center', fontSize: 44, fontWeight: 900, transform: `scale(${vs}) rotate(${(1 - vs) * 90}deg)`, boxShadow: '0 10px 30px rgba(0,0,0,0.3)' }}>VS</div>
            </div>);
    }
    if (vis.jenis === 'grafik') {
        const maks = Math.max(...vis.nilai.map(Math.abs), 1), tinggi = vertikal ? 470 : 360;
        return wadah(
            <div style={{ background: bgKartu, border: garis, borderRadius: 30, padding: '36px 30px 26px' }}>
                <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-around', gap: 22, height: tinggi }}>
                    {vis.nilai.map((n, i) => { const p = spring({ frame: f - 4 - i * 6, fps, config: { damping: 16 }, durationInFrames: 30 }); const tertinggi = Math.abs(n) === maks; return (
                        <div key={i} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'flex-end', height: '100%' }}>
                            <div style={{ fontSize: vertikal ? 42 : 34, fontWeight: 900, color: tertinggi ? t.aksen : teks, marginBottom: 12, opacity: p }}>{fmtAngka(Math.round(n * p * 10) / 10)}{vis.satuan || ''}</div>
                            <div style={{ width: '100%', height: `${(Math.abs(n) / maks) * 78 * p}%`, background: tertinggi ? t.aksen : (terang ? 'rgba(0,0,0,0.18)' : 'rgba(255,255,255,0.35)'), borderRadius: '18px 18px 6px 6px' }} />
                        </div>); })}
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-around', gap: 22, marginTop: 16 }}>{vis.label.map((l, i) => <div key={i} style={{ flex: 1, textAlign: 'center', fontSize: vertikal ? 32 : 26, fontWeight: 700, color: teks, opacity: 0.85 }}>{l}</div>)}</div>
            </div>);
    }
    // kutipan: tanda kutip besar + teks diketik
    const n = Math.round(interpolate(f, [4, 4 + vis.teks.length * 0.9], [0, vis.teks.length], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }));
    return wadah(
        <div style={{ background: bgKartu, border: garis, borderRadius: 32, padding: '44px 40px 36px', color: teks, position: 'relative' }}>
            <div style={{ position: 'absolute', top: -70, left: 26, fontSize: 200, lineHeight: 1, color: t.aksen, fontWeight: 900 }}>“</div>
            <div style={{ fontSize: vertikal ? 52 : 42, fontWeight: 700, lineHeight: 1.3 }}>{vis.teks.slice(0, n)}<span style={{ opacity: f % 16 < 8 && n < vis.teks.length ? 1 : 0 }}>|</span></div>
            {vis.oleh && <div style={{ marginTop: 20, fontSize: vertikal ? 34 : 28, opacity: interpolate(n, [vis.teks.length - 1, vis.teks.length], [0, 0.85], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }) }}>— {vis.oleh}</div>}
        </div>);
}

/* ── Caption per kata ── */
/** Mode tanpa suara: narasi tampil sebagai teks isi di bawah judul, muncul per baris. */
function TeksIsi({ a, t, v }: { a: AdeganV; t: Tema; v?: Tampilan }) {
    const f = useCurrentFrame(), { fps, width, height } = useVideoConfig(), vertikal = height > width;
    if (!a.narasi.trim() || a.narasi.trim() === a.teksLayar.trim()) return null;
    const m = spring({ frame: f - 10, fps, config: { damping: 18 } });
    const terang = v === 'papantulis' || v === 'kolase' || (adaKulit(v) && KULIT[v].terang);
    return (
        <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'flex-start', padding: vertikal ? `${height * 0.6}px 80px 0` : `${height * 0.64}px 200px 0` }}>
            <div style={{ opacity: m, transform: `translateY(${interpolate(m, [0, 1], [24, 0])}px)`, fontSize: vertikal ? 50 : 40, fontWeight: 600, lineHeight: 1.35, textAlign: 'center', color: t.teks, background: terang ? 'rgba(255,255,255,0.7)' : 'rgba(0,0,0,0.28)', padding: '18px 28px', borderRadius: 22, maxWidth: '100%' }}>{a.narasi}</div>
        </AbsoluteFill>
    );
}
function Captions({ kata, p }: { kata: KataV[]; p: PropsVideo }) {
    const f = useCurrentFrame(), { fps, width, height } = useVideoConfig(), t = f / fps, vertikal = height > width;
    const hal = useMemo(() => halamanCaption(kata), [kata]);
    const h = hal.find((x) => t >= x[0].dari - 0.05 && t <= x[x.length - 1].sampai + 0.2);
    if (!h) return null;
    const muncul = Math.round((h[0].dari - 0.05) * fps);
    const m = spring({ frame: f - muncul, fps, config: { damping: 15, mass: 0.5 } });
    const ukuran = vertikal ? 76 : 58;
    const gaya = p.caption.gaya, tema = p.tema;
    const terangLatar = p.gaya === 'animasi' && adaKulit(p.tampilan) && KULIT[p.tampilan].terang;
    return (
        <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'flex-start', paddingTop: p.caption.posisi === 'tengah' ? height * 0.46 : height * (vertikal ? 0.7 : 0.78) }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: '6px 18px', maxWidth: '88%', transform: `scale(${interpolate(m, [0, 1], [0.85, 1])})`, opacity: m }}>
                {h.map((k, i) => {
                    const aktif = t >= k.dari && t < k.sampai + 0.05;
                    const dasar: React.CSSProperties = { fontSize: ukuran, fontWeight: 900, lineHeight: 1.15, color: '#fff', WebkitTextStroke: gaya === 'bersih' ? undefined : '3px rgba(0,0,0,0.85)', paintOrder: 'stroke fill', textShadow: '0 4px 14px rgba(0,0,0,0.6)', padding: '2px 12px', borderRadius: 14, display: 'inline-block' } as any;
                    if (terangLatar) Object.assign(dasar, { color: tema.teks, WebkitTextStroke: '0px', textShadow: '0 2px 0 rgba(255,255,255,0.7)' });
                    if (aktif && gaya === 'sorot') Object.assign(dasar, { background: tema.aksen, color: '#111', WebkitTextStroke: '0px', textShadow: 'none' });
                    if (aktif && gaya === 'pop') Object.assign(dasar, { color: tema.aksen, transform: 'scale(1.14)' });
                    return <span key={`${i}-${k.dari}`} style={dasar}>{k.teks}</span>;
                })}
            </div>
        </AbsoluteFill>
    );
}

function Penutup({ teks, t }: { teks: string; t: Tema }) {
    const f = useCurrentFrame(), { fps, width, height } = useVideoConfig(), vertikal = height > width;
    const m = spring({ frame: f, fps, config: { damping: 12 } });
    return (
        <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center', background: `rgba(0,0,0,${0.55 * m})` }}>
            <div style={{ transform: `scale(${interpolate(m, [0, 1], [0.7, 1])})`, opacity: m, background: t.aksen, color: '#111', fontWeight: 900, fontSize: vertikal ? 80 : 64, padding: '34px 54px', borderRadius: 34, maxWidth: '82%', textAlign: 'center', lineHeight: 1.12 }}>{teks}</div>
        </AbsoluteFill>
    );
}

/** Komposisi utama. */
export function VideoKonten(p0: PropsVideo) {
    const p = useMemo(() => { const x = p0.gaya === 'animasi' && p0.tampilan && p0.tampilan !== 'standar' ? { ...p0, tema: temaTampilan(p0.tema, p0.tampilan) } : p0; return adaKulit(x.tampilan) && x.gaya === 'animasi' ? x : { ...x, tema: aksenAman(x.tema) }; }, [p0]);
    useFont(p.tema);
    const f = useCurrentFrame(), { fps, durationInFrames } = useVideoConfig();
    const w = useMemo(() => susunWaktu(p), [p.adegan, p.waktu, p.akhir, p.bisu]); // eslint-disable-line react-hooks/exhaustive-deps
    const kata = useMemo(() => susunKata(p, w.adegan), [p.adegan, p.kata, w]); // eslint-disable-line react-hooks/exhaustive-deps
    const fr = (d: number) => Math.round(d * fps);
    const t = f / fps;
    const bagi = p.gaya === 'wajah' && p.adegan.some((a, i) => a.gambar.some((g) => g.posisi === 'bagi' && t >= w.adegan[i].mulai + g.mulai && t < w.adegan[i].mulai + g.mulai + g.durasi));
    const vol = p.musik?.volume ?? 0.5;
    return (
        <AbsoluteFill style={{ background: p.tema.latar, fontFamily: fontKeluarga(p.tema), color: p.tema.teks }}>
            {p.gaya === 'wajah' && p.rekaman ? <Wajah src={p.rekaman.url} mulaiAdegan={w.adegan.map((x) => x.mulai)} bagi={bagi} bisu={!!p.rekamanBisu} /> : <Latar t={p.tema} v={p.tampilan} />}
            {p.adegan.map((a, i) => (
                <Sequence key={a.id} from={fr(w.adegan[i].mulai)} durationInFrames={Math.max(1, fr(w.adegan[i].durasi))} layout="absolute-fill">
                    <Adegan a={a} t={p.tema} gaya={p.gaya} v={p.tampilan} bisu={!!p.bisu} i={i} durasi={Math.max(1, fr(w.adegan[i].durasi))} />
                </Sequence>
            ))}
            {p.gaya === 'animasi' && adaKulit(p.tampilan) && <OverlayKulit v={p.tampilan} />}
            {p.caption.aktif && !p.bisu && <Captions kata={kata} p={p} />}
            {p.akhir?.teks && <Sequence from={fr(w.isi)} durationInFrames={fr(DURASI_AKHIR)} layout="absolute-fill"><Penutup teks={p.akhir.teks} t={p.tema} /></Sequence>}
            <div style={{ position: 'absolute', top: 0, left: 0, height: 8, width: `${(f / Math.max(1, durationInFrames - 1)) * 100}%`, background: p.tema.aksen, opacity: 0.9 }} />
            {p.suara && !p.bisu && (p.gaya !== 'wajah' || p.rekamanBisu) && <Audio src={p.suara.url} />}
            {p.musik?.url && <Audio src={p.musik.url} loop volume={(x) => {
                const tt = x / fps, total = durationInFrames / fps;
                const fade = Math.min(interpolate(tt, [0, 1], [0, 1], { extrapolateRight: 'clamp' }), interpolate(tt, [total - 1.2, total], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.quad) }));
                const bicara = tt < w.isi ? 0.22 : 0.6; // musik turun saat ada suara
                return Math.max(0, vol * bicara * fade);
            }} />}
            {(p.sfx || []).map((s, i) => <Sequence key={i} from={fr(s.detik)} durationInFrames={fr(3)}><Audio src={s.url} volume={s.volume ?? 0.6} /></Sequence>)}
        </AbsoluteFill>
    );
}

/** Lama video (frame) untuk komposisi & pratinjau. */
export function lamaFrame(p: PropsVideo) { return Math.max(1, Math.ceil(susunWaktu(p).total * p.fps)); }
