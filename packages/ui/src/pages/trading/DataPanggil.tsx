import React, { useState } from 'react';
import { useApi } from '../../kantor/api';
import { apiPost } from '../../kantor/connection';

/* Data trading mingguan dari Panggil (panggil.net): keuangan & kepemilikan IDX80 (gratis) + kalender earnings AS. */

const rp = (n: number) => `Rp${Math.round(n).toLocaleString('id-ID')}`;
const w = (ms: number) => new Date(ms).toLocaleString('id-ID', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' });
interface Status { aktif: boolean; batasRun: number; berjalan: boolean; berikut: number; idx: number; us: boolean; kunci: boolean; terakhir?: { at: number; ok: number; gagal: number; biaya: number; catatan: string } }

/** Isi JSON dari Panggil ditampilkan apa adanya: daftar objek → tabel, objek → baris label/nilai. Kolom teknis disembunyikan. */
const TEKNIS = /^(status|state|chargedIdr|quoteId|idempotencyKey|expiresAt|approval|currency|op|pricingText|summary|message|availableIdr|minTotalIdr|maxTotalIdr|maximumText|params|question|limit|fields|count)$/;
const nilai = (v: any): string => v == null ? '–' : typeof v === 'number' && Number.isInteger(v) && v >= 1900 && v <= 2100 ? String(v) : typeof v === 'number' ? (Math.abs(v) >= 1e9 ? `${(v / 1e12 >= 1 ? `${(v / 1e12).toLocaleString('id-ID', { maximumFractionDigits: 2 })} T` : `${(v / 1e9).toLocaleString('id-ID', { maximumFractionDigits: 1 })} M`)}` : v.toLocaleString('id-ID', { maximumFractionDigits: 2 })) : typeof v === 'object' ? JSON.stringify(v).slice(0, 120) : String(v);
export function TabelJson({ d, dalam = 0 }: { d: any; dalam?: number }) {
    if (d == null) return <p className="sb-note">Belum ada data.</p>;
    if (Array.isArray(d)) {
        if (!d.length) return <p className="sb-note">Kosong.</p>;
        if (d.every((x) => x && typeof x === 'object' && !Array.isArray(x))) {
            const kol = [...new Set(d.flatMap((x) => Object.keys(x)))].filter((k) => !TEKNIS.test(k)).slice(0, 10);
            return <div className="vd-tabel-wrap"><table className="kn-tabel"><thead><tr>{kol.map((k) => <th key={k}>{k}</th>)}</tr></thead><tbody>{d.slice(0, 40).map((x, i) => <tr key={i}>{kol.map((k) => <td key={k} className={typeof x[k] === 'number' ? 'r mono' : ''}>{nilai(x[k])}</td>)}</tr>)}</tbody></table></div>;
        }
        return <p className="mono dp-teks">{d.slice(0, 30).map(nilai).join(', ')}</p>;
    }
    if (typeof d !== 'object') return <p className="dp-teks">{String(d)}</p>;
    const isi = Object.entries(d).filter(([k]) => !TEKNIS.test(k));
    if (!isi.length) return <p className="sb-note">Kosong.</p>;
    return (
        <div className="dp-obj">
            {isi.map(([k, v]) => v && typeof v === 'object' && dalam < 3
                ? <div key={k} className="dp-blok"><b>{k}</b><TabelJson d={v} dalam={dalam + 1} /></div>
                : <div key={k} className="dp-baris"><span>{k}</span><b className={typeof v === 'number' ? 'mono' : ''}>{nilai(v)}</b></div>)}
        </div>
    );
}

/** Di halaman saham IDX (tab Fundamental). */
export function DataPanggilSaham({ kode }: { kode: string }) {
    const d = useApi<{ data: { at: number; keuangan?: any; kepemilikan?: any } | null }>(`/api/kantor/trading/panggil/idx/${encodeURIComponent(kode)}`, 0);
    if (!d.data) return <p className="sb-note">Memuat…</p>;
    const x = d.data.data;
    if (!x) return <p className="sb-note">Belum ada data Panggil untuk {kode}. Ditarik tiap Minggu 08.00 WIB, atau tekan "Tarik sekarang" di Trading → Data IDX → Data Panggil.</p>;
    return (
        <div className="dp-saham">
            <p className="sb-note">Sumber: Panggil (Oyenza Trade) · ditarik {w(x.at)}. Cantumkan periode dari tabel saat mengutip angka.</p>
            <h4 className="xc-sub">Keuangan (pertumbuhan laba, pendapatan, margin)</h4>
            <TabelJson d={x.keuangan} />
            <h4 className="xc-sub">Kepemilikan lokal & asing</h4>
            <TabelJson d={x.kepemilikan} />
        </div>
    );
}

/** Cadangan harga harian lewat Panggil (2x seminggu), hanya saat sumber gratis/laptop tidak memberi data. */
interface SlotH { jadwal: string; berikut: number; berjalan: boolean; perlu: boolean; terakhir: { at: number; ok: number; gagal: number; biaya: number; catatan: string } | null }
function HargaCadangan({ pasar }: { pasar: 'us' | 'idx' }) {
    const d = useApi<{ aktif: boolean; batasRun: number; kunci: boolean; us: SlotH; idx: SlotH }>('/api/kantor/trading/harga-panggil', 15_000);
    const [pesan, setPesan] = useState('');
    if (!d.data) return null;
    const x = d.data[pasar];
    const kirim = async (url: string, body: any, m: string) => { try { await apiPost(url, body); setPesan(m); d.reload(); } catch (e: any) { setPesan(String(e.message || e)); } setTimeout(() => setPesan(''), 5000); };
    return (
        <section className="sb-card">
            <div className="xc-k"><div><h3>Harga harian cadangan ({pasar === 'idx' ? 'IDX80 + IHSG' : 'S&P 500 + watchlist'})</h3>
                <p className="sb-note">Dipakai hanya kalau {pasar === 'idx' ? 'data dari laptop belum masuk' : 'semua sumber harga gratis sedang memblokir server'}. Jadwal {x.jadwal}, Rp4,15 per saham (±Rp{pasar === 'idx' ? '340' : '2.200'} per tarikan), batas Rp{d.data.batasRun.toLocaleString('id-ID')} per tarikan. Harga bisa tertinggal sampai 3–4 hari bursa — sinyal scalping/day trading tidak berlaku saat memakai cadangan ini.</p></div></div>
            <div className="kn-stat">
                <div><small>Sekarang</small><b>{x.perlu ? 'perlu cadangan' : 'sumber gratis jalan'}</b><span>{x.perlu ? 'tarikan terjadwal akan berjalan' : 'tarikan terjadwal dilewati (Rp0)'}</span></div>
                <div><small>Tarikan berikutnya</small><b>{d.data.aktif ? (x.berikut ? w(x.berikut) : '–') : 'dimatikan'}</b><span>{x.berjalan ? 'sedang menarik…' : x.jadwal}</span></div>
                <div><small>Terakhir</small><b>{x.terakhir ? `${x.terakhir.ok} saham` : '–'}</b><span>{x.terakhir ? `${w(x.terakhir.at)} · ${rp(x.terakhir.biaya)}${x.terakhir.gagal ? ` · ${x.terakhir.gagal} gagal` : ''}` : 'belum pernah'}</span></div>
            </div>
            {x.terakhir?.catatan && <div className="fin-alert">{x.terakhir.catatan}</div>}
            <div className="xc-baris">
                <button className="btn" onClick={() => void kirim('/api/kantor/trading/harga-panggil', { aktif: !d.data!.aktif }, d.data!.aktif ? 'Cadangan harga dimatikan.' : 'Cadangan harga dinyalakan.')}>{d.data.aktif ? 'Matikan' : 'Nyalakan'}</button>
                <button className="btn primary" disabled={x.berjalan || !d.data.kunci} onClick={() => void kirim('/api/kantor/trading/harga-panggil/tarik', { pasar }, `Mulai menarik harga — ±${pasar === 'idx' ? '2' : '10'} menit, hasilnya dikabari.`)}>{x.berjalan ? 'Menarik…' : `Tarik sekarang (±Rp${pasar === 'idx' ? '340' : '2.200'})`}</button>
            </div>
            {pesan && <p className="sb-note" role="status">{pesan}</p>}
        </section>
    );
}

/** Tab Trading → Data Panggil: pengaturan tarikan mingguan + isi data. */
export function DataPanggilView({ pasar, onOpen }: { pasar: 'us' | 'idx'; onOpen: (s: string) => void }) {
    const st = useApi<Status>('/api/kantor/trading/panggil', 15_000);
    const daftar = useApi<{ idx: Array<{ kode: string; at: number }>; us: { at: number; data: any } | null }>('/api/kantor/trading/panggil/data', 60_000);
    const [batas, setBatas] = useState(''); const [pesan, setPesan] = useState('');
    const [pilih, setPilih] = useState(''); const [q, setQ] = useState('');
    const kabar = (m: string) => { setPesan(m); setTimeout(() => setPesan(''), 4000); };
    const kirim = async (url: string, body: any, m: string) => { try { await apiPost(url, body); kabar(m); st.reload(); } catch (e: any) { kabar(String(e.message || e)); } };
    const t = st.data;
    return (
        <div className="dp">
            <HargaCadangan pasar={pasar} />
            <section className="sb-card">
                <div className="xc-k"><div><h3>Data trading mingguan dari Panggil</h3><p className="sb-note">Tiap Minggu 08.00 WIB kantor menarik keuangan & kepemilikan lokal/asing IDX80 (gratis, Oyenza Trade) dan kalender laporan keuangan saham AS (endpoint murah, maks Rp100). Endpoint gratis tidak memotong batas. Dito & AI lain bisa membaca hasilnya; di halaman saham IDX ada di tab Fundamental.</p></div></div>
                {t && !t.kunci && <div className="fin-alert">Kunci Panggil belum diisi. Isi sekali di Konten → X & Copywriting → Panggil (kunci yang sama dipakai untuk semua fitur).</div>}
                {t && <>
                    <div className="kn-stat">
                        <div><small>Tarikan berikutnya</small><b>{t.aktif ? w(t.berikut) : 'dimatikan'}</b><span>{t.berjalan ? 'sedang menarik…' : `batas ${rp(t.batasRun)} per tarikan`}</span></div>
                        <div><small>Tarikan terakhir</small><b>{t.terakhir ? `${t.terakhir.ok} berhasil` : '–'}</b><span>{t.terakhir ? `${w(t.terakhir.at)} · biaya ${rp(t.terakhir.biaya)}${t.terakhir.gagal ? ` · ${t.terakhir.gagal} gagal` : ''}` : 'belum pernah'}</span></div>
                        <div><small>Tersimpan</small><b>{t.idx} emiten IDX</b><span>{t.us ? 'kalender earnings AS ada' : 'kalender AS belum ada'}</span></div>
                    </div>
                    {t.terakhir?.catatan && <div className="fin-alert">{t.terakhir.catatan}</div>}
                    <div className="xc-baris"><label>Batas per tarikan (Rp)<input className="input" inputMode="numeric" placeholder={String(t.batasRun)} value={batas} onChange={(e) => setBatas(e.target.value)} /></label>
                        <button className="btn" disabled={!batas.trim()} onClick={() => { void kirim('/api/kantor/trading/panggil', { batasRun: Number(batas.replace(/\D/g, '')) }, 'Batas tarikan disimpan.'); setBatas(''); }}>Simpan</button>
                        <button className="btn" onClick={() => void kirim('/api/kantor/trading/panggil', { aktif: !t.aktif }, t.aktif ? 'Tarikan mingguan dimatikan.' : 'Tarikan mingguan dinyalakan.')}>{t.aktif ? 'Matikan' : 'Nyalakan'}</button>
                        <button className="btn primary" disabled={t.berjalan || !t.kunci} onClick={() => void kirim('/api/kantor/trading/panggil/tarik', {}, 'Mulai menarik — sekitar 3 menit, hasilnya dikabari.')}>{t.berjalan ? 'Menarik…' : 'Tarik sekarang'}</button></div>
                    {pesan && <p className="sb-note" role="status">{pesan}</p>}
                </>}
            </section>
            {pasar === 'idx' ? (
                <section className="sb-card">
                    <div className="xc-k"><div><h3>Keuangan & kepemilikan IDX80</h3><p className="sb-note">{daftar.data?.idx.length ? `${daftar.data.idx.length} emiten tersimpan. Pilih untuk melihat datanya.` : 'Belum ada data — tunggu tarikan Minggu atau tekan Tarik sekarang.'}</p></div></div>
                    {!!daftar.data?.idx.length && <>
                        <input className="input" placeholder="Cari kode, mis. BBRI" value={q} onChange={(e) => setQ(e.target.value.toUpperCase())} />
                        <div className="dp-kode">{daftar.data.idx.filter((x) => !q || x.kode.includes(q)).map((x) => <button key={x.kode} className={pilih === x.kode ? 'on' : ''} onClick={() => setPilih(pilih === x.kode ? '' : x.kode)}>{x.kode}</button>)}</div>
                        {pilih && <><div className="xc-baris"><b>{pilih}</b><button className="btn small" onClick={() => onOpen(`${pilih}.JK`)}>Buka halaman saham</button></div><DataPanggilSaham key={pilih} kode={pilih} /></>}
                    </>}
                </section>
            ) : (
                <section className="sb-card">
                    <div className="xc-k"><div><h3>Kalender laporan keuangan (earnings) AS</h3><p className="sb-note">{daftar.data?.us ? `Ditarik ${w(daftar.data.us.at)}.` : 'Belum ada data — tunggu tarikan Minggu atau tekan Tarik sekarang.'}</p></div></div>
                    {daftar.data?.us && <TabelJson d={daftar.data.us.data} />}
                </section>
            )}
        </div>
    );
}
