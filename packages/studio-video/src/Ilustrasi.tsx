/**
 * Gaya gambar 2D: latar bertekstur + ilustrasi yang "digambar" per adegan.
 * Teknik (kertas fractal-noise, garis kasar feDisplacementMap yang "mendidih" tiap 3 frame, stiker berbingkai,
 * butiran film, garis pindai) diadaptasi dari animation-styles oleh @neuraltech.ai — github.com/deenukhan/animation-styles (MIT).
 */
import React from 'react';
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import type { ElemenIlustrasi, IlustrasiV, KulitId } from './tipe';
import { KULIT, type Kulit } from './kulit';
export { KULIT, adaKulit, temaKulit } from './kulit';

/* ── Latar bertekstur per gaya ── */
const acak = (n: number) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
function Kertas({ id, opacity, freq = 0.8 }: { id: string; opacity: number; freq?: number }) {
    return <><filter id={id} x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency={freq} numOctaves={3} seed={7} /><feColorMatrix values="0 0 0 0 0.25  0 0 0 0 0.2  0 0 0 0 0.15  0 0 0 0.9 -0.32" /></filter><rect width="100%" height="100%" filter={`url(#${id})`} opacity={opacity} /></>;
}
export function LatarKulit({ v }: { v: KulitId }) {
    const f = useCurrentFrame(), { width: W, height: H } = useVideoConfig(), k = KULIT[v];
    const isi: React.ReactNode[] = [];
    if (v === 'papan-putih') isi.push(<rect key="b" x={18} y={18} width={W - 36} height={H - 36} rx={20} fill="none" stroke="#cfd2d6" strokeWidth={10} />);
    if (v === 'papan-kapur') isi.push(<Kertas key="k" id="kp" opacity={0.25} freq={0.6} />, <rect key="f" x={0} y={0} width={W} height={H} fill="none" stroke="#7a4b25" strokeWidth={56} />, <rect key="f2" x={28} y={28} width={W - 56} height={H - 56} fill="none" stroke="#5c3818" strokeWidth={6} />);
    if (v === 'coretan') { for (let y = 220; y < H; y += 64) isi.push(<line key={`l${y}`} x1={0} x2={W} y1={y} y2={y} stroke="#9cc3e6" strokeWidth={3} />); isi.push(<line key="m" x1={130} x2={130} y1={0} y2={H} stroke="#f28b8b" strokeWidth={4} />); for (let y = 120; y < H; y += 150) isi.push(<circle key={`o${y}`} cx={56} cy={y} r={18} fill={k.latar2} stroke="#c9c3b2" strokeWidth={3} />); }
    if (v === 'blueprint' || v === 'hologram') { const g = v === 'hologram' ? 'rgba(34,211,238,0.12)' : 'rgba(255,255,255,0.13)'; for (let x = 0; x < W; x += 54) isi.push(<line key={`x${x}`} x1={x} x2={x} y1={0} y2={H} stroke={g} strokeWidth={x % 270 === 0 ? 3 : 1.5} />); for (let y = 0; y < H; y += 54) isi.push(<line key={`y${y}`} x1={0} x2={W} y1={y} y2={y} stroke={g} strokeWidth={y % 270 === 0 ? 3 : 1.5} />); if (v === 'blueprint') isi.push(<rect key="t" x={W - 360} y={H - 160} width={320} height={120} fill="none" stroke="rgba(255,255,255,0.6)" strokeWidth={3} />); }
    if (v === 'pensil' || v === 'krayon' || v === 'guntingan') isi.push(<Kertas key="k" id={`k-${v}`} opacity={v === 'guntingan' ? 0.35 : 0.22} />);
    if (v === 'diagram') for (let x = 40; x < W; x += 70) for (let y = 40; y < H; y += 70) isi.push(<circle key={`d${x}-${y}`} cx={x} cy={y} r={2.6} fill="rgba(248,250,252,0.18)" />);
    if (v === 'stiker') for (let x = 30; x < W; x += 90) for (let y = 30; y < H; y += 90) isi.push(<circle key={`s${x}-${y}`} cx={x + ((y / 90) % 2) * 45} cy={y} r={5} fill="rgba(0,0,0,0.05)" />);
    if (v === 'memphis') {
        const warna = ['#4dd0e1', '#ffd54f', '#ff4f81', '#81c784', '#1d1d1f'];
        for (let i = 0; i < 26; i++) {
            const x = acak(i) * W, y = acak(i + 50) * H, w = warna[i % warna.length], r = 14 + acak(i + 9) * 26, rot = (acak(i + 3) * 360 + f * (i % 2 ? 0.3 : -0.3)) % 360;
            isi.push(i % 3 === 0 ? <path key={i} d={`M${x} ${y} q 20 -30 40 0 t 40 0 t 40 0`} fill="none" stroke={w} strokeWidth={7} strokeLinecap="round" transform={`rotate(${rot} ${x} ${y})`} />
                : i % 3 === 1 ? <polygon key={i} points={`${x},${y - r} ${x + r},${y + r} ${x - r},${y + r}`} fill={w} transform={`rotate(${rot} ${x} ${y})`} opacity={0.85} />
                    : <circle key={i} cx={x} cy={y} r={r * 0.45} fill="none" stroke={w} strokeWidth={6} />);
        }
    }
    if (v === 'satu-garis') isi.push(<circle key="c" cx={W * 0.85} cy={H * 0.12} r={W * 0.28} fill="rgba(255,255,255,0.08)" />);
    return (
        <AbsoluteFill style={{ background: `linear-gradient(180deg, ${k.latar} 0%, ${k.latar2} 100%)` }}>
            <svg width={W} height={H} style={{ position: 'absolute', inset: 0 }}>{isi}</svg>
        </AbsoluteFill>
    );
}

/** Lapisan atas: butiran film + vinyet + kedip (film bisu, berita lama) atau garis pindai (hologram). */
export function OverlayKulit({ v }: { v: KulitId }) {
    const f = useCurrentFrame(), { width: W, height: H } = useVideoConfig(), k = KULIT[v];
    if (k.overlay === 'film') {
        const seed = Math.floor(f / 2) % 97;
        return (
            <AbsoluteFill style={{ pointerEvents: 'none', opacity: 0.92 + acak(seed) * 0.08 }}>
                <svg width={W} height={H} style={{ position: 'absolute', inset: 0 }}>
                    <defs>
                        <filter id={`g${seed}`} x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency={0.9} numOctaves={2} seed={seed} /><feColorMatrix values="0 0 0 0 0.1  0 0 0 0 0.08  0 0 0 0 0.05  0 0 0 0.55 0" /></filter>
                        <radialGradient id="vin" cx="50%" cy="50%" r="70%"><stop offset="55%" stopColor="rgba(0,0,0,0)" /><stop offset="100%" stopColor="rgba(20,12,4,0.65)" /></radialGradient>
                    </defs>
                    <rect width={W} height={H} filter={`url(#g${seed})`} opacity={0.35} />
                    {acak(seed + 1) > 0.55 && <line x1={acak(seed + 2) * W} x2={acak(seed + 2) * W + 6} y1={0} y2={H} stroke="rgba(30,20,10,0.35)" strokeWidth={2} />}
                    <rect width={W} height={H} fill="url(#vin)" />
                </svg>
            </AbsoluteFill>
        );
    }
    if (k.overlay === 'scan') {
        const geser = (f * 3) % 8;
        return (
            <AbsoluteFill style={{ pointerEvents: 'none' }}>
                <svg width={W} height={H} style={{ position: 'absolute', inset: 0 }}>
                    {Array.from({ length: Math.ceil(H / 8) }, (_, i) => <line key={i} x1={0} x2={W} y1={i * 8 + geser} y2={i * 8 + geser} stroke="rgba(34,211,238,0.06)" strokeWidth={2} />)}
                    <rect x={0} y={((f * 9) % (H + 200)) - 200} width={W} height={160} fill="rgba(34,211,238,0.05)" />
                </svg>
            </AbsoluteFill>
        );
    }
    return null;
}

/* ── Ilustrasi per adegan ── */
const warna = (k: Kulit, x: string | undefined, cadangan: string) => (!x ? cadangan : /^#[0-9a-f]{3,8}$/i.test(x) ? (k.id === 'satu-garis' || k.id === 'berita-lama' ? cadangan : x) : k.palet[x] || cadangan);
/** Titik tengah kasar sebuah elemen (untuk pusat putar/membesar). */
function pusat(e: ElemenIlustrasi): [number, number] {
    if (e.b === 'lingkaran') return [e.x ?? 500, e.y ?? 500];
    if (e.b === 'kotak') return [(e.x ?? 0) + (e.w ?? 0) / 2, (e.y ?? 0) + (e.h ?? 0) / 2];
    if (e.b === 'garis' || e.b === 'panah') return [((e.x ?? 0) + (e.x2 ?? 0)) / 2, ((e.y ?? 0) + (e.y2 ?? 0)) / 2];
    if (e.b === 'teks') return [e.x ?? 500, e.y ?? 500];
    const n = (e.d || '').match(/-?\d+(\.\d+)?/g)?.map(Number) || [];
    if (n.length < 2) return [500, 500];
    let sx = 0, sy = 0, c = 0; for (let i = 0; i + 1 < n.length; i += 2) { sx += n[i]; sy += n[i + 1]; c++; }
    return [sx / c, sy / c];
}

export function IlustrasiAdegan({ il, v, durasi }: { il: IlustrasiV; v: KulitId; durasi: number }) {
    const f = useCurrentFrame(), { fps, width: W, height: H } = useVideoConfig(), k = KULIT[v];
    const vertikal = H > W, sisi = vertikal ? W * 0.8 : H * 0.56;
    const kiri = (W - sisi) / 2, atas = vertikal ? H * 0.215 : H * 0.2;
    const boil = k.boil ? Math.floor(f / 3) : 0;
    const idKasar = `kasar-${v}-${boil % 5}`;
    const jendela = Math.max(fps * 1.2, durasi * 0.62); // semua elemen mulai digambar dalam ±60% awal adegan
    return (
        <AbsoluteFill style={{ pointerEvents: 'none' }}>
            <svg width={sisi} height={sisi} viewBox="0 0 1000 1000" style={{ position: 'absolute', left: kiri, top: atas, overflow: 'visible' }}>
                <defs>
                    {k.kasar && <filter id={idKasar} x="-10%" y="-10%" width="120%" height="120%"><feTurbulence type="fractalNoise" baseFrequency={k.kasar.freq} numOctaves={2} seed={(boil % 5) + 3} result="n" /><feDisplacementMap in="SourceGraphic" in2="n" scale={k.kasar.skala} xChannelSelector="R" yChannelSelector="G" /></filter>}
                    {(k.isi === 'arsir' || k.isi === 'krayon') && Object.entries(k.palet).map(([n, c]) => <pattern key={n} id={`arsir-${v}-${n}`} width={k.isi === 'krayon' ? 14 : 18} height={k.isi === 'krayon' ? 14 : 18} patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><line x1={0} y1={0} x2={0} y2={18} stroke={c} strokeWidth={k.isi === 'krayon' ? 10 : 4} opacity={k.isi === 'krayon' ? 0.75 : 0.55} /></pattern>)}
                    {k.gores === 'neon' && <filter id={`neon-${v}`} x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="6" result="b" /><feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge></filter>}
                </defs>
                <g filter={k.kasar ? `url(#${idKasar})` : k.gores === 'neon' ? `url(#neon-${v})` : undefined}>
                    {il.elemen.map((e, i) => <Bentuk key={i} e={e} i={i} k={k} f={f} fps={fps} jendela={jendela} boil={boil} />)}
                </g>
            </svg>
        </AbsoluteFill>
    );
}

function Bentuk({ e, i, k, f, fps, jendela, boil }: { e: ElemenIlustrasi; i: number; k: Kulit; f: number; fps: number; jendela: number; boil: number }) {
    const mulai = Math.round(Math.min(0.85, Math.max(0, e.mulai ?? i * 0.07)) * jendela);
    const lf = f - mulai; if (lf < 0) return null;
    const masuk = e.masuk || (k.gores === 'tanpa' ? 'pop' : 'gambar');
    const gores = interpolate(lf, [0, fps * 0.7], [0, 1], { extrapolateRight: 'clamp' });
    const isiM = masuk === 'gambar' ? interpolate(lf, [fps * 0.45, fps * 0.85], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }) : 1;
    const sp = spring({ frame: lf, fps, config: { damping: 11, mass: 0.6 } });
    const [cx, cy] = pusat(e);
    // Transform masuk + gerakan lanjutan + "boil" (getar gambar tangan, berganti tiap 3 frame).
    let tr = '';
    if (masuk === 'pop' || masuk === 'tumbuh') tr += `translate(${cx} ${cy}) scale(${masuk === 'pop' ? sp : interpolate(sp, [0, 1], [0.2, 1])}) translate(${-cx} ${-cy}) `;
    if (masuk === 'geser') tr += `translate(${interpolate(sp, [0, 1], [-260, 0])} 0) `;
    if (masuk === 'naik') tr += `translate(0 ${interpolate(sp, [0, 1], [220, 0])}) `;
    const t = lf / fps;
    if (e.lalu === 'goyang') tr += `rotate(${Math.sin(t * 4) * 4} ${cx} ${cy}) `;
    if (e.lalu === 'putar') tr += `rotate(${(t * 60) % 360} ${cx} ${cy}) `;
    if (e.lalu === 'melayang') tr += `translate(0 ${Math.sin(t * 2.4 + i) * 12}) `;
    if (e.lalu === 'denyut') tr += `translate(${cx} ${cy}) scale(${1 + Math.sin(t * 5) * 0.05}) translate(${-cx} ${-cy}) `;
    if (k.boil) tr += `translate(${(acak(boil * 7 + i) - 0.5) * 3} ${(acak(boil * 11 + i) - 0.5) * 3}) `;
    if (k.id === 'guntingan') tr += `rotate(${(acak(i) - 0.5) * 4} ${cx} ${cy}) `;
    const op = masuk === 'pudar' ? interpolate(lf, [0, fps * 0.5], [0, 1], { extrapolateRight: 'clamp' }) : 1;

    const garisW = warna(k, e.garis, k.garis), tebal = (e.tebal ?? 1) * k.tebal;
    const isiKey = e.isi && !/^#/.test(e.isi) ? e.isi : null;
    const isiW = !e.isi || e.isi === 'none' ? 'none'
        : k.isi === 'kosong' ? 'none'
            : (k.isi === 'arsir' || k.isi === 'krayon') && isiKey ? `url(#arsir-${k.id}-${isiKey})`
                : warna(k, e.isi, k.palet.utama);
    const isiOp = k.isi === 'tipis' ? 0.18 : 1;
    const tanpaIsi = !e.isi || e.isi === 'none';
    // Garis tanpa isi (mis. grafik) tetap digambar walau gayanya tanpa garis tepi (flat, stiker, guntingan).
    const pakaiGores = e.b !== 'teks' && (k.gores !== 'tanpa' ? garisW !== 'none' : tanpaIsi);
    const dash = masuk === 'gambar' && pakaiGores ? { pathLength: 1, strokeDasharray: 1, strokeDashoffset: 1 - gores } : {};
    const umum: any = { stroke: pakaiGores || e.b === 'garis' || e.b === 'panah' ? garisW === 'none' ? warna(k, e.garis, k.palet.gelap) : garisW : 'none', strokeWidth: e.b === 'garis' || e.b === 'panah' || (k.gores === 'tanpa' && tanpaIsi) ? Math.max(tebal, 10 * (e.tebal ?? 1)) : tebal, strokeLinecap: 'round', strokeLinejoin: 'round' };
    const isiProps = { fill: isiW, fillOpacity: isiOp * isiM };
    let el: React.ReactNode = null;
    if (e.b === 'path') el = <path d={e.d} {...umum} {...isiProps} {...dash} />;
    else if (e.b === 'lingkaran') el = <circle cx={e.x} cy={e.y} r={e.r ?? 60} {...umum} {...isiProps} {...dash} />;
    else if (e.b === 'kotak') el = <rect x={e.x} y={e.y} width={e.w ?? 100} height={e.h ?? 100} rx={e.r ?? 18} {...umum} {...isiProps} {...dash} />;
    else if (e.b === 'garis' || e.b === 'panah') {
        const x1 = e.x ?? 0, y1 = e.y ?? 0, x2 = e.x2 ?? 0, y2 = e.y2 ?? 0, a = Math.atan2(y2 - y1, x2 - x1), p = 34;
        const dasar = { ...umum, fill: 'none', pathLength: 1, strokeDasharray: 1, strokeDashoffset: 1 - gores };
        el = <><path d={`M${x1} ${y1} L${x2} ${y2}`} {...dasar} />{e.b === 'panah' && gores > 0.85 && <path d={`M${x2 - p * Math.cos(a - 0.5)} ${y2 - p * Math.sin(a - 0.5)} L${x2} ${y2} L${x2 - p * Math.cos(a + 0.5)} ${y2 - p * Math.sin(a + 0.5)}`} {...umum} fill="none" />}</>;
    } else if (e.b === 'teks') {
        const n = Math.round(interpolate(lf, [0, Math.max(6, (e.teks || '').length * 1.5)], [0, (e.teks || '').length], { extrapolateRight: 'clamp' }));
        el = <text x={e.x} y={e.y} textAnchor="middle" dominantBaseline="middle" fontSize={e.ukuran ?? 64} fontWeight={800} fill={warna(k, e.isi, k.teks)} style={{ fontFamily: 'inherit' }}>{(e.teks || '').slice(0, n)}</text>;
    }
    // Stiker: bingkai putih tebal + bayangan; guntingan: bayangan kertas.
    const bingkai = k.stiker && !tanpaIsi && e.b !== 'teks' && e.b !== 'garis' && e.b !== 'panah'
        ? React.cloneElement(el as React.ReactElement, { stroke: '#ffffff', strokeWidth: 26, fill: '#ffffff', fillOpacity: 1, strokeDasharray: undefined, strokeDashoffset: undefined, pathLength: undefined })
        : null;
    const bayang = (k.bayangan || k.stiker) && !tanpaIsi && e.b !== 'teks' && e.b !== 'garis' && e.b !== 'panah'
        ? <g transform={`translate(8 12)`} opacity={0.22}>{React.cloneElement((bingkai || el) as React.ReactElement, { fill: '#000', stroke: k.stiker ? '#000' : 'none', fillOpacity: 1 })}</g>
        : null;
    return <g transform={tr} opacity={op}>{bayang}{bingkai}{el}</g>;
}
