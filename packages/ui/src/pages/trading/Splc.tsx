import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { simpanApi } from '../../kantor/api';
import { kodeDari, cocokCari } from './aliasSaham';
import { useApi } from '../../kantor/api';
import { useInterval } from '../../kantor/aktif';
import { Info } from './InfoI';

interface Metrik { chg1d: number | null; chg1m: number | null; berita: number | null; sinyal: number | null; label: string | null }
interface MitraD { kode: string | null; nama: string; apa: string; penting?: 'tinggi' | 'sedang' | 'kecil' | null; persen?: number | null; dikenal?: boolean; m?: Metrik | null }
interface Data { rantai: { at: number; pemasok: MitraD[]; pelanggan: MitraD[] } | null; pesaing: MitraD[]; pusat: Metrik | null; menyusun: boolean; sejak?: number | null; galat?: string | null; nama: string }

type Ukuran = 'chg1m' | 'chg1d' | 'berita' | 'sinyal';
const UKURAN: Array<{ k: Ukuran; label: string; skala: number; satuan: string }> = [
    { k: 'chg1m', label: 'Harga 1 bulan', skala: 10, satuan: '%' },
    { k: 'chg1d', label: 'Harga hari ini', skala: 3, satuan: '%' },
    { k: 'berita', label: 'Nada berita', skala: 1, satuan: '' },
    { k: 'sinyal', label: 'Skor sinyal', skala: 1, satuan: '' },
];
const id = (x: number, d = 1) => x.toLocaleString('id-ID', { minimumFractionDigits: d, maximumFractionDigits: d });
const INFO = 'SPLC = Supply Chain (kode fungsi Bloomberg untuk analisis rantai pasok; huruf dari kata SuPpLy Chain).\n\nKiri = pemasok (yang menjual bahan/komponen/jasa ke perusahaan ini). Kanan = pelanggan (yang membeli produknya). Bawah = pesaing terdekat di industrinya. Kalau pemasok atau pelanggan utama kena masalah, perusahaan ini sering ikut terdampak.\n\nWarna kotak mengikuti ukuran "Analyze" yang dipilih: hijau = naik/positif, merah = turun/negatif, abu = netral atau tidak ada data (perusahaan di luar pantauan kantor).\n\nPemasok & pelanggan disusun AI dari pengetahuan umum laporan tahunan (10-K) — perkiraan, bukan data resmi. "Penting/sedang/kecil" juga perkiraan AI. Persen hanya ditampilkan bila diungkap resmi (mis. pelanggan ≥10% pendapatan di 10-K).';

/** Warna gaya Bloomberg: merah ↔ abu ↔ hijau sesuai nilai / skala. */
function warna(v: number | null | undefined, skala: number) {
    if (v == null || !Number.isFinite(v)) return 'var(--splc-kosong)';
    const t = Math.max(-1, Math.min(1, v / skala));
    if (Math.abs(t) < 0.08) return 'var(--splc-netral)';
    const a = 0.25 + Math.abs(t) * 0.6;
    return t > 0 ? `rgba(34, 160, 90, ${a})` : `rgba(210, 55, 60, ${a})`;
}
const nilaiDari = (m: Metrik | null | undefined, k: Ukuran) => (m ? m[k] : null);
const teksNilai = (v: number | null | undefined, u: (typeof UKURAN)[number]) => (v == null ? '—' : u.satuan === '%' ? `${v > 0 ? '+' : v < 0 ? '−' : ''}${id(Math.abs(v))}%` : `${v > 0 ? '+' : v < 0 ? '−' : ''}${id(Math.abs(v), 2)}`);

/** SPLC: bagan rantai pasok satu saham ala Bloomberg — pemasok | perusahaan | pelanggan, pesaing di bawah. */
export function Splc({ s: akar, sorot, onPilih, onOpen, ringkas = false }: { s: string; sorot?: Map<string, number>; onPilih?: (s: string) => void; onOpen?: (s: string) => void; ringkas?: boolean }) {
    // Saham yang sedang ditampilkan bisa diganti di tempat (ketik / ketuk kotak); jejak = riwayat penelusuran.
    const [jejak, setJejak] = useState<string[]>([akar]);
    const s = jejak[jejak.length - 1];
    useEffect(() => { if (akar !== s) setJejak([akar]); }, [akar]); // eslint-disable-line react-hooks/exhaustive-deps
    const ganti = (k: string) => { if (!k || k === s) return; setJejak((j) => { const i = j.indexOf(k); return i >= 0 ? j.slice(0, i + 1) : [...j, k].slice(-8); }); onPilih?.(k); };
    const [ulang, setUlang] = useState(0);
    const q = useApi<Data>(`/api/kantor/supply/${encodeURIComponent(s)}${ulang ? `?ulang=1&n=${ulang}` : ''}`, 0);
    useInterval(() => q.reload(), q.data && !q.data.rantai && !q.data.galat ? 5000 : null);
    const [, detik] = useState(0); useInterval(() => detik((x) => x + 1), q.data && !q.data.rantai && !q.data.galat ? 1000 : null);
    const [uk, setUkS] = useState<Ukuran>(() => { try { return (localStorage.getItem('kantor:splc-ukuran') as Ukuran) || 'chg1m'; } catch { return 'chg1m'; } });
    const setUk = (k: Ukuran) => { setUkS(k); try { localStorage.setItem('kantor:splc-ukuran', k); } catch { /* */ } };
    const [mode, setMode] = useState<'bagan' | 'tabel'>('bagan');
    const u = UKURAN.find((x) => x.k === uk)!;
    const d = q.data, r = d?.rantai;
    const pilih = (m: MitraD) => { if (!m.kode || !m.dikenal) return; ganti(m.kode); };
    return (
        <section className={`sb-card splc ${ringkas ? 'ringkas' : ''}`}>
            <header className="splc-kepala">
                <div><h3>SPLC <small>Supply Chain</small> <Info judul="SPLC · Supply Chain" teks={INFO} /></h3><span>{d?.nama || s} · pemasok, pelanggan & pesaing · perkiraan AI{r ? ` · ${new Date(r.at).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })}` : ''}</span></div>
                <div className="splc-alat">
                    <GantiSaham onPilih={ganti} />
                    <label><span>Analyze</span><select value={uk} onChange={(e) => setUk(e.target.value as Ukuran)}>{UKURAN.map((x) => <option key={x.k} value={x.k}>{x.label}</option>)}</select></label>
                    <div className="seg"><button className={mode === 'bagan' ? 'on' : ''} onClick={() => setMode('bagan')}>Bagan</button><button className={mode === 'tabel' ? 'on' : ''} onClick={() => setMode('tabel')}>Tabel</button></div>
                </div>
            </header>
            {jejak.length > 1 && (
                <nav className="splc-jejak" aria-label="Jejak penelusuran">
                    {jejak.map((k, i) => <React.Fragment key={k}>{i > 0 && <span aria-hidden>›</span>}<button className={`mono ${i === jejak.length - 1 ? 'on' : ''}`} onClick={() => setJejak(jejak.slice(0, i + 1))} disabled={i === jejak.length - 1}>{k}</button></React.Fragment>)}
                    <small>ketuk untuk kembali</small>
                </nav>
            )}
            {!r && (d?.galat || q.error
                ? <div className="sw-susun galat"><span>{q.error ? `Gagal memuat: ${q.error}` : d!.galat}</span><button className="btn small" onClick={() => setUlang((x) => x + 1)}>Coba lagi</button></div>
                : <div className="sw-susun"><span className="splc-putar" aria-hidden />AI sedang menyusun peta pemasok & pelanggan {s}{d?.sejak ? ` · ${Math.max(0, Math.round((Date.now() - d.sejak) / 1000))} detik` : ''} <small>(biasanya 20–60 detik; kalau AI gratis sibuk, dialihkan ke AI kantor)</small></div>)}
            {r && d && (mode === 'bagan'
                ? <Bagan s={s} d={d} u={u} sorot={sorot} pilih={pilih} onOpen={onOpen && (s !== akar || !ringkas) ? onOpen : undefined} ringkas={ringkas} />
                : <Tabel d={d} u={u} pilih={pilih} />)}
            {r && (
                <div className="splc-legenda" aria-hidden>
                    <span>{u.label}</span>
                    <i style={{ background: `linear-gradient(90deg, ${warna(-u.skala, u.skala)}, var(--splc-netral), ${warna(u.skala, u.skala)})` }} />
                    <span className="mono">{teksNilai(-u.skala, u)}</span><span className="mono">0</span><span className="mono">{teksNilai(u.skala, u)}</span>
                    <em><b className="splc-kotak-c" /> abu tua = di luar pantauan kantor</em>
                </div>
            )}
        </section>
    );
}

function Kotak({ m, u, sorot, pilih, sisi }: { m: MitraD; u: (typeof UKURAN)[number]; sorot?: Map<string, number>; pilih: (m: MitraD) => void; sisi: 'ki' | 'ka' | 'bw' }) {
    const v = nilaiDari(m.m, u.k), bisa = !!m.kode && !!m.dikenal;
    const kabar = m.kode ? sorot?.get(m.kode) : undefined;
    return (
        <button data-splc={sisi} className={`splc-kotak ${bisa ? '' : 'asing'}`} style={{ background: warna(v, u.skala) }} disabled={!bisa} onClick={() => pilih(m)}
            title={`${m.nama}${m.apa ? ` — ${m.apa}` : ''}${m.penting ? ` · ketergantungan ${m.penting}` : ''}`}>
            <b>{m.kode && m.dikenal ? <span className="mono">{m.kode}</span> : null}{m.kode && m.dikenal ? ' ' : ''}<span className="splc-nama">{m.kode && m.dikenal ? m.nama : (m.nama || m.kode)}</span></b>
            <small>
                {m.persen != null ? <em className="mono">{id(m.persen)}% pendapatan</em> : m.penting ? <em className={`p-${m.penting}`}>{m.penting === 'tinggi' ? 'penting' : m.penting}</em> : null}
                {m.apa && <span>{m.apa}</span>}
                <span className="mono splc-v">{teksNilai(v, u)}</span>
            </small>
            {kabar != null && <i className={`splc-kabar ${kabar > 0 ? 'pos' : kabar < 0 ? 'neg' : ''}`} title="Sedang diberitakan" />}
        </button>
    );
}

/** Bagan 3 kolom + pesaing di bawah, garis ke simpul kelompok lalu ke pusat (diukur dari posisi kotak). */
function Bagan({ s, d, u, sorot, pilih, onOpen, ringkas }: { s: string; d: Data; u: (typeof UKURAN)[number]; sorot?: Map<string, number>; pilih: (m: MitraD) => void; onOpen?: (s: string) => void; ringkas: boolean }) {
    const box = useRef<HTMLDivElement>(null);
    const [g, setG] = useState<{ w: number; h: number; garis: string[] } | null>(null);
    const [sempit, setSempit] = useState(false);
    const r = d.rantai!;
    const ukur = () => {
        const el = box.current; if (!el) return;
        const kecil = el.clientWidth < 760; setSempit(kecil);
        if (kecil) { setG(null); return; }
        const R = el.getBoundingClientRect();
        const rel = (x: Element) => { const b = x.getBoundingClientRect(); return { l: b.left - R.left, r: b.right - R.left, t: b.top - R.top, b: b.bottom - R.top, cx: (b.left + b.right) / 2 - R.left, cy: (b.top + b.bottom) / 2 - R.top }; };
        const pusat = el.querySelector('.splc-pusat'); if (!pusat) return;
        const P = rel(pusat);
        const garis: string[] = [];
        const hub = (sel: string) => { const h = el.querySelector(sel); return h ? rel(h) : null; };
        const hKi = hub('.splc-hub.ki'), hKa = hub('.splc-hub.ka'), hBw = hub('.splc-hub.bw');
        el.querySelectorAll('[data-splc="ki"]').forEach((k) => { const b = rel(k); if (hKi) garis.push(`M${b.r},${b.cy} L${hKi.cx},${hKi.cy}`); });
        el.querySelectorAll('[data-splc="ka"]').forEach((k) => { const b = rel(k); if (hKa) garis.push(`M${b.l},${b.cy} L${hKa.cx},${hKa.cy}`); });
        el.querySelectorAll('[data-splc="bw"]').forEach((k) => { const b = rel(k); if (hBw) garis.push(`M${b.cx},${b.t} L${hBw.cx},${hBw.cy}`); });
        if (hKi) garis.push(`M${hKi.cx},${hKi.cy} L${P.l},${P.cy}`);
        if (hKa) garis.push(`M${hKa.cx},${hKa.cy} L${P.r},${P.cy}`);
        if (hBw) garis.push(`M${hBw.cx},${hBw.cy} L${P.cx},${P.b}`);
        setG({ w: R.width, h: R.height, garis });
    };
    useLayoutEffect(ukur, [d, u]); // eslint-disable-line react-hooks/exhaustive-deps
    useEffect(() => { const el = box.current; if (!el) return; const ro = new ResizeObserver(() => ukur()); ro.observe(el); return () => ro.disconnect(); }, [d]); // eslint-disable-line react-hooks/exhaustive-deps
    const pz = d.pusat, vPusat = nilaiDari(pz, u.k);
    const pes = d.pesaing.slice(0, ringkas ? 6 : 8);
    return (
        <div className={`splc-bagan ${sempit ? 'sempit' : ''}`} ref={box}>
            {g && <svg className="splc-garis" width={g.w} height={g.h} aria-hidden>{g.garis.map((p, i) => <path key={i} d={p} />)}</svg>}
            <div className="splc-kol ki">
                <small className="splc-kol-j">Pemasok</small>
                {r.pemasok.map((m) => <Kotak key={`p-${m.nama}`} m={m} u={u} sorot={sorot} pilih={pilih} sisi="ki" />)}
                {!r.pemasok.length && <p className="pl-kosong">Tidak ada pemasok utama yang dikenal.</p>}
            </div>
            <div className="splc-tengah">
                <span className="splc-hub ki">{r.pemasok.length} pemasok</span>
                <div className="splc-pusat" style={{ background: warna(vPusat, u.skala) }}>
                    <b className="mono">{s}</b><span>{d.nama}</span>
                    <dl>
                        <div><dt>{u.label}</dt><dd className="mono">{teksNilai(vPusat, u)}</dd></div>
                        {pz?.label && <div><dt>Sinyal</dt><dd>{pz.label}</dd></div>}
                        <div><dt>Mitra</dt><dd className="mono">{r.pemasok.length} + {r.pelanggan.length}</dd></div>
                    </dl>
                    {onOpen && <button className="btn small" onClick={() => onOpen(s)}>Buka {s} ›</button>}
                </div>
                <span className="splc-hub ka">{r.pelanggan.length} pelanggan</span>
                {pes.length > 0 && <span className="splc-hub bw">{pes.length} pesaing</span>}
            </div>
            <div className="splc-kol ka">
                <small className="splc-kol-j">Pelanggan</small>
                {r.pelanggan.map((m) => <Kotak key={`c-${m.nama}`} m={m} u={u} sorot={sorot} pilih={pilih} sisi="ka" />)}
                {!r.pelanggan.length && <p className="pl-kosong">Menjual langsung ke konsumen / tidak ada pelanggan besar yang dikenal.</p>}
            </div>
            {pes.length > 0 && (
                <div className="splc-bawah">
                    <small className="splc-kol-j">Pesaing terdekat</small>
                    <div>{pes.map((m) => <Kotak key={`k-${m.kode}`} m={m} u={u} sorot={sorot} pilih={pilih} sisi="bw" />)}</div>
                </div>
            )}
        </div>
    );
}

function Tabel({ d, u, pilih }: { d: Data; u: (typeof UKURAN)[number]; pilih: (m: MitraD) => void }) {
    const r = d.rantai!;
    const grup: Array<[string, MitraD[]]> = [['Pemasok', r.pemasok], ['Pelanggan', r.pelanggan], ['Pesaing', d.pesaing]];
    return (
        <div className="splc-tabel">
            <table>
                <thead><tr><th>Perusahaan</th><th>Hubungan</th><th>Ketergantungan</th><th>{u.label}</th><th>Sinyal</th></tr></thead>
                <tbody>
                    {grup.map(([j, xs]) => xs.length > 0 && (
                        <React.Fragment key={j}>
                            <tr className="grup"><td colSpan={5}>{j} · {xs.length}</td></tr>
                            {xs.map((m) => (
                                <tr key={`${j}-${m.nama}-${m.kode}`} onClick={() => pilih(m)} className={m.kode && m.dikenal ? 'bisa' : ''}>
                                    <td><b className={m.kode ? 'mono' : ''}>{m.kode || m.nama}</b>{m.kode && <small>{m.nama}</small>}</td>
                                    <td>{m.apa || (j === 'Pesaing' ? 'satu industri' : '—')}</td>
                                    <td>{m.persen != null ? `${id(m.persen)}% pendapatan` : m.penting || '—'}</td>
                                    <td className="mono"><i className="splc-titik" style={{ background: warna(nilaiDari(m.m, u.k), u.skala) }} />{teksNilai(nilaiDari(m.m, u.k), u)}</td>
                                    <td>{m.m?.label || '—'}</td>
                                </tr>
                            ))}
                        </React.Fragment>
                    ))}
                </tbody>
            </table>
        </div>
    );
}

/** Kolom "Ganti saham": ketik kode / nama → pilih → bagan langsung berganti. */
export function GantiSaham({ onPilih, placeholder = "Ganti saham…" }: { onPilih: (s: string) => void; placeholder?: string }) {
    const [q, setQ] = useState(''), [buka, setBuka] = useState(false), [sorot, setSorot] = useState(0);
    const semua = useMemo(() => {
        const m = new Map<string, string>();
        try { for (const k of Object.keys(localStorage)) if (k.startsWith('kantor:api:/api/kantor/screener')) { const d: any = simpanApi(k.slice('kantor:api:'.length)); for (const b of d?.baris || []) m.set(b.s, b.nama || b.s); } } catch { /* */ }
        return [...m.entries()].map(([s, nama]) => ({ s, nama }));
    }, []);
    const hasil = useMemo(() => {
        const t = q.trim(); if (!t) return [] as Array<{ s: string; nama: string }>;
        const T = t.toUpperCase();
        const out = semua.filter((b) => cocokCari(b, t)).sort((a, b) => Number(b.s.startsWith(T)) - Number(a.s.startsWith(T)) || a.s.length - b.s.length).slice(0, 6);
        const k = kodeDari(t); if (k && !out.some((x) => x.s === k)) out.unshift({ s: k, nama: 'kode saham' });
        return out;
    }, [q, semua]);
    const pilih = (s: string) => { onPilih(s); setQ(''); setBuka(false); };
    return (
        <div className="splc-ganti">
            <input value={q} placeholder={placeholder} aria-label={placeholder} onChange={(e) => { setQ(e.target.value); setBuka(true); setSorot(0); }} onFocus={() => setBuka(true)} onBlur={() => setTimeout(() => setBuka(false), 150)}
                onKeyDown={(e) => { if (e.key === 'ArrowDown') { e.preventDefault(); setSorot((x) => Math.min(hasil.length - 1, x + 1)); } else if (e.key === 'ArrowUp') { e.preventDefault(); setSorot((x) => Math.max(0, x - 1)); } else if (e.key === 'Enter' && hasil[sorot]) { e.preventDefault(); pilih(hasil[sorot].s); } else if (e.key === 'Escape') setBuka(false); }} />
            {buka && hasil.length > 0 && (
                <ul role="listbox">{hasil.map((b, i) => <li key={b.s} role="option" aria-selected={i === sorot}><button onMouseDown={(e) => { e.preventDefault(); pilih(b.s); }} className={i === sorot ? 'on' : ''}><b className="mono">{b.s}</b><span>{b.nama}</span></button></li>)}</ul>
            )}
        </div>
    );
}

/** Kartu ringkas SPLC di Overview: jumlah mitra + yang paling bergerak hari ini; ketuk untuk membuka tab SPLC. */
export function SplcRingkas({ s, onBuka }: { s: string; onBuka: () => void }) {
    const q = useApi<Data>(`/api/kantor/supply/${encodeURIComponent(s)}`, 0);
    const d = q.data, r = d?.rantai;
    const semua = r ? [...r.pemasok.map((m) => ({ ...m, j: 'pemasok' })), ...r.pelanggan.map((m) => ({ ...m, j: 'pelanggan' })), ...d!.pesaing.map((m) => ({ ...m, j: 'pesaing' }))] : [];
    const gerak = semua.filter((m) => m.m?.chg1d != null && m.kode).sort((a, b) => Math.abs(b.m!.chg1d!) - Math.abs(a.m!.chg1d!)).slice(0, 4);
    return (
        <button className="sb-card splc-ringkas" onClick={onBuka}>
            <span className="splc-ringkas-k"><b>SPLC <small>Supply Chain</small></b><span>{r ? `${r.pemasok.length} pemasok · ${r.pelanggan.length} pelanggan · ${d!.pesaing.length} pesaing` : d?.menyusun ? 'AI sedang menyusun peta rantai pasok…' : 'Peta rantai pasok'}</span></span>
            {gerak.length > 0 && (
                <span className="splc-ringkas-g">
                    <small>Paling bergerak hari ini</small>
                    {gerak.map((m) => <em key={`${m.j}-${m.kode}`} style={{ background: warna(m.m!.chg1d, 3) }}><b className="mono">{m.kode}</b> {m.j} {teksNilai(m.m!.chg1d, UKURAN[1])}</em>)}
                </span>
            )}
            <i aria-hidden>Lihat bagan →</i>
        </button>
    );
}
