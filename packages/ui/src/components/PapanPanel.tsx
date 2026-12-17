import React, { useMemo, useState } from 'react';
import { useApi } from '../kantor/api';
import { apiPost } from '../kantor/connection';

import { Ikon } from './Ikon';
import { konfirmasi } from './Konfirmasi';
type Status = 'todo' | 'proses' | 'selesai' | 'gagal';
interface Kerja { id: string; ai: string; nama: string; judul: string; detail?: string; hasil?: string; sumber: 'chat' | 'tugas' | 'sistem' | 'trading' | 'laporan'; status: Status; dibuat: number; mulai?: number; selesai?: number }
interface StatAi { id: string; nama: string; peran: string; selesai: number; gagal: number; proses: number; todo: number; rataDetik: number | null; terakhir: number; selesai7: number; menganggur: boolean; peringkat: number }
interface Usulan { id: string; ai: string; nama: string; judul: string; isi: string; alasan: string; status: 'menunggu' | 'disetujui' | 'ditolak'; dibuat: number }
interface HrData { hari: number; stat: StatAi[]; review: Array<{ at: number; oleh: string; hari: number; teks: string }>; usulan: Usulan[]; reviewBerikut: number; sibuk: string; adaHr: boolean }
interface Data { menunggu?: number; bulan: string; bulanIni: string; daftarBulan: string[]; items: Kerja[]; anggota: Array<{ id: string; nama: string }> }

const KOLOM: Array<{ k: 'todo' | 'proses' | 'selesai'; label: string; ket: string }> = [
    { k: 'todo', label: 'To do', ket: 'menunggu giliran' },
    { k: 'proses', label: 'Proses', ket: 'sedang dikerjakan' },
    { k: 'selesai', label: 'Selesai', ket: 'beres bulan ini' }
];
const SUMBER: Record<Kerja['sumber'], string> = { chat: 'Chat', tugas: 'Tugas', sistem: 'Sistem', trading: 'Trading', laporan: 'Laporan' };
const namaBulan = (b: string) => new Date(`${b}-15T00:00:00Z`).toLocaleDateString('id-ID', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const jam = (t: number) => new Date(t).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' });
const hari = (t: number) => new Date(t).toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Asia/Jakarta' });
const kunciHari = (t: number) => new Date(t + 7 * 3600_000).toISOString().slice(0, 10);
function lama(ms: number) { const d = Math.max(0, Math.round(ms / 1000)); return d < 60 ? `${d} dtk` : d < 3600 ? `${Math.round(d / 60)} mnt` : `${(d / 3600).toFixed(1)} jam`; }
function lalu(t: number) { const d = Math.round((Date.now() - t) / 1000); return d < 60 ? 'baru saja' : d < 3600 ? `${Math.round(d / 60)} mnt lalu` : d < 86400 ? `${Math.round(d / 3600)} jam lalu` : `${Math.round(d / 86400)} hari lalu`; }
const warna = (id: string) => `hsl(${[...id].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 360, 7)} 55% 45%)`;

/** Papan kerja AI: apa yang menunggu, sedang dikerjakan, dan sudah selesai. Riwayat sebulan; ganti bulan = papan baru. */
export function PapanPanel({ onClose }: { onClose: () => void }) {
    const [bulan, setBulan] = useState('');
    const d = useApi<Data>(`/api/kantor/papan${bulan ? `?bulan=${bulan}` : ''}`, 8000);
    const [ai, setAi] = useState('');
    const [sumber, setSumber] = useState('');
    const [kolomHp, setKolomHp] = useState<'todo' | 'proses' | 'selesai'>('selesai');
    const [buka, setBuka] = useState<string | null>(null);
    const [tampil, setTampil] = useState<'papan' | 'kinerja' | 'model' | 'gotong'>('papan');
    const hr = useApi<HrData>('/api/kantor/hr', 15000);
    const [pesan, setPesan] = useState('');
    const tunggu = (hr.data?.usulan || []).filter((u) => u.status === 'menunggu');

    const items = useMemo(() => (d.data?.items || []).filter((k) => (!ai || k.ai === ai) && (!sumber || k.sumber === sumber)), [d.data, ai, sumber]);
    const per = useMemo(() => ({
        todo: items.filter((k) => k.status === 'todo').sort((a, b) => a.dibuat - b.dibuat),
        proses: items.filter((k) => k.status === 'proses').sort((a, b) => (a.mulai || a.dibuat) - (b.mulai || b.dibuat)),
        selesai: items.filter((k) => k.status === 'selesai' || k.status === 'gagal').sort((a, b) => (b.selesai || b.dibuat) - (a.selesai || a.dibuat))
    }), [items]);
    const perAi = useMemo(() => { const m = new Map<string, { nama: string; n: number }>(); for (const k of d.data?.items || []) { if (k.status !== 'selesai') continue; const e = m.get(k.ai) || { nama: k.nama, n: 0 }; e.n++; m.set(k.ai, e); } return [...m.entries()].sort((a, b) => b[1].n - a[1].n); }, [d.data]);
    const arsip = !!d.data && d.data.bulan !== d.data.bulanIni;

    const kartu = (k: Kerja) => (
        <button key={k.id} className={`pk-kartu ${k.status} ${buka === k.id ? 'buka' : ''}`} onClick={() => setBuka(buka === k.id ? null : k.id)}>
            <div className="pk-atas">
                <span className="pk-av" style={{ background: warna(k.ai) }}>{k.nama.slice(0, 1).toUpperCase()}</span>
                <span className="pk-nama">{k.nama}</span>
                <span className="pk-sumber">{SUMBER[k.sumber]}</span>
            </div>
            <div className="pk-judul">{k.judul}</div>
            {k.detail && <div className="pk-detail">{k.detail}</div>}
            {buka === k.id && k.hasil && <div className="pk-hasil"><b>{k.status === 'gagal' ? 'Kendala' : 'Hasil'}:</b> {k.hasil}</div>}
            <div className="pk-bawah">
                {k.status === 'todo' && <span>masuk {lalu(k.dibuat)}</span>}
                {k.status === 'proses' && <span className="pk-jalan"><i /> berjalan {lama(Date.now() - (k.mulai || k.dibuat))}</span>}
                {(k.status === 'selesai' || k.status === 'gagal') && <span>{jam(k.selesai || k.dibuat)}{k.mulai && k.selesai ? ` · ${lama(k.selesai - k.mulai)}` : ''}</span>}
                {k.status === 'gagal' && <em className="pk-gagal">gagal</em>}
                {k.hasil && buka !== k.id && <em className="pk-lihat">lihat hasil</em>}
            </div>
        </button>
    );
    const isiKolom = (kk: 'todo' | 'proses' | 'selesai') => {
        const list = per[kk];
        if (!list.length) return <div className="pk-kosong">{kk === 'todo' ? 'Tidak ada antrean.' : kk === 'proses' ? 'Tidak ada yang sedang dikerjakan.' : 'Belum ada yang selesai.'}</div>;
        if (kk !== 'selesai') return list.map(kartu);
        const out: React.ReactNode[] = []; let h = '';
        for (const k of list.slice(0, 400)) { const kh = kunciHari(k.selesai || k.dibuat); if (kh !== h) { h = kh; out.push(<div key={`h${kh}`} className="pk-hari">{hari(k.selesai || k.dibuat)}</div>); } out.push(kartu(k)); }
        if (list.length > 400) out.push(<div key="lebih" className="pk-kosong">+{list.length - 400} pekerjaan lain bulan ini.</div>);
        return out;
    };

    return (
        <div className="papan interactive">
            <header className="pk-head">
                <div className="pk-judul-besar">
                    <h2><Ikon e="🗂" /> Papan kerja AI</h2>
                    <small>{d.data ? `${namaBulan(d.data.bulan)}${arsip ? ' · arsip' : ' · papan dibersihkan otomatis tiap awal bulan (yang lama masuk arsip)'}` : 'memuat…'}</small>
                </div>
                <div className="pk-saring">
                    <select value={bulan || d.data?.bulan || ''} onChange={(e) => setBulan(e.target.value === d.data?.bulanIni ? '' : e.target.value)} aria-label="Bulan">
                        {(d.data?.daftarBulan || []).map((b) => <option key={b} value={b}>{namaBulan(b)}{b === d.data?.bulanIni ? ' (sekarang)' : ''}</option>)}
                    </select>
                    <select value={ai} onChange={(e) => setAi(e.target.value)} aria-label="AI">
                        <option value="">Semua AI</option>
                        {(d.data?.anggota || []).map((a) => <option key={a.id} value={a.id}>{a.nama}</option>)}
                    </select>
                    <select value={sumber} onChange={(e) => setSumber(e.target.value)} aria-label="Jenis">
                        <option value="">Semua jenis</option>
                        {Object.entries(SUMBER).filter(([k]) => k !== 'laporan').map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                    </select>
                    <button className="icon-btn" onClick={onClose} title="Tutup">✕</button>
                </div>
            </header>
            {perAi.length > 0 && (
                <div className="pk-rekap">
                    <span>Selesai bulan ini:</span>
                    {perAi.map(([id, e]) => <button key={id} className={ai === id ? 'on' : ''} onClick={() => setAi(ai === id ? '' : id)}><i style={{ background: warna(id) }} />{e.nama} <b>{e.n}</b></button>)}
                </div>
            )}
            {d.error && <div className="error">{d.error}</div>}
            <div className="pk-mode">
                <div className="sb-seg"><button className={tampil === 'papan' ? 'on' : ''} onClick={() => setTampil('papan')}>Papan</button><button className={tampil === 'kinerja' ? 'on' : ''} onClick={() => setTampil('kinerja')}>Kinerja & HR</button><button className={tampil === 'model' ? 'on' : ''} onClick={() => setTampil('model')}>Model AI</button><button className={tampil === 'gotong' ? 'on' : ''} onClick={() => setTampil('gotong')}>Gotong royong</button></div>
                {tunggu.length > 0 && <span className="pk-tunggu"><Ikon e="🔔" /> {tunggu.length} usulan tugas menunggu persetujuan Bapak</span>}
            </div>
            {pesan && <div className="fin-alert">{pesan}</div>}
            {tunggu.length > 0 && <Persetujuan list={tunggu} onSelesai={(m) => { setPesan(m); hr.reload(); d.reload(); setTimeout(() => setPesan(''), 6000); }} />}
            {tampil === 'kinerja' && hr.data && <Kinerja h={hr.data} onJalan={(jenis) => jenis === 'muat' ? (setPesan('✓ Hana (HR Officer) ditambahkan. Muncul di kantor dalam ±1 menit.'), void setTimeout(() => hr.reload(), 1500)) : apiPost('/api/kantor/hr/jalankan', { jenis }).then(() => { setPesan(jenis === 'cek' ? 'Cek mingguan dijalankan — Joni akan mengirim hasilnya ke chat pribadi Bapak.' : 'Review HR dijalankan — hasilnya muncul di Grup Kantor & di sini.'); setTimeout(() => hr.reload(), 4000); }).catch((e) => setPesan(String(e.message || e)))} />}
            {tampil === 'model' && <ModelAi />}
            {tampil === 'gotong' && <GotongRoyong />}
            {tampil === 'papan' && <>
            <div className="pk-tab">{KOLOM.map((c) => <button key={c.k} className={kolomHp === c.k ? 'on' : ''} onClick={() => setKolomHp(c.k)}>{c.label} <b>{per[c.k].length}</b></button>)}</div>
            <div className="pk-grid">
                {KOLOM.map((c) => (
                    <section key={c.k} className={`pk-kolom k-${c.k} ${kolomHp === c.k ? 'tampil' : ''}`}>
                        <div className="pk-kh"><b>{c.label}</b><span>{per[c.k].length}</span><small>{c.ket}</small></div>
                        <div className="pk-isi">{isiKolom(c.k)}</div>
                    </section>
                ))}
            </div>
            </>}
        </div>
    );
}

/** Usulan tugas dari Joni untuk AI yang menganggur — baru dikirim setelah Pak Rico setuju. */
function Persetujuan({ list, onSelesai }: { list: Usulan[]; onSelesai: (m: string) => void }) {
    const [ubah, setUbah] = useState<Record<string, { judul: string; isi: string }>>({});
    const [sibuk, setSibuk] = useState('');
    const putus = (u: Usulan, aksi: 'setuju' | 'tolak') => {
        setSibuk(u.id);
        apiPost(`/api/kantor/hr/usulan/${u.id}`, { aksi, ...(ubah[u.id] || {}) }).then(() => onSelesai(aksi === 'setuju' ? `✓ Tugas untuk ${u.nama} dikirim.` : `Usulan untuk ${u.nama} ditolak.`)).catch((e) => onSelesai(String(e.message || e))).finally(() => setSibuk(''));
    };
    return (
        <div className="pk-setuju">
            {list.map((u) => {
                const e = ubah[u.id];
                return (
                    <div key={u.id} className="pk-usul">
                        <div className="pk-atas"><span className="pk-av" style={{ background: warna(u.ai) }}>{u.nama.slice(0, 1).toUpperCase()}</span><span className="pk-nama">Untuk {u.nama}</span><span className="pk-sumber">usulan Joni · {lalu(u.dibuat)}</span></div>
                        {e ? (<>
                            <input value={e.judul} maxLength={120} onChange={(x) => setUbah({ ...ubah, [u.id]: { ...e, judul: x.target.value } })} aria-label="Judul tugas" />
                            <textarea value={e.isi} rows={3} maxLength={600} onChange={(x) => setUbah({ ...ubah, [u.id]: { ...e, isi: x.target.value } })} aria-label="Isi tugas" />
                        </>) : (<><div className="pk-judul">{u.judul}</div><div className="pk-detail">{u.isi}</div></>)}
                        <small className="pk-alasan">Alasan: {u.alasan}</small>
                        <div className="pk-aksi">
                            <button className="btn small primary" disabled={sibuk === u.id} onClick={() => putus(u, 'setuju')}>✓ Setujui & kirim</button>
                            {!e && <button className="btn small" onClick={() => setUbah({ ...ubah, [u.id]: { judul: u.judul, isi: u.isi } })}><Ikon e="✏" /> Ubah dulu</button>}
                            <button className="btn small" disabled={sibuk === u.id} onClick={() => putus(u, 'tolak')}>Tolak</button>
                        </div>
                    </div>
                );
            })}
        </div>
    );
}

/** Perbandingan kinerja tiap AI + review HR terakhir. */
function Kinerja({ h, onJalan }: { h: HrData; onJalan: (jenis: 'review' | 'cek' | 'muat') => void }) {
    const maks = Math.max(1, ...h.stat.map((s) => s.selesai));
    const r = h.review[0];
    return (
        <div className="pk-kinerja">
            <section className="pk-kotak">
                <div className="pk-kh2"><b>Perbandingan {h.hari} hari terakhir</b><small>dihitung dari Papan kerja — angka pasti, bukan penilaian AI</small></div>
                <div className="pk-tabel">
                    {h.stat.map((s) => (
                        <div key={s.id} className={`pk-baris ${s.menganggur ? 'ngg' : ''}`}>
                            <span className="pk-rk">{s.peringkat}</span>
                            <span className="pk-av" style={{ background: warna(s.id) }}>{s.nama.slice(0, 1).toUpperCase()}</span>
                            <div className="pk-siapa"><b>{s.nama}</b><small>{s.peran || s.id}</small></div>
                            <div className="pk-batang"><i style={{ width: `${(s.selesai / maks) * 100}%` }} /></div>
                            <div className="pk-angka"><b>{s.selesai}</b> selesai{s.gagal > 0 && <em> · {s.gagal} gagal</em>}{s.proses + s.todo > 0 && <span> · {s.proses + s.todo} berjalan/antre</span>}</div>
                            <div className="pk-ket">{s.menganggur ? <em className="pk-gagal">menganggur 7 hari</em> : s.terakhir ? `terakhir ${lalu(s.terakhir)}` : 'belum ada catatan'}</div>
                        </div>
                    ))}
                </div>
                <small className="pk-alasan">"Menganggur" = 7 hari tidak menyelesaikan apa pun dan tidak sedang mengerjakan atau antre apa pun. Tiap Senin Joni mengecek; kalau ada yang menganggur, dia mengusulkan tugas dan meminta persetujuan Bapak lewat chat pribadi.</small>
            </section>
            <section className="pk-kotak">
                <div className="pk-kh2"><b>Review HR Officer</b><small>tiap {h.hari} hari · berikutnya ±{new Date(h.reviewBerikut).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', timeZone: 'Asia/Jakarta' })}</small></div>
                {!h.adaHr && <div className="hz-bukti">ℹ️ <span>AI "HR Officer" (Hana) belum ada di kantor — sementara review ditulis otak AI kantor. <button className="btn small primary" onClick={() => apiPost<{ pesan: string }>('/api/kantor/hr/pasang', {}).then(() => onJalan('muat')).catch((e) => alert(String(e.message || e)))}>Tambahkan Hana ke kantor</button></span></div>}
                {r ? <><div className="pk-review">{r.teks}</div><small className="pk-alasan">{r.oleh} · {new Date(r.at).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' })}</small></> : <div className="pk-kosong">Belum ada review. Review pertama berjalan otomatis setelah ada data ±seminggu.</div>}
                <div className="pk-aksi">
                    <button className="btn small" disabled={!!h.sibuk} onClick={() => onJalan('review')}>{h.sibuk === 'review' ? 'Sedang direview…' : 'Jalankan review sekarang'}</button>
                    <button className="btn small" disabled={!!h.sibuk} onClick={() => onJalan('cek')}>{h.sibuk === 'cek' ? 'Sedang dicek…' : 'Cek siapa menganggur'}</button>
                </div>
            </section>
        </div>
    );
}

interface Hit { n: number; masuk: number; keluar: number; gagal: number }
interface ModelData {
    opsi: Array<{ id: string; label: string; model: string; biaya: 'gratis' | 'berbayar'; batasHari: number; alat: boolean; ket: string; ada: boolean; hariIni: Hit; minggu: Hit }>;
    anggota: Array<{ id: string; nama: string; peran: string; atur: { opsi: string; oleh: 'awal' | 'hr' | 'rico'; alasan: string; at: number; kunci: boolean }; hariIni: number; minggu: Hit }>;
    review: { at: number; teks: string; ubah: Array<{ ai: string; dari: string; ke: string; alasan: string }> } | null; sibuk: boolean;
    berat?: { model: string; perHari: number; terpakai: number };
}
const OLEH: Record<string, string> = { awal: 'pembagian awal', hr: 'diatur HR', rico: 'dipilih Bapak' };
/** Model AI tiap anggota + pemakaian kuota hari ini. HR menata ulang tiap Senin (hanya opsi gratis); Bapak bisa mengunci pilihan. */
function ModelAi() {
    const m = useApi<ModelData>('/api/kantor/model', 30_000);
    const [pesan, setPesan] = useState('');
    const atur = async (ai: string, opsi: string) => { try { await apiPost('/api/kantor/model/atur', { ai, opsi }); setPesan('Tersimpan & dikunci — HR tidak akan mengubahnya.'); m.reload(); } catch (e: any) { setPesan(String(e.message || e)); } };
    const lepas = async (ai: string) => { try { await apiPost('/api/kantor/model/atur', { ai, lepas: true }); m.reload(); } catch (e: any) { setPesan(String(e.message || e)); } };
    const review = async () => { try { await apiPost('/api/kantor/model/review', {}); setPesan('Hana sedang menata ulang model — hasilnya muncul di Grup Kantor & di sini.'); setTimeout(() => m.reload(), 8000); } catch (e: any) { setPesan(String(e.message || e)); } };
    if (!m.data) return <div className="fin-empty">{m.error || 'Memuat…'}</div>;
    const tok = (h: Hit) => Math.round((h.masuk + h.keluar) / 4);
    const ribu = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(n >= 10000 ? 0 : 1)} rb` : String(n));
    return (
        <div className="md-wrap">
            {pesan && <div className="fin-alert">{pesan}</div>}
            <OtakFreellm />
            <PrioritasModel />
            <OtakClaude />
            <SumberPembaruan />
            <KunciGratis />
            <section className="pk-kotak">
                <div className="pk-kh2"><b>Kuota model hari ini</b><small>Tugas teks (ringkasan, JSON, Reels) didahulukan ke FreeLLM supaya bebannya tersebar ke banyak penyedia gratis. Penuh → otomatis pindah ke opsi gratis lain.</small></div>
                <div className="md-opsi">
                    {m.data.opsi.map((o) => {
                        const pct = Math.min(100, Math.round((o.hariIni.n / o.batasHari) * 100));
                        return (
                            <div key={o.id} className={`md-o ${o.ada ? '' : 'mati'}`}>
                                <div className="md-o-h"><b>{o.label}</b><span className={`md-biaya ${o.biaya}`}>{o.biaya}</span></div>
                                <small>{o.ada ? o.model : 'Kunci API belum ada di server'}</small>
                                <div className="md-bar"><i style={{ width: `${pct}%`, background: pct > 85 ? 'var(--bad)' : pct > 60 ? 'var(--warn)' : 'var(--good)' }} /></div>
                                <small>{o.hariIni.n} / {o.batasHari} panggilan hari ini · 7 hari: {o.minggu.n} (~{ribu(tok(o.minggu))} token){o.minggu.gagal ? ` · ${o.minggu.gagal} gagal` : ''}</small>
                            </div>
                        );
                    })}
                    {m.data.berat && (
                        <div className="md-o">
                            <div className="md-o-h"><b>Model tugas berat</b><span className="md-biaya berbayar">berbayar</span></div>
                            <small>{m.data.berat.model}</small>
                            <div className="md-bar"><i style={{ width: `${Math.min(100, Math.round((m.data.berat.terpakai / Math.max(1, m.data.berat.perHari)) * 100))}%`, background: 'var(--warn)' }} /></div>
                            <small>{m.data.berat.terpakai} / {m.data.berat.perHari} hari ini · hanya untuk tugas yang Joni tandai berat, tidak pernah dipakai otomatis untuk tugas rutin.</small>
                        </div>
                    )}
                </div>
            </section>
            <section className="pk-kotak">
                <div className="pk-kh2"><b>Model tiap anggota</b><small>Ingatan & SOUL tiap AI tersimpan di VPS dan selalu dibawa, apa pun modelnya. Chat dan tugas yang butuh alat tetap lewat Hermes.</small></div>
                <div className="md-tabel">
                    {m.data.anggota.map((a) => (
                        <div key={a.id} className="md-baris">
                            <div className="md-siapa"><b>{a.nama}</b><small>{a.peran || a.id}</small></div>
                            <select value={a.atur.opsi} onChange={(e) => atur(a.id, e.target.value)} aria-label={`Model untuk ${a.nama}`}>
                                {m.data!.opsi.filter((o) => o.ada || o.id === a.atur.opsi).map((o) => <option key={o.id} value={o.id}>{o.label}{o.biaya === 'berbayar' ? ' (berbayar)' : ''}</option>)}
                            </select>
                            <small className="md-oleh">{a.atur.kunci ? <><Ikon e="🔒" /> dipilih Bapak · <button onClick={() => lepas(a.id)}>serahkan ke HR</button></> : OLEH[a.atur.oleh]}{a.atur.alasan && !a.atur.kunci ? ` — ${a.atur.alasan}` : ''}</small>
                            <small className="md-pakai">{a.hariIni} hari ini · {a.minggu.n} / 7 hari</small>
                        </div>
                    ))}
                </div>
            </section>
            <section className="pk-kotak">
                <div className="pk-kh2"><b>Penataan oleh HR</b><small>Tiap Senin 10.00 WIB Hana memindahkan anggota antar opsi gratis sesuai beban kerja. Opsi berbayar hanya bisa dipilih Bapak.</small></div>
                {m.data.review ? <div className="md-review"><p>{m.data.review.teks || 'Pembagian sudah seimbang.'}</p>{m.data.review.ubah.map((u, i) => <small key={i}>{m.data!.anggota.find((x) => x.id === u.ai)?.nama || u.ai}: {u.dari} → {u.ke} ({u.alasan})</small>)}<small>{new Date(m.data.review.at).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })}</small></div> : <div className="fin-empty">Belum pernah ditata.</div>}
                <button className="btn" disabled={m.data.sibuk} onClick={review}>{m.data.sibuk ? 'Hana sedang menata…' : 'Minta Hana menata sekarang'}</button>
            </section>
        </div>
    );
}

interface GotongData { baris: Array<{ fitur: string; ikon: string; ai: string; nama: string; tugas: string; jadwal: string; profil: boolean; terakhir: { at: number; status: string; judul: string } | null }>; tanpaRutin: string[] }
/** Peta gotong royong: tiap fitur dikerjakan bersama beberapa AI, lengkap dengan kapan terakhir dikerjakan. */
function GotongRoyong() {
    const g = useApi<GotongData>('/api/kantor/gotong', 60_000);
    const [pesan, setPesan] = useState('');
    const jalankan = async (jenis: string, label: string) => { try { await apiPost('/api/kantor/rutin/jalankan', { jenis }); setPesan(`${label} mulai dikerjakan — lihat tab Papan kerja.`); } catch (e: any) { setPesan(String(e.message || e)); } };
    if (!g.data) return <div className="fin-empty">{g.error || 'Memuat…'}</div>;
    const per = new Map<string, GotongData['baris']>(); for (const b of g.data.baris) per.set(b.fitur, [...(per.get(b.fitur) || []), b]);
    const kapan = (t: number) => { const h = Math.floor((Date.now() - t) / 86400_000); return h <= 0 ? 'hari ini' : h === 1 ? 'kemarin' : `${h} hari lalu`; };
    return (
        <div className="md-wrap">
            {pesan && <div className="fin-alert">{pesan}</div>}
            <div className="pk-kh2"><b>Siapa menyumbang di tiap fitur</b><small>Setiap fitur dikerjakan bersama lintas divisi. "Belum pernah" berarti jadwalnya belum tiba sejak fitur ini dipasang.</small></div>
            {[...per.entries()].map(([f, rows]) => (
                <section key={f} className="pk-kotak">
                    <div className="pk-kh2"><b>{rows[0].ikon} {f}</b><small>{new Set(rows.map((r) => r.ai)).size} AI</small></div>
                    <div className="md-tabel">
                        {rows.map((r, i) => (
                            <div key={i} className="gr-baris">
                                <div className="md-siapa"><b>{r.nama}</b><small>{r.profil ? r.ai : `${r.ai} · otak cadangan`}</small></div>
                                <span>{r.tugas}</span>
                                <small className="md-oleh">{r.jadwal}</small>
                                <small className={`gr-st ${r.terakhir?.status || 'belum'}`}>{r.terakhir ? `${r.terakhir.status === 'gagal' ? '⚠️ gagal' : r.terakhir.status === 'selesai' ? '✓' : '…'} ${kapan(r.terakhir.at)}` : 'belum pernah'}</small>
                            </div>
                        ))}
                    </div>
                </section>
            ))}
            {!!g.data.tanpaRutin.length && <div className="fin-alert">Belum punya tugas rutin: {g.data.tanpaRutin.join(', ')}</div>}
            <section className="pk-kotak">
                <div className="pk-kh2"><b>Jalankan sekarang</b><small>Untuk mencoba tanpa menunggu jadwal.</small></div>
                <div className="gr-aksi">
                    <button className="btn" onClick={() => jalankan('trading', 'Trading mingguan')}>Trading mingguan</button>
                    <button className="btn" onClick={() => jalankan('ringkasMinggu', 'Ringkasan minggu')}>Ringkasan minggu</button>
                    <button className="btn" onClick={() => jalankan('ideKonten', 'Ide konten dari berita')}>Ide konten dari berita</button>
                    <button className="btn" onClick={() => jalankan('berkas', 'Laporan Berkas')}>Laporan Berkas</button>
                    <button className="btn" onClick={() => jalankan('rekapBulan', 'Rekap bulanan')}>Rekap bulanan</button>
                </div>
            </section>
        </div>
    );
}

/** Otak chat semua AI lewat FreeLLM: beban chat tidak lagi bertumpu pada kunci OpenRouter/Gemini Bapak. Model lama tetap jadi cadangan. */
function OtakFreellm() {
    const o = useApi<{ nyala: boolean; at: number; hasil: string; sibuk: boolean; siap: boolean }>('/api/kantor/freellm/otak', 30_000);
    const f = useApi<{ jalan: boolean; model: number | null; pesan: string }>('/api/kantor/freellm', 60_000);
    const [proses, setProses] = useState(false);
    const [pesan, setPesan] = useState('');
    const ubah = async (nyala: boolean) => {
        if (!nyala && !(await konfirmasi('Kembalikan otak chat semua AI ke model sebelumnya (kunci API Bapak)?', { ok: 'Kembalikan' }))) return;
        setProses(true); setPesan('');
        try { await apiPost('/api/kantor/freellm/otak', { nyala }); setPesan(nyala ? 'Selesai. Chat berikutnya sudah lewat FreeLLM.' : 'Dikembalikan ke pengaturan semula.'); o.reload(); }
        catch (e: any) { setPesan(String(e.message || e)); } finally { setProses(false); }
    };
    const nyala = !!o.data?.nyala;
    return (
        <section className="pk-kotak of">
            <div className="of-h">
                <div className="pk-kh2"><b>Otak chat semua AI</b><small>{nyala
                    ? 'Lewat FreeLLM: beban dibagi ke banyak penyedia gratis, termasuk yang tanpa kunci. Kalau FreeLLM gagal, AI otomatis memakai model lama.'
                    : 'Sekarang chat memakai model di pengaturan Hermes (kunci OpenRouter/Gemini Bapak). Pindahkan ke FreeLLM supaya kunci Bapak jadi cadangan saja.'}</small></div>
                <button className={`btn ${nyala ? '' : 'primary'}`} disabled={proses || o.data?.sibuk || (!nyala && !o.data?.siap)} onClick={() => ubah(!nyala)}>
                    {proses ? 'Mengatur…' : nyala ? 'Kembalikan' : 'Pakai FreeLLM'}
                </button>
            </div>
            <div className="of-status">
                <span className={`of-titik ${f.data?.jalan ? 'ok' : ''}`} aria-hidden />
                <small>{f.data ? (f.data.jalan ? `FreeLLM jalan · ${f.data.model ?? '?'} model tersedia` : `FreeLLM: ${f.data.pesan}`) : 'Memeriksa FreeLLM…'}{nyala && o.data?.at ? ` · aktif sejak ${new Date(o.data.at).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })}` : ''}</small>
            </div>
            {pesan && <small className="of-pesan">{pesan}</small>}
        </section>
    );
}

/** Sumber pembaruan otomatis: repo GitHub (private butuh token baca-saja). Token hanya disimpan setelah uji akses berhasil. */
function SumberPembaruan() {
    const d = useApi<{ repo: string; private: boolean; kedaluwarsa: number | null; gagal: string | null; versi: string | null }>('/api/kantor/pembaruan', 0);
    const [buka, setBuka] = useState(false); const [repo, setRepo] = useState(''); const [token, setToken] = useState('');
    const [proses, setProses] = useState(false); const [pesan, setPesan] = useState<{ ok: boolean; t: string } | null>(null);
    if (!d.data) return null;
    const x = d.data;
    const sisa = x.kedaluwarsa ? Math.ceil((x.kedaluwarsa - Date.now()) / 86400_000) : null;
    const jalan = async (simpan: boolean) => {
        setProses(true); setPesan(null);
        try {
            const r = await apiPost<{ versi: string; kedaluwarsa: string | null }>('/api/kantor/pembaruan/cek', { repo: repo.trim() || x.repo, token: token.trim(), simpan });
            setPesan({ ok: true, t: simpan ? `Tersimpan. VPS sekarang mengambil pembaruan dari ${repo.trim() || x.repo}.` : `Akses berhasil: rilis terbaru ${r.versi} terbaca dan paketnya bisa diunduh${r.kedaluwarsa ? ` · token berlaku sampai ${r.kedaluwarsa.slice(0, 10)}` : ''}. Tekan Simpan untuk memakai.` });
            if (simpan) { setToken(''); setBuka(false); d.reload(); }
        } catch (e: any) { setPesan({ ok: false, t: String(e.message || e) }); } finally { setProses(false); }
    };
    return (
        <section className="pk-kotak">
            <div className="pk-kh2"><b>Sumber pembaruan (GitHub)</b><small>Dari repo inilah VPS mengambil versi baru tiap 3 menit. Repo private butuh token baca-saja milik Bapak.</small></div>
            <div className="kn-stat">
                <div><small>Repo</small><b className="mono">{x.repo}</b><span>{x.private ? 'private · pakai token' : 'publik · tanpa token'}</span></div>
                <div><small>Token</small><b>{x.private ? (sisa != null ? (sisa > 0 ? `${sisa} hari lagi` : 'kedaluwarsa') : 'tersimpan') : '–'}</b><span>{x.gagal ? `gagal mengambil update ${x.gagal}` : 'diingatkan 14 hari sebelum habis'}</span></div>
            </div>
            {!buka ? <div className="hc-aksi"><button className="btn" onClick={() => { setBuka(true); setRepo(x.repo); }}>{x.private ? 'Ganti token / repo' : 'Pakai repo private'}</button>{x.private && <button className="btn" onClick={async () => { try { await apiPost('/api/kantor/pembaruan/kembali', {}); d.reload(); } catch { /* */ } }}>Kembali ke repo publik</button>}</div> : (
                <div className="hc-form">
                    <label>Repo (pemilik/nama)<input className="input mono" value={repo} onChange={(e) => setRepo(e.target.value)} placeholder="MayoChup/kantor-rico" /></label>
                    <label>Token baca-saja (fine-grained, Contents: Read-only){x.private ? ' — kosongkan untuk tetap memakai token lama' : ''}<input className="input mono" type="password" autoComplete="off" value={token} onChange={(e) => setToken(e.target.value)} placeholder="github_pat_…" /></label>
                    <small className="pm-cat">Token disimpan hanya di VPS (berkas terkunci), tidak pernah ditampilkan lagi dan tidak dibaca AI. Jangan kirim token lewat chat.</small>
                    <div className="hc-aksi"><button className="btn" onClick={() => { setBuka(false); setPesan(null); }}>Batal</button><button className="btn" disabled={proses} onClick={() => void jalan(false)}>Cek akses</button><button className="btn primary" disabled={proses} onClick={() => void jalan(true)}>Cek & simpan</button></div>
                </div>
            )}
            {pesan && <small className={pesan.ok ? 'pm-ok' : 'pm-gagal'}>{pesan.t}</small>}
        </section>
    );
}

/** Prioritas model FreeLLM: AI terpintar dulu (bawaan), lalu turun otomatis kalau kena limit; atau urutan pilihan Bapak. */
type ModeP = 'pintar' | 'seimbang' | 'cepat' | 'stabil' | 'urutan';
interface ModelF { id: string; nama: string; penyedia: string; status: string; konteks: number | null }
const MODE_P: Array<[ModeP, string, string]> = [
    ['pintar', 'Pintar dulu', 'Model terpintar yang sedang sehat dipakai duluan; kena limit → turun ke yang berikutnya.'],
    ['seimbang', 'Seimbang', 'Campuran paling jarang gagal, kecepatan, dan kepintaran.'],
    ['cepat', 'Cepat dulu', 'Model tercepat didahulukan — cocok kalau balasan terasa lambat.'],
    ['stabil', 'Paling stabil', 'Model yang paling jarang gagal didahulukan.'],
    ['urutan', 'Urutan saya', 'Bapak menyusun sendiri; sesudah urutan habis tetap jatuh ke "Pintar dulu".']
];
function PrioritasModel() {
    const d = useApi<{ prioritas: { mode: ModeP; urutan: string[]; tanpaLatih: boolean }; siap: boolean; otak: boolean; model: ModelF[]; pakai: Array<{ penyedia: string; model: string; ok: number; gagal: number }> }>('/api/kantor/freellm/prioritas', 60_000);
    const [draf, setDraf] = useState<{ mode: ModeP; urutan: string[]; tanpaLatih: boolean } | null>(null);
    const [tambah, setTambah] = useState('');
    const [proses, setProses] = useState(false);
    const [pesan, setPesan] = useState<{ ok: boolean; t: string } | null>(null);
    if (!d.data) return null;
    const p = draf || d.data.prioritas;
    const ubah = (x: Partial<typeof p>) => setDraf({ ...p, ...x });
    const berubah = !!draf && JSON.stringify(draf) !== JSON.stringify(d.data.prioritas);
    const info = (id: string) => d.data!.model.find((m) => m.id === id);
    const label = (st?: string) => (st === 'ready' ? 'siap' : st === 'exhausted' ? 'sedang limit' : st === 'needsKey' ? 'perlu kunci' : '?');
    const geser = (i: number, k: number) => { const u = [...p.urutan]; const j = i + k; if (j < 0 || j >= u.length) return; [u[i], u[j]] = [u[j], u[i]]; ubah({ urutan: u }); };
    const simpan = async () => {
        setProses(true); setPesan(null);
        try { await apiPost('/api/kantor/freellm/prioritas', p); setDraf(null); setPesan({ ok: true, t: 'Tersimpan. FreeLLM memuat ulang ±10 detik.' }); d.reload(); }
        catch (e: any) { setPesan({ ok: false, t: String(e.message || e) }); } finally { setProses(false); }
    };
    const siap = d.data.model.filter((m) => m.status !== 'needsKey' && !p.urutan.includes(m.id));
    const total = d.data.pakai.reduce((a, b) => a + b.ok + b.gagal, 0);
    return (
        <section className="pk-kotak pm">
            <div className="pk-kh2"><b>Prioritas model AI</b><small>Berlaku untuk semua AI yang lewat FreeLLM: otak chat Hermes, tugas teks, dan pembaca gambar. Selalu otomatis pindah kalau satu model kena limit.</small></div>
            <div className="pm-mode" role="radiogroup" aria-label="Mode prioritas">
                {MODE_P.map(([k, l, ket]) => (
                    <button key={k} type="button" role="radio" aria-checked={p.mode === k} className={p.mode === k ? 'on' : ''} onClick={() => ubah({ mode: k })}>
                        <b>{l}{k === 'pintar' ? ' · disarankan' : ''}</b><small>{ket}</small>
                    </button>
                ))}
            </div>
            {p.mode === 'urutan' && (
                <div className="pm-urutan">
                    <ol>{p.urutan.map((id, i) => { const m = info(id); return (
                        <li key={id}><span className="pm-no">{i + 1}</span><div><b>{m?.nama || id}</b><small>{m?.penyedia || '—'} · <span className={`pm-st ${m?.status || ''}`}>{label(m?.status)}</span></small></div>
                            <button className="btn small" onClick={() => geser(i, -1)} disabled={!i} aria-label="Naikkan">↑</button><button className="btn small" onClick={() => geser(i, 1)} disabled={i === p.urutan.length - 1} aria-label="Turunkan">↓</button><button className="btn small" onClick={() => ubah({ urutan: p.urutan.filter((x) => x !== id) })} aria-label="Hapus">×</button></li>); })}
                        <li className="pm-akhir"><span className="pm-no">∞</span><div><b>Pintar dulu (otomatis)</b><small>jaring terakhir kalau semua di atas limit</small></div></li>
                    </ol>
                    <div className="pm-tambah">
                        <select className="input" value={tambah} onChange={(e) => setTambah(e.target.value)} aria-label="Pilih model">
                            <option value="">Tambah model…</option>
                            {siap.map((m) => <option key={m.id} value={m.id}>{m.nama} — {m.penyedia}{m.status === 'exhausted' ? ' (sedang limit)' : ''}</option>)}
                        </select>
                        <button className="btn small" disabled={!tambah || p.urutan.length >= 20} onClick={() => { ubah({ urutan: [...p.urutan, tambah] }); setTambah(''); }}>Tambah</button>
                    </div>
                    <small className="pm-cat">Daftar diurutkan FreeLLM dari yang terpintar. Model "perlu kunci" tidak ditampilkan — tambahkan kuncinya dulu di "Kunci gratis tambahan".{d.data.otak ? '' : ' Otak chat belum lewat FreeLLM, jadi urutan ini baru dipakai tugas teks.'}</small>
                </div>
            )}
            <label className="pm-latih"><input type="checkbox" checked={p.tanpaLatih} onChange={(e) => ubah({ tanpaLatih: e.target.checked })} /> <span>Jangan pakai penyedia yang bisa melatih AI-nya dari prompt kita <small>(mis. Kilo Gateway)</small></span></label>
            <div className="hc-aksi">{pesan && <small className={pesan.ok ? 'pm-ok' : 'pm-gagal'}>{pesan.t}</small>}{berubah && <button className="btn" onClick={() => setDraf(null)}>Batal</button>}<button className="btn primary" disabled={!berubah || proses} onClick={() => void simpan()}>{proses ? 'Menyimpan…' : 'Simpan'}</button></div>
            {total > 0 && <details className="hc-det"><summary>Model yang benar-benar menjawab (24 jam) <small>{total.toLocaleString('id-ID')} permintaan</small></summary>
                <ul className="pm-pakai">{d.data.pakai.slice(0, 12).map((x) => <li key={`${x.penyedia}/${x.model}`}><span>{x.model}</span><small>{x.penyedia}</small><i style={{ width: `${Math.max(3, ((x.ok + x.gagal) / total) * 100)}%` }} /><b>{x.ok}{x.gagal ? <em> · {x.gagal} gagal</em> : null}</b></li>)}</ul></details>}
        </section>
    );
}

/** Kunci API gratis tambahan: ditempel di sini, disimpan di VPS, tidak pernah ditampilkan lagi. Makin banyak kunci, makin lega kuotanya. */
function KunciGratis() {
    const k = useApi<{ kunci: Array<{ nama: string; label: string; daftar: string; visi: boolean; ada: boolean }> }>('/api/kantor/kunci', 0);
    const [buka, setBuka] = useState<string | null>(null);
    const [nilai, setNilai] = useState('');
    const [proses, setProses] = useState(false);
    const [pesan, setPesan] = useState<{ ok: boolean; t: string } | null>(null);
    const simpan = async (nama: string, label: string) => {
        setProses(true); setPesan(null);
        try { await apiPost('/api/kantor/kunci', { nama, nilai }); setNilai(''); setBuka(null); setPesan({ ok: true, t: `Kunci ${label} tersimpan. FreeLLM memuat ulang ±10 detik.` }); k.reload(); }
        catch (e: any) { setPesan({ ok: false, t: String(e.message || e) }); } finally { setProses(false); }
    };
    if (!k.data) return null;
    const visiAda = k.data.kunci.filter((x) => x.visi && x.ada).length;
    return (
        <section className="pk-kotak">
            <div className="pk-kh2"><b>Kunci gratis tambahan</b><small>Daftar gratis di penyedia, salin kuncinya, tempel di sini. Kunci disimpan di VPS dan tidak pernah ditampilkan lagi. {visiAda ? `${visiAda} penyedia pembaca gambar sudah terpasang.` : 'Belum ada penyedia pembaca gambar selain kunci lama Bapak.'}</small></div>
            <div className="kg-daftar">
                {k.data.kunci.map((x) => (
                    <div key={x.nama} className="kg-baris">
                        <div className="kg-info"><b>{x.label}</b><small>{x.visi ? 'Teks & gambar' : 'Teks'} · {x.ada ? 'terpasang' : 'belum ada'}</small></div>
                        {buka === x.nama ? (
                            <form className="kg-isi" onSubmit={(e) => { e.preventDefault(); if (nilai.trim()) void simpan(x.nama, x.label); }}>
                                <input type="password" autoComplete="off" autoFocus value={nilai} onChange={(e) => setNilai(e.target.value)} placeholder={`Tempel kunci ${x.label}`} aria-label={`Kunci ${x.label}`} />
                                <button className="btn primary small" disabled={proses || !nilai.trim()}>{proses ? 'Menyimpan…' : 'Simpan'}</button>
                                <button type="button" className="btn small" onClick={() => { setBuka(null); setNilai(''); }}>Batal</button>
                            </form>
                        ) : (
                            <div className="kg-aksi">
                                {!x.ada && <a href={x.daftar} target="_blank" rel="noreferrer">Ambil kunci</a>}
                                <button className="btn small" onClick={() => { setBuka(x.nama); setNilai(''); setPesan(null); }}>{x.ada ? 'Ganti' : 'Tempel'}</button>
                            </div>
                        )}
                    </div>
                ))}
            </div>
            {pesan && <small className={pesan.ok ? 'of-pesan' : 'pesan-salah'} role={pesan.ok ? 'status' : 'alert'}>{pesan.t}</small>}
        </section>
    );
}

/** Otak utama tim konten: Claude dari langganan Pro — status login, mode jatah, pemakaian per 5 jam & per minggu. */
function OtakClaude() {
    const r = useApi<{ terpasang: boolean; perluLogin: boolean; aktif: boolean; tugasBulan: number; galat: string; galatAt: number; mode: 'hemat' | 'normal' | 'maksimal'; tugas5Jam: number; batas5Jam: number | null; tugasMinggu: number; batasMinggu: number | null; limitSampai: number }>('/api/kantor/claude-langganan', 60_000);
    const [kirim, setKirim] = useState(false);
    const d = r.data; if (!d) return null;
    const siap = d.terpasang && !d.perluLogin;
    const jam = (t: number) => new Date(t).toLocaleString('id-ID', { weekday: 'short', hour: '2-digit', minute: '2-digit' });
    const MODE: Array<['hemat' | 'normal' | 'maksimal', string, string]> = [
        ['hemat', 'Hemat', 'Kantor maks 6 tugas per 5 jam — sisa langganan hampir semua untuk Bapak.'],
        ['normal', 'Normal', 'Kantor maks 15 tugas per 5 jam & 140 per minggu, lalu pindah ke AI gratis.'],
        ['maksimal', 'Maksimal', 'Kantor pakai terus sampai Claude sendiri bilang limit. Bisa bentrok kalau Bapak sedang memakai Claude.']
    ];
    return (
        <section className="pk-kotak of">
            <div className="pk-kh2"><b>Otak utama tim konten: Claude (langganan Pro)</b><small>Dipakai untuk riset, ide, cek fakta, naskah & strategi. Kalau jatah kantor terpakai atau Claude sedang limit, tugas pindah ke AI tim / AI gratis — tidak ada biaya per pakai.</small></div>
            {siap ? (
                <>
                    <div className="oc-mode" role="radiogroup" aria-label="Jatah Claude untuk kantor">
                        {MODE.map(([v, l, ket]) => <button key={v} type="button" role="radio" aria-checked={d.mode === v} className={d.mode === v ? 'on' : ''} disabled={kirim} title={ket}
                            onClick={() => { setKirim(true); apiPost('/api/kantor/claude-langganan/mode', { mode: v }).then(() => r.reload()).finally(() => setKirim(false)); }}>{l}</button>)}
                    </div>
                    <small className="sb-note">{MODE.find((m) => m[0] === d.mode)?.[2]}</small>
                    {d.batas5Jam != null && <div className="oc-meter" role="img" aria-label={`${d.tugas5Jam} dari ${d.batas5Jam} tugas per 5 jam`}><span style={{ width: `${Math.min(100, (d.tugas5Jam / d.batas5Jam) * 100)}%` }} /></div>}
                    <div className="of-status"><span className={`of-titik ${d.aktif ? 'ok' : ''}`} aria-hidden /><small>
                        5 jam terakhir: {d.tugas5Jam}{d.batas5Jam != null ? ` dari ${d.batas5Jam}` : ''} tugas · 7 hari: {d.tugasMinggu}{d.batasMinggu != null ? ` dari ${d.batasMinggu}` : ''} · bulan ini {d.tugasBulan} tugas
                        {d.limitSampai ? ` · Claude sedang limit sampai ${jam(d.limitSampai)}` : !d.aktif ? ' · jatah kantor terpakai, sementara pakai AI tim / gratis' : ''}
                    </small></div>
                    {d.galat && d.galatAt > Date.now() - 86400_000 && <small className="pesan-salah">Gagal terakhir: {d.galat}</small>}
                </>
            ) : (
                <div className="oc-langkah">
                    <small>{d.terpasang ? 'Claude Code sudah terpasang tapi belum login (atau login kedaluwarsa).' : 'Claude Code belum terpasang di VPS.'} Jalankan sekali di terminal VPS (akun ubuntu):</small>
                    <pre>{d.terpasang ? 'sudo -iu kantor\nclaude\n/login' : 'sudo -iu kantor\ncurl -fsSL https://claude.ai/install.sh | bash\nclaude\n/login'}</pre>
                    <small>Pilih login dengan akun Claude (langganan Pro), buka tautan yang muncul di HP, setujui, lalu ketik /exit. Sampai saat itu tim konten memakai AI tim / AI gratis.</small>
                </div>
            )}
        </section>
    );
}
