import { asliL, nmL } from '../../kantor/label';
import React, { useMemo, useState } from 'react';
import { TanggalInput } from '../../components/Tanggal';
import { createPortal } from 'react-dom';
import { apiPost } from '../../kantor/connection';
import { useApi } from '../../kantor/api';
import { usd } from './types';

import { Ikon } from '../../components/Ikon';
type Target = { nama: 'Konservatif' | 'Moderat' | 'Agresif'; harga: number; pct: number; peluang: number };
type Proy = { horizon: number; target: Target[]; stop: { harga: number; pct: number; peluang: number }; terbaik: string } | null | undefined;
type Profil = 'konservatif' | 'moderat' | 'agresif' | 'kustom';
const hariIni = () => new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
const angka = (s: string) => { const n = Number(String(s).replace(',', '.')); return Number.isFinite(n) ? n : NaN; };

/** Catat posisi yang Bapak beli di broker: profil target, target & stop kustom, modal → lembar dihitung otomatis. */
export function PegangPosisi({ simbol, harga, proyeksi, ai, kas, onTutup, onSelesai }: {
    simbol: string; harga: number; proyeksi: Proy; ai: { label?: string; skor?: number; mode?: string; H?: number; pt?: string; pf?: string };
    kas?: number | null; onTutup: () => void; onSelesai: (pesan: string) => void;
}) {
    const awal = proyeksi?.target.find((t) => t.nama === proyeksi.terbaik) || proyeksi?.target[1];
    const [profil, setProfil] = useState<Profil>(awal ? (awal.nama.toLowerCase() as Profil) : 'kustom');
    const [entry, setEntry] = useState(harga.toFixed(2));
    const [target, setTarget] = useState(awal ? awal.harga.toFixed(2) : (harga * 1.1).toFixed(2));
    const [stop, setStop] = useState(proyeksi ? proyeksi.stop.harga.toFixed(2) : (harga * 0.93).toFixed(2));
    const [mode, setMode] = useState<'risiko' | 'modal' | 'lembar'>('risiko');
    const cek = useApi<{ total: number; kas: number; sektor: string | null; nilaiSektor: number; nilaiSaham: number; korelasi: Array<{ s: string; kor: number }> }>(`/api/kantor/risk-cek/${encodeURIComponent(simbol)}`, 0);
    const [risiko, setRisikoS] = useState<string>(() => { try { return localStorage.getItem('kantor:risiko-pct') || '1'; } catch { return '1'; } });
    const setRisiko = (v: string) => { setRisikoS(v); try { localStorage.setItem('kantor:risiko-pct', v); } catch { /* */ } };
    const [modal, setModal] = useState('');
    const [lembar, setLembar] = useState('');
    const [tgl, setTgl] = useState(hariIni());
    const [catatan, setCatatan] = useState('');
    const [err, setErr] = useState('');
    const [kirim, setKirim] = useState(false);

    const pilihProfil = (p: Profil) => {
        setProfil(p);
        const t = proyeksi?.target.find((x) => x.nama.toLowerCase() === p);
        if (t) { setTarget(t.harga.toFixed(2)); if (proyeksi) setStop(proyeksi.stop.harga.toFixed(2)); }
    };
    const e = angka(entry), tg = angka(target), sl = angka(stop);
    const total = cek.data?.total || 0;
    const rp = angka(risiko);
    const shRisiko = total > 0 && e > sl && sl > 0 && rp > 0 ? Math.floor(((total * rp) / 100 / (e - sl)) * 100) / 100 : NaN;
    const sh = mode === 'risiko' ? shRisiko : mode === 'modal' ? angka(modal) / e : angka(lembar);
    const biaya = sh * e;
    const ok = e > 0 && tg > e && sl > 0 && sl < e && sh > 0;
    const hitung = useMemo(() => ({ untung: (tg - e) * sh, rugi: (e - sl) * sh, rr: (tg - e) / Math.max(0.0001, e - sl) }), [e, tg, sl, sh]);
    const pctDari = (v: number) => (e > 0 ? ((v / e - 1) * 100).toFixed(1) : '–');
    // Cek Risk X-Ray: porsi sektor & saham sesudah beli, saham yang bergerak bareng.
    const peringatan = useMemo(() => {
        const c = cek.data; if (!c || !ok || !(c.total > 0)) return [] as Array<{ t: 'merah' | 'kuning'; teks: string }>;
        const tot2 = c.total + Math.max(0, biaya - c.kas), out: Array<{ t: 'merah' | 'kuning'; teks: string }> = [];
        if (c.sektor) { const a = (c.nilaiSektor / c.total) * 100, b = ((c.nilaiSektor + biaya) / tot2) * 100; if (b >= 40) out.push({ t: b >= 60 ? 'merah' : 'kuning', teks: `Porsi sektor ${c.sektor} naik dari ${a.toFixed(0)}% → ${b.toFixed(0)}% portofolio.` }); }
        const bobot = ((c.nilaiSaham + biaya) / tot2) * 100; if (bobot >= 20) out.push({ t: bobot >= 30 ? 'merah' : 'kuning', teks: `${simbol} akan jadi ${bobot.toFixed(0)}% portofolio${c.nilaiSaham > 0 ? ' (termasuk yang sudah dipegang)' : ''}.` });
        const bareng = c.korelasi.filter((k) => k.kor >= 0.7); if (bareng.length) out.push({ t: 'kuning', teks: `${simbol} biasanya bergerak bareng ${bareng.slice(0, 3).map((k) => `${k.s} (${k.kor.toFixed(2).replace('.', ',')})`).join(', ')} yang Bapak pegang — kalau jatuh, cenderung jatuh bersama.` });
        return out;
    }, [cek.data, ok, biaya, simbol]);

    const simpan = async () => {
        if (!ok) { setErr('Periksa isian: stop < harga beli < target, dan modal/lembar > 0.'); return; }
        setKirim(true); setErr('');
        try {
            await apiPost('/api/kantor/portofolio/buka', { symbol: simbol, entry: e, shares: +sh.toFixed(4), target: tg, stop: sl, profil, ai: { ...ai, label: ai.label ? asliL(ai.label) : ai.label }, tgl, catatan });
            onSelesai(`✓ ${simbol} tercatat di Portofolio: ${(+sh.toFixed(4)).toLocaleString('id-ID')} lembar @ ${usd(e)}. Dito akan mengabari saat target/stop tersentuh.`);
        } catch (x: any) { setErr(String(x.message || x)); } finally { setKirim(false); }
    };

    return createPortal(
        <div className="k-sheet interactive" onClick={onTutup}>
            <div className="k-sheet-in pp" onClick={(ev) => ev.stopPropagation()} role="dialog" aria-label={`Pegang posisi ${simbol}`}>
                <div className="k-sheet-h"><b><Ikon e="📌" /> Pegang posisi {simbol}</b><button onClick={onTutup} aria-label="Tutup">✕</button></div>
                <p className="sb-note">Hanya pencatatan — belinya tetap Bapak lakukan sendiri di broker. Isi sesuai transaksi Bapak supaya hitungan untung di Portofolio akurat.</p>

                <h4>Profil target <small>dari proyeksi {proyeksi ? `±${proyeksi.horizon} hari bursa` : ''}</small></h4>
                <div className="pp-profil">
                    {(proyeksi?.target || []).map((t) => (
                        <button key={t.nama} className={profil === t.nama.toLowerCase() ? 'on' : ''} onClick={() => pilihProfil(t.nama.toLowerCase() as Profil)}>
                            <b>{t.nama}{t.nama === proyeksi?.terbaik ? ' ★' : ''}</b><span className="mono">{usd(t.harga)} · +{t.pct.toFixed(1)}%</span><small>peluang {t.peluang}%</small>
                        </button>
                    ))}
                    <button className={profil === 'kustom' ? 'on' : ''} onClick={() => setProfil('kustom')}><b>Kustom</b><span>atur sendiri</span><small>target & stop bebas</small></button>
                </div>

                <div className="pp-grid">
                    <label>Harga beli (USD)<input inputMode="decimal" value={entry} onChange={(x) => setEntry(x.target.value)} /></label>
                    <label>Tanggal beli<TanggalInput bisaKosong={false} value={tgl} max={hariIni()} onChange={(v) => setTgl(v)} /></label>
                    <label>Target jual <small className="up">+{pctDari(tg)}%</small><input inputMode="decimal" value={target} onChange={(x) => { setTarget(x.target.value); setProfil('kustom'); }} /></label>
                    <label>Stop loss <small className="down">{pctDari(sl)}%</small><input inputMode="decimal" value={stop} onChange={(x) => { setStop(x.target.value); setProfil('kustom'); }} /></label>
                </div>

                <h4>Dana yang dipakai</h4>
                <div className="sb-seg pp-seg"><button className={mode === 'risiko' ? 'on' : ''} onClick={() => setMode('risiko')}>Berdasarkan risiko</button><button className={mode === 'modal' ? 'on' : ''} onClick={() => setMode('modal')}>Modal (USD)</button><button className={mode === 'lembar' ? 'on' : ''} onClick={() => setMode('lembar')}>Jumlah lembar</button></div>
                {mode === 'risiko' ? (
                    <div className="pp-risiko">
                        <span>Siap rugi berapa kalau kena stop?</span>
                        <div className="pp-risiko-p">
                            {['0.5', '1', '2'].map((v) => <button key={v} className={risiko === v ? 'on' : ''} onClick={() => setRisiko(v)}>{v.replace('.', ',')}%</button>)}
                            <label>lainnya<input inputMode="decimal" value={['0.5', '1', '2'].includes(risiko) ? '' : risiko} placeholder="%" onChange={(x) => setRisiko(x.target.value.replace(',', '.'))} /></label>
                        </div>
                        {cek.loading && !cek.data ? <small>Menghitung nilai portofolio…</small>
                            : total > 0 ? <small>dari total portofolio {usd(total)} = maks. rugi <b>{usd((total * (rp || 0)) / 100)}</b>. Jumlah lembar dihitung dari jarak harga beli ke stop ({usd(Math.max(0, e - sl))}/lembar).</small>
                                : <small className="down">Portofolio masih kosong, jadi persen risiko belum bisa dihitung. Pakai mode "Modal (USD)".</small>}
                        {ok && <p className="pp-kalimat">Kalau kena stop: rugi <b className="down">±{usd(hitung.rugi)}</b> ({total > 0 ? ((hitung.rugi / total) * 100).toFixed(1).replace('.', ',') : '–'}%). Kalau kena target: untung <b className="up">±{usd(hitung.untung)}</b> ({total > 0 ? ((hitung.untung / total) * 100).toFixed(1).replace('.', ',') : '–'}%).</p>}
                        {ok && cek.data && biaya > cek.data.kas + 0.01 && <p className="sd-warn"><Ikon e="⚠" /> Butuh {usd(biaya)}, kas tersedia {usd(cek.data.kas)}. Muat maks. {Math.floor((cek.data.kas / e) * 100) / 100} lembar.</p>}
                    </div>
                ) : mode === 'modal'
                    ? <label className="pp-full">Modal untuk saham ini (USD){kas != null && <small> · kas tersedia {usd(kas)}</small>}<input inputMode="decimal" placeholder="mis. 250" value={modal} onChange={(x) => setModal(x.target.value)} /></label>
                    : <label className="pp-full">Jumlah lembar (boleh pecahan)<input inputMode="decimal" placeholder="mis. 1.5" value={lembar} onChange={(x) => setLembar(x.target.value)} /></label>}

                {ok && (
                    <div className="pp-ringkas">
                        <div><small>Lembar</small><b className="mono">{(+sh.toFixed(4)).toLocaleString('id-ID')}</b></div>
                        <div><small>Total beli</small><b className="mono">{usd(biaya)}</b></div>
                        <div><small>Kalau target</small><b className="mono up">+{usd(hitung.untung)}</b></div>
                        <div><small>Kalau stop</small><b className="mono down">−{usd(hitung.rugi)}</b></div>
                        <div><small>Risiko : hasil</small><b className="mono">1 : {hitung.rr.toFixed(1)}</b></div>
                    </div>
                )}
                {peringatan.length > 0 && (
                    <div className="pp-xray">
                        <b>Cek Risk X-Ray</b>
                        {peringatan.map((w, i) => <p key={i} className={w.t}><i aria-hidden />{w.teks}</p>)}
                        <small>Hanya peringatan — Bapak tetap bisa menyimpan.</small>
                    </div>
                )}
                {mode !== 'risiko' && kas != null && ok && biaya > kas + 0.01 && <p className="sd-warn"><Ikon e="⚠" /> Total beli melebihi kas tersedia ({usd(kas)}). Kalau Bapak menambah dana, catat "Suntik dana" di Portofolio supaya hitungannya pas.</p>}
                <label className="pp-full">Catatan (opsional)<input value={catatan} maxLength={300} placeholder="alasan beli, broker, dll." onChange={(x) => setCatatan(x.target.value)} /></label>
                {ai.label && <p className="sb-note">Sinyal saat ini ikut dicatat ({nmL(ai.label)}{ai.pt ? ` · preset ${ai.pt}` : ''}), supaya nanti terlihat hasil mengikuti sinyal AI.</p>}
                {err && <div className="error">{err}</div>}
                <button className="btn primary pp-simpan" disabled={!ok || kirim} onClick={simpan}>{kirim ? 'Menyimpan…' : 'Simpan ke Portofolio'}</button>
            </div>
        </div>, document.body);
}
