import React, { useEffect, useMemo, useState } from 'react';
import { Audio, Video } from '@remotion/media';
import { AbsoluteFill, Img, Sequence, continueRender, delayRender, interpolate, spring, useCurrentFrame, useVideoConfig, Easing } from 'remotion';
import type { AdeganV, GambarV, PropsVideo, Tema, KataV, Tampilan } from './tipe';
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
    if (v === 'papantulis') return { ...t, latar: '#f7f5ef', latar2: '#ecebe4', teks: '#1d1d1f' };
    if (v === 'kolase') return { ...t, latar: '#eee3cf', latar2: '#e2d3b8', teks: '#1d1d1f' };
    return t;
}
function Latar({ t, v }: { t: Tema; v?: Tampilan }) {
    const f = useCurrentFrame(), { width, height } = useVideoConfig();
    if (v === 'kinetik') return <AbsoluteFill style={{ background: t.latar }} />;
    if (v === 'motion2d') {
        const s = Math.min(width, height);
        const bentuk = [
            { x: 0.18, y: 0.2, r: 0.16, k: 'o', w: t.aksen, op: 0.9, p: 0 }, { x: 0.82, y: 0.3, r: 0.12, k: 'kotak', w: t.teks, op: 0.12, p: 1 },
            { x: 0.78, y: 0.82, r: 0.2, k: 'segitiga', w: t.aksen, op: 0.5, p: 2 }, { x: 0.15, y: 0.78, r: 0.09, k: 'o', w: t.teks, op: 0.14, p: 3 }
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
function TeksLayar({ a, t, gaya, turun = 0, v }: { a: AdeganV; t: Tema; gaya: PropsVideo['gaya']; turun?: number; v?: Tampilan }) {
    const f = useCurrentFrame(), { fps, width, height } = useVideoConfig(), vertikal = height > width;
    const kata = pecahKata(a.teksLayar); if (!kata.length) return null;
    const sorot = new Set((a.sorot || []).map(bersih));
    if (gaya === 'wajah') {
        const m = spring({ frame: f, fps, config: { damping: 16 } });
        return (
            <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'flex-start', paddingTop: height * 0.07 }}>
                <div style={{ transform: `translateY(${interpolate(m, [0, 1], [-40, 0])}px)`, opacity: m, background: t.aksen, color: '#111', fontWeight: 800, fontSize: vertikal ? 54 : 46, padding: '14px 30px', borderRadius: 18, maxWidth: '86%', textAlign: 'center', lineHeight: 1.15, boxShadow: '0 12px 30px rgba(0,0,0,0.35)' }}>{a.teksLayar}</div>
            </AbsoluteFill>
        );
    }
    const ukuran = (vertikal ? 1 : 0.8) * (kata.length <= 3 ? 118 : kata.length <= 6 ? 96 : 76) * (v === 'kinetik' ? 1.22 : v === 'papantulis' ? 1.35 : 1);
    const terang = v === 'papantulis' || v === 'kolase';
    const ikonM = spring({ frame: f, fps, config: { damping: 9, mass: 0.6 } });
    return (
        <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center', padding: vertikal ? '0 70px' : '0 160px', paddingBottom: vertikal ? height * 0.18 : height * 0.12, flexDirection: 'column', gap: 30, transform: `translateY(${turun * height * (vertikal ? 0.19 : 0.24)}px) scale(${1 - turun * 0.12})` }}>
            {a.ikon && turun < 0.5 && <div style={{ fontSize: ukuran * 1.5, transform: `scale(${ikonM}) translateY(${Math.sin(f / 12) * 6}px)` }}>{a.ikon}</div>}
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
                    if (v === 'motion2d') return <span key={i} style={{ display: 'inline-block', color: on ? t.aksen : t.teks, opacity: m, transform: `translateX(${interpolate(m, [0, 1], [-80, 0])}px)` }}>{k}</span>;
                    return <span key={i} style={{ display: 'inline-block', color: on ? t.aksen : t.teks, opacity: m, transform: `translateY(${interpolate(m, [0, 1], [50, 0])}px)`, textShadow: terang ? 'none' : '0 6px 24px rgba(0,0,0,0.35)' }}>{k}</span>;
                })}
            </div>
        </AbsoluteFill>
    );
}

function Adegan({ a, t, gaya, v, bisu }: { a: AdeganV; t: Tema; gaya: PropsVideo['gaya']; v?: Tampilan; bisu?: boolean }) {
    const f = useCurrentFrame(), { fps } = useVideoConfig();
    // Kartu gambar "popup" muncul → teks besar turun memberi ruang (tidak saling menutupi).
    const popup = a.gambar.filter((g) => g.posisi === 'popup');
    let turun = 0;
    for (const g of popup) {
        const m = Math.round(g.mulai * fps), s = m + Math.round(g.durasi * fps);
        if (f >= m - 2 && f <= s + 8) turun = Math.max(turun, Math.min(spring({ frame: f - m + 2, fps, config: { damping: 200 }, durationInFrames: 10 }), interpolate(f, [s - 4, s + 8], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })));
    }
    const seq = (g: GambarV) => <Sequence key={g.id} from={Math.round(g.mulai * fps)} durationInFrames={Math.max(1, Math.round(g.durasi * fps))} layout="absolute-fill"><Gambar g={g} t={t} /></Sequence>;
    return (
        <AbsoluteFill>
            {a.gambar.filter((g) => g.posisi === 'latar').map(seq)}
            <TeksLayar a={a} t={t} gaya={gaya} turun={gaya === 'animasi' ? turun : 0} v={gaya === 'animasi' ? v : undefined} />
            {bisu && gaya === 'animasi' && turun < 0.5 && <TeksIsi a={a} t={t} v={v} />}
            {a.gambar.filter((g) => g.posisi !== 'latar').map(seq)}
        </AbsoluteFill>
    );
}

/* ── Caption per kata ── */
/** Mode tanpa suara: narasi tampil sebagai teks isi di bawah judul, muncul per baris. */
function TeksIsi({ a, t, v }: { a: AdeganV; t: Tema; v?: Tampilan }) {
    const f = useCurrentFrame(), { fps, width, height } = useVideoConfig(), vertikal = height > width;
    if (!a.narasi.trim() || a.narasi.trim() === a.teksLayar.trim()) return null;
    const m = spring({ frame: f - 10, fps, config: { damping: 18 } });
    const terang = v === 'papantulis' || v === 'kolase';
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
    return (
        <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'flex-start', paddingTop: p.caption.posisi === 'tengah' ? height * 0.46 : height * (vertikal ? 0.7 : 0.78) }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: '6px 18px', maxWidth: '88%', transform: `scale(${interpolate(m, [0, 1], [0.85, 1])})`, opacity: m }}>
                {h.map((k, i) => {
                    const aktif = t >= k.dari && t < k.sampai + 0.05;
                    const dasar: React.CSSProperties = { fontSize: ukuran, fontWeight: 900, lineHeight: 1.15, color: '#fff', WebkitTextStroke: gaya === 'bersih' ? undefined : '3px rgba(0,0,0,0.85)', paintOrder: 'stroke fill', textShadow: '0 4px 14px rgba(0,0,0,0.6)', padding: '2px 12px', borderRadius: 14, display: 'inline-block' } as any;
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
    const p = useMemo(() => (p0.gaya === 'animasi' && p0.tampilan && p0.tampilan !== 'standar' ? { ...p0, tema: temaTampilan(p0.tema, p0.tampilan) } : p0), [p0]);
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
                    <Adegan a={a} t={p.tema} gaya={p.gaya} v={p.tampilan} bisu={!!p.bisu} />
                </Sequence>
            ))}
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
