import type { PresetData } from './trading/Preset';
import { Bintang } from './trading/Bintang';
import { useAktif } from '../kantor/aktif';
import React, { useEffect, useMemo, useState } from 'react';
import { useApi } from '../kantor/api';
import { apiGet, apiPost } from '../kantor/connection';

import { Ikon } from '../components/Ikon';
interface F { roe: number | null; roa: number | null; pbv: number | null; per: number | null; der: number | null; npm: number | null; revGrowth: number | null; mcap: number | null; tahun: string }
interface Sinyal {
    goldenCross: number | null; deathCross: number | null; doubleTop: string | null; doubleBottom: string | null;
    breakout52: boolean; dekat52Low: boolean; rsiOversold: boolean; rsiOverbought: boolean; macdBullish: number | null; macdBearish: number | null;
    diAtasMa200: boolean; volumeSpike: boolean; tren: 'naik' | 'turun' | 'datar';
}
interface Baris { s: string; nama: string; sektor: string; harga: number; chg1d: number; chg1m: number; chg3m: number; chg1y: number; rsi: number | null; ma50: number | null; ma200: number | null; volX: number; sinyal: Sinyal; f: F | null }
interface Data { baris: Baris[]; teknikalAt: number; teknikalSesi: string; fundamentalAt: number; sibuk: string; progres: string; gagal: number }

type NumKey = 'roe' | 'roa' | 'pbv' | 'per' | 'der' | 'npm' | 'revGrowth' | 'mcap';
const ANGKA: Array<{ k: NumKey; label: string; arah: 'min' | 'max'; satuan: string; info: string }> = [
    { k: 'roe', label: 'ROE', arah: 'min', satuan: '%', info: 'Laba ÷ modal pemegang saham. Makin tinggi makin efisien memakai modal (bagus: >15%).' },
    { k: 'roa', label: 'ROA', arah: 'min', satuan: '%', info: 'Laba ÷ total aset (bagus: >5%).' },
    { k: 'pbv', label: 'PBV', arah: 'max', satuan: '×', info: 'Harga ÷ nilai buku. Di bawah 1 = dihargai di bawah nilai bukunya (murah, atau ada masalah).' },
    { k: 'per', label: 'PER', arah: 'max', satuan: '×', info: 'Harga ÷ laba. Berapa tahun laba untuk "balik modal". Makin kecil makin murah.' },
    { k: 'der', label: 'DER', arah: 'max', satuan: '×', info: 'Utang ÷ modal. Di atas 2 = utang besar (kecuali bank).' },
    { k: 'npm', label: 'Margin laba', arah: 'min', satuan: '%', info: 'Laba bersih ÷ pendapatan.' },
    { k: 'revGrowth', label: 'Tumbuh pendapatan', arah: 'min', satuan: '%', info: 'Pendapatan tahun lalu dibanding tahun sebelumnya.' },
    { k: 'mcap', label: 'Kapitalisasi', arah: 'min', satuan: 'M$', info: 'Nilai pasar perusahaan dalam miliar USD (M = miliar). 10 = $10 miliar.' }
];
type SigKey = 'goldenCross' | 'deathCross' | 'doubleTop' | 'doubleBottom' | 'breakout52' | 'dekat52Low' | 'rsiOversold' | 'rsiOverbought' | 'macdBullish' | 'macdBearish' | 'diAtasMa200' | 'volumeSpike' | 'trenNaik' | 'trenTurun';
const SINYAL: Array<{ k: SigKey; label: string; baik: boolean | null; info: string }> = [
    { k: 'goldenCross', label: 'Golden cross', baik: true, info: '(Grafik harian) MA50 memotong ke atas MA200 dalam 10 hari terakhir — tanda awal tren naik jangka menengah.' },
    { k: 'deathCross', label: 'Death cross', baik: false, info: '(Grafik harian) MA50 memotong ke bawah MA200 dalam 10 hari terakhir.' },
    { k: 'doubleBottom', label: 'Double bottom', baik: true, info: '(Grafik harian, 6 bulan terakhir) Dua lembah setara berjarak ≥10 hari (pola "W") — potensi berbalik naik. Terkonfirmasi kalau harga tembus garis leher.' },
    { k: 'doubleTop', label: 'Double top', baik: false, info: '(Grafik harian, 6 bulan terakhir) Dua puncak setara berjarak ≥10 hari (pola "M") — potensi berbalik turun. Terkonfirmasi kalau harga jebol garis leher.' },
    { k: 'breakout52', label: 'Tembus tertinggi 52 mgg', baik: true, info: 'Harga penutupan tertinggi dalam 1 tahun.' },
    { k: 'dekat52Low', label: 'Dekat terendah 52 mgg', baik: null, info: 'Dalam 3% dari harga terendah setahun.' },
    { k: 'rsiOversold', label: 'RSI < 30', baik: null, info: '(RSI-14, grafik harian) Jenuh jual — sudah turun banyak dalam waktu singkat.' },
    { k: 'rsiOverbought', label: 'RSI > 70', baik: null, info: '(RSI-14, grafik harian) Jenuh beli — sudah naik banyak dalam waktu singkat.' },
    { k: 'macdBullish', label: 'MACD naik', baik: true, info: '(MACD 12/26/9, grafik harian) Garis MACD memotong ke atas garis sinyal dalam 5 hari terakhir.' },
    { k: 'macdBearish', label: 'MACD turun', baik: false, info: '(MACD 12/26/9, grafik harian) Garis MACD memotong ke bawah garis sinyal dalam 5 hari terakhir.' },
    { k: 'diAtasMa200', label: 'Di atas MA200', baik: true, info: '(Grafik harian) Harga di atas rata-rata 200 hari — tren besar naik.' },
    { k: 'volumeSpike', label: 'Volume 2×', baik: null, info: 'Volume hari ini 2× rata-rata 20 hari.' },
    { k: 'trenNaik', label: 'Tren naik rapi', baik: true, info: '(Grafik harian, ±10 bulan) Harga > MA50 > MA200 dan MA50 menanjak.' },
    { k: 'trenTurun', label: 'Tren turun', baik: false, info: '(Grafik harian, ±10 bulan) Harga < MA50 < MA200 dan MA50 menurun.' }
];
/** Filter paket: bisa diaktifkan beberapa sekaligus (ditumpuk). Syarat angka yang sama diambil yang paling ketat; sinyal digabung. */
const PAKET: Array<{ nama: string; info: string; num: Partial<Record<NumKey, string>>; sig: SigKey[] }> = [
    { nama: 'Murah & berkualitas', info: 'ROE ≥ 15%, PBV ≤ 3×, DER ≤ 1,5×', num: { roe: '15', pbv: '3', der: '1.5' }, sig: [] },
    { nama: 'Di bawah nilai buku', info: 'PBV ≤ 1×', num: { pbv: '1' }, sig: [] },
    { nama: 'PER murah', info: 'PER ≤ 15×', num: { per: '15' }, sig: [] },
    { nama: 'Utang rendah', info: 'DER ≤ 0,5×', num: { der: '0.5' }, sig: [] },
    { nama: 'Margin tinggi', info: 'Margin laba ≥ 20%', num: { npm: '20' }, sig: [] },
    { nama: 'ROE tinggi', info: 'ROE ≥ 20%', num: { roe: '20' }, sig: [] },
    { nama: 'Tumbuh cepat', info: 'Pendapatan ≥ 15%/th, margin ≥ 10%, di atas MA200', num: { revGrowth: '15', npm: '10' }, sig: ['diAtasMa200'] },
    { nama: 'Perusahaan besar', info: 'Kapitalisasi ≥ $50 miliar', num: { mcap: '50' }, sig: [] },
    { nama: 'Tren naik', info: 'Harga > MA50 > MA200', num: {}, sig: ['trenNaik'] },
    { nama: 'Momentum', info: 'Golden cross 10 hari terakhir', num: {}, sig: ['goldenCross'] },
    { nama: 'Berbalik naik?', info: 'Pola double bottom', num: {}, sig: ['doubleBottom'] },
    { nama: 'Jenuh jual', info: 'RSI < 30', num: {}, sig: ['rsiOversold'] },
    { nama: 'Waspada turun', info: 'Pola double top', num: {}, sig: ['doubleTop'] },
];
/** Gabungkan isian manual + semua paket aktif: angka "min" ambil yang terbesar, "max" yang terkecil. */
function gabungSyarat(num: Partial<Record<NumKey, string>>, sig: SigKey[], paket: string[]) {
    const out: Partial<Record<NumKey, string>> = { ...num }; const sg = new Set(sig);
    for (const p of PAKET.filter((x) => paket.includes(x.nama))) {
        for (const [k, v] of Object.entries(p.num) as Array<[NumKey, string]>) {
            const a = ANGKA.find((x) => x.k === k)!; const lama = out[k];
            const nl = lama === undefined || lama === '' ? null : Number(String(lama).replace(',', '.')); const nv = Number(v);
            out[k] = nl == null || !Number.isFinite(nl) ? v : String(a.arah === 'min' ? Math.max(nl, nv) : Math.min(nl, nv));
        }
        p.sig.forEach((x) => sg.add(x));
    }
    return { num: out, sig: [...sg] };
}
const LS = 'kantor:screener';

function cocokSinyal(b: Baris, k: SigKey) {
    const s = b.sinyal;
    if (k === 'trenNaik') return s.tren === 'naik';
    if (k === 'trenTurun') return s.tren === 'turun';
    const v = (s as any)[k];
    return v !== null && v !== false && v !== undefined;
}
const fmt = (v: number | null | undefined, sat = '') => (v == null ? '–' : `${v.toLocaleString('id-ID', { maximumFractionDigits: 1 })}${sat}`);
const pct = (v: number) => <span className={v >= 0 ? 'up' : 'down'}>{v >= 0 ? '+' : '−'}{Math.abs(v).toFixed(1).replace('.', ',')}%</span>;
const sejak = (at: number) => (at ? new Date(at).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' }) : 'belum');

export function ScreenerView({ onOpen, q: qApi = '', presetAktif, pd, sumber }: { onOpen: (s: string) => void; q?: string; presetAktif?: { t: string; f: string }; pd?: PresetData | null; sumber?: { data: any; error: string; reload: (x?: string) => any } }) {
    const sendiri = useApi<Data>(sumber ? '' : `/api/kantor/screener${qApi ? `?${qApi}` : ''}`, 0);
    const { data, error, reload } = (sumber || sendiri) as { data: Data | null; error: string; reload: (x?: string) => any };
    const [minPreset, setMinPreset] = useState(50);
    const adaPreset = !!(presetAktif?.t || presetAktif?.f);
    const pctPreset = (b: Baris) => { const xs = [(b as any).preset?.teknikal?.persen, (b as any).preset?.fundamental?.persen].filter((x) => x != null) as number[]; return xs.length ? Math.min(...xs) : null; };
    const simpanan = (() => { try { return JSON.parse(localStorage.getItem(LS) || '{}'); } catch { return {}; } })();
    const [num, setNum] = useState<Partial<Record<NumKey, string>>>(simpanan.num || {});
    const [sig, setSig] = useState<SigKey[]>(simpanan.sig || []);
    const [paket, setPaket] = useState<string[]>(Array.isArray(simpanan.paket) ? simpanan.paket.filter((n: string) => PAKET.some((p) => p.nama === n)) : []);
    const efektif = useMemo(() => gabungSyarat(num, sig, paket), [num, sig, paket]);
    const [sektor, setSektor] = useState<string>(simpanan.sektor || '');
    const [urut, setUrut] = useState<string>(simpanan.urut || 'chg1d');
    const [q, setQ] = useState('');
    const [info, setInfo] = useState<string | null>(null);
    const [msg, setMsg] = useState('');
    const [batas, setBatas] = useState(100);
    const [cari, setCari] = useState('');

    useEffect(() => { setBatas(100); }, [num, sig, paket, sektor, urut, q]);
    useEffect(() => { try { localStorage.setItem(LS, JSON.stringify({ num, sig, paket, sektor, urut })); } catch { /* */ } }, [num, sig, paket, sektor, urut]);
    // Saat server sedang memperbarui data, muat ulang berkala.
    const terlihat = useAktif();
    useEffect(() => { if (!data?.sibuk || !terlihat) return; const t = setInterval(() => reload(), 8000); return () => clearInterval(t); }, [data?.sibuk, terlihat]);

    const sektorList = useMemo(() => Array.from(new Set((data?.baris || []).map((b) => b.sektor).filter(Boolean))).sort(), [data]);
    const hasil = useMemo(() => {
        if (!data) return [];
        const qq = q.trim().toUpperCase();
        const out = data.baris.filter((b) => {
            if (qq && !b.s.includes(qq) && !b.nama.toUpperCase().includes(qq)) return false;
            if (sektor && b.sektor !== sektor) return false;
            for (const a of ANGKA) {
                const raw = efektif.num[a.k];
                if (raw === undefined || raw === '') continue;
                const lim = Number(String(raw).replace(',', '.')) * (a.k === 'mcap' ? 1000 : 1);
                if (!Number.isFinite(lim)) continue;
                const v = b.f?.[a.k];
                if (v == null) return false;
                if (a.arah === 'min' ? v < lim : v > lim || v < 0) return false;
            }
            if (adaPreset) { const pp = pctPreset(b); if (pp == null || pp < minPreset) return false; }
            return efektif.sig.every((k) => cocokSinyal(b, k));
        });
        if (adaPreset) return out.sort((a, b) => (pctPreset(b) ?? -1) - (pctPreset(a) ?? -1) || b.chg1d - a.chg1d);
        const val = (b: Baris): number | null => {
            const v = urut in (b.f || { roe: 0, roa: 0, pbv: 0, per: 0, der: 0, npm: 0, revGrowth: 0, mcap: 0 }) && !(urut in b) ? (b.f as any)?.[urut] : (b as any)[urut];
            return typeof v === 'number' && Number.isFinite(v) ? v : null;
        };
        const asc = ['pbv', 'per', 'der'].includes(urut);
        return out.sort((a, b) => {
            const x = val(a), y = val(b);
            if (x == null) return y == null ? 0 : 1;
            if (y == null) return -1;
            if (asc && (x < 0 || y < 0)) return x < 0 ? (y < 0 ? 0 : 1) : -1; // PBV/PER negatif (rugi) di belakang
            return asc ? x - y : y - x;
        });
    }, [data, efektif, sektor, urut, q, minPreset, adaPreset]);

    const perbarui = async (jenis: string) => {
        setMsg('');
        try { await apiPost('/api/kantor/screener/perbarui', { jenis }); setMsg('Sedang mengambil data… (beberapa menit, bisa ditinggal)'); setTimeout(() => reload(), 2000); }
        catch (e: any) { setMsg(String(e.message || e)); }
    };
    const aktif = Object.values(num).filter((v) => v !== undefined && v !== '').length + sig.length + paket.length + (sektor ? 1 : 0);
    const bukaLuar = async (kode: string) => {
        setCari('Mencari…');
        try { await apiGet<{ baris: Baris }>(`/api/kantor/saham/${encodeURIComponent(kode)}`); onOpen(kode); setCari(''); }
        catch (e: any) { setCari(String(e.message || e)); }
    };

    const kodeCari = q.trim().toUpperCase().replace(/[^A-Z0-9.-]/g, '');

    return (
        <>
            <section className="fin-card">
                <div className="inv-kicker">■ Penyaring saham · S&P 500 + watchlist</div>
                <div className="scr-sub">Filter paket <small>ketuk beberapa sekaligus untuk menumpuk syarat</small></div>
                <div className="scr-presets">
                    {PAKET.map((p) => { const on = paket.includes(p.nama); return <button key={p.nama} className={`scr-paket ${on ? 'on' : ''}`} title={p.info} aria-pressed={on} onClick={() => setPaket(on ? paket.filter((x) => x !== p.nama) : [...paket, p.nama])}>{on && <Ikon n="check" />}{p.nama}</button>; })}
                    {aktif > 0 && <button className="scr-paket hapus" onClick={() => { setNum({}); setSig([]); setPaket([]); setSektor(''); }}>Hapus semua filter ({aktif})</button>}
                </div>
                {paket.length > 0 && <small className="scr-paket-ringkas">Aktif: {PAKET.filter((p) => paket.includes(p.nama)).map((p) => p.info).join(' · ')}</small>}

                <div className="scr-sub">Fundamental <small>laporan keuangan tahunan (Nasdaq / SEC)</small></div>
                <div className="scr-nums">
                    {ANGKA.map((a) => (
                        <label key={a.k} className="scr-num">
                            <span>{a.label} <button type="button" className="scr-i" onClick={() => setInfo(info === a.k ? null : a.k)}>?</button></span>
                            <div><em>{a.arah === 'min' ? '≥' : '≤'}</em><input className="input" inputMode="decimal" placeholder={(num[a.k] ?? '') === '' && efektif.num[a.k] ? `${efektif.num[a.k]} (paket)` : '–'} value={num[a.k] ?? ''} onChange={(e) => setNum({ ...num, [a.k]: e.target.value })} /><em>{a.satuan}</em></div>
                            {info === a.k && <small className="scr-info">{a.info}</small>}
                        </label>
                    ))}
                </div>

                <div className="scr-sub">Teknikal <small>ketuk untuk memilih; semua yang dipilih harus terpenuhi</small></div>
                <div className="scr-sigs">
                    {SINYAL.map((s) => {
                        const on = sig.includes(s.k), dariPaket = !on && efektif.sig.includes(s.k);
                        return <button key={s.k} className={`scr-sig ${on || dariPaket ? 'on' : ''} ${dariPaket ? 'paket' : ''} ${s.baik === true ? 'baik' : s.baik === false ? 'buruk' : ''}`} title={s.info} onClick={() => setSig(on ? sig.filter((x) => x !== s.k) : [...sig, s.k])}>{s.label}</button>;
                    })}
                </div>
                <details className="scr-legend"><summary>Arti tiap sinyal</summary>{SINYAL.map((s) => <div key={s.k}><b>{s.label}</b> — {s.info}</div>)}</details>

                <div className="scr-row">
                    <input className="input" placeholder="Cari kode/nama" value={q} onChange={(e) => setQ(e.target.value)} />
                    <select className="select" value={sektor} onChange={(e) => setSektor(e.target.value)}>
                        <option value="">Semua sektor</option>
                        {sektorList.map((s) => <option key={s} value={s}>{s}</option>)}
                    </select>
                    <select className="select" value={urut} onChange={(e) => setUrut(e.target.value)}>
                        <option value="chg1d">Urut: naik hari ini</option><option value="chg1m">Naik 1 bulan</option><option value="chg1y">Naik 1 tahun</option>
                        <option value="roe">ROE tertinggi</option><option value="pbv">PBV termurah</option><option value="per">PER termurah</option>
                        <option value="revGrowth">Tumbuh tercepat</option><option value="mcap">Terbesar</option><option value="volX">Volume tertinggi</option>
                    </select>
                </div>
            </section>

            {adaPreset && (
                <div className="pr-min">
                    <span>Preset aktif: <b>{[presetAktif?.t, presetAktif?.f].filter(Boolean).map((id) => { const p = pd?.preset.find((x) => x.id === id); return p ? `${p.guru} (${p.nama})` : id; }).join(' + ')}</b> — tampilkan yang lolos minimal</span>
                    <div className="sb-seg">{[50, 75, 100].map((m) => <button key={m} className={minPreset === m ? 'on' : ''} onClick={() => setMinPreset(m)}>{m}%</button>)}</div>
                </div>
            )}
            {error && <div className="error">Gagal memuat: {error}</div>}
            {data && (
                <div className="scr-meta">
                    <span><b>{hasil.length}</b> dari {data.baris.length} saham</span>
                    <span>Harga: {data.teknikalSesi || '–'} · Fundamental: {sejak(data.fundamentalAt)}</span>
                    {data.sibuk ? <span className="scr-busy"><Ikon e="⏳" /> Memperbarui {data.progres}</span> : <button className="btn small" onClick={() => perbarui('teknikal')}><Ikon e="↻" /> Perbarui</button>}
                </div>
            )}
            {msg && <div className="fin-note">{msg}</div>}
            {data && data.baris.length === 0 && <div className="fin-empty">Data belum ada. Tekan <Ikon e="↻" /> Perbarui (±5 menit untuk ±500 saham), atau tunggu otomatis setelah bursa tutup.</div>}

            {hasil.length > 0 && (
                <div className="scr-table-wrap">
                    <table className="scr-table">
                        <thead><tr><th>Saham</th>{adaPreset && <th>Preset</th>}<th>Harga</th><th>1H</th><th>1B</th><th>ROE</th><th>PBV</th><th>PER</th><th>Sinyal</th></tr></thead>
                        <tbody>
                            {hasil.slice(0, batas).map((b) => (
                                <tr key={b.s} onClick={() => onOpen(b.s)}>
                                    <td><div className="c1-b"><Bintang s={b.s} /><div><b>{b.s}</b><small>{b.nama}</small></div></div></td>
                                    {adaPreset && <td className="pr-td">{['teknikal', 'fundamental'].map((k) => { const x = (b as any).preset?.[k]; return x ? <span key={k} className={`pr-pct ${x.persen == null ? '' : x.persen >= 75 ? 'ok' : x.persen >= 50 ? 'mid' : 'no'}`}>{k === 'teknikal' ? <Ikon e="📈" /> : <Ikon e="🏛" />} {x.persen == null ? '?' : `${x.lolos}/${x.dinilai}`}</span> : null; })}</td>}
                                    <td>${fmt(b.harga)}</td>
                                    <td>{pct(b.chg1d)}</td>
                                    <td>{pct(b.chg1m)}</td>
                                    <td>{fmt(b.f?.roe, '%')}</td>
                                    <td>{fmt(b.f?.pbv, '×')}</td>
                                    <td>{fmt(b.f?.per, '×')}</td>
                                    <td className="scr-tags">{SINYAL.filter((s) => cocokSinyal(b, s.k)).slice(0, 3).map((s) => <i key={s.k} className={s.baik === true ? 'baik' : s.baik === false ? 'buruk' : ''}>{s.label}</i>)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                    {hasil.length > batas && <button className="btn scr-more" onClick={() => setBatas(batas + 100)}>Tampilkan 100 lagi ({hasil.length - batas} tersisa)</button>}
                </div>
            )}
            {data && data.baris.length > 0 && hasil.length === 0 && !kodeCari && <div className="fin-empty">Tidak ada saham yang cocok. Longgarkan filter.</div>}
            {kodeCari && hasil.length === 0 && (
                <div className="fin-empty">
                    {kodeCari} tidak ada di daftar S&P 500 / watchlist.{' '}
                    <button className="btn small" onClick={() => bukaLuar(kodeCari)}>Buka grafik & sinyal {kodeCari}</button>
                    {cari && <div style={{ marginTop: 6 }}>{cari}</div>}
                </div>
            )}
            <p className="fin-note">Data gratis: harga CNBC/Nasdaq/Yahoo (tertunda), fundamental laporan tahunan dari Nasdaq (cadangan SEC). Untuk riset, bukan saran beli/jual.</p>
        </>
    );
}
