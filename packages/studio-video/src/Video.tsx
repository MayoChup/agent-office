import React, { useEffect, useMemo, useState } from 'react';
import { AbsoluteFill, Audio, Img, OffthreadVideo, Sequence, continueRender, delayRender, interpolate, spring, useCurrentFrame, useVideoConfig, Easing } from 'remotion';
import type { AdeganV, GambarV, PropsVideo, Tema, KataV } from './tipe';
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
            {bola.map((b, i) => <div key={i} style={{ position: 'absolute', left: b.x - b.r / 2, top: b.y - b.r / 2, width: b.r, height: b.r, borderRadius: '50%', background: i === 1 ? t.aksen : t.latar2, opacity: i === 1 ? 0.13 : 0.35, filter: 'blur(80px)' }} />)}
        </AbsoluteFill>
    );
}

/* ── Video wajah: zoom bergantian tiap adegan, pindah ke separuh bawah saat ada gambar "bagi" ── */
function Wajah({ src, mulaiAdegan, bagi }: { src: string; mulaiAdegan: number[]; bagi: boolean }) {
    const f = useCurrentFrame(), { fps } = useVideoConfig(), t = f / fps;
    let idx = 0; for (let i = 0; i < mulaiAdegan.length; i++) if (t >= mulaiAdegan[i]) idx = i;
    const sejak = Math.max(0, f - Math.round(mulaiAdegan[idx] * fps));
    const tuju = idx % 2 === 1 ? 1.12 : 1;
    const dari = idx % 2 === 1 ? 1 : 1.12;
    const s = idx === 0 ? 1 : interpolate(spring({ frame: sejak, fps, config: { damping: 200 }, durationInFrames: 8 }), [0, 1], [dari, tuju]);
    return (
        <AbsoluteFill style={{ top: bagi ? '50%' : 0, overflow: 'hidden' }}>
            <OffthreadVideo src={src} style={{ width: '100%', height: '100%', objectFit: 'cover', transform: `scale(${s})` }} />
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
    if (g.posisi === 'latar') return <AbsoluteFill style={{ opacity: Math.min(interpolate(f, [0, 10], [0, 1], { extrapolateRight: 'clamp' }), keluar) }}><Img src={g.media.url} style={{ width: '100%', height: '100%', objectFit: 'cover', filter: 'blur(14px) brightness(0.45)', transform: 'scale(1.1)' }} /></AbsoluteFill>;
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
function TeksLayar({ a, t, gaya, turun = 0 }: { a: AdeganV; t: Tema; gaya: PropsVideo['gaya']; turun?: number }) {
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
    const ukuran = (vertikal ? 1 : 0.8) * (kata.length <= 3 ? 118 : kata.length <= 6 ? 96 : 76);
    const ikonM = spring({ frame: f, fps, config: { damping: 9, mass: 0.6 } });
    return (
        <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center', padding: vertikal ? '0 70px' : '0 160px', paddingBottom: vertikal ? height * 0.18 : height * 0.12, flexDirection: 'column', gap: 30, transform: `translateY(${turun * height * (vertikal ? 0.19 : 0.24)}px) scale(${1 - turun * 0.12})` }}>
            {a.ikon && turun < 0.5 && <div style={{ fontSize: ukuran * 1.5, transform: `scale(${ikonM}) translateY(${Math.sin(f / 12) * 6}px)` }}>{a.ikon}</div>}
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: `0 ${ukuran * 0.28}px`, fontSize: ukuran, fontWeight: 800, lineHeight: 1.1, textAlign: 'center', letterSpacing: -1 }}>
                {kata.map((k, i) => {
                    const m = spring({ frame: f - i * 3, fps, config: { damping: 13, mass: 0.6 } });
                    const on = sorot.has(bersih(k));
                    return <span key={i} style={{ display: 'inline-block', color: on ? t.aksen : t.teks, opacity: m, transform: `translateY(${interpolate(m, [0, 1], [50, 0])}px)`, textShadow: '0 6px 24px rgba(0,0,0,0.35)' }}>{k}</span>;
                })}
            </div>
        </AbsoluteFill>
    );
}

function Adegan({ a, t, gaya }: { a: AdeganV; t: Tema; gaya: PropsVideo['gaya'] }) {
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
            <TeksLayar a={a} t={t} gaya={gaya} turun={gaya === 'animasi' ? turun : 0} />
            {a.gambar.filter((g) => g.posisi !== 'latar').map(seq)}
        </AbsoluteFill>
    );
}

/* ── Caption per kata ── */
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
export function VideoKonten(p: PropsVideo) {
    useFont(p.tema);
    const f = useCurrentFrame(), { fps, durationInFrames } = useVideoConfig();
    const w = useMemo(() => susunWaktu(p), [p.adegan, p.waktu, p.akhir]); // eslint-disable-line react-hooks/exhaustive-deps
    const kata = useMemo(() => susunKata(p, w.adegan), [p.adegan, p.kata, w]); // eslint-disable-line react-hooks/exhaustive-deps
    const fr = (d: number) => Math.round(d * fps);
    const t = f / fps;
    const bagi = p.gaya === 'wajah' && p.adegan.some((a, i) => a.gambar.some((g) => g.posisi === 'bagi' && t >= w.adegan[i].mulai + g.mulai && t < w.adegan[i].mulai + g.mulai + g.durasi));
    const vol = p.musik?.volume ?? 0.5;
    return (
        <AbsoluteFill style={{ background: p.tema.latar, fontFamily: fontKeluarga(p.tema), color: p.tema.teks }}>
            {p.gaya === 'wajah' && p.rekaman ? <Wajah src={p.rekaman.url} mulaiAdegan={w.adegan.map((x) => x.mulai)} bagi={bagi} /> : <LatarAnimasi t={p.tema} />}
            {p.adegan.map((a, i) => (
                <Sequence key={a.id} from={fr(w.adegan[i].mulai)} durationInFrames={Math.max(1, fr(w.adegan[i].durasi))} layout="absolute-fill">
                    <Adegan a={a} t={p.tema} gaya={p.gaya} />
                </Sequence>
            ))}
            {p.caption.aktif && <Captions kata={kata} p={p} />}
            {p.akhir?.teks && <Sequence from={fr(w.isi)} durationInFrames={fr(DURASI_AKHIR)} layout="absolute-fill"><Penutup teks={p.akhir.teks} t={p.tema} /></Sequence>}
            <div style={{ position: 'absolute', top: 0, left: 0, height: 8, width: `${(f / Math.max(1, durationInFrames - 1)) * 100}%`, background: p.tema.aksen, opacity: 0.9 }} />
            {p.gaya !== 'wajah' && p.suara && <Audio src={p.suara.url} />}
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
