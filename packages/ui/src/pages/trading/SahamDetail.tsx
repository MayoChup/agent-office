import { AturanIdx } from './AturanIdx';
import { adalahIdx, tampilKode } from './pasar';
import React, { useEffect, useState } from 'react';
import { Bandingkan } from './Bandingkan';
import { Lipat } from '../../components/Lipat';
import { Putusan } from './Putusan';
import { Splc, SplcRingkas } from './Splc';
import { eventBus } from '../../events';
import { ShortPressure } from './ShortPressure';
import { HeadToHead } from './HeadToHead';
import { EarningsPulse } from './EarningsPulse';
import { TombolAlert } from './AlertSaham';
import { apiGet, apiPost } from '../../kantor/connection';
import { useApi, apiGetSimpan, simpanApi } from '../../kantor/api';
import { GrafikSaham, DataCandle } from '../../components/GrafikSaham';
import { TandaLaba } from './Acara';
import { WeeklyInsight, MarketStats, FundLengkap, Experts, NewsSentiment, Seasonality, CorporateActions, DataEkstra, InsightFaktor, ArusKasPerusahaan, TrenFundamental } from './HalamanSaham';
import { Baris, FAKTOR, FaktorKey, Label, kelas, usd, persen, kap, skorBar, rrTeks, harapanTeks } from './types';
import { PresetPilih, PresetCek, PresetData, PresetEval } from './Preset';
import { Simulasi } from './Simulasi';
import { Bintang, TombolFolder } from './Bintang';
import { BarisDiskon } from './PilihanView';
import { TambahSaham } from './TambahSaham';
import { PegangPosisi } from './PegangPosisi';
import { TombolKartuSinyal } from './KartuSinyal';
import { TombolVerdict } from './VerdictPanel';
import { DataPanggilSaham } from './DataPanggil';
import type { TradingData } from '../../kantor/api';

import { Ikon } from '../../components/Ikon';
import { Info, InfoKamus } from './InfoI';
import * as K from './kamus';
const kalimat = (l: string) => l.charAt(0).toUpperCase() + l.slice(1).toLowerCase();
/** Satu kotak indikator: nama + ⓘ, angka, status singkat. */
function KV({ x }: { x: K.Bacaan }) {
    return <div><small>{x.judul} <InfoKamus x={x} /></small><b className="mono">{x.nilai}</b>{x.status && <em className={`t-${x.nada}`}>{x.status}</em>}</div>;
}
interface FaktorFull { skor: number; label: Label; alasan: string[] }
interface Profil { nama: string; ringkas: string; deskripsi: string; situs: string; sektor: string; industri: string; alamat: string }
interface Detail { buktiTeknikal?: Array<{ status: 'naik' | 'turun' | 'tidak' | 'belum'; cocok: boolean } | null> | null; preset?: PresetEval[]; baris: Baris; skor: Record<FaktorKey, FaktorFull | null>; berita: { n: number; judul: Array<{ t: string; s: number; tgl: string; url: string }> } | null; orang: { net: number; beli: number; jual: number; n: number } | null }

export function SahamDetail({ tanpaKembali, simbol, onBack, H = 20, q = 'h=20', preset, setPreset, mode = 'swing', pd, onMemuat, onInfo }: { tanpaKembali?: boolean; simbol: string; onBack: () => void; H?: number; q?: string; preset?: { t: string; f: string }; setPreset?: (x: { t: string; f: string }) => void; mode?: string; pd?: PresetData | null; onMemuat?: (x: boolean) => void; onInfo?: (x: { bukti: any; bobot: any }) => void }) {
    const [prof, setProf] = useState<Profil | null>(null);
    const [profErr, setProfErr] = useState('');
    const [sim, setSim] = useState(false);
    useEffect(() => { let a = true; setProf(null); apiGet<Profil>(`/api/kantor/profil/${encodeURIComponent(simbol)}`).then((r) => a && setProf(r)).catch((e) => a && setProfErr(String(e.message || e))); return () => { a = false; }; }, [simbol]);
    const [d, setD] = useState<Detail | null>(null);
    const [err, setErr] = useState('');
    const [msg, setMsg] = useState('');
    const [qKunci, setQKunci] = useState(0);
    type Tab = 'overview' | 'fundamental' | 'teknikal' | 'berita' | 'whales' | 'splc' | 'aksi' | 'musiman';
    const [tab, setTabS] = useState<Tab>(() => { try { return (localStorage.getItem('kantor:saham:tab') as Tab) || 'overview'; } catch { return 'overview'; } });
    const tabRef = React.useRef<HTMLElement>(null);
    const setTab = (t: Tab, gulir = false) => {
        setTabS(t); try { localStorage.setItem('kantor:saham:tab', t); } catch { /* */ }
        // Pindah tab: tab bar tetap di posisi yang sama (menempel di atas), isi baru mulai tepat di bawahnya.
        requestAnimationFrame(() => { const el = tabRef.current; const pg = el?.closest('.pg') as HTMLElement | null; if (!el || !pg) return; const top = el.getBoundingClientRect().top - pg.getBoundingClientRect().top; if (gulir || top < 0) pg.scrollTo({ top: pg.scrollTop + top, behavior: gulir ? 'smooth' : 'auto' }); });
    };
    const ek = useApi<DataEkstra>(`/api/kantor/saham-ekstra/${encodeURIComponent(simbol)}`, 0);
    const [ext, setExt] = useState<DataCandle['ext']>(null);
    useEffect(() => { let a = true; setExt(null); apiGet<DataCandle>(`/api/kantor/candle/${encodeURIComponent(simbol)}?r=1D`).then((r) => a && setExt(r.ext)).catch(() => { /* tidak wajib */ }); return () => { a = false; }; }, [simbol]);
    const [pegang, setPegang] = useState(false);
    const td = useApi<TradingData>('/api/kantor/trading', 0);
    const dipegang = td.data?.positions.find((p) => p.symbol === simbol);
    useEffect(() => {
        let alive = true;
        const url = `/api/kantor/saham-detail/${encodeURIComponent(simbol)}?${q}`;
        const c = simpanApi<Detail>(url);
        setErr('');
        if (c) { setD(c); onInfo?.({ bukti: (c as any).teknikalBukti, bobot: (c as any).bobot }); } // kombinasi yang pernah dibuka → tampil seketika
        else onMemuat?.(true);
        apiGetSimpan<Detail>(url, 60_000)
            .catch(() => apiGet<Detail>(`/api/kantor/saham/${encodeURIComponent(simbol)}`).then((r) => ({ ...r, berita: null, orang: null })))
            .then((r) => { if (alive) { setD(r); onInfo?.({ bukti: (r as any).teknikalBukti, bobot: (r as any).bobot }); } }).catch((e) => alive && setErr(String(e.message || e)))
            .finally(() => alive && onMemuat?.(false));
        return () => { alive = false; onMemuat?.(false); };
    }, [simbol, q, qKunci]);
    const aksi = async (fn: () => Promise<any>, ok: string) => { setMsg('…'); try { await fn(); setMsg(ok); } catch (e: any) { setMsg(String(e.message || e)); } };

    const [ulang, setUlang] = useState(0);
    const [banding, setBanding] = useState(false);
    // Saham belum ada di penyaring (mis. TSM) → tawarkan tambah & analisis, lalu muat ulang halaman ini.
    if (err && !/penyaring|tidak ditemukan|tidak ada|404/i.test(err)) return <><button className="back" onClick={onBack}>‹ Kembali</button><div className="error">{err}</div></>;
    if (err) return <><button className="back" onClick={onBack}>‹ Kembali</button><TambahSaham key={ulang} q={simbol} onSelesai={() => { setErr(''); setD(null); setUlang((x) => x + 1); setQKunci((x) => x + 1); }} /><small className="sb-note">{err}</small></>;
    if (!d) return <><button className="back" onClick={onBack}>‹ Kembali</button><div className="fin-empty">Memuat {simbol}…</div></>;
    const b = d.baris, all = d.skor.semua, pr = b.x?.proyeksi, f = b.f;
    const best = pr?.target.find((t) => t.nama === pr.terbaik);
    const atr = b.x?.atr || 0;

    const TABS: Array<[Tab, string]> = [['overview', 'Overview'], ['fundamental', 'Fundamentals'], ['teknikal', 'Technical'], ['berita', 'News'], ['whales', 'Whales'], ['splc', 'SPLC'], ['aksi', 'Corporate actions'], ['musiman', 'Seasonality']];
    return (
        <>
            {!tanpaKembali && <button className="back" onClick={onBack}>‹ Kembali</button>}
            <section className="sb-card sd-hero">
                <div className="sd-id">
                    <div className="sd-kick">{b.sektor || (adalahIdx(b.s) ? 'Saham IDX' : 'Saham AS')}</div>
                    <div className="sd-tick-row">
                        <div className="hs-nama"><h2>{prof?.nama || b.nama}</h2><span className="mono">{tampilKode(b.s)}</span></div>
                        <Bintang s={b.s} besar />
                        <TombolFolder s={b.s} />
                        <TombolAlert s={b.s} harga={b.harga} />
                        <TandaLaba s={b.s} />
                        <button className="al-tombol" onClick={() => setBanding(true)} title="Bandingkan dengan 1–2 saham lain">⇆ <span>Bandingkan</span></button>
                        <TombolVerdict s={b.s} H={H} />
                        <TombolKartuSinyal isi={{ b, namaPanjang: prof?.nama || b.nama, industri: prof?.industri || b.industri, horizon: (d as any).horizon || pr?.horizon || 20, skor: d.skor as any, berita: d.berita, orang: d.orang, pantul: (d as any).diskon || b.diskon || null, ek: ek.data || null }} />
                    </div>
                    {adalahIdx(b.s) ? <div className="hs-harga mono">Rp{Math.round(b.harga).toLocaleString('id-ID')}</div> : <div className="hs-harga mono">${Math.floor(b.harga).toLocaleString('en-US')}<sup>.{b.harga.toFixed(2).split('.')[1]}</sup></div>}
                    <div className="hs-ubah">
                        {ext && <div className={ext.chg >= 0 ? 'up' : 'down'}>{ext.chg >= 0 ? '↗' : '↘'} ${Math.abs(ext.chg).toFixed(2)} ({Math.abs(ext.pct).toFixed(2)}%) <span>· {ext.sesi === 'pre' ? 'Pre-market' : 'After-hours'}</span></div>}
                        {(() => { const c = b.harga - b.harga / (1 + b.chg1d / 100); return <div className={b.chg1d >= 0 ? 'up' : 'down'}>{b.chg1d >= 0 ? '↗' : '↘'} {adalahIdx(b.s) ? `Rp${Math.round(Math.abs(c)).toLocaleString('id-ID')}` : `$${Math.abs(c).toFixed(2)}`} ({Math.abs(b.chg1d).toFixed(2)}%) <span>· {adalahIdx(b.s) ? 'Penutupan' : 'At close'}</span></div>; })()}
                    </div>
                    <div className="sd-pegang">
                        {dipegang
                            ? <span className="sd-dipegang"><Ikon e="📌" /> Dipegang {dipegang.shares} lembar @ {usd(dipegang.entry)}{dipegang.pnl != null && <b className={dipegang.pnl >= 0 ? 'up' : 'down'}> {dipegang.pnl >= 0 ? '+' : '−'}{usd(Math.abs(dipegang.pnl))}</b>} · target {usd(dipegang.target)} · stop {usd(dipegang.stop)}</span>
                            : !all && <button className="btn primary" onClick={() => setPegang(true)}><Ikon n="pin" /> Pegang posisi</button>}
                    </div>
                    <div className="sd-sub mono">1B {persen(b.chg1m, 1)} · 3B {persen(b.chg3m, 1)} · 1T {persen(b.chg1y, 1)} · RSI {b.rsi ?? '–'} · vol {b.volX}×</div>
                    {(d as any).diskon && <BarisDiskon b={{ ...b, diskon: (d as any).diskon }} />}
                </div>
            </section>

            {banding && <Bandingkan awal={b.s} onTutup={() => setBanding(false)} onOpen={(x) => { setBanding(false); eventBus.dispatchEvent(new CustomEvent('buka-saham', { detail: { s: x } })); }} />}
            <section className="sb-card gs-card"><GrafikSaham key={b.s} simbol={b.s} /></section>
            <Putusan volX={b.volX} breakout={!!b.sinyal?.breakout52} cmf={b.x?.cmf ?? null} obv={b.x?.obv ?? null} pantul={(d as any).diskon || b.diskon || null} s={b.s} harga={b.harga} horizon={(d as any).horizon || pr?.horizon || 20} skor={d.skor as any} rsi={b.rsi} proyeksi={pr as any} dipegang={!!dipegang} onPegang={() => setPegang(true)} />
            {pegang && <PegangPosisi simbol={b.s} harga={b.harga} proyeksi={pr as any} kas={null}
                ai={{ label: all?.label, skor: all?.skor, mode, H, pt: preset?.t || '', pf: preset?.f || '' }}
                onTutup={() => setPegang(false)} onSelesai={(m) => { setPegang(false); setMsg(m); td.reload(); }} />}
            {adalahIdx(b.s) && <AturanIdx harga={b.harga} target={(pr as any)?.target?.find((t: any) => t.nama === 'Moderat')?.harga ?? null} stop={(pr as any)?.stop?.harga ?? null} />}
            {pr && <SemuaTarget pr={pr} />}
            {all && (
                <div className="sd-fk-row" role="list" aria-label="Skor per faktor">
                    {FAKTOR.filter((x) => x.k !== 'semua').map((x) => { const sk = d.skor[x.k]; return (
                        <button key={x.k} role="listitem" className={`sd-fk fk-${kelas(sk?.label)} ${tab === x.k ? 'on' : ''}`} onClick={() => setTab(x.k as Tab, true)}>
                            <small><Ikon e={x.ico} /> {x.label}</small>
                            <b>{sk ? kalimat(sk.label) : '–'}</b>
                            <span className="sd-fk-bar"><i style={{ width: `${sk ? skorBar(sk.skor) : 0}%` }} /></span>
                        </button>
                    ); })}
                </div>
            )}

            <nav ref={tabRef} className="hs-tabs sd-tabs" role="tablist" aria-label="Bagian halaman saham">
                {TABS.map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>)}
            </nav>

            {tab === 'overview' && (<>
                <Lipat id="weekly" judul="Insight AI mingguan" ringkas="ringkasan & Fundamental Judge"><WeeklyInsight key={b.s} s={b.s} /></Lipat>
                <Experts a={ek.data?.analis} galat={ek.data?.analisGalat || ek.error} harga={b.harga} />
                <Lipat id="stats" judul="Statistik pasar" ringkas={`kapitalisasi, volume, 52 minggu`}><MarketStats b={b} e={ek.data?.ekstra} /></Lipat>
            {sim ? <Simulasi simbol={b.s} q={q.replace(/&p[tf]=[^&]*/g, '')} onTutup={() => setSim(false)} /> : (
                <section className="sb-card sim-cta">
                    <div><b><Ikon e="🔮" /> Prediksi Kronos</b><small>Model AI candlestick memperkirakan jalur harga ke depan: peluang naik, perkiraan tengah, serta peluang kena target/stop untuk profil Konservatif, Moderat & Agresif.</small></div>
                    <button className="btn primary" onClick={() => setSim(true)}>Lihat prediksi</button>
                </section>
            )}

                <SplcRingkas key={`se-${b.s}`} s={b.s} onBuka={() => setTab('splc')} />
            <section className="sb-card sd-prof">
                <div className="sd-h"><h3>Tentang {prof?.nama || b.nama}</h3></div>
                {prof ? (<>
                    <p>{prof.ringkas || prof.deskripsi.slice(0, 400)}</p>
                    <div className="sd-prof-meta">{[prof.sektor, prof.industri, prof.alamat].filter(Boolean).join(' · ')}</div>
                    <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
                        {prof.situs && <a className="btn" href={prof.situs} target="_blank" rel="noreferrer"><Ikon e="🌐" /> Situs resmi perusahaan</a>}
                        <a className="btn" href={`https://www.nasdaq.com/market-activity/stocks/${b.s.toLowerCase().replace('-', '.')}`} target="_blank" rel="noreferrer"><Ikon e="📄" /> Profil di Nasdaq</a>
                        <a className="btn" href={`https://www.google.com/finance/quote/${b.s.replace('-', '.')}`} target="_blank" rel="noreferrer"><Ikon e="🔎" /> Google Finance</a>
                    </div>
                </>) : <p className="sb-note">{profErr ? `Profil belum bisa diambil (${profErr}).` : 'Memuat profil perusahaan…'}</p>}
            </section>

            </>)}

            {tab === 'berita' && <section className="sb-card"><NewsSentiment key={b.s} s={b.s} /></section>}
            {tab === 'splc' && <Splc key={`splc-${b.s}`} s={b.s} ringkas onOpen={(x) => eventBus.dispatchEvent(new CustomEvent('buka-saham', { detail: { s: x } }))} />}
            {tab === 'aksi' && <section className="sb-card"><CorporateActions key={b.s} s={b.s} harga={b.harga} /></section>}
            {tab === 'musiman' && <section className="sb-card"><Seasonality key={b.s} s={b.s} /></section>}
            {tab !== 'overview' && tab !== 'musiman' && tab !== 'aksi' && tab !== 'splc' && (
            <section className="sb-card sd-faktor">
                {(() => {
                    const s = d.skor[tab as FaktorKey];
                    const info = FAKTOR.find((x) => x.k === tab)!;
                    return (
                        <div className="sd-fbody">
                            <div className="sd-fhead">
                                <span className={`lb ${kelas(s?.label)}`}>{s ? kalimat(s.label) : 'Belum ada data'}</span>
                                <div className="track"><i className={kelas(s?.label)} style={{ width: `${s ? skorBar(s.skor) : 0}%` }} /></div>
                                <b className="mono">{s ? skorBar(s.skor) : '–'}</b>
                            </div>
                            <p className="sb-note">{info.info}</p>
                            {(tab === 'teknikal' || tab === 'fundamental') && pd && setPreset && preset && (() => {
                                const k = tab as 'teknikal' | 'fundamental';
                                const aktif = k === 'teknikal' ? preset.t : preset.f;
                                const evs = (d.preset || []).filter((e) => e.jenis === k);
                                const evA = evs.find((e) => e.id === aktif);
                                return (
                                    <div className="sd-preset">
                                        <div className="pr-l">Preset guru {k} <small>(<Ikon e="⭐" /> = direkomendasikan untuk rencana posisi ini)</small></div>
                                        <PresetPilih jenis={k} aktif={aktif} setAktif={(id) => setPreset(k === 'teknikal' ? { ...preset, t: id } : { ...preset, f: id })} mode={mode} data={pd} />
                                        {evA ? <PresetCek ev={evA} p={pd.preset.find((x) => x.id === evA.id)!} /> : (
                                            <div className="pr-semua">{evs.map((e) => { const p = pd.preset.find((x) => x.id === e.id)!; return (
                                                <button key={e.id} onClick={() => setPreset(k === 'teknikal' ? { ...preset, t: e.id } : { ...preset, f: e.id })}><span>{p.guru} <small>{p.nama}</small></span><b className={`pr-pct ${e.persen == null ? '' : e.persen >= 75 ? 'ok' : e.persen >= 50 ? 'mid' : 'no'}`}>{e.persen == null ? 'data kurang' : `${e.lolos}/${e.dinilai}`}</b></button>
                                            ); })}</div>
                                        )}
                                    </div>
                                );
                            })()}
                            <ul className="sd-alasan">{(s?.alasan || ['Data untuk faktor ini belum tersedia.']).map((a, i) => { const bk = tab === 'teknikal' ? d.buktiTeknikal?.[i] : null; return <li key={i} className={a.startsWith('+') ? 'pos' : a.startsWith('−') ? 'neg' : ''}>{a.replace(/^[+−]\s*/, '')}{bk && bk.status !== 'belum' && <span className={`bk-tanda ${bk.cocok ? 'ok' : bk.status === 'tidak' ? 'no' : 'lawan'}`} title={bk.cocok ? 'Uji mundur 5 tahun membuktikan sinyal ini searah dengan hasilnya.' : bk.status === 'tidak' ? 'Uji mundur belum membuktikan sinyal ini berguna (bisa kebetulan).' : 'Uji mundur menunjukkan hasilnya justru berlawanan dengan arah skor ini.'}>{bk.cocok ? '✓ terbukti' : bk.status === 'tidak' ? 'belum terbukti' : `⚠ berlawanan · sering berbalik ${a.startsWith('−') ? 'naik' : 'turun'}`}</span>}</li>; })}</ul>
                            {tab === 'teknikal' && !!d.buktiTeknikal?.some((x) => x && x.status !== 'belum') && (
                                <div className="bk-catatan">
                                    <b>Arti tanda</b> <small>(hasil uji mundur 5 tahun di semua saham, Riset → Uji mundur)</small>
                                    <ul>
                                        <li><span className="bk-tanda ok">✓ terbukti</span> dulu memang searah dengan hasilnya.</li>
                                        <li><span className="bk-tanda no">belum terbukti</span> tidak jelas bedanya, bisa jadi kebetulan.</li>
                                        <li><span className="bk-tanda lawan">⚠ berlawanan</span> dulu justru lebih sering berbalik arah. Mis. tanda turun (▼) yang berlawanan = saham seperti ini lebih sering memantul naik sesudahnya. Ini peluang, bukan pasti — jangan jadikan alasan jual/beli sesuai arah panahnya.</li>
                                    </ul>
                                </div>
                            )}
                            {tab === 'berita' && d.berita && d.berita.judul.length > 0 && (
                                <div className="sd-news">{d.berita.judul.map((j, i) => (
                                    <a key={i} href={j.url} target="_blank" rel="noreferrer"><span className={`sent ${j.s > 0 ? 'pos' : j.s < 0 ? 'neg' : ''}`}>{j.s > 0 ? 'Positif' : j.s < 0 ? 'Negatif' : 'Netral'}</span><b>{j.t}</b><small>{j.tgl}</small></a>
                                ))}</div>
                            )}
                            {tab === 'teknikal' && (
                                <div className="sd-kv">
                                    {[K.rsi(b), K.macd(b), K.ma(b, 50), K.ma(b, 200), K.volume(b), K.atr(b), K.posisi52(b), K.momentum(b, 'chg1m'), K.momentum(b, 'chg3m'), K.momentum(b, 'chg1y')].map((x) => <KV key={x.judul} x={x} />)}
                                </div>
                            )}
                            {tab === 'whales' && (
                                <div className="sd-kv">
                                    <KV x={K.cmf(b)} /><KV x={K.obv(b)} />
                                    <div><small>Orang dalam beli <Info judul="Pembelian orang dalam" teks={`${K.ORANG_DALAM.apa}\n\n${K.ORANG_DALAM.baca}`} kini={d.orang ? `${b.s}: ${d.orang.n} transaksi, beli ${usd(d.orang.beli, 0)} · jual ${usd(d.orang.jual, 0)}.` : undefined} /></small><b className="mono">{d.orang ? usd(d.orang.beli, 0) : '–'}</b></div>
                                    <div><small>Orang dalam jual <Info judul="Penjualan orang dalam" teks={`${K.ORANG_DALAM.apa}\n\n${K.ORANG_DALAM.baca}`} /></small><b className="mono">{d.orang ? usd(d.orang.jual, 0) : '–'}</b></div>
                                </div>
                            )}
                            {tab === 'whales' && <ShortPressure key={`sp-${b.s}`} s={b.s} />}
                            {tab === 'fundamental' && <FundLengkap b={b} e={ek.data?.ekstra} />}
                            {tab === 'fundamental' && <Lipat id="tren" judul="Tren 5 tahun" ringkas="pendapatan, laba, ROE dari tahun ke tahun"><TrenFundamental key={`tf-${b.s}`} s={b.s} /></Lipat>}
                            {tab === 'fundamental' && <Lipat id="kas" judul="Arus kas perusahaan" ringkas="operasi, investasi, pendanaan, arus kas bebas"><ArusKasPerusahaan key={b.s} s={b.s} /></Lipat>}
                            {tab === 'fundamental' && /\.JK$/i.test(b.s) && <Lipat id="panggil" judul="Keuangan & kepemilikan asing (Panggil)" ringkas="data mingguan Oyenza Trade"><DataPanggilSaham key={`dp-${b.s}`} kode={b.s.replace(/\.JK$/i, '')} /></Lipat>}
                            {tab === 'fundamental' && <Lipat id="ep" judul="Earnings Pulse" ringkas="reaksi harga di 8 laporan laba terakhir"><EarningsPulse key={`ep-${b.s}`} s={b.s} /></Lipat>}
                            {tab === 'fundamental' && <Lipat id="h2h" judul="Head to Head" ringkas="dibanding pesaing terdekat"><HeadToHead key={`h2h-${b.s}`} s={b.s} /></Lipat>}
                            {(tab === 'fundamental' || tab === 'teknikal' || tab === 'berita' || tab === 'whales') && <InsightFaktor key={`${b.s}-${tab}`} s={b.s} jenis={tab} />}
                        </div>
                    );
                })()}
            </section>
            )}

            <section className="sb-card">
                <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
                    <button className="btn" onClick={() => aksi(() => apiPost('/api/kantor/investigasi/selidiki', { simbol: b.s }), `✓ Kasus ${b.s} siap — buka tab Investigasi.`)}><Ikon e="🔎" /> Selidiki pergerakannya</button>
                    <button className="btn" onClick={() => window.dispatchEvent(new CustomEvent('kantor:tanya-trading', { detail: `Bagaimana ${b.s} menurut data untuk rencana posisi ini? Layak dipantau atau tidak, dan apa risikonya?` }))}><Ikon e="💬" /> Tanya tim trading</button>
                </div>
                {msg && <div className="sb-note" style={{ marginTop: 8 }}>{msg}</div>}
                <p className="sb-note">Kantor tidak tersambung ke broker. Untuk riset, bukan saran beli/jual.</p>
            </section>
        </>
    );
}

/** Semua target & peluang (rincian di balik rencana Putusan) — tertutup, dibuka kalau perlu. */
function SemuaTarget({ pr }: { pr: NonNullable<Baris['x']>['proyeksi'] }) {
    if (!pr || !pr.target.length) return null;
    return (
        <details className="sb-card sd-semua">
            <summary><span>Semua target &amp; peluang</span><small>{pr.target.length} target · stop {usd(pr.stop.harga)} ({pr.stop.pct}%) · peluang naik {pr.peluangNaik}%</small></summary>
            <div className="sd-targets">
                {pr.target.map((t) => (
                    <div key={t.nama} className={t.nama === pr.terbaik ? 'best' : ''}>
                        <div className="top"><b>{t.nama}{t.nama === pr.terbaik ? ' ★' : ''}</b><span className="mono">{usd(t.harga)}</span></div>
                        <div className="mono up">+{t.pct.toFixed(1)}%</div>
                        <div className="bar"><i style={{ width: `${t.peluang}%` }} /></div>
                        <small>peluang tercapai <b>{t.peluang}%</b>{t.rr != null ? <> · R:R {rrTeks(t.rr)} · harapan <b className={(t.harapan ?? 0) < 0 ? 'down' : 'up'}>{harapanTeks(t.harapan)}</b></> : null}</small>
                    </div>
                ))}
            </div>
            <p className="sb-note">Peluang = seberapa sering, dalam setahun terakhir, harga menyentuh target lebih dulu sebelum stop dalam {pr.horizon} sesi. Harapan = rata-rata hasil per transaksi. ★ = harapan tertinggi. Bukan jaminan.</p>
        </details>
    );
}
