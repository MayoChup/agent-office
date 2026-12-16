import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { apiGetSimpan } from '../../kantor/api';
import { Ikon } from '../../components/Ikon';
import { tampilKode } from './pasar';

/** Panel "Perhitungan verdict" — audit rumus verdict per industri untuk satu saham (data dari /api/kantor/verdict). */
export type GayaV = 'scalping' | 'pendek' | 'swing' | 'posisi' | 'investasi';
export const gayaDariHorizon = (H: number): GayaV => (H <= 1 ? 'scalping' : H <= 5 ? 'pendek' : H <= 20 ? 'swing' : H <= 60 ? 'posisi' : 'investasi');
type Level = 'belum' | 'lemah' | 'sedang' | 'kuat' | 'terkuat';
interface IndV { id: string; nama: string; info: string; riwayat: boolean; nilai: string; ket: string; poin: number | null; dipakai: boolean; bobot: number; level: Level; ic: number | null; t: number | null; icHold: number | null; tHold: number | null; win: number | null; base: number | null; edge: number | null; n: number; nEff: number }
interface PilarV { id: string; nama: string; skor: number | null; bobot: number; prior: number; icHold: number | null; tHold: number | null; ind: IndV[] }
export interface DataVerdict {
    ok: boolean; pasar: 'us' | 'idx'; s: string; nama: string; tgl: string; harga: number; beta: number;
    versi: { v: number; at: number; dari: string; sampai: string; potong: string; nSaham: number; nSampel: number; uji: number; ujiTotal: number; batasT: number; catatan: string[]; ringkas: any };
    standar: { k: string; nama: string; nSaham: number; sektor: string; pakaiSektor: boolean };
    gayaAktif: GayaV;
    gaya: Array<{ id: GayaV; nama: string; H: number; skor: number; putusan: string; pNaik: number; exPct: number; bobot: Record<string, number>; base: number | null; win: number | null; edge: number | null; icHold: number | null }>;
    pilar: PilarV[];
    akhir: { skor: number; putusan: string; pNaik: number; exPct: number; H: number; final: { icHold: number | null; tHold: number | null; brier: number | null; brierBase: number | null; bss: number | null; win: number | null; base: number | null; edge: number | null; n: number; nEff: number; kalBin: Array<{ pred: number; aktual: number; n: number }> } };
    riwayat: Array<{ v: number; at: number; diterima: boolean; alasan: string; skor: number | null; ringkas: any; uji: number }>;
}
export const LEVEL: Record<Level, { t: string; k: string; info: string }> = {
    belum: { t: 'Belum diuji', k: 'lv-belum', info: 'Belum punya riwayat data untuk diuji.' },
    lemah: { t: 'Lemah', k: 'lv-lemah', info: 't di bawah 2 — hasilnya bisa saja kebetulan.' },
    sedang: { t: 'Sedang', k: 'lv-sedang', info: 't ≥ 2 di data latih, tapi belum melewati batas ketat untuk banyak uji.' },
    kuat: { t: 'Kuat', k: 'lv-kuat', info: 'Melewati batas t yang sudah dikoreksi untuk banyaknya uji (Bonferroni).' },
    terkuat: { t: 'Terkuat', k: 'lv-terkuat', info: 'Kuat di data latih DAN tetap terbukti di data uji yang tidak dipakai melatih.' }
};
const warnaPut = (p: string) => (/Layak Masuk/.test(p) ? 'up' : /Hindari|Kurang/.test(p) ? 'down' : 'flat');
const tgl = (ms: number | string) => new Date(typeof ms === 'string' ? `${ms}T12:00:00Z` : ms).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
const pc = (x: number | null | undefined, d = 1, tanda = false) => (x == null ? '–' : `${tanda && x > 0 ? '+' : x < 0 ? '−' : ''}${Math.abs(x).toLocaleString('id-ID', { minimumFractionDigits: d, maximumFractionDigits: d })}%`);
const ang = (x: number | null | undefined, d = 2) => (x == null ? '–' : x.toLocaleString('id-ID', { minimumFractionDigits: d, maximumFractionDigits: d }));
const PENDEK: Record<string, string> = { fundamental: 'Fund', teknikal: 'Tekn', whales: 'Whale', berita: 'Berita', analis: 'Analis', makro: 'Makro' };

export function useVerdict(s: string, gaya: GayaV) {
    const [d, setD] = useState<DataVerdict | null>(null); const [err, setErr] = useState('');
    useEffect(() => { let hidup = true; setErr(''); apiGetSimpan<DataVerdict>(`/api/kantor/verdict/${encodeURIComponent(s)}?gaya=${gaya}`, 10 * 60_000).then((x) => hidup && setD(x)).catch((e) => hidup && setErr(String(e?.message || e))); return () => { hidup = false; }; }, [s, gaya]);
    return { d, err };
}

export function TombolVerdict({ s, H }: { s: string; H: number }) {
    const [buka, setBuka] = useState(false);
    return (
        <>
            <button className="al-tombol" onClick={() => setBuka(true)} title="Lihat perhitungan verdict"><Ikon n="scale" /> <span>Perhitungan verdict</span></button>
            {buka && <PanelVerdict s={s} awal={gayaDariHorizon(H)} onTutup={() => setBuka(false)} />}
        </>
    );
}

function Kalibrasi({ bin }: { bin: Array<{ pred: number; aktual: number; n: number }> }) {
    if (bin.length < 2) return null;
    const W = 168, Hh = 120, x = (v: number) => 18 + ((v - 0.25) / 0.5) * (W - 26), y = (v: number) => Hh - 18 - ((v - 0.25) / 0.5) * (Hh - 26);
    return (
        <svg className="vd-kal" viewBox={`0 0 ${W} ${Hh}`} role="img" aria-label="Diagram kalibrasi peluang">
            <line x1={x(0.25)} y1={y(0.25)} x2={x(0.75)} y2={y(0.75)} className="vd-kal-diag" />
            <polyline points={bin.map((b) => `${x(b.pred)},${y(b.aktual)}`).join(' ')} className="vd-kal-garis" />
            {bin.map((b, i) => <circle key={i} cx={x(b.pred)} cy={y(b.aktual)} r={3.2} className="vd-kal-titik"><title>{`Diperkirakan ${Math.round(b.pred * 100)}% → terjadi ${Math.round(b.aktual * 100)}% (${b.n} sampel)`}</title></circle>)}
            <text x={W / 2} y={Hh - 3} textAnchor="middle">perkiraan</text>
            <text x={6} y={Hh / 2} textAnchor="middle" transform={`rotate(-90 6 ${Hh / 2})`}>kenyataan</text>
        </svg>
    );
}

export function PanelVerdict({ s, awal, onTutup }: { s: string; awal: GayaV; onTutup: () => void }) {
    const [gaya, setGaya] = useState<GayaV>(awal);
    const { d, err } = useVerdict(s, gaya);
    useEffect(() => { const k = (e: KeyboardEvent) => e.key === 'Escape' && onTutup(); addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, []);
    const acuan = d?.pasar === 'idx' ? 'IHSG' : 'S&P 500';
    const pilarAda = d ? d.pilar.filter((p) => p.ind.length) : [];
    return createPortal(
        <div className="ks-latar" onClick={(e) => e.target === e.currentTarget && onTutup()} role="dialog" aria-modal="true" aria-label="Perhitungan verdict">
            <div className="vd-kotak">
                <div className="vd-kepala">
                    <div>
                        <h3>Perhitungan verdict <span className="mono">{tampilKode(s)}</span></h3>
                        {d && <div className="vd-chip">
                            <span className="vd-c-aktif">v{d.versi.v} · aktif</span>
                            <span>Standar: {d.standar.nama}{d.standar.pakaiSektor ? '' : ` (sektor ${d.standar.sektor} datanya belum cukup)`}</span>
                        </div>}
                    </div>
                    <button className="ks-tutup" onClick={onTutup} aria-label="Tutup"><Ikon n="x" /></button>
                </div>
                {!d && !err && <div className="vd-muat">Menghitung verdict…</div>}
                {err && <div className="vd-galat">{err}</div>}
                {d && <div className="vd-isi">
                    <p className="vd-ringkas">
                        Skor 0–100 tanpa loncatan dari {pilarAda.length} pilar. Tiap indikator diuji di {d.versi.nSaham} saham ({tgl(d.versi.dari)} – {tgl(d.versi.sampai)}); hanya yang lolos uji
                        (t ≥ 2 di data latih dan tetap positif di data uji sesudah {tgl(d.versi.potong)}) yang dipakai. Poin indikator yang buktinya lemah ditarik ke 50 sehingga tidak menggeser skor.
                        Pembanding = {acuan}, disesuaikan beta.
                    </p>

                    <section className="vd-blok">
                        <div className="vd-blok-k"><b>Matriks bobot & skor per gaya</b><small>Ketuk baris untuk menampilkan rinciannya</small></div>
                        <div className="vd-tabel-wrap"><table className="vd-matriks">
                            <thead><tr><th>Gaya</th><th>Skor</th><th>Putusan</th><th className="r" title="Peluang hasil di atas indeks">P(&gt; {acuan})</th><th className="r" title="Perkiraan selisih vs indeks dalam horison gaya">Perk. vs indeks</th>{d.pilar.filter((p) => p.ind.length).map((p) => <th key={p.id} className="r">{PENDEK[p.id]}</th>)}</tr></thead>
                            <tbody>{d.gaya.map((g) => (
                                <tr key={g.id} className={g.id === gaya ? 'aktif' : ''} onClick={() => setGaya(g.id)} tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && setGaya(g.id)}>
                                    <td>{g.nama}</td><td className={`mono ${warnaPut(g.putusan)}`}><b>{g.skor}</b></td><td>{g.putusan}</td>
                                    <td className="r mono">{pc(g.pNaik)}</td><td className={`r mono ${g.exPct >= 0 ? 'up' : 'down'}`}>{pc(g.exPct, 2, true)}</td>
                                    {d.pilar.filter((p) => p.ind.length).map((p) => <td key={p.id} className="r mono">{g.bobot[p.id] != null ? `${Math.round(g.bobot[p.id] * 100)}%` : '—'}</td>)}
                                </tr>
                            ))}</tbody>
                        </table></div>
                    </section>

                    <section className="vd-blok">
                        <div className="vd-blok-k"><b>Riwayat versi rumus</b><small>Kalibrasi ulang tiap pekan; versi baru dipakai hanya bila lebih baik di data uji</small></div>
                        <div className="vd-versi">
                            {d.riwayat.filter((r) => r.diterima).slice(0, 6).map((r) => (
                                <div key={`${r.v}-${r.at}`} className={`vd-v ${r.v === d.versi.v ? 'aktif' : ''}`}>
                                    <div><b>v{r.v}</b>{r.v === d.versi.v && <Ikon n="check" />}<span className={`mono ${r.skor != null ? warnaPut(r.skor >= 62 ? 'Layak Masuk' : r.skor <= 45 ? 'Kurang' : '') : ''}`}>{r.skor != null ? `${r.skor}/100` : '–'}</span></div>
                                    <small>{tgl(r.at)} · IC uji {ang(r.ringkas?.icHold, 3)}</small>
                                </div>
                            ))}
                            {d.riwayat.some((r) => !r.diterima) && <div className="vd-v tolak"><div><b>{d.riwayat.filter((r) => !r.diterima).length}×</b><span>ditolak</span></div><small>Penantang tidak lebih baik dari versi aktif</small></div>}
                        </div>
                    </section>

                    <section className="vd-blok vd-catatan">
                        <div className="vd-blok-k"><b>Catatan kalibrasi v{d.versi.v} ({tgl(d.versi.at)}) · {d.gaya.find((g) => g.id === gaya)?.nama}</b></div>
                        <div className="vd-kal-grid">
                            <div className="vd-angka">
                                <div><small>Edge vs {acuan} (skor ≥ 62)</small><b className={(d.akhir.final.edge ?? 0) >= 0 ? 'up' : 'down'}>{pc(d.akhir.final.edge, 2, true)}</b><span>per {d.akhir.H} hari bursa, data uji</span></div>
                                <div><small>Menang vs patokan</small><b>{pc(d.akhir.final.win)}</b><span>patokan {pc(d.akhir.final.base)} (semua saham)</span></div>
                                <div><small>IC data uji · t</small><b>{ang(d.akhir.final.icHold, 3)}</b><span>t = {ang(d.akhir.final.tHold, 1)}</span></div>
                                <div><small>Brier skill vs patokan</small><b className={(d.akhir.final.bss ?? 0) > 0 ? 'up' : 'down'}>{d.akhir.final.bss != null ? pc(d.akhir.final.bss * 100, 1, true) : '–'}</b><span>&gt; 0 = lebih baik dari menebak rata-rata</span></div>
                                <div><small>Sampel</small><b>{d.akhir.final.nEff.toLocaleString('id-ID')} efektif</b><span>dari {d.akhir.final.n.toLocaleString('id-ID')} pengamatan</span></div>
                                <div><small>Uji tercatat</small><b>{d.versi.ujiTotal.toLocaleString('id-ID')}</b><span>batas t "kuat" = {ang(d.versi.batasT, 2)}</span></div>
                            </div>
                            <div className="vd-kal-fig"><Kalibrasi bin={d.akhir.final.kalBin} /><small>Kalibrasi peluang (data uji): titik dekat garis = peluang jujur</small></div>
                        </div>
                        <ul>{d.versi.catatan.map((c, i) => <li key={i}>{c}</li>)}<li>Sampel efektif dihitung per tanggal (saham di hari yang sama tidak dihitung terpisah) dan dikoreksi untuk periode yang tumpang-tindih.</li></ul>
                    </section>

                    <section className="vd-blok">
                        <div className="vd-tabel-wrap"><table className="vd-ind">
                            <thead><tr><th>Faktor & indikator</th><th>Nilai aktual</th><th className="r">Bukti uji</th><th className="r">Poin</th></tr></thead>
                            {d.pilar.filter((p) => p.ind.length).map((p) => (
                                <tbody key={p.id}>
                                    <tr className="vd-pilar"><td colSpan={3}><b>{p.nama}</b> <span>{p.skor != null ? `skor pilar ${p.skor}/100` : p.ind.some((x) => x.dipakai) ? 'data hari ini belum tersedia' : 'belum ada indikator yang lolos uji'}{p.icHold != null ? ` · IC uji ${ang(p.icHold, 3)}` : ''}</span></td><td className="r"><span className="vd-bobot">Bobot {Math.round(p.bobot * 100)}%</span></td></tr>
                                    {p.ind.map((x) => (
                                        <tr key={x.id} className={x.dipakai ? '' : 'mati'}>
                                            <td><span className="vd-nama">{x.nama}</span><span className="vd-i" title={x.info}>i</span>{!x.dipakai && <small className="vd-tdk">{x.riwayat ? 'tidak dipakai — belum lolos uji' : 'tidak dipakai'}</small>}</td>
                                            <td><b className="vd-nilai">{x.nilai}</b><small>{x.ket}</small></td>
                                            <td className="r">
                                                <span className={`vd-lv ${LEVEL[x.level].k}`} title={LEVEL[x.level].info}>{LEVEL[x.level].t}</span>
                                                {x.t != null && <small className="mono">edge {pc(x.edge, 2, true)} · t {ang(x.t, 1)}</small>}
                                                {x.win != null && <small className="mono">menang {pc(x.win)} vs {pc(x.base)}</small>}
                                                {x.t != null && <small className="mono">{x.nEff.toLocaleString('id-ID')} sampel efektif</small>}
                                            </td>
                                            <td className="r"><span className={`vd-poin ${x.poin == null ? '' : x.poin >= 60 ? 'up' : x.poin <= 40 ? 'down' : 'flat'}`}>{x.poin ?? '–'}</span></td>
                                        </tr>
                                    ))}
                                </tbody>
                            ))}
                        </table></div>
                    </section>

                    <section className={`vd-akhir ${warnaPut(d.akhir.putusan)}`}>
                        <div>
                            <b>Skor akhir {tampilKode(d.s)} · v{d.versi.v} · {d.standar.nama}</b>
                            <small>Bobot: {d.pilar.filter((p) => p.bobot > 0).map((p) => `${p.nama} ${Math.round(p.bobot * 100)}%`).join(', ')}</small>
                            <small>Peluang di atas {acuan}: {pc(d.akhir.pNaik)} · perkiraan selisih {pc(d.akhir.exPct, 2, true)} dalam {d.akhir.H} hari bursa</small>
                        </div>
                        <div className="vd-skor"><span className="mono">{d.akhir.skor}<small>/100</small></span><b>{d.akhir.putusan}</b></div>
                    </section>
                    <p className="vd-kaki">Prediksi statistik dari data lampau, bukan saran beli/jual. Hasil lampau tidak menjamin hasil mendatang.</p>
                </div>}
            </div>
        </div>,
        document.body
    );
}
