import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { apiGet, apiPost } from '../../kantor/connection';
import { Ikon } from '../../components/Ikon';
import { konfirmasi } from '../../components/Konfirmasi';

/* Alert per saham: satu sumber data untuk tombol lonceng, lencana kecil di kartu, dan daftar di Watchlist. */
export type JenisAlert = 'harga_atas' | 'harga_bawah' | 'gerak' | 'sinyal' | 'berita';
export interface AlertS { id: string; s: string; jenis: JenisAlert; nilai?: number; arah?: 'beli' | 'jual'; ulang: boolean; catatan?: string; aktif: boolean; dibuat: string; terakhir?: string; kirim: number }
export interface RiwayatAlert { id: string; s: string; jenis: JenisAlert; teks: string; at: string }
interface PosisiA { s: string; target: number; stop: number }
interface Jawab { alert: AlertS[]; riwayat: RiwayatAlert[]; posisi?: PosisiA[] }

let isi: Jawab = { alert: [], riwayat: [], posisi: [] };
let dimuat: Promise<void> | null = null;
const pendengar = new Set<() => void>();
const pakai = (r: Jawab) => { isi = { alert: r.alert || [], riwayat: r.riwayat || [], posisi: r.posisi || [] }; pendengar.forEach((f) => f()); };
export function muatAlert(paksa = false) {
    if (!dimuat || paksa) dimuat = apiGet<Jawab>('/api/kantor/alert').then(pakai).catch(() => { dimuat = null; });
    return dimuat;
}
export function useAlert() {
    const [, setV] = useState(0);
    useEffect(() => { const f = () => setV((x) => x + 1); pendengar.add(f); muatAlert(); return () => { pendengar.delete(f); }; }, []);
    return isi;
}
const kirim = async (url: string, body: any = {}) => { const r = await apiPost<Jawab & { ok: boolean; error?: string }>(url, body); if (r && (r as any).alert) pakai(r); return r; };

export const NAMA_JENIS: Record<JenisAlert, string> = { harga_atas: 'Harga tembus ke atas', harga_bawah: 'Harga tembus ke bawah', gerak: 'Gerak tajam', sinyal: 'Sinyal berubah', berita: 'Berita penting' };
const usd = (x: number) => `$${x.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
/** Kalimat pendek syarat alert, mis. "Tembus di atas $150". */
export function syarat(a: Pick<AlertS, 'jenis' | 'nilai' | 'arah'>) {
    if (a.jenis === 'harga_atas') return `Tembus di atas ${usd(a.nilai || 0)}`;
    if (a.jenis === 'harga_bawah') return `Tembus di bawah ${usd(a.nilai || 0)}`;
    if (a.jenis === 'gerak') return `Naik/turun ≥ ${a.nilai}% dalam sehari`;
    if (a.jenis === 'sinyal') return a.arah === 'jual' ? 'Sinyal turun jadi Jual' : 'Sinyal naik jadi Beli';
    return 'Ada berita bernada kuat';
}
const waktu = (iso?: string) => { if (!iso) return ''; const d = new Date(iso); return d.toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); };

/** Lonceng kecil di kartu: hanya muncul kalau saham ini punya alert aktif. */
export function LencanaAlert({ s }: { s: string }) {
    const { alert } = useAlert();
    const n = alert.filter((a) => a.s === s && a.aktif).length;
    if (!n) return null;
    return <span className="al-lencana" title={`${n} alert aktif`} aria-label={`${n} alert aktif`}><Ikon n="bell" /></span>;
}

/** Tombol lonceng di halaman saham + lembar pasang alert. */
export function TombolAlert({ s, harga }: { s: string; harga: number }) {
    const { alert } = useAlert();
    const milik = alert.filter((a) => a.s === s && a.aktif);
    const [buka, setBuka] = useState(false);
    return (
        <>
            <button type="button" className={`al-tombol ${milik.length ? 'on' : ''}`} onClick={(e) => { e.stopPropagation(); setBuka(true); }} title="Pasang alert" aria-label={milik.length ? `${milik.length} alert aktif untuk ${s}` : `Pasang alert untuk ${s}`}>
                <Ikon n="bell" />{milik.length ? <span className="mono">{milik.length}</span> : <span>Alert</span>}
            </button>
            {buka && createPortal(<LembarAlert s={s} harga={harga} tutup={() => setBuka(false)} />, document.body)}
        </>
    );
}

function LembarAlert({ s, harga, tutup }: { s: string; harga: number; tutup: () => void }) {
    const { alert } = useAlert();
    const milik = alert.filter((a) => a.s === s);
    const [jenis, setJenis] = useState<JenisAlert>('harga_atas');
    const [nilai, setNilai] = useState<string>(() => (harga > 0 ? (Math.round(harga * 1.05 * 100) / 100).toString() : ''));
    const [arah, setArah] = useState<'beli' | 'jual'>('beli');
    const [ulang, setUlang] = useState(false);
    const [catatan, setCatatan] = useState('');
    const [galat, setGalat] = useState(''), [sibuk, setSibuk] = useState(false), [sukses, setSukses] = useState('');
    useEffect(() => { const esc = (e: KeyboardEvent) => e.key === 'Escape' && tutup(); document.addEventListener('keydown', esc); return () => document.removeEventListener('keydown', esc); }, [tutup]);
    const gantiJenis = (j: JenisAlert) => {
        setJenis(j); setGalat('');
        if (j === 'harga_atas' && harga > 0) setNilai((Math.round(harga * 1.05 * 100) / 100).toString());
        if (j === 'harga_bawah' && harga > 0) setNilai((Math.round(harga * 0.95 * 100) / 100).toString());
        if (j === 'gerak') setNilai('5');
    };
    const pakaiNilai = jenis === 'harga_atas' || jenis === 'harga_bawah' || jenis === 'gerak';
    const jarak = (jenis === 'harga_atas' || jenis === 'harga_bawah') && harga > 0 && +nilai > 0 ? ((+nilai / harga - 1) * 100) : null;
    const simpan = async (e: React.FormEvent) => {
        e.preventDefault(); setGalat(''); setSibuk(true);
        try {
            const r = await kirim('/api/kantor/alert', { s, jenis, nilai: pakaiNilai ? +nilai : undefined, arah, ulang, catatan: catatan.trim() || undefined });
            if (r && (r as any).ok === false) throw new Error((r as any).error || 'Gagal');
            setSukses(syarat({ jenis, nilai: +nilai, arah })); setCatatan('');
        } catch (er: any) { setGalat(String(er?.message || er)); } finally { setSibuk(false); }
    };
    return (
        <div className="sv-latar interactive" onClick={(e) => { e.stopPropagation(); tutup(); }}>
            <section className="sv-lembar al-lembar" role="dialog" aria-label={`Alert ${s}`} onClick={(e) => e.stopPropagation()}>
                <header><b>Alert {s}</b><small>Harga sekarang {harga > 0 ? usd(harga) : '—'} · kabar dikirim AI tim Trading lewat chat & notifikasi</small></header>
                <form className="al-form" onSubmit={simpan}>
                    <div className="al-jenis" role="radiogroup" aria-label="Jenis alert">
                        {(['harga_atas', 'harga_bawah', 'gerak', 'sinyal', 'berita'] as JenisAlert[]).map((j) => <button type="button" key={j} role="radio" aria-checked={jenis === j} className={jenis === j ? 'on' : ''} onClick={() => gantiJenis(j)}>{NAMA_JENIS[j]}</button>)}
                    </div>
                    {pakaiNilai && (
                        <label className="al-nilai">
                            <span>{jenis === 'gerak' ? 'Batas gerak harian' : 'Harga'}</span>
                            <div className="al-input">{jenis !== 'gerak' && <i>$</i>}<input inputMode="decimal" value={nilai} onChange={(e) => setNilai(e.target.value.replace(',', '.'))} required />{jenis === 'gerak' && <i>%</i>}</div>
                            {jarak != null && <small>{jarak >= 0 ? '+' : ''}{jarak.toFixed(1)}% dari harga sekarang{(jenis === 'harga_atas' && jarak <= 0) || (jenis === 'harga_bawah' && jarak >= 0) ? ' — sudah terlewati, alert langsung bunyi di pemeriksaan berikutnya' : ''}</small>}
                            {jenis === 'gerak' && <small>Bunyi kalau saham naik ATAU turun sebesar ini dibanding harga tutup kemarin.</small>}
                        </label>
                    )}
                    {jenis === 'sinyal' && (
                        <div className="al-nilai"><span>Kabari kalau sinyal</span>
                            <div className="seg"><button type="button" className={arah === 'beli' ? 'on' : ''} onClick={() => setArah('beli')}>Naik jadi Beli</button><button type="button" className={arah === 'jual' ? 'on' : ''} onClick={() => setArah('jual')}>Turun jadi Jual</button></div>
                            <small>Skor gabungan 4 faktor (sama dengan label di kartu sinyal). Dihitung ulang tiap data diperbarui.</small>
                        </div>
                    )}
                    {jenis === 'berita' && <small className="al-ket">Bunyi kalau muncul berita baru tentang {s} dengan nada sangat positif atau sangat negatif. Berita yang sudah ada sekarang tidak dihitung.</small>}
                    <label className="al-nilai"><span>Catatan (opsional)</span><input className="al-catatan" maxLength={200} placeholder="mis. mau tambah posisi kalau tembus" value={catatan} onChange={(e) => setCatatan(e.target.value)} /></label>
                    <label className="al-ulang"><input type="checkbox" checked={ulang} onChange={(e) => setUlang(e.target.checked)} /><span>Berulang<small>{ulang ? 'Tetap aktif, maksimal 1 kabar per hari' : 'Sekali bunyi lalu nonaktif'}</small></span></label>
                    {galat && <div className="error">{galat}</div>}
                    {sukses && <div className="al-ok"><Ikon n="bell" /> Alert dipasang: {sukses}</div>}
                    <button className="btn primary" type="submit" disabled={sibuk || (pakaiNilai && !(+nilai > 0))}>{sibuk ? 'Menyimpan…' : 'Pasang alert'}</button>
                </form>
                {milik.length > 0 && (
                    <div className="al-punya">
                        <b>Alert {s}</b>
                        {milik.map((a) => <BarisAlert key={a.id} a={a} tanpaKode />)}
                    </div>
                )}
                <small className="al-ket">Harga diperiksa tiap 5 menit saat bursa AS buka. Alert hanya kabar — kantor tidak membeli atau menjual apa pun.</small>
                <footer><button className="btn small" onClick={tutup}>Tutup</button></footer>
            </section>
        </div>
    );
}

function BarisAlert({ a, tanpaKode = false, onOpen }: { a: AlertS; tanpaKode?: boolean; onOpen?: (s: string) => void }) {
    const [sibuk, setSibuk] = useState(false);
    const aksi = async (f: () => Promise<unknown>) => { setSibuk(true); try { await f(); } finally { setSibuk(false); } };
    return (
        <div className={`al-baris ${a.aktif ? '' : 'mati'}`}>
            {!tanpaKode && <button className="al-kode mono" onClick={() => onOpen?.(a.s)}>{a.s}</button>}
            <div className="al-isi">
                <span>{syarat(a)}{a.ulang && <em> · berulang</em>}</span>
                <small>{a.catatan ? `“${a.catatan}” · ` : ''}{a.aktif ? (a.terakhir ? `terakhir bunyi ${waktu(a.terakhir)}` : `dipasang ${waktu(a.dibuat)}`) : `nonaktif${a.terakhir ? ` · bunyi ${waktu(a.terakhir)}` : ''}`}</small>
            </div>
            <button className="al-ikon" disabled={sibuk} onClick={() => aksi(() => kirim(`/api/kantor/alert/${a.id}`, { aktif: !a.aktif }))} title={a.aktif ? 'Jeda alert' : 'Aktifkan lagi'} aria-label={a.aktif ? 'Jeda alert' : 'Aktifkan lagi'}><Ikon n={a.aktif ? 'bell-off' : 'bell'} /></button>
            <button className="al-ikon" disabled={sibuk} onClick={() => aksi(async () => { if (await konfirmasi(`Hapus alert ${a.s}: ${syarat(a)}?`)) await kirim(`/api/kantor/alert/${a.id}/hapus`); })} title="Hapus alert" aria-label="Hapus alert"><Ikon n="trash" /></button>
        </div>
    );
}

/** Bagian "Alert" di tab Watchlist: alert aktif, nonaktif, dan riwayat kabar. */
export function DaftarAlert({ onOpen }: { onOpen: (s: string) => void }) {
    const { alert, riwayat, posisi = [] } = useAlert();
    const [lihat, setLihat] = useState<'aktif' | 'riwayat'>('aktif');
    const [buka, setBuka] = useState(() => { try { return localStorage.getItem('kantor:alert-buka') !== '0'; } catch { return true; } });
    const atur = (v: boolean) => { setBuka(v); try { localStorage.setItem('kantor:alert-buka', v ? '1' : '0'); } catch { /* */ } };
    const aktif = alert.filter((a) => a.aktif), mati = alert.filter((a) => !a.aktif);
    return (
        <section className="sb-card al-daftar">
            <button className="al-kepala" onClick={() => atur(!buka)} aria-expanded={buka}>
                <span className="al-judul"><Ikon n="bell" /> Alert <small>{aktif.length} aktif</small></span>
                <span className="al-panah">{buka ? '▴' : '▾'}</span>
            </button>
            {buka && (
                <>
                    {alert.length === 0 && riwayat.length === 0 && posisi.length === 0 ? (
                        <p className="al-kosong">Belum ada alert. Buka halaman saham mana pun lalu ketuk tombol <b><Ikon n="bell" /> Alert</b> untuk dikabari saat harga tembus level tertentu, bergerak tajam, sinyalnya berubah, atau ada berita penting.</p>
                    ) : (
                        <>
                            <div className="seg al-seg"><button className={lihat === 'aktif' ? 'on' : ''} onClick={() => setLihat('aktif')}>Daftar alert</button><button className={lihat === 'riwayat' ? 'on' : ''} onClick={() => setLihat('riwayat')}>Riwayat kabar <small>{riwayat.length}</small></button></div>
                            {lihat === 'aktif' && (
                                <div className="al-list">
                                    {aktif.map((a) => <BarisAlert key={a.id} a={a} onOpen={onOpen} />)}
                                    {posisi.length > 0 && <div className="al-sub">Target & stop posisi Portofolio · dikabari otomatis</div>}
                                    {posisi.map((p) => (
                                        <div key={`pos-${p.s}`} className="al-baris">
                                            <button className="al-kode mono" onClick={() => onOpen(p.s)}>{p.s}</button>
                                            <div className="al-isi"><span>Target {usd(p.target)} · Stop {usd(p.stop)}</span><small>dari posisi yang Bapak pegang · ubah lewat Portofolio</small></div>
                                        </div>
                                    ))}
                                    {mati.length > 0 && <div className="al-sub">Nonaktif · ketuk lonceng untuk mengaktifkan lagi</div>}
                                    {mati.map((a) => <BarisAlert key={a.id} a={a} onOpen={onOpen} />)}
                                </div>
                            )}
                            {lihat === 'riwayat' && (
                                <div className="al-list">
                                    {riwayat.length === 0 && <p className="al-kosong">Belum ada alert yang bunyi.</p>}
                                    {riwayat.map((r, i) => (
                                        <div key={i} className="al-riw">
                                            <button className="al-kode mono" onClick={() => onOpen(r.s)}>{r.s}</button>
                                            <div className="al-isi"><span>{r.teks.split('\n')[0].replace(/^🔔 \*\*Alert [^*]+\*\*: /, '').replace(/\*\*/g, '')}</span><small>{NAMA_JENIS[r.jenis]} · {waktu(r.at)}</small></div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </>
                    )}
                </>
            )}
        </section>
    );
}
