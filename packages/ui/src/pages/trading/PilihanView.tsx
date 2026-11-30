import { Bintang } from './Bintang';
import { hitungPutusan } from './putusanLogic';
import { PitaRekor } from './PitaRekor';
import { TandaSqueeze } from './ShortPressure';
import { LencanaAlert } from './AlertSaham';
import { LencanaKronos, PanelKronos } from './Kronos';
import React, { useMemo, useState } from 'react';
import { Baris, FaktorKey, FAKTOR, LABELS, Label, ScreenerData, kelas, usd, persen, skorBar, rrTeks, harapanTeks, INFO_TARGET } from './types';
import { Sparkline, Mom } from './Sparkline';

import { Ikon } from '../../components/Ikon';
import { Info, InfoKamus } from './InfoI';
import * as K from './kamus';
import { cocokCari } from './aliasSaham';
import { TambahSaham } from './TambahSaham';
import { TandaLaba, PitaAcara, useSaringLaba, useAcara, hariLagi } from './Acara';
import { TandaLemah, useUntungTerbukti } from './SisiJual';
/** Label sinyal dalam huruf kalimat (Sangat kuat, Tahan, …). */
const kalimat = (l: string) => l.charAt(0).toUpperCase() + l.slice(1).toLowerCase();
type Urut = 'putusan' | 'skor' | 'chg1d' | 'potensi' | 'peluang' | 'rsi' | 's';
const INFO_URUT = 'Urutkan menentukan saham mana yang tampil paling atas.\n\nPutusan (bawaan): Layak masuk dulu, lalu Tunggu dulu, lalu Hindari — sama dengan kartu Putusan di halaman saham (skor gabungan + rem: laporan laba ≤3 hari, RSI ≥75, peluang target kecil, stop terlalu jauh; pola pantul dinilai dari tahapnya). Di dalam tiap kelompok, skor tertinggi di atas.\n\nSkor: skor sinyal 0–100 untuk faktor yang dipilih di Filter. Paling atas = sinyal beli terkuat, paling bawah = sinyal jual terkuat.\n\nPotensi naik: persen jarak harga sekarang ke target terbaik (★) dalam horison sinyal. Paling atas = ruang naik terbesar, tapi belum tentu peluangnya tinggi.\n\nPeluang: seberapa sering harga naik dalam horison sinyal pada hari-hari dengan kondisi serupa setahun terakhir. Paling atas = paling sering naik.\n\nPerubahan: naik/turun pada penutupan terakhir. Paling atas = naik paling besar, paling bawah = turun paling dalam.\n\nRSI: momentum 0–100. Paling atas = RSI tertinggi (di atas 70 = jenuh beli, rawan koreksi). Paling bawah = RSI terendah (di bawah 30 = jenuh jual, bisa pantul).\n\nKode: urut abjad.\n\nTiap kartu menampilkan posisinya: urutan ke berapa dan angka yang dipakai untuk mengurutkan. Prediksi statistik, bukan saran beli/jual.';
const INFO_FILTER = 'Filter menyaring saham yang tampil.\n\nFaktor: dasar skor sinyal. Semua = gabungan teknikal, fundamental, berita & whales. Pilih satu faktor untuk melihat sinyal dari sudut itu saja.\n\nSinyal: hanya tampilkan label tertentu (Sangat kuat, Kuat, Netral, Lemah, Sangat lemah).\n\nSektor: Sorotan = saham di watchlist + 18 saham dengan sinyal paling kuat (beli maupun jual). Semua = seluruh saham. Atau pilih satu sektor.\n\nKotak "Sembunyikan yang laporan labanya ≤ 5 hari" menyembunyikan saham yang sebentar lagi rilis laporan laba, karena harganya bisa bergerak liar.';
/** Kenapa saham ini berada di urutan ke-n: angka yang dipakai untuk mengurutkan + artinya. */
function alasanUrut(b: Baris, urut: Urut, faktor: FaktorKey, laba?: Record<string, { tgl: string }>): string {
    if (urut === 'putusan') { const h = putusanBaris(b, laba); const sk = b.skor?.semua; return `${h.putus === 'masuk' ? '✅ Layak masuk' : h.putus === 'hindari' ? '⛔ Hindari' : '⏸ Tunggu dulu'}${h.pantul ? ' (reversal)' : ''}${h.pendek ? ' · jangka pendek' : ''}${h.rem.includes('laba') ? ' · laporan laba dekat' : h.rem.includes('fund') ? ' · bisnis lemah' : h.rem.includes('rsi') && !h.pantul ? ' · RSI panas' : ''}`; }
    const pr = b.x?.proyeksi, best = pr?.target.find((t) => t.nama === pr.terbaik);
    if (urut === 'skor') { const sk = b.skor?.[faktor]; return sk ? `skor ${skorBar(sk.skor)}/100 · ${kalimat(sk.label).toLowerCase()}` : 'skor belum ada'; }
    if (urut === 'potensi') return best && pr ? `potensi +${best.pct.toLocaleString('id-ID', { maximumFractionDigits: 1 })}% ke target ${best.nama.toLowerCase()} (peluang ${best.peluang}%)` : 'target belum ada';
    if (urut === 'peluang') return pr ? `peluang naik ${pr.peluangNaik}% dalam ${pr.horizon} hari bursa` : 'peluang belum ada';
    if (urut === 'chg1d') return `${b.chg1d >= 0 ? 'naik' : 'turun'} ${Math.abs(b.chg1d).toLocaleString('id-ID', { maximumFractionDigits: 2 })}% di penutupan terakhir`;
    if (urut === 'rsi') { const r = b.rsi; return r == null ? 'RSI belum ada' : `RSI ${Math.round(r)} · ${r >= 70 ? 'jenuh beli, rawan koreksi' : r <= 30 ? 'jenuh jual, bisa pantul' : r >= 55 ? 'momentum naik' : r <= 45 ? 'momentum melemah' : 'netral'}`; }
    return 'urut abjad';
}
/** Putusan untuk satu baris penyaring (aturan sama dengan kartu Putusan). */
export function putusanBaris(b: Baris, laba?: Record<string, { tgl: string }>) {
    const pr = b.x?.proyeksi, best = pr?.target.find((t) => t.nama === pr.terbaik), l = laba?.[b.s];
    return hitungPutusan({ label: b.skor?.semua?.label, labelFund: b.skor?.fundamental?.label, rsi: b.rsi, peluang: best?.peluang ?? null, harapan: best?.harapan ?? null, stopPct: pr?.stop.pct ?? null, labaHari: l ? hariLagi(l.tgl) : null, pantul: b.diskon?.tahap || null, H: pr?.horizon ?? null, cmf: b.x?.cmf ?? null, obv: b.x?.obv ?? null, pantulJenis: b.diskon?.jenis ?? null });
}
const nilaiPutusan = (b: Baris, laba?: Record<string, { tgl: string }>) => { const h = putusanBaris(b, laba); return (h.putus === 'masuk' ? 3 : h.putus === 'tunggu' ? 2 : 1) + ((b.skor?.semua?.skor ?? -1) + 1) / 4; };
const URUT: Array<{ k: Urut; label: string }> = [{ k: 'putusan', label: 'Putusan' }, { k: 'skor', label: 'Skor' }, { k: 'potensi', label: 'Potensi naik' }, { k: 'peluang', label: 'Peluang' }, { k: 'chg1d', label: 'Perubahan' }, { k: 'rsi', label: 'RSI' }, { k: 's', label: 'Kode' }];

export function PilihanView({ data, faktor, setFaktor, onOpen, watchlist }: { data: ScreenerData; faktor: FaktorKey; setFaktor: (f: FaktorKey) => void; onOpen: (s: string) => void; watchlist: string[] }) {
    const [label, setLabel] = useState<Label | 'Semua'>('Semua');
    const [sektor, setSektor] = useState<string>('Sorotan');
    const [urut, setUrut] = useState<Urut>('putusan');
    const acaraP = useAcara();
    const [q, setQ] = useState('');
    const [mode, setMode] = useState<'grid' | 'list'>('grid');
    const [batas, setBatas] = useState(24);
    const [filterHp, setFilterHp] = useState(false);

    const sorotan = useMemo(() => {
        // Sorotan: watchlist + skor paling kuat (beli kuat/jual kuat) + gerak terbesar.
        const kuat = [...data.baris].sort((a, b) => Math.abs(b.skor?.[faktor]?.skor ?? 0) - Math.abs(a.skor?.[faktor]?.skor ?? 0)).slice(0, 18).map((b) => b.s);
        return new Set([...watchlist, ...kuat]);
    }, [data, faktor, watchlist]);

    const disaringLaba = useSaringLaba();
    const list = useMemo(() => {
        const qq = q.trim().toUpperCase();
        const out = data.baris.filter((b) => {
            if (qq && !cocokCari(b, q)) return false;
            if (!qq && disaringLaba(b.s)) return false;
            if (sektor === 'Sorotan' && !qq && !sorotan.has(b.s)) return false;
            if (sektor !== 'Sorotan' && sektor !== 'Semua' && b.sektor !== sektor) return false;
            if (label !== 'Semua' && b.skor?.[faktor]?.label !== label) return false;
            return true;
        });
        const best = (b: Baris) => b.x?.proyeksi?.target.find((t) => t.nama === b.x?.proyeksi?.terbaik);
        const v = (b: Baris): number => urut === 'putusan' ? nilaiPutusan(b, acaraP.data?.laba) : urut === 'skor' ? (b.skor?.[faktor]?.skor ?? -9) : urut === 'potensi' ? (best(b)?.pct ?? -99) : urut === 'peluang' ? (b.x?.proyeksi?.peluangNaik ?? -1) : urut === 'rsi' ? (b.rsi ?? 0) : urut === 'chg1d' ? b.chg1d : 0;
        return out.sort((a, b) => (urut === 's' ? a.s.localeCompare(b.s) : v(b) - v(a)));
    }, [data, label, sektor, urut, q, faktor, sorotan, disaringLaba, acaraP.data]); // eslint-disable-line react-hooks/exhaustive-deps

    const hitung = (l: Label | 'Semua') => data.baris.filter((b) => (sektor === 'Sorotan' ? sorotan.has(b.s) : sektor === 'Semua' || b.sektor === sektor) && (l === 'Semua' || b.skor?.[faktor]?.label === l)).length;
    const sektorList = ['Sorotan', 'Semua', ...data.pasar.sektor.map((s) => s.nama)];
    const ringkas = LABELS.map((l) => ({ l, n: data.baris.filter((b) => (sektor === 'Sorotan' ? sorotan.has(b.s) : true) && b.skor?.[faktor]?.label === l).length }));

    return (
        <>
            <section className="sb-hero row-hero">
                <div>
                    <h1>Trend Signal</h1>
                    <p>Skor kuat, netral, dan lemah tiap saham — dari teknikal, fundamental, berita, dan whales — lengkap dengan target harga dan peluang tercapainya. Data penutupan {data.teknikalSesi || '–'}.</p>
                </div>
                <div className="sb-counts">{ringkas.map((r) => <button key={r.l} className={`sb-count ${kelas(r.l)} ${label === r.l ? 'on' : ''}`} onClick={() => setLabel(label === r.l ? 'Semua' : r.l)}><b>{r.n}</b><span>{r.l}</span></button>)}</div>
            </section>
            <PitaRekor />
            <PitaAcara />

            <div className="sb-layout">
                <aside className={`sb-card sb-filter ${filterHp ? 'open' : ''}`}>
                    <div className="sb-filter-head"><b>Filter <Info judul="Arti filter" teks={INFO_FILTER} /></b><button onClick={() => { setLabel('Semua'); setSektor('Sorotan'); setQ(''); }}>Atur ulang</button></div>
                    <div className="sb-filter-sec">
                        <h4>Faktor</h4>
                        <div className="sb-faktor-list">{FAKTOR.map((f) => <button key={f.k} className={faktor === f.k ? 'on' : ''} onClick={() => setFaktor(f.k)} title={f.info}><span><Ikon e={f.ico} /></span>{f.label}</button>)}</div>
                        <p className="sb-note">{FAKTOR.find((f) => f.k === faktor)?.info}</p>
                    </div>
                    <div className="sb-filter-sec">
                        <h4>Sinyal</h4>
                        {(['Semua', ...LABELS] as Array<Label | 'Semua'>).map((l) => (
                            <button key={l} className={`sb-sig-row ${label === l ? 'on' : ''}`} onClick={() => setLabel(l)}>
                                <i className={`dot ${kelas(l === 'Semua' ? null : l)}`} />{l === 'Semua' ? 'Semua sinyal' : l}<span>{hitung(l)}</span>
                            </button>
                        ))}
                    </div>
                    <div className="sb-filter-sec">
                        <h4>Sektor</h4>
                        <div className="sb-chips small">{sektorList.map((s) => <button key={s} className={sektor === s ? 'on' : ''} onClick={() => setSektor(s)}>{s}</button>)}</div>
                    </div>
                </aside>

                <div className="sb-main">
                    <div className="sb-tools">
                        <div className="sb-search"><span><Ikon e="⌕" /></span><input placeholder="Cari kode atau nama saham" value={q} onChange={(e) => setQ(e.target.value)} /></div>
                        <button className="sb-filter-btn" onClick={() => setFilterHp(!filterHp)}><Ikon e="☰" /> Filter</button>
                        <div className="sb-urut">
                            <div className="sb-seg scroll"><span className="sb-seg-lbl">Urutkan</span>{URUT.map((u) => <button key={u.k} className={urut === u.k ? 'on' : ''} onClick={() => setUrut(u.k)}>{u.label}</button>)}</div>
                            <Info judul="Arti urutan" teks={INFO_URUT} kini={`Sekarang diurutkan menurut ${URUT.find((u) => u.k === urut)?.label.toLowerCase()}${urut === 'skor' ? ` (faktor ${FAKTOR.find((f) => f.k === faktor)?.label.toLowerCase()})` : ''}.`} />
                        </div>
                        <div className="sb-seg icons"><button className={mode === 'grid' ? 'on' : ''} onClick={() => setMode('grid')} aria-label="Kartu"><Ikon e="▦" /></button><button className={mode === 'list' ? 'on' : ''} onClick={() => setMode('list')} aria-label="Daftar"><Ikon e="☰" /></button></div>
                    </div>
                    {faktor === 'semua' && !!data.ditahan?.n && <div className="sb-tahan-ringkas" role="status">{data.ditahan.n} sinyal ditahan karena datanya belum lengkap ({Object.entries(data.ditahan.per).map(([k, n]) => `${k} ${n}`).join(', ')}). Sinyal hanya keluar kalau teknikal, fundamental, berita &amp; whales semuanya siap.</div>}
                    <div className="sb-meta"><b>{list.length} saham</b> · faktor {FAKTOR.find((f) => f.k === faktor)?.label.toLowerCase()} <span>Data per {data.teknikalSesi || '–'}</span></div>
                    <div className={mode === 'grid' ? 'sb-grid' : 'sb-rows'}>
                        {list.slice(0, batas).map((b, i) => { const pos = `#${i + 1} · ${alasanUrut(b, urut, faktor, acaraP.data?.laba)}`; return mode === 'grid' ? <Kartu key={b.s} b={b} faktor={faktor} onOpen={onOpen} posisi={pos} /> : <BarisKecil key={b.s} b={b} faktor={faktor} onOpen={onOpen} posisi={pos} />; })}
                    </div>
                    {list.length > batas && <button className="sb-more" onClick={() => setBatas(batas + 24)}>Tampilkan lagi ({list.length - batas} tersisa)</button>}
                    {list.length === 0 && (q.trim() ? <TambahSaham q={q} onSelesai={(x) => { setQ(''); onOpen(x); }} /> : <div className="fin-empty">Tidak ada saham yang cocok.</div>)}
                </div>
            </div>
        </>
    );
}

function FaktorBars({ b }: { b: Baris }) {
    return (
        <div className="sb-fbars">
            {FAKTOR.filter((f) => f.k !== 'semua').map((f) => {
                const s = b.skor?.[f.k];
                return (
                    <div key={f.k} className="sb-fbar">
                        <span>{f.label} <Info judul={f.label} teks={f.info} kini={s ? `${b.s}: skor ${f.label.toLowerCase()} ${skorBar(s.skor)}/100, ${s.label.toLowerCase()}.` : undefined} /></span>
                        <div className="track"><i className={kelas(s?.label)} style={{ width: `${s ? skorBar(s.skor) : 0}%` }} /></div>
                        <em className={`t-${kelas(s?.label)}`}>{s ? s.label : '–'}</em>
                    </div>
                );
            })}
        </div>
    );
}

const NAMA_TAHAP: Record<string, string> = { pantau: 'Pantau', zona: 'Zona beli', balik: 'Mulai berbalik' };
const INFO_SKOR = 'Skor gabungan 0–100 dari teknikal, fundamental, berita & whales, dengan bobot sesuai rencana posisi yang aktif. 0 = jual paling kuat, 50 = netral, 100 = beli paling kuat. Label: ≥73 Sangat kuat · 58–72 Kuat · 43–57 Netral · 28–42 Lemah · ≤27 Sangat lemah. Bobot tiap faktor tampil di bar horison di atas daftar.';
/** Label sinyal + skor 0–100 di bawahnya (skor asli ikut tampil kalau sinyal ditahan karena data belum lengkap). */
export function LabelSkor({ sk, besar = false }: { sk: { skor: number; label: string; asli?: string; skorAsli?: number; kurang?: string[] } | null | undefined; besar?: boolean }) {
    if (!sk) return null;
    const tahan = !!sk.asli;
    return (
        <span className={`ls ${besar ? 'besar' : ''}`}>
            <span className={`lb ${besar ? 'big' : ''} ${kelas(sk.label)}`} title={tahan ? `Sinyal ${sk.asli} ditahan: data ${sk.kurang?.join(', ')} belum siap` : undefined}>{kalimat(sk.label)}</span>
            <small className="ls-skor">{tahan && sk.skorAsli != null ? <>{skorBar(sk.skorAsli)}/100 tertahan</> : <>{skorBar(sk.skor)}/100</>} <Info judul="Skor sinyal" teks={INFO_SKOR} kini={tahan ? `Skor asli ${skorBar(sk.skorAsli ?? sk.skor)}/100 (${String(sk.asli).toLowerCase()}), tapi sinyalnya ditahan jadi Tahan karena data ${sk.kurang?.join(', ')} belum siap.` : undefined} /></small>
        </span>
    );
}
const INFO_DISKON = 'Peluang pantul (balik naik). Dua jenis:\n\nKoreksi di tren naik = tren panjang masih naik (di atas MA200) tapi sedang turun tajam sebentar; fundamental minimal Tahan.\nDiskon dalam = fundamental Kuat/Sangat kuat dan harga sudah jauh turun (di bawah MA50 atau ≥15% di bawah puncak setahun).\n\nTahap: Pantau = masih turun · Zona beli = dekat penyangga (MA200 / terendah setahun) atau sangat jenuh jual · Mulai berbalik = tanda pertama naik (MACD memotong naik ≤5 hari, atau naik dengan volume ramai).\n\nLabel sinyal utama bisa tetap Jual karena trennya belum pulih. Harga masih bisa turun lagi: pakai posisi kecil & batas rugi. Prediksi statistik, bukan saran beli/jual.';
const INFO_UNTUNG = 'Pantul turun: saham naik terlalu kencang (RSI > 72 dan ≥10% di atas MA50) dan mulai menunjukkan tanda berbalik turun. Untuk yang memegang, ini saat yang masuk akal untuk mengambil sebagian untung (mis. 25–50%) dan menaikkan batas rugi. Bukan perintah short. Tanda ini hanya muncul kalau uji data membuktikan saham seperti ini memang cenderung tertinggal dari pasar sesudahnya.';
/** Satu baris "Pantul · Zona beli · koreksi di tren naik ⓘ" + alasan singkat. */
export function BarisDiskon({ b }: { b: Baris }) {
    const d = b.diskon; if (!d) return null;
    const jenis = d.jenis === 'koreksi' ? 'koreksi di tren naik' : `diskon dalam${d.dariPuncak >= 1 ? ` −${Math.round(d.dariPuncak)}%` : ''}`;
    const alasan = d.alasan.filter((x) => !/puncak|tren panjang/.test(x));
    return (
        <div className={`sb-diskon t-${d.tahap}`}>
            <span><i aria-hidden /> Reversal · <b>{NAMA_TAHAP[d.tahap]}</b> · {jenis} <Info judul="Peluang pantul" teks={INFO_DISKON} kini={`${b.s}: ${NAMA_TAHAP[d.tahap]}, ${jenis} — ${d.alasan.join(', ')}.`} /></span>
            {alasan.length > 0 && <small>{alasan.slice(0, 2).join(' · ')}</small>}
        </div>
    );
}
/** Tanda "Ambil untung sebagian" (pantul turun) — hanya bila terbukti di uji. */
export function TandaUntung({ b }: { b: { s: string; ambilUntung?: Baris['ambilUntung'] } }) {
    const ok = useUntungTerbukti();
    const a = b.ambilUntung; if (!ok || !a || a.tahap === 'pantau') return null;
    return <span className="au-tanda">Ambil untung sebagian? <Info judul="Ambil untung sebagian" teks={INFO_UNTUNG} kini={`${b.s}: ${a.alasan.join(', ')}.`} /></span>;
}

/** Empat indikator sekilas: dua teknikal (momentum) + dua fundamental (valuasi & kualitas). */
function Sekilas({ b }: { b: Baris }) {
    const xs = [K.rsi(b), K.macd(b), K.fundamental(b, 'per'), K.fundamental(b, 'roe')];
    return (
        <div className="sb-ind">
            {xs.map((x) => (
                <div key={x.judul}>
                    <small>{x.judul} <InfoKamus x={x} /></small>
                    <b className="mono">{x.nilai}</b>
                    <em className={`t-${x.nada}`}>{x.status}</em>
                </div>
            ))}
        </div>
    );
}

export function Kartu({ b, faktor, onOpen, kronos = 'lencana', posisi }: { b: Baris; faktor: FaktorKey; onOpen: (s: string) => void; kronos?: 'panel' | 'lencana'; posisi?: string }) {
    const sk = b.skor?.[faktor];
    const pr = b.x?.proyeksi;
    return (
        <article className="sb-cardx" onClick={() => onOpen(b.s)}>
            <header>
                <div className="kc-l"><b className="mono">{b.s}</b><small>{b.nama}{b.luar ? <em className="kc-luar" title={b.luar === 'ADR' ? 'Perusahaan asing yang sahamnya diperdagangkan di bursa AS (ADR). Data fundamental bisa kurang lengkap.' : 'Di luar S&P 500'}> · {b.luar}</em> : null}</small>{kronos === 'lencana' && <LencanaKronos s={b.s} />}<TandaLemah s={b.s} /><TandaUntung b={b} /><TandaLaba s={b.s} /><TandaSqueeze s={b.s} /></div>
                <div className="kc-r"><LabelSkor sk={sk} /><LencanaAlert s={b.s} /><Bintang s={b.s} /></div>
            </header>
            {posisi && <div className="sb-posisi" title="Posisi saham ini menurut urutan yang dipilih">{posisi}</div>}
            {faktor === 'semua' && sk?.asli && <div className="sb-tahan" title="Sinyal hanya keluar kalau teknikal, fundamental, berita & whales lengkap">Sinyal {sk.asli.toLowerCase()} ditahan · menunggu data {sk.kurang?.join(', ')}</div>}
            <div className="sb-price">
                <div><small>Penutupan terakhir</small><b className="mono">{usd(b.harga)}</b><em className={`mono ${b.chg1d >= 0 ? 'up' : 'down'}`}>{persen(b.chg1d)}</em></div>
                {b.x && <Sparkline data={b.x.spark} />}
            </div>
            <div className="sb-trend">
                <span>Tren · <b>{b.x?.trenLabel || '–'}</b></span>
                {b.x && <div className="moms"><Mom label="1W" v={b.x.mom.w1} /><Mom label="1M" v={b.x.mom.m1} /><Mom label="3M" v={b.x.mom.m3} /></div>}
            </div>
            <BarisDiskon b={b} />
            <Sekilas b={b} />
            <FaktorBars b={b} />
            {pr && (
                <div className="sb-proj">
                    <small className="sb-sub">Target sinyal · ≤{pr.horizon} hari bursa <Info judul="Target sinyal" teks={INFO_TARGET(pr.horizon)} kini={`Batas rugi ${usd(pr.stop.harga)} (${pr.stop.pct}%).`} /></small>
                    <div className="sb-targets">
                        {pr.target.map((t) => (
                            <div key={t.nama} className={t.nama === pr.terbaik ? 'best' : ''}>
                                <small>{t.nama}{t.nama === pr.terbaik ? ' ★' : ''}</small>
                                <b className="mono">{usd(t.harga)}</b>
                                <em className="mono up">+{t.pct.toFixed(1)}%</em>
                                <span className="mono">peluang {t.peluang}%</span>
                                {t.rr != null && <span className="sb-rr mono"><span>R:R {rrTeks(t.rr)}</span><span>harapan <i className={(t.harapan ?? 0) < 0 ? 'down' : 'up'}>{harapanTeks(t.harapan)}</i></span></span>}
                            </div>
                        ))}
                    </div>
                </div>
            )}
            {kronos === 'panel' && <PanelKronos s={b.s} />}
        </article>
    );
}

function BarisKecil({ b, faktor, onOpen, posisi }: { b: Baris; faktor: FaktorKey; onOpen: (s: string) => void; posisi?: string }) {
    const sk = b.skor?.[faktor];
    const pr = b.x?.proyeksi;
    const best = pr?.target.find((t) => t.nama === pr.terbaik);
    return (
        <div className="sb-row" onClick={() => onOpen(b.s)}>
            <div className="c1 c1-b"><Bintang s={b.s} /><div><b className="mono">{b.s} <LencanaKronos s={b.s} /><LencanaAlert s={b.s} /></b><small>{b.nama}</small>{posisi && <small className="sb-posisi kecil">{posisi}</small>}</div></div>
            <div className="c2 mono">{usd(b.harga)} <em className={b.chg1d >= 0 ? 'up' : 'down'}>{persen(b.chg1d)}</em></div>
            <div className="c3">{b.x && <Sparkline data={b.x.spark} w={90} h={28} />}</div>
            <div className="c4 mono">{best ? <>→ {usd(best.harga)} <small>({best.peluang}%)</small></> : '–'}</div>
            <div className="c5"><LabelSkor sk={sk} /></div>
        </div>
    );
}
