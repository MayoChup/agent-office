import React, { useState } from 'react';
import { useApi } from '../../kantor/api';
import { apiPost } from '../../kantor/connection';
import { Ikon } from '../../components/Ikon';
import { tampilKode } from './pasar';
import { PanelVerdict, gayaDariHorizon } from './VerdictPanel';

/** Bagan "Kronos New": sinyal tiap 3 hari dari Trend + Reversal, disaring Kronos yang jalurnya dibobot verdict per industri. */
interface Sinyal {
    s: string; nama: string; pasar: 'us' | 'idx'; sektor: string; asal: string[]; gaya: string; H: number; tgl: string; tutup: string; harga: number;
    verdict: { skor: number; putusan: string; pNaik: number; exPct: number; v: number };
    kronos: { pNaikMurni: number; pNaik: number; ePct: number; medianPct: number; jalur: number; k: number; teruji: boolean };
    target: { harga: number; pct: number }; stop: { harga: number; pct: number }; pTarget: number; pStop: number; rr: number;
    biayaPct: number; galatPct: number; edgePct: number; tahunanPct: number; kelly: number; porsi: number; alasan: string[];
}
interface Batch { id: string; at: number; tgl: string; kandidat: number; dinilai: number; lolos: Sinyal[]; ditolak: Array<{ s: string; alasan: string }>; galat?: string; berikut: number }
interface Rekor { s: string; tgl: string; H: number; masuk: number; target: number; stop: number; pNaik: number; ePct: number; tutupTgl?: string; keluar?: number; hasilPct?: number; acuanPct?: number | null; kena?: string; selesai: boolean }
interface Data {
    ok: boolean; pasar: 'us' | 'idx'; terakhir: Batch | null; riwayat: Array<{ id: string; at: number; tgl: string; lolos: string[]; galat?: string }>; jalan: string | null;
    statistik: { n: number; aktif: number; menang?: number; target?: number; stop?: number; rata?: number; rataEx?: number | null; t?: number; tEx?: number | null; brier?: number; brierBase?: number; level?: string; perlu?: number | null; mc?: { p5: number; p50: number; p95: number; ddMedian: number; dd95: number; rugiPct: number; sinyal: number; porsi: number } | null };
    rekor: Rekor[]; verdict: { v: number } | null; verdictStatus: { jalan: boolean; progres: string; galat: string }; kronosTerpasang: boolean;
}
const pc = (x: number | null | undefined, d = 1, tanda = true) => (x == null || !Number.isFinite(x) ? '–' : `${tanda && x > 0 ? '+' : x < 0 ? '−' : ''}${Math.abs(x).toLocaleString('id-ID', { minimumFractionDigits: d, maximumFractionDigits: d })}%`);
const tgl = (x: number | string) => new Date(typeof x === 'string' ? `${x}T12:00:00Z` : x).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
const jam = (ms: number) => new Date(ms).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' });

export function KronosNewView({ pasar, onOpen }: { pasar: 'us' | 'idx'; onOpen: (s: string) => void }) {
    const q = useApi<Data>(`/api/kantor/kronos-new?pasar=${pasar}`, 30_000);
    const [pesan, setPesan] = useState(''); const [audit, setAudit] = useState<{ s: string; H: number } | null>(null); const [lihatTolak, setLihatTolak] = useState(false);
    const d = q.data; const b = d?.terakhir || null;
    const uang = (x: number) => (pasar === 'idx' ? `Rp${Math.round(x).toLocaleString('id-ID')}` : `$${x.toFixed(2)}`);
    const jalankan = async () => { try { await apiPost('/api/kantor/kronos-new/jalankan', { pasar }); setPesan('Dimulai — tiap saham disimulasikan Kronos, bisa 20–60 menit.'); q.reload(); } catch (e: any) { setPesan(String(e?.message || e)); } };
    const kalibrasi = async () => { try { await apiPost('/api/kantor/verdict/kalibrasi', { pasar }); setPesan('Kalibrasi verdict dimulai di latar belakang.'); q.reload(); } catch (e: any) { setPesan(String(e?.message || e)); } };
    const st = d?.statistik;
    return (
        <div className="kn">
            <section className="sb-card kn-kepala">
                <div>
                    <h3>Kronos New</h3>
                    <p>Diperbarui tiap 3 hari. Kandidat dari Trend Signal + Reversal Signal dinilai verdict per industri, lalu disimulasikan Kronos. Jalur harga Kronos diberi bobot sesuai skor verdict.
                        Sinyal lolos hanya bila perkiraan hasilnya masih positif setelah biaya transaksi, spread, dan galat model. Urutan berdasarkan hasil per tahun, maksimal 10.</p>
                </div>
                <div className="kn-status">
                    {b && <span>Update {jam(b.at)} · berikut ±{jam(b.berikut)}</span>}
                    {d?.verdict ? <span>Verdict v{d.verdict.v}</span> : <span className="warn">Verdict belum dikalibrasi{d?.verdictStatus?.jalan ? ` — ${d.verdictStatus.progres}` : ''}</span>}
                    {d && !d.kronosTerpasang && <span className="warn">Kronos belum terpasang</span>}
                    {d?.jalan ? <span className="kn-jalan"><Ikon n="hourglass" /> {d.jalan}</span>
                        : d?.verdict ? <button className="btn" onClick={() => void jalankan()}><Ikon n="refresh-cw" /> Perbarui sekarang</button>
                            : !d?.verdictStatus?.jalan && <button className="btn" onClick={() => void kalibrasi()}><Ikon n="refresh-cw" /> Kalibrasi verdict</button>}
                </div>
                {pesan && <small className="kn-pesan">{pesan}</small>}
            </section>

            {!b && d && <div className="fin-empty">Belum ada pembaruan Kronos New untuk bursa ini. Pembaruan otomatis berjalan sesudah bursa tutup ({pasar === 'idx' ? '17.00–23.00' : '05.00–11.00'} WIB) begitu verdict sudah dikalibrasi.</div>}
            {b?.galat && <div className="fin-empty">Pembaruan {jam(b.at)} gagal: {b.galat}</div>}
            {b && !b.galat && <div className="kn-ringkas">{b.kandidat} kandidat → {b.dinilai} disimulasikan Kronos → <b>{b.lolos.length} lolos</b>{b.lolos.length === 0 && ' (tidak ada yang edge bersihnya positif — itu juga informasi)'}</div>}

            <div className="kn-daftar">
                {b?.lolos.map((x, i) => (
                    <article key={x.s} className="kn-kartu">
                        <header>
                            <span className="kn-no mono">{i + 1}</span>
                            <button className="kn-kode" onClick={() => onOpen(x.s)}><b className="mono">{tampilKode(x.s)}</b><span>{x.nama}</span></button>
                            <span className="kn-tag">{x.gaya} · {x.H} hari</span>
                            <span className="kn-tahun mono up" title="Edge bersih disetahunkan">{pc(x.tahunanPct, 0)}/th</span>
                        </header>
                        <div className="kn-angka">
                            <div><small>Masuk</small><b className="mono">{uang(x.harga)}</b><span>{tgl(x.tgl)}</span></div>
                            <div><small>Target</small><b className="mono up">{uang(x.target.harga)}</b><span>{pc(x.target.pct)} · {x.pTarget}%</span></div>
                            <div><small>Stop</small><b className="mono down">{uang(x.stop.harga)}</b><span>{pc(x.stop.pct)} · {x.pStop}%</span></div>
                            <div><small>Peluang naik</small><b className="mono">{Math.round(x.kronos.pNaik)}%</b><span>Kronos murni {Math.round(x.kronos.pNaikMurni)}%</span></div>
                            <div><small>Edge bersih</small><b className={`mono ${x.edgePct >= 0 ? 'up' : 'down'}`}>{pc(x.edgePct, 2)}</b><span>biaya {x.biayaPct.toFixed(2)}% · galat {x.galatPct.toFixed(2)}%</span></div>
                            <div><small>Porsi (¼ Kelly)</small><b className="mono">{(x.porsi * 100).toFixed(1)}%</b><span>R:R 1:{x.rr.toFixed(1)}</span></div>
                        </div>
                        <ul className="kn-alasan">{x.alasan.map((a, k) => <li key={k}>{a}</li>)}</ul>
                        <footer>
                            <span>{x.sektor} · tutup {tgl(x.tutup)} · verdict v{x.verdict.v} {x.verdict.skor}/100{!x.kronos.teruji ? ' · bobot verdict di Kronos belum teruji' : ''}</span>
                            <button className="al-tombol" onClick={() => setAudit({ s: x.s, H: x.H })}><Ikon n="scale" /> <span>Perhitungan verdict</span></button>
                        </footer>
                    </article>
                ))}
            </div>

            {b && b.ditolak.length > 0 && <section className="sb-card kn-tolak">
                <button className="kn-tolak-k" onClick={() => setLihatTolak(!lihatTolak)}>{lihatTolak ? '▾' : '▸'} {b.ditolak.length} kandidat tidak lolos</button>
                {lihatTolak && <ul>{b.ditolak.map((x) => <li key={x.s}><b className="mono">{tampilKode(x.s)}</b> — {x.alasan}</li>)}</ul>}
            </section>}

            <section className="sb-card kn-rekor">
                <h4>Rekor Kronos New</h4>
                {!st || st.n === 0 ? <p className="sb-note">Belum ada sinyal yang horisonnya selesai{st?.aktif ? ` (${st.aktif} masih berjalan)` : ''}. Rekor dinilai otomatis: kena target, kena stop, atau keluar di penutupan hari terakhir.</p> : <>
                    <div className="kn-stat">
                        <div><small>Sinyal selesai</small><b>{st.n}</b><span>{st.target} target · {st.stop} stop · {st.aktif} berjalan</span></div>
                        <div><small>Rata-rata hasil</small><b className={(st.rata ?? 0) >= 0 ? 'up' : 'down'}>{pc(st.rata, 2)}</b><span>t = {st.t?.toFixed(2)}</span></div>
                        <div><small>Selisih vs {pasar === 'idx' ? 'IHSG' : 'S&P 500'}</small><b className={(st.rataEx ?? 0) >= 0 ? 'up' : 'down'}>{pc(st.rataEx ?? null, 2)}</b><span>t = {st.tEx != null ? st.tEx.toFixed(2) : '–'}</span></div>
                        <div><small>Menang</small><b>{pc(st.menang, 1, false)}</b><span>bukti terlemah — lihat selisih & t</span></div>
                        <div><small>Brier peluang naik</small><b>{st.brier?.toFixed(3)}</b><span>patokan {st.brierBase?.toFixed(3)} (lebih kecil lebih baik)</span></div>
                        <div><small>Level bukti</small><b>{st.level === 'kuat' ? 'Kuat' : st.level === 'sedang' ? 'Sedang' : st.level === 'lemah' ? 'Lemah' : 'Belum cukup'}</b><span>{st.perlu ? `±${st.perlu} sinyal dibutuhkan untuk membuktikan edge ini` : 'butuh ≥ 10 sinyal selesai'}</span></div>
                    </div>
                    {st.mc && <div className="kn-mc">
                        <b>Monte Carlo dari rekor ({st.mc.sinyal} sinyal, porsi {st.mc.porsi}% tiap sinyal, 10.000 kali)</b>
                        <div className="kn-stat">
                            <div><small>Hasil tengah</small><b>{st.mc.p50.toFixed(2)}×</b><span>modal awal = 1</span></div>
                            <div><small>5% terburuk</small><b className={st.mc.p5 < 1 ? 'down' : ''}>{st.mc.p5.toFixed(2)}×</b><span>95% terbaik {st.mc.p95.toFixed(2)}×</span></div>
                            <div><small>Penurunan terburuk (tengah)</small><b>{st.mc.ddMedian}%</b><span>1 dari 20: {st.mc.dd95}%</span></div>
                            <div><small>Berakhir rugi</small><b>{st.mc.rugiPct}%</b><span>dari semua simulasi</span></div>
                        </div>
                        <small className="sb-note">Mengasumsikan masa depan mirip rekor ini; tidak memperhitungkan perubahan rezim pasar.</small>
                    </div>}
                </>}
                {d && d.rekor.length > 0 && <div className="vd-tabel-wrap"><table className="kn-tabel">
                    <thead><tr><th>Saham</th><th>Masuk</th><th className="r">Harga</th><th className="r">Peluang</th><th>Hasil</th><th className="r">%</th><th className="r">vs indeks</th></tr></thead>
                    <tbody>{d.rekor.slice(0, 30).map((r, i) => (
                        <tr key={`${r.s}-${r.tgl}-${i}`}><td className="mono"><button className="kn-link" onClick={() => onOpen(r.s)}>{tampilKode(r.s)}</button></td><td>{tgl(r.tgl)} · {r.H}h</td><td className="r mono">{uang(r.masuk)}</td><td className="r mono">{Math.round(r.pNaik)}%</td>
                            <td>{r.selesai ? (r.kena === 'target' ? 'Kena target' : r.kena === 'stop' ? 'Kena stop' : 'Waktu habis') : 'Berjalan'}</td>
                            <td className={`r mono ${(r.hasilPct ?? 0) >= 0 ? 'up' : 'down'}`}>{r.selesai ? pc(r.hasilPct, 2) : '–'}</td>
                            <td className="r mono">{r.selesai && r.acuanPct != null ? pc((r.hasilPct ?? 0) - r.acuanPct, 2) : '–'}</td></tr>
                    ))}</tbody>
                </table></div>}
            </section>
            <p className="sb-note">Prediksi statistik, bukan saran beli/jual. Porsi ¼ Kelly dibatasi 10% per saham dan 25% per sektor.</p>
            {audit && <PanelVerdict s={audit.s} awal={gayaDariHorizon(audit.H)} onTutup={() => setAudit(null)} />}
        </div>
    );
}
