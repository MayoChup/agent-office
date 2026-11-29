import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useApi } from '../../kantor/api';
import { useInterval } from '../../kantor/aktif';
import { PetaBerita } from './PetaBerita';
import { BeritaTerkaitKartu } from './BeritaTerkait';
import type { Related } from './FunnelBerita';
import { Info } from './InfoI';

type Langkah = 'pulse' | 'orbit' | 'domino' | 'supply';
type Sent = 'semua' | 'pos' | 'neg';
const LANGKAH: Array<{ k: Langkah; n: number; nama: string; tanya: string }> = [
    { k: 'pulse', n: 1, nama: 'Pulse', tanya: 'Ada kejadian apa?' },
    { k: 'orbit', n: 2, nama: 'Orbit', tanya: 'Saham mana yang kena?' },
    { k: 'domino', n: 3, nama: 'Domino', tanya: 'Merambat ke sektor mana?' },
    { k: 'supply', n: 4, nama: 'Supply Web', tanya: 'Mitra bisnisnya ikut kena?' },
];
const LS = (k: string, awal: string) => { try { return localStorage.getItem(k) || awal; } catch { return awal; } };
const simpan = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* */ } };

/** News Radar: halaman Berita sebagai 4 langkah berurutan — dari "apa yang terjadi" sampai "siapa saja yang ikut kena". */
export function NewsRadar({ onOpen, onUbah }: { onOpen: (s: string) => void; onUbah?: () => void }) {
    const [langkah, setLangkahS] = useState<Langkah>(() => LS('kantor:radar-langkah', 'pulse') as Langkah);
    const [rentang, setRentangS] = useState<number>(() => { const v = +LS('kantor:radar-rentang', '7'); return [1, 3, 7, 30].includes(v) ? v : 7; });
    const [sent, setSent] = useState<Sent>('semua');
    const [saham, setSaham] = useState<string | null>(null);
    const [panduan, setPanduan] = useState(() => LS('kantor:radar-panduan', '') !== 'selesai');
    const setLangkah = (k: Langkah) => { setLangkahS(k); simpan('kantor:radar-langkah', k); };
    const setRentang = (v: number) => { setRentangS(v); simpan('kantor:radar-rentang', String(v)); };
    const atas = useRef<HTMLDivElement>(null);
    const ikuti = (s: string | null, ke?: Langkah) => { setSaham(s); if (ke) { setLangkah(ke); atas.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }); } };
    const aktif = LANGKAH.find((l) => l.k === langkah)!;
    return (
        <div className="nr" ref={atas}>
            <section className="sb-hero row-hero nr-hero">
                <div><h1>News Radar</h1><p>Ikuti satu cerita dari awal sampai akhir: kejadian apa, saham mana yang kena langsung, ke sektor mana merambat, dan mitra bisnis siapa yang ikut terseret.</p></div>
            </section>

            {panduan && (
                <section className="sb-card nr-panduan" aria-label="Panduan singkat">
                    <b>Cara pakai News Radar</b>
                    <ol>
                        <li><b>Mulai dari Pulse</b> — ringkasan kejadian terpenting dalam bahasa biasa.</li>
                        <li><b>Ketuk sebuah saham</b> di langkah mana pun — saham itu “diikuti” dan jadi pusat di langkah lain.</li>
                        <li><b>Lanjut ke langkah berikutnya</b> untuk melihat dampaknya makin luas: Orbit → Domino → Supply Web.</li>
                    </ol>
                    <button className="btn small" onClick={() => { setPanduan(false); simpan('kantor:radar-panduan', 'selesai'); }}>Mengerti</button>
                </section>
            )}

            <nav className="nr-langkah" aria-label="Langkah News Radar">
                {LANGKAH.map((l) => (
                    <button key={l.k} className={langkah === l.k ? 'on' : ''} aria-current={langkah === l.k ? 'step' : undefined} onClick={() => setLangkah(l.k)}>
                        <i className="mono">{l.n}</i><span><b>{l.nama}</b><small>{l.tanya}</small></span>
                    </button>
                ))}
            </nav>

            <div className="nr-filter">
                <div className="seg" role="radiogroup" aria-label="Rentang waktu">{([[1, 'Hari ini'], [3, '3 hari'], [7, '7 hari'], [30, '30 hari']] as Array<[number, string]>).map(([k, l]) => <button key={k} role="radio" aria-checked={rentang === k} className={rentang === k ? 'on' : ''} onClick={() => setRentang(k)}>{l}</button>)}</div>
                <div className="seg" role="radiogroup" aria-label="Sentimen">{([['semua', 'Semua'], ['pos', 'Positif'], ['neg', 'Negatif']] as Array<[Sent, string]>).map(([k, l]) => <button key={k} role="radio" aria-checked={sent === k} className={`${sent === k ? 'on' : ''} ${k}`} onClick={() => setSent(k)}>{l}</button>)}</div>
                {saham && <span className="nr-ikut">Mengikuti <b className="mono">{saham}</b><button onClick={() => setSaham(null)} aria-label="Berhenti mengikuti">✕</button><button className="nr-buka" onClick={() => onOpen(saham)}>Buka halaman</button></span>}
            </div>

            <div className="nr-isi" key={langkah}>
                {langkah === 'pulse' && <Pulse rentang={rentang} sent={sent} saham={saham} ikuti={ikuti} />}
                {langkah === 'orbit' && <PetaBerita onOpen={onOpen} rentangLuar={rentang} sentLuar={sent} fokusSaham={saham} onSaham={(s) => setSaham(s)} tanpaKepala />}
                {langkah === 'domino' && <BeritaTerkaitKartu rentangLuar={rentang} fokusSaham={saham} onUbah={onUbah} />}
                {langkah === 'supply' && <SupplyWebView rentang={rentang} sent={sent} saham={saham} ikuti={ikuti} onOpen={onOpen} />}
            </div>

            {aktif.n < 4 && (
                <button className="nr-lanjut" onClick={() => { setLangkah(LANGKAH[aktif.n].k); atas.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }); }}>
                    <span>Langkah {aktif.n + 1}: <b>{LANGKAH[aktif.n].nama}</b></span><small>{LANGKAH[aktif.n].tanya}{saham ? ` · tetap mengikuti ${saham}` : ''}</small><i aria-hidden>→</i>
                </button>
            )}
        </div>
    );
}

/* ── Langkah 1: Pulse ─────────────────────────────────────── */
interface BeritaD { id: string; t: string; tgl: string; url: string; sent: number; saham: string[] }
interface Peta { berita: BeritaD[]; saham: Array<{ s: string; nama: string; chg: number }>; related: Related | null; arsipHari?: number }
function Pulse({ rentang, sent, saham, ikuti }: { rentang: number; sent: Sent; saham: string | null; ikuti: (s: string | null, ke?: Langkah) => void }) {
    const q = useApi<Peta>(`/api/kantor/peta-berita?hari=${rentang}`, 600_000);
    const rel = useApi<{ related: Related | null }>(rentang !== 3 ? `/api/kantor/peta-related?hari=${rentang}` : '', 0);
    const d = q.data, related = rentang !== 3 ? rel.data?.related : d?.related;
    const lolos = (a: number) => sent === 'semua' || (sent === 'pos' ? a > 0 : a < 0);
    const ramai = useMemo(() => {
        const m = new Map<string, { s: string; n: number; pos: number; neg: number; contoh: BeritaD[] }>();
        for (const b of d?.berita || []) { if (!lolos(b.sent)) continue; for (const s of b.saham) { const e = m.get(s) || { s, n: 0, pos: 0, neg: 0, contoh: [] }; e.n++; if (b.sent > 0) e.pos++; else if (b.sent < 0) e.neg++; if (e.contoh.length < 2) e.contoh.push(b); m.set(s, e); } }
        return [...m.values()].sort((a, b) => b.n - a.n).slice(0, 8);
    }, [d, sent]); // eslint-disable-line react-hooks/exhaustive-deps
    const kejadian = useMemo(() => (related?.info || []).filter((i) => i.dampak.some((x) => lolos(x.arah))).sort((a, b) => b.bukti.length - a.bukti.length).slice(0, 6), [related, sent]); // eslint-disable-line react-hooks/exhaustive-deps
    const nama = (s: string) => d?.saham.find((x) => x.s === s)?.nama || related?.meta?.[s]?.nama || s;
    if (q.error) return <div className="error">Gagal memuat: {q.error}</div>;
    if (!d) return <div className="pg-skel" style={{ height: 320 }} />;
    return (
        <div className="pl">
            <section className="sb-card pl-blok">
                <h3>Kejadian dunia <Info teks="Berita dunia yang sama dari banyak media digabung jadi satu kejadian, diringkas dalam bahasa Indonesia, lalu dipetakan dampaknya ke sektor/saham. Urut dari yang paling banyak diberitakan." /></h3>
                {kejadian.length === 0 && <p className="pl-kosong">{related ? 'Tidak ada kejadian untuk filter ini.' : 'Peta kejadian dunia (News related) belum ada atau sedang mati.'}</p>}
                {kejadian.map((i) => (
                    <article key={i.id} className="pl-kejadian">
                        <b>{i.judul}</b>
                        {i.ringkas && <p>{i.ringkas}</p>}
                        <div className="pl-dampak">
                            {i.dampak.filter((x) => lolos(x.arah)).slice(0, 5).map((x, k) => (
                                <button key={k} className={x.arah > 0 ? 'pos' : 'neg'} onClick={() => x.jenis === 'saham' ? ikuti(x.nama, 'domino') : ikuti(null, 'domino')} title={x.alasan}>{x.arah > 0 ? '▲' : '▼'} {x.nama}</button>
                            ))}
                        </div>
                        <small>{i.bukti.length} berita{i.tgl ? ` · ${new Date(`${i.tgl}T12:00:00Z`).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })}` : ''}</small>
                    </article>
                ))}
            </section>
            <section className="sb-card pl-blok">
                <h3>Saham paling ramai diberitakan <Info teks="Saham yang paling sering disebut langsung di judul berita (news direct) dalam rentang ini. Ketuk untuk mengikuti saham itu ke langkah berikutnya." /></h3>
                {ramai.length === 0 && <p className="pl-kosong">Belum ada berita untuk filter ini.</p>}
                {ramai.map((r) => {
                    const arah = r.pos > r.neg ? 'positif' : r.neg > r.pos ? 'negatif' : 'campuran';
                    return (
                        <button key={r.s} className={`pl-saham ${saham === r.s ? 'on' : ''}`} onClick={() => ikuti(r.s, 'orbit')}>
                            <span className="pl-kode"><b className="mono">{r.s}</b><small>{nama(r.s)}</small></span>
                            <span className="pl-meter" aria-label={`${r.pos} positif, ${r.neg} negatif`}><i className="pos" style={{ flex: r.pos }} /><i className="net" style={{ flex: Math.max(0, r.n - r.pos - r.neg) }} /><i className="neg" style={{ flex: r.neg }} /></span>
                            <span className="pl-n"><b className="mono">{r.n}</b><small className={arah === 'positif' ? 'up' : arah === 'negatif' ? 'down' : ''}>{arah}</small></span>
                            <span className="pl-contoh">{r.contoh[0]?.t}</span>
                        </button>
                    );
                })}
            </section>
        </div>
    );
}

/* ── Langkah 4: Supply Web ────────────────────────────────── */
interface Simpul { s: string; nama?: string; jenis: 'kena' | 'mitra'; net: number; dari: Array<{ s: string; hubungan: 'pemasok' | 'pelanggan'; apa: string; arah: number }> }
interface Web { hit: Array<{ s: string; pos: number; neg: number; n: number }>; simpul: Simpul[]; sisi: Array<{ dari: string; ke: string; hubungan: 'pemasok' | 'pelanggan'; apa: string; arah: number }>; nama: Record<string, string>; menyusun: string[]; tanpaData: string[] }
function SupplyWebView({ rentang, sent, saham, ikuti, onOpen }: { rentang: number; sent: Sent; saham: string | null; ikuti: (s: string | null, ke?: Langkah) => void; onOpen: (s: string) => void }) {
    const q = useApi<Web>(`/api/kantor/supply-web?hari=${rentang}`, 0);
    useInterval(() => q.reload(), q.data && q.data.tanpaData.length && q.data.menyusun.length ? 8000 : null);
    const d = q.data;
    if (saham) return <SupplyEgo s={saham} sorot={d ? new Map(d.hit.map((h) => [h.s, Math.sign(h.pos - h.neg)])) : undefined} onPilih={(s) => ikuti(s)} onOpen={onOpen} />;
    if (q.error) return <div className="error">Gagal memuat: {q.error}</div>;
    if (!d) return <div className="pg-skel" style={{ height: 320 }} />;
    const lolos = (a: number) => sent === 'semua' || (sent === 'pos' ? a > 0 : a < 0);
    const kena = d.simpul.filter((n) => n.jenis === 'kena' && lolos(n.net || 0) && (sent !== 'semua' || true));
    const idKena = new Set(kena.map((n) => n.s));
    const mitra = d.simpul.filter((n) => n.jenis === 'mitra' && n.dari.some((x) => idKena.has(x.s))).sort((a, b) => b.dari.length - a.dari.length || Math.abs(b.net) - Math.abs(a.net)).slice(0, 16);
    return (
        <section className="sb-card sw">
            <header className="sw-kepala">
                <h3>Supply Web <Info teks="Kiri: saham yang paling banyak diberitakan dalam rentang ini. Kanan: pemasok & pelanggan utamanya — perusahaan yang bisa ikut terseret walau tidak disebut di berita. Warna mengikuti nada berita saham sumbernya.\n\nPeta pemasok & pelanggan disusun AI dari pengetahuan umum laporan tahunan perusahaan (perkiraan, bukan data resmi). Ketuk saham untuk melihat rantai lengkapnya." /></h3>
                <small>{kena.length} saham diberitakan → {mitra.length} mitra bisnis yang bisa ikut terseret · perkiraan AI</small>
            </header>
            {d.tanpaData.length > 0 && <div className="sw-susun">AI sedang menyusun peta pemasok & pelanggan untuk {d.tanpaData.slice(0, 6).join(', ')}{d.tanpaData.length > 6 ? ` +${d.tanpaData.length - 6}` : ''}… halaman ini memperbarui sendiri.</div>}
            <GrafBipartit kena={kena} mitra={mitra} sisi={d.sisi} nama={d.nama} onPilih={(s) => ikuti(s)} />
        </section>
    );
}

/** Dua kolom: saham diberitakan (kiri) → mitra (kanan), garis melengkung. */
function GrafBipartit({ kena, mitra, sisi, nama, onPilih }: { kena: Simpul[]; mitra: Simpul[]; sisi: Web['sisi']; nama: Record<string, string>; onPilih: (s: string) => void }) {
    const box = useRef<HTMLDivElement>(null);
    const [pos, setPos] = useState<{ w: number; ki: Record<string, number>; ka: Record<string, number> }>({ w: 0, ki: {}, ka: {} });
    const [hover, setHover] = useState<string | null>(null);
    useEffect(() => {
        const el = box.current; if (!el) return;
        const ukur = () => {
            const r = el.getBoundingClientRect(), ki: Record<string, number> = {}, ka: Record<string, number> = {};
            el.querySelectorAll<HTMLElement>('[data-ki]').forEach((x) => { const b = x.getBoundingClientRect(); ki[x.dataset.ki!] = b.top - r.top + b.height / 2; });
            el.querySelectorAll<HTMLElement>('[data-ka]').forEach((x) => { const b = x.getBoundingClientRect(); ka[x.dataset.ka!] = b.top - r.top + b.height / 2; });
            setPos({ w: r.width, ki, ka });
        };
        ukur(); const ro = new ResizeObserver(ukur); ro.observe(el); return () => ro.disconnect();
    }, [kena, mitra]);
    const idM = new Set(mitra.map((m) => m.s));
    const garis = sisi.filter((x) => pos.ki[x.dari] != null && idM.has(x.ke) && pos.ka[x.ke] != null);
    const xa = pos.w * 0.36, xb = pos.w * 0.58;
    const label = (s: string) => (s.startsWith('~') ? s.slice(1) : s);
    const kelas = (n: number) => (n > 0 ? 'pos' : n < 0 ? 'neg' : 'net');
    return (
        <div className="sw-graf" ref={box} onMouseLeave={() => setHover(null)}>
            <svg className="sw-garis" width={pos.w} height="100%" aria-hidden>
                {garis.map((x, i) => {
                    const y1 = pos.ki[x.dari], y2 = pos.ka[x.ke], on = !hover || hover === x.dari || hover === x.ke;
                    return <path key={i} d={`M${xa},${y1} C${(xa + xb) / 2},${y1} ${(xa + xb) / 2},${y2} ${xb},${y2}`} className={`${kelas(x.arah)} ${on ? '' : 'redup'} ${x.hubungan}`} />;
                })}
            </svg>
            <div className="sw-kol ki">
                <small>Diberitakan</small>
                {kena.map((n) => <button key={n.s} data-ki={n.s} className={`sw-node ${kelas(n.net)}`} onMouseEnter={() => setHover(n.s)} onFocus={() => setHover(n.s)} onClick={() => onPilih(n.s)}><b className="mono">{n.s}</b><small>{nama[n.s] || ''}</small></button>)}
            </div>
            <div className="sw-kol ka">
                <small>Pemasok / pelanggan</small>
                {mitra.map((n) => {
                    const bisa = !n.s.startsWith('~');
                    const contoh = n.dari[0];
                    return (
                        <button key={n.s} data-ka={n.s} className={`sw-node mitra ${kelas(n.net)} ${bisa ? '' : 'asing'}`} onMouseEnter={() => setHover(n.s)} onFocus={() => setHover(n.s)} onClick={() => bisa && onPilih(n.s)} disabled={!bisa}>
                            <b className={bisa ? 'mono' : ''}>{label(n.s)}</b>
                            <small>{contoh ? `${contoh.hubungan === 'pemasok' ? 'pemasok' : 'pelanggan'} ${contoh.s} · ${contoh.apa}` : ''}{n.dari.length > 1 ? ` · +${n.dari.length - 1}` : ''}</small>
                        </button>
                    );
                })}
                {mitra.length === 0 && <p className="pl-kosong">Belum ada peta mitra untuk saham-saham ini.</p>}
            </div>
        </div>
    );
}

/* ── Rantai satu saham: pemasok | saham | pelanggan (dipakai juga di halaman saham) ── */
interface MitraD { kode: string | null; nama: string; apa: string; dikenal?: boolean }
export function SupplyEgo({ s, sorot, onPilih, onOpen, ringkas = false }: { s: string; sorot?: Map<string, number>; onPilih?: (s: string) => void; onOpen?: (s: string) => void; ringkas?: boolean }) {
    const q = useApi<{ rantai: { at: number; pemasok: MitraD[]; pelanggan: MitraD[] } | null; menyusun: boolean; nama: string }>(`/api/kantor/supply/${encodeURIComponent(s)}`, 0);
    useInterval(() => q.reload(), q.data && !q.data.rantai && q.data.menyusun ? 6000 : null);
    const r = q.data?.rantai;
    const kartu = (m: MitraD, jenis: string) => {
        const arah = m.kode ? sorot?.get(m.kode) : undefined;
        const bisa = !!m.kode && !!m.dikenal;
        return (
            <button key={`${jenis}-${m.nama}`} className={`se-mitra ${arah != null ? (arah > 0 ? 'pos' : arah < 0 ? 'neg' : 'net') : ''} ${bisa ? '' : 'asing'}`} disabled={!bisa} onClick={() => bisa && (onPilih ? onPilih(m.kode!) : onOpen?.(m.kode!))}>
                <b className={m.kode ? 'mono' : ''}>{m.kode || m.nama}</b>
                <small>{m.kode ? `${m.nama} · ` : ''}{m.apa}</small>
                {arah != null && <em>{arah > 0 ? 'berita positif' : arah < 0 ? 'berita negatif' : 'diberitakan'}</em>}
            </button>
        );
    };
    return (
        <section className={`sb-card se ${ringkas ? 'ringkas' : ''}`}>
            <header className="sw-kepala">
                <h3>{ringkas ? 'Pemasok & pelanggan' : `Rantai pasok ${s}`} <Info teks="Pemasok = perusahaan yang menjual bahan/komponen/jasa ke perusahaan ini. Pelanggan = yang membeli produknya. Kalau pemasok atau pelanggan utama kena masalah, perusahaan ini sering ikut terdampak.\n\nDisusun AI dari pengetahuan umum laporan tahunan (10-K) — perkiraan, bukan data resmi. Diperbarui tiap 30 hari." /></h3>
                <small>{q.data?.nama || s} · perkiraan AI{r ? ` · ${new Date(r.at).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })}` : ''}</small>
            </header>
            {!r && <div className="sw-susun">{q.error ? `Gagal memuat: ${q.error}` : 'AI sedang menyusun peta pemasok & pelanggan… (±1 menit)'}</div>}
            {r && (
                <div className="se-tiga">
                    <div className="se-kol"><small>Pemasok · {r.pemasok.length}</small>{r.pemasok.map((m) => kartu(m, 'p'))}{!r.pemasok.length && <p className="pl-kosong">Tidak ada pemasok utama yang dikenal.</p>}</div>
                    <div className="se-pusat"><b className="mono">{s}</b><small>{q.data?.nama}</small>{onOpen && !ringkas && <button className="btn small" onClick={() => onOpen(s)}>Buka halaman</button>}</div>
                    <div className="se-kol"><small>Pelanggan · {r.pelanggan.length}</small>{r.pelanggan.map((m) => kartu(m, 'c'))}{!r.pelanggan.length && <p className="pl-kosong">Menjual langsung ke konsumen / tidak ada pelanggan besar yang dikenal.</p>}</div>
                </div>
            )}
        </section>
    );
}
