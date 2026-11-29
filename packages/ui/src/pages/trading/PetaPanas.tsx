import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Baris, ScreenerData, usd, kapOf } from './types';

import { Ikon } from '../../components/Ikon';
type Periode = '1H' | '1M' | '1B' | '3B' | '1T';
const PERIODE: Array<{ k: Periode; label: string }> = [{ k: '1H', label: 'Harian' }, { k: '1M', label: 'Mingguan' }, { k: '1B', label: 'Bulanan' }, { k: '3B', label: '3 bulan' }, { k: '1T', label: '1 tahun' }];
const nilai = (b: Baris, p: Periode) => (p === '1H' ? b.chg1d : p === '1M' ? (b.x?.mom.w1 ?? 0) : p === '1B' ? b.chg1m : p === '3B' ? b.chg3m : b.chg1y);
const SKALA: Record<Periode, number> = { '1H': 3, '1M': 6, '1B': 10, '3B': 20, '1T': 40 };

/** Warna kotak: hijau = naik, merah = turun, makin pekat makin besar geraknya. */
function warna(v: number, max: number) {
    const t = Math.min(1, Math.abs(v) / max);
    if (Math.abs(v) < max * 0.04) return '#3f4651';
    return v > 0 ? `hsl(142, ${45 + t * 30}%, ${34 - t * 14}%)` : `hsl(356, ${50 + t * 30}%, ${40 - t * 16}%)`;
}

interface Kotak { x: number; y: number; w: number; h: number }
/** Treemap "squarified" (Bruls dkk.): kotak sedekat mungkin dengan persegi. */
function squarify<T extends { v: number }>(items: T[], r: Kotak): Array<T & Kotak> {
    const out: Array<T & Kotak> = [];
    const total = items.reduce((a, i) => a + i.v, 0);
    if (!total || r.w <= 0 || r.h <= 0) return out;
    const scale = (r.w * r.h) / total;
    let rest = items.map((i) => ({ ...i, a: i.v * scale })).sort((a, b) => b.a - a.a);
    let { x, y, w, h } = r;
    const worst = (row: number[], side: number) => {
        const s = row.reduce((a, b) => a + b, 0);
        const mx = Math.max(...row), mn = Math.min(...row);
        return Math.max((side * side * mx) / (s * s), (s * s) / (side * side * mn));
    };
    while (rest.length) {
        const side = Math.min(w, h);
        const row = [rest[0]];
        let i = 1;
        while (i < rest.length && worst([...row, rest[i]].map((z) => z.a), side) <= worst(row.map((z) => z.a), side)) { row.push(rest[i]); i++; }
        const s = row.reduce((a, z) => a + z.a, 0);
        if (w >= h) {
            const cw = s / h; let cy = y;
            for (const z of row) { const ch = z.a / cw; out.push({ ...z, x, y: cy, w: cw, h: ch }); cy += ch; }
            x += cw; w -= cw;
        } else {
            const rh = s / w; let cx = x;
            for (const z of row) { const cw = z.a / rh; out.push({ ...z, x: cx, y, w: cw, h: rh }); cx += cw; }
            y += rh; h -= rh;
        }
        rest = rest.slice(row.length);
    }
    return out;
}

export function PetaPanas({ data, onOpen, watch }: { data: ScreenerData; onOpen: (s: string) => void; watch: string[] }) {
    const [periode, setPeriode] = useState<Periode>('1H');
    const [ukuran, setUkuran] = useState<'kap' | 'nilai' | 'rata'>('kap');
    const [lingkup, setLingkup] = useState<'semua' | 'watch'>('semua');
    const [sektor, setSektor] = useState('');
    const [industri, setIndustri] = useState('');
    const [hover, setHover] = useState<{ b: Baris; x: number; y: number } | null>(null);
    const box = useRef<HTMLDivElement>(null);
    const [dim, setDim] = useState({ w: 800, h: 560 });
    // Zoom & geser: z = perbesaran (1–6×), px/py = geseran layar. Label dihitung dari ukuran kotak DI LAYAR.
    const [vw, setVw] = useState({ z: 1, px: 0, py: 0 });
    const vwRef = useRef(vw); vwRef.current = vw;
    const geser = useRef({ ptr: new Map<number, { x: number; y: number }>(), moved: 0, jarak: 0 });
    const ZMAX = 6;
    const batas = (z: number, px: number, py: number) => ({ z, px: Math.min(0, Math.max(dim.w - dim.w * z, px)), py: Math.min(0, Math.max(dim.h - dim.h * z, py)) });
    const zoomDi = (f: number, cx = dim.w / 2, cy = dim.h / 2) => setVw((v) => { const z = Math.max(1, Math.min(ZMAX, v.z * f)); const k = z / v.z; return batas(z, cx - (cx - v.px) * k, cy - (cy - v.py) * k); });
    useEffect(() => { setVw({ z: 1, px: 0, py: 0 }); }, [sektor, industri, periode, ukuran, lingkup, dim.w, dim.h]);
    useEffect(() => {
        const el = box.current; if (!el) return;
        const roda = (e: WheelEvent) => {
            if (vwRef.current.z === 1 && e.deltaY > 0) return; // belum di-zoom & scroll ke bawah: biarkan halaman bergulir
            e.preventDefault();
            const r = el.getBoundingClientRect();
            zoomDi(e.deltaY < 0 ? 1.15 : 1 / 1.15, e.clientX - r.left, e.clientY - r.top);
        };
        el.addEventListener('wheel', roda, { passive: false });
        return () => el.removeEventListener('wheel', roda);
    });
    const posLokal = (e: { clientX: number; clientY: number }) => { const r = box.current!.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    const pDown = (e: React.PointerEvent) => {
        const g = geser.current; g.ptr.set(e.pointerId, posLokal(e)); if (g.ptr.size === 1) g.moved = 0;
        if (g.ptr.size === 2) { const [a, b] = [...g.ptr.values()]; g.jarak = Math.hypot(a.x - b.x, a.y - b.y); }
    };
    const pMove = (e: React.PointerEvent) => {
        const g = geser.current; const lama = g.ptr.get(e.pointerId); if (!lama) return;
        const baru = posLokal(e); g.ptr.set(e.pointerId, baru);
        if (g.ptr.size === 2) {
            const [a, b] = [...g.ptr.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y);
            if (g.jarak > 0) zoomDi(d / g.jarak, (a.x + b.x) / 2, (a.y + b.y) / 2);
            g.jarak = d; g.moved += 10; return;
        }
        const dx = baru.x - lama.x, dy = baru.y - lama.y; g.moved += Math.abs(dx) + Math.abs(dy);
        if (vwRef.current.z > 1) setVw((v) => batas(v.z, v.px + dx, v.py + dy));
    };
    const pUp = (e: React.PointerEvent) => { const g = geser.current; g.ptr.delete(e.pointerId); if (g.ptr.size < 2) g.jarak = 0; };
    useEffect(() => {
        const el = box.current; if (!el) return;
        const ro = new ResizeObserver(() => setDim({ w: el.clientWidth, h: el.clientWidth < 600 ? 640 : Math.max(520, Math.round(el.clientWidth * 0.56)) }));
        ro.observe(el); return () => ro.disconnect();
    }, []);
    const daftarSektor = useMemo(() => Array.from(new Set(data.baris.map((b) => b.sektor || 'Lainnya'))).sort(), [data.baris]);
    const daftarIndustri = useMemo(() => Array.from(new Set(data.baris.filter((b) => (b.sektor || 'Lainnya') === sektor).map((b) => b.industri || 'Lainnya'))).sort(), [data.baris, sektor]);
    const baris = data.baris.filter((b) => (lingkup === 'semua' || watch.includes(b.s)) && (!sektor || (b.sektor || 'Lainnya') === sektor) && (!industri || (b.industri || 'Lainnya') === industri));
    const adaKap = data.baris.some((b) => kapOf(b));
    const max = SKALA[periode];

    const layout = useMemo(() => {
        const sek = new Map<string, Baris[]>();
        // Satu sektor dipilih → kotak dikelompokkan per industri.
        for (const b of baris) { const k = sektor ? b.industri || 'Lainnya' : b.sektor || 'Lainnya'; sek.set(k, [...(sek.get(k) || []), b]); }
        const size = (b: Baris) => (ukuran === 'kap' ? Math.max(1, kapOf(b) || 1000) : ukuran === 'nilai' ? Math.max(1, (b.vol || 0) * b.harga / 1e6) : 1);
        const grup = Array.from(sek.entries()).map(([nama, list]) => ({ nama, list, v: list.reduce((a, b) => a + size(b), 0) }));
        const sektorBox = squarify(grup, { x: 0, y: 0, w: dim.w, h: dim.h });
        return sektorBox.map((g) => {
            const head = g.h * vw.z > 40 && g.w * vw.z > 60 ? 18 / vw.z : 0;
            const tiles = squarify(g.list.map((b) => ({ b, v: size(b) })), { x: g.x + 1, y: g.y + head + 1, w: g.w - 2, h: g.h - head - 2 });
            const avg = g.list.reduce((a, b) => a + nilai(b, periode) * size(b), 0) / Math.max(1, g.list.reduce((a, b) => a + size(b), 0));
            return { ...g, head, tiles, avg };
        });
    }, [baris, dim, ukuran, periode, sektor, vw.z]);
    const L = (k: Kotak) => ({ x: k.x * vw.z + vw.px, y: k.y * vw.z + vw.py, w: k.w * vw.z, h: k.h * vw.z });
    const diLayar = (k: { x: number; y: number; w: number; h: number }) => k.x + k.w > 0 && k.y + k.h > 0 && k.x < dim.w && k.y < dim.h;

    const urut = [...baris].sort((a, b) => nilai(b, periode) - nilai(a, periode));
    const naik = urut.slice(0, 10), turun = urut.slice(-10).reverse();

    return (
        <>
            <section className="sb-hero row-hero">
                <div><h1>Peta panas</h1><p>Besar kotak = {ukuran === 'kap' ? 'kapitalisasi pasar' : ukuran === 'nilai' ? 'nilai transaksi hari ini' : 'sama rata'}, warna = naik (hijau) atau turun (merah). Pilih sektor/industri supaya kotaknya lebih besar. Ketuk kotak untuk membuka sahamnya.</p></div>
            </section>
            <div className="sb-tools">
                <div className="sb-seg scroll">{PERIODE.map((p) => <button key={p.k} className={periode === p.k ? 'on' : ''} onClick={() => setPeriode(p.k)}>{p.label}</button>)}</div>
                <div className="sb-seg"><span className="sb-seg-l">Ukuran</span><button className={ukuran === 'kap' ? 'on' : ''} onClick={() => setUkuran('kap')}>Kapitalisasi</button><button className={ukuran === 'nilai' ? 'on' : ''} onClick={() => setUkuran('nilai')}>Nilai transaksi</button><button className={ukuran === 'rata' ? 'on' : ''} onClick={() => setUkuran('rata')}>Sama rata</button></div>
                <select className="hm-pilih" value={sektor} onChange={(e) => { setSektor(e.target.value); setIndustri(''); }}>
                    <option value="">Semua sektor</option>
                    {daftarSektor.map((x) => <option key={x} value={x}>{x} ({data.baris.filter((b) => (b.sektor || 'Lainnya') === x).length})</option>)}
                </select>
                {sektor && daftarIndustri.length > 1 && (
                    <select className="hm-pilih" value={industri} onChange={(e) => setIndustri(e.target.value)}>
                        <option value="">Semua industri</option>
                        {daftarIndustri.map((x) => <option key={x} value={x}>{x}</option>)}
                    </select>
                )}
                <div className="sb-seg"><button className={lingkup === 'semua' ? 'on' : ''} onClick={() => setLingkup('semua')}>Semua</button><button className={lingkup === 'watch' ? 'on' : ''} onClick={() => setLingkup('watch')}>Watchlist</button></div>
            </div>
            {ukuran === 'kap' && !adaKap && <div className="hint">Data kapitalisasi belum ada (diambil bersama <Ikon e="↻" /> data pasar), jadi sementara semua kotak sama besar.</div>}
            {!baris.length && <div className="sb-card fin-empty">Tidak ada saham untuk filter ini.</div>}
            <div className="hm-legend mono">{[-1, -0.66, -0.33, 0, 0.33, 0.66, 1].map((t) => <span key={t} style={{ background: warna(t * max, max) }}>{t > 0 ? '+' : t < 0 ? '−' : ''}{Math.abs(Math.round(t * max))}%</span>)}</div>
            <div className={`hm${vw.z > 1 ? ' zoom' : ''}`} ref={box} style={{ height: dim.h }} onMouseLeave={() => setHover(null)} onPointerDown={pDown} onPointerMove={pMove} onPointerUp={pUp} onPointerCancel={pUp} onPointerLeave={pUp}>
                {layout.map((g) => { const q = L(g); return !diLayar(q) ? null : (
                    <div key={g.nama} className="hm-sek" style={{ left: q.x, top: q.y, width: q.w, height: q.h }}>
                        {g.head > 0 && <div className="hm-sek-h" style={q.x < 0 ? { paddingLeft: 6 - q.x } : undefined} onClick={() => { if (!sektor) setSektor(g.nama); else if (!industri) setIndustri(g.nama); }} title="Ketuk untuk memperbesar kelompok ini"><b>{g.nama}</b><span className="mono">{g.avg >= 0 ? '+' : ''}{g.avg.toFixed(2)}%</span></div>}
                    </div>
                ); })}
                {layout.flatMap((g) => g.tiles.map((t0) => {
                    const t = L(t0); if (!diLayar(t)) return null;
                    const v = nilai(t0.b, periode);
                    const big = t.w > 54 && t.h > 34, mid = t.w > 30 && t.h > 18;
                    return (
                        <button key={t0.b.s} className="hm-t" style={{ left: t.x, top: t.y, width: Math.max(0, t.w - 1), height: Math.max(0, t.h - 1), background: warna(v, max), fontSize: Math.max(9, Math.min(26, Math.sqrt(t.w * t.h) / 5)) }}
                            onClick={() => { if (geser.current.moved < 8) onOpen(t0.b.s); }} onMouseMove={(e) => { const r = box.current!.getBoundingClientRect(); setHover({ b: t0.b, x: e.clientX - r.left, y: e.clientY - r.top }); }}>
                            {mid && <b className="mono">{t0.b.s}</b>}
                            {big && <span className="mono">{v >= 0 ? '+' : ''}{v.toFixed(2)}%</span>}
                        </button>
                    );
                }))}
                <div className="hm-zoom" onPointerDown={(e) => e.stopPropagation()}>
                    {vw.z > 1 && <span className="mono">{vw.z.toFixed(1)}×</span>}
                    <button onClick={() => zoomDi(1.5)} disabled={vw.z >= ZMAX} aria-label="Perbesar">＋</button>
                    <button onClick={() => zoomDi(1 / 1.5)} disabled={vw.z <= 1} aria-label="Perkecil">－</button>
                    <button onClick={() => setVw({ z: 1, px: 0, py: 0 })} disabled={vw.z <= 1} aria-label="Kembali ke tampilan penuh">⟲</button>
                </div>
                {hover && (
                    <div className="hm-tip" style={{ left: Math.min(hover.x + 12, dim.w - 200), top: Math.min(hover.y + 12, dim.h - 90) }}>
                        <b className="mono">{hover.b.s}</b> <small>{hover.b.nama}</small>
                        <div className="mono">{usd(hover.b.harga)} · <span className={nilai(hover.b, periode) >= 0 ? 'up' : 'down'}>{nilai(hover.b, periode) >= 0 ? '+' : ''}{nilai(hover.b, periode).toFixed(2)}%</span></div>
                        <small>{hover.b.sektor}</small>
                    </div>
                )}
            </div>
            <div className="hm-lists">
                {[{ judul: `Naik terbesar · ${PERIODE.find((p) => p.k === periode)!.label.toLowerCase()}`, list: naik }, { judul: `Turun terbesar · ${PERIODE.find((p) => p.k === periode)!.label.toLowerCase()}`, list: turun }].map((x) => (
                    <section key={x.judul} className="sb-card">
                        <h3 className="hm-h">{x.judul}</h3>
                        {x.list.map((b, i) => {
                            const v = nilai(b, periode);
                            return (
                                <button key={b.s} className="hm-row" onClick={() => onOpen(b.s)}>
                                    <span className="mono rank">{i + 1}</span><b className="mono">{b.s}</b><small>{b.nama}</small>
                                    <span className="mono">{usd(b.harga)}</span><em className={`mono ${v >= 0 ? 'up' : 'down'}`}>{v >= 0 ? '+' : ''}{v.toFixed(2)}%</em>
                                </button>
                            );
                        })}
                    </section>
                ))}
            </div>
        </>
    );
}
