import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { apiGet, apiPost } from '../../kantor/connection';
import { Ikon } from '../../components/Ikon';
import { RichText } from '../../components/common/RichText';
import { konfirmasi } from '../../components/Konfirmasi';
import { IngatanEditor, SkillKurasi, OtomatisIsi, RiwayatBerkas } from './ChatPlus';

/* Komponen chat ala Hermes: balasan langsung (waktu, aktivitas, teks sementara), profil AI, pustaka berkas bersama, cari pesan. */

export interface LiveInfo { ai: string; nama: string; mulai: number; teks: string; aktivitas: string[]; otak: string }
export interface LampiranP { rel: string; nama: string; ukuran: number; jenis: 'gambar' | 'berkas' }
const durasi = (ms: number) => { const s = Math.max(0, Math.floor(ms / 1000)); return s < 60 ? `${s} dtk` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const ukuran = (n: number) => (n > 1e6 ? `${(n / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1e3))} KB`);
const waktu = (at: number) => new Date(at).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' });

/** Gelembung "sedang bekerja": jam berjalan, aktivitas alat, teks yang sedang ditulis. */
export function LiveBubble({ x, grup, warna }: { x: LiveInfo; grup: boolean; warna: string }) {
    const [, setT] = useState(0);
    useEffect(() => { const t = setInterval(() => setT((n) => n + 1), 1000); return () => clearInterval(t); }, []);
    const [buka, setBuka] = useState(false);
    return (
        <div className="wa-bubble them hc-live">
            <div className="hc-live-k">
                {grup && <b style={{ color: warna }}>{x.nama}</b>}
                <span className="hc-pulse" aria-hidden />
                <span>{x.teks ? 'Menulis' : x.aktivitas.length ? 'Bekerja' : 'Berpikir'} · {durasi(Date.now() - x.mulai)}</span>
                <span className="hc-otak">{x.otak}</span>
            </div>
            {x.aktivitas.length > 0 && (
                <div className="hc-akt">
                    <button type="button" onClick={() => setBuka(!buka)} aria-expanded={buka}>{buka ? '▾' : '▸'} {x.aktivitas.length} aktivitas · <span className="mono">{x.aktivitas[x.aktivitas.length - 1].slice(0, 70)}</span></button>
                    {buka && <ol>{x.aktivitas.map((a, i) => <li key={i} className="mono">{a}</li>)}</ol>}
                </div>
            )}
            {x.teks ? <div className="wa-text"><RichText text={x.teks} /><span className="hc-kursor" aria-hidden /></div> : <span className="dots"><i /><i /><i /></span>}
        </div>
    );
}

/** Pustaka berkas bersama: pilih file yang sudah pernah dikirim (ke AI mana pun) tanpa mengunggah ulang. */
interface ItemP { rel: string; nama: string; ukuran: number; jenis: 'gambar' | 'berkas'; at: number; dariNama: string; ringkas: string }
export function PustakaPanel({ pilih, tutup }: { pilih?: (l: LampiranP) => void; tutup: () => void }) {
    const [q, setQ] = useState(''); const [d, setD] = useState<{ total: number; item: ItemP[] } | null>(null); const [err, setErr] = useState('');
    const [tab, setTab] = useState<'file' | 'riwayat'>('file');
    useEffect(() => { const t = setTimeout(() => apiGet<{ total: number; item: ItemP[] }>(`/api/kantor/pustaka?q=${encodeURIComponent(q)}`).then(setD).catch((e) => setErr(String(e.message || e))), q ? 250 : 0); return () => clearTimeout(t); }, [q]);
    return createPortal(
        <div className="ks-latar" onClick={(e) => e.target === e.currentTarget && tutup()} role="dialog" aria-modal="true" aria-label="Pustaka berkas bersama">
            <div className="hc-panel">
                <div className="hc-panel-k"><div><h3>Pustaka berkas bersama</h3><small>{d ? `${d.total} file` : '…'} · semua AI tahu file ini, tidak perlu unggah ulang</small></div><button className="ks-tutup" onClick={tutup} aria-label="Tutup"><Ikon n="x" /></button></div>
                {!pilih && <div className="sm-sub-tab" role="tablist"><button role="tab" aria-selected={tab === 'file'} className={tab === 'file' ? 'on' : ''} onClick={() => setTab('file')}>File</button><button role="tab" aria-selected={tab === 'riwayat'} className={tab === 'riwayat' ? 'on' : ''} onClick={() => setTab('riwayat')}>Diubah AI (bisa dikembalikan)</button></div>}
                {tab === 'riwayat' ? <RiwayatBerkas /> : <>
                <input className="input" autoFocus placeholder="Cari nama file atau isinya…" value={q} onChange={(e) => setQ(e.target.value)} />
                {err && <div className="error">{err}</div>}
                <div className="hc-pustaka">
                    {d?.item.length === 0 && <p className="sb-note">{q ? 'Tidak ada file yang cocok.' : 'Belum ada file. File yang Bapak kirim di chat mana pun, atau yang dibuat AI, otomatis masuk ke sini.'}</p>}
                    {d?.item.map((x) => (
                        <div key={x.rel} className="hc-file">
                            <span className="hc-file-ico"><Ikon e={x.jenis === 'gambar' ? '🖼' : '📄'} /></span>
                            <div><b>{x.nama}</b><small>{ukuran(x.ukuran)} · {waktu(x.at)} · dari {x.dariNama}</small>{x.ringkas && <p>{x.ringkas.slice(0, 180)}</p>}</div>
                            {pilih && <button className="btn small" onClick={() => { pilih({ rel: x.rel, nama: x.nama, ukuran: x.ukuran, jenis: x.jenis }); tutup(); }}>Lampirkan</button>}
                        </div>
                    ))}
                </div></>}
            </div>
        </div>,
        document.body
    );
}

/** Hasil cari di semua chat. */
export function CariPesan({ q, buka }: { q: string; buka: (thread: string) => void }) {
    const [h, setH] = useState<Array<{ thread: string; nama: string; id: string; dari: string; teks: string; at: number }> | null>(null);
    const [sesi, setSesi] = useState<Array<{ id: string; thread: string; nama: string; judul: string; ringkas: string; sampai: number }>>([]);
    useEffect(() => { if (q.trim().length < 2) { setH(null); setSesi([]); return; } const t = setTimeout(() => apiGet<{ hasil: any[]; sesi?: any[] }>(`/api/kantor/chat-cari?q=${encodeURIComponent(q.trim())}`).then((d) => { setH(d.hasil); setSesi(d.sesi || []); }).catch(() => setH([])), 300); return () => clearTimeout(t); }, [q]);
    if (!h) return null;
    const k = q.trim().toLowerCase();
    const tandai = (s: string) => { const i = s.toLowerCase().indexOf(k); return i < 0 ? s : <>{s.slice(0, i)}<mark>{s.slice(i, i + k.length)}</mark>{s.slice(i + k.length)}</>; };
    return (
        <div className="hc-cari">
            {sesi.length > 0 && <><div className="hc-cari-k">Sesi yang cocok ({sesi.length})</div>
                {sesi.map((x) => <button key={x.id} className="hc-cari-i" onClick={() => buka(x.thread)}><b>📝 {x.judul}</b><small>{x.nama} · {waktu(x.sampai)}</small><span>{x.ringkas}</span></button>)}</>}
            <div className="hc-cari-k">Pesan yang cocok ({h.length})</div>
            {h.length === 0 && <div className="sb-note" style={{ padding: '6px 14px' }}>Tidak ada pesan yang cocok.</div>}
            {h.map((x) => <button key={`${x.thread}-${x.id}`} className="hc-cari-i" onClick={() => buka(x.thread)}><b>{x.nama}</b><small>{waktu(x.at)}</small><span>{x.dari}: {tandai(x.teks)}</span></button>)}
        </div>
    );
}

/* ── Profil AI: ringkas, otak & model, instruksi khusus, skill buatan Bapak, ingatan, SOUL ── */
interface Skill { slug: string; nama: string; deskripsi: string; isi: string; ubah: number }
interface Profil {
    id: string; nama: string; peran: string; deskripsi: string; soul: string; skillBawaan: string[]; ingatan: Array<{ nama: string; ukuran: number; awal: string }>; modelHermes: string; ada: boolean;
    atur: { instruksi: string; otak: 'hermes' | 'claude' }; skill: Skill[]; claudeAda: boolean;
    modelTeks: { id: string; label: string } | null; opsiTeks: Array<{ id: string; label: string; biaya: string; ada: boolean; ket: string }>;
    rem: { status: string; sebab: string }; kerja: Array<{ judul: string; status: string; at: number }>;
}
type TabP = 'ringkas' | 'instruksi' | 'skill' | 'ingatan' | 'otomatis';
export function ProfilAiPanel({ id, tutup }: { id: string; tutup: () => void }) {
    const [p, setP] = useState<Profil | null>(null); const [err, setErr] = useState(''); const [tab, setTab] = useState<TabP>('ringkas');
    const [instr, setInstr] = useState(''); const [pesan, setPesan] = useState('');
    const [form, setForm] = useState<Partial<Skill> | null>(null);
    const [vSkill, setVSkill] = useState(0);
    const muat = () => apiGet<Profil>(`/api/kantor/ai/${encodeURIComponent(id)}/profil`).then((x) => { setP(x); setInstr(x.atur.instruksi); setVSkill((v) => v + 1); }).catch((e) => setErr(String(e.message || e)));
    useEffect(() => { void muat(); }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
    useEffect(() => { const k = (e: KeyboardEvent) => e.key === 'Escape' && tutup(); addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, []); // eslint-disable-line react-hooks/exhaustive-deps
    const kabar = (m: string) => { setPesan(m); setTimeout(() => setPesan(''), 3000); };
    const atur = async (x: any, m: string) => { try { await apiPost(`/api/kantor/ai/${id}/atur`, x); kabar(m); await muat(); } catch (e: any) { setErr(String(e.message || e)); } };
    const modelTeks = async (opsi: string) => { try { await apiPost('/api/kantor/model/atur', { ai: id, opsi }); kabar('Model tugas teks diganti.'); await muat(); } catch (e: any) { setErr(String(e.message || e)); } };
    const simpanSkill = async () => { try { await apiPost(`/api/kantor/ai/${id}/skill`, form); setForm(null); kabar('Skill disimpan — dipakai mulai pesan berikutnya.'); await muat(); } catch (e: any) { setErr(String(e.message || e)); } };
    const hapusSkill = async (s: Skill) => { if (!(await konfirmasi(`Hapus skill "${s.nama}" dari ${p?.nama}?`))) return; try { await apiPost(`/api/kantor/ai/${id}/skill/${s.slug}/hapus`, {}); kabar('Skill dihapus.'); await muat(); } catch (e: any) { setErr(String(e.message || e)); } };
    return createPortal(
        <div className="ks-latar" onClick={(e) => e.target === e.currentTarget && tutup()} role="dialog" aria-modal="true" aria-label="Profil AI">
            <div className="hc-panel hc-profil">
                <div className="hc-panel-k">
                    <div><h3>{p?.nama || '…'}</h3><small>{p?.peran}{p?.modelHermes ? ` · model Hermes: ${p.modelHermes}` : ''}</small></div>
                    <button className="ks-tutup" onClick={tutup} aria-label="Tutup"><Ikon n="x" /></button>
                </div>
                <div className="sm-sub-tab" role="tablist">{([['ringkas', 'Ringkas'], ['instruksi', 'Instruksi'], ['skill', `Skill${p ? ` (${p.skill.length})` : ''}`], ['ingatan', 'Ingatan'], ['otomatis', 'Jadwal & target']] as Array<[TabP, string]>).map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>)}</div>
                {err && <div className="error">{err}</div>}
                {pesan && <div className="hz-bukti"><span>{pesan}</span></div>}
                {p && tab === 'ringkas' && <div className="hc-isi">
                    {p.deskripsi && <p className="sb-note">{p.deskripsi}</p>}
                    <div className="hc-baris"><div><b>Otak chat</b><small>Hermes memakai alat, skill & ingatan profil. Claude memakai langganan Claude Bapak (lebih pintar, ada batas pemakaian langganan).</small></div>
                        <div className="sm-sub-tab">{(['hermes', 'claude'] as const).map((o) => <button key={o} className={p.atur.otak === o ? 'on' : ''} disabled={o === 'claude' && !p.claudeAda} title={o === 'claude' && !p.claudeAda ? 'Langganan Claude belum tersambung di VPS' : ''} onClick={() => atur({ otak: o }, `Otak chat: ${o === 'claude' ? 'Claude' : 'Hermes'}.`)}>{o === 'claude' ? 'Claude' : 'Hermes'}</button>)}</div></div>
                    <div className="hc-baris"><div><b>Model tugas teks</b><small>Untuk ringkasan, JSON, carousel (tanpa alat). Opsi berbayar hanya bisa dipilih Bapak.</small></div>
                        <select className="input" value={p.modelTeks?.id || 'hermes'} onChange={(e) => void modelTeks(e.target.value)}>{p.opsiTeks.map((o) => <option key={o.id} value={o.id} disabled={!o.ada}>{o.label}{o.biaya === 'berbayar' ? ' · berbayar' : ''}{!o.ada ? ' (belum diatur)' : ''}</option>)}</select></div>
                    <div className="hc-baris"><div><b>Rem otonomi</b><small>{p.rem.sebab || 'Pemakaian token dalam batas.'}</small></div><span className={`hc-st ${p.rem.status}`}>{p.rem.status}</span></div>
                    <b className="hc-sub">Pekerjaan terakhir</b>
                    <ul className="hc-kerja">{p.kerja.map((k, i) => <li key={i}><span className={`hc-st ${k.status}`}>{k.status}</span>{k.judul}<small>{waktu(k.at)}</small></li>)}{!p.kerja.length && <li className="sb-note">Belum ada.</li>}</ul>
                </div>}
                {p && tab === 'instruksi' && <div className="hc-isi">
                    <p className="sb-note">Instruksi ini ditempel di awal SETIAP permintaan ke {p.nama} — chat maupun tugas otomatis. Cocok untuk gaya bahasa, hal yang wajib/terlarang, format laporan.</p>
                    <textarea className="input hc-ta" rows={10} maxLength={4000} value={instr} onChange={(e) => setInstr(e.target.value)} placeholder={`Contoh: Panggil saya Pak Rico. Jawab maksimal 5 kalimat kecuali saya minta detail. Selalu sebut sumber data.`} />
                    <div className="hc-aksi"><small>{instr.length}/4000</small><button className="btn primary" disabled={instr === p.atur.instruksi} onClick={() => atur({ instruksi: instr }, 'Instruksi disimpan.')}>Simpan instruksi</button></div>
                </div>}
                {p && tab === 'skill' && <div className="hc-isi">
                    {!form && <>
                        <p className="sb-note">Skill = resep langkah kerja yang dipakai {p.nama} saat situasinya cocok. Disimpan sebagai skill Hermes asli di profilnya.</p>
                        {p.skill.map((s) => <div key={s.slug} className="hc-skill"><div><b>{s.nama}</b><small>{s.deskripsi}</small></div><button className="btn small" onClick={() => setForm(s)}>Ubah</button><button className="btn small" onClick={() => void hapusSkill(s)}>Hapus</button></div>)}
                        <button className="btn primary" onClick={() => setForm({ nama: '', deskripsi: '', isi: '' })}>＋ Tulis skill baru</button>
                        <SkillKurasi ai={id} versi={vSkill} berubah={() => void muat()} />
                        {p.skillBawaan.length > 0 && <details className="hc-det"><summary>Skill bawaan ({p.skillBawaan.length})</summary><div className="hc-chips" style={{ marginTop: 8 }}>{p.skillBawaan.map((n) => <span key={n}>{n}</span>)}</div></details>}
                    </>}
                    {form && <div className="hc-form">
                        <label>Nama skill<input className="input" value={form.nama || ''} maxLength={64} onChange={(e) => setForm({ ...form, nama: e.target.value })} placeholder="Laporan mingguan omzet" /></label>
                        <label>Kapan dipakai<input className="input" value={form.deskripsi || ''} maxLength={300} onChange={(e) => setForm({ ...form, deskripsi: e.target.value })} placeholder="Saat Bapak minta rekap omzet minggu ini" /></label>
                        <label>Langkah & aturan<textarea className="input hc-ta" rows={10} value={form.isi || ''} onChange={(e) => setForm({ ...form, isi: e.target.value })} placeholder={'1. Ambil file omzet terbaru dari pustaka berkas.\n2. Bandingkan dengan minggu lalu.\n3. Tulis 3 poin + 1 saran.'} /></label>
                        <div className="hc-aksi"><button className="btn" onClick={() => setForm(null)}>Batal</button><button className="btn primary" onClick={() => void simpanSkill()}>Simpan skill</button></div>
                    </div>}
                </div>}
                {p && tab === 'ingatan' && <div className="hc-isi">
                    <IngatanEditor ai={id} nama={p.nama} />
                    {p.ingatan.filter((m) => !/^(MEMORY|USER)\.md$/.test(m.nama)).map((m) => <details key={m.nama} className="hc-det"><summary>{m.nama} <small>{m.ukuran.toLocaleString('id-ID')} karakter</small></summary><p>{m.awal}…</p></details>)}
                    <details className="hc-det"><summary>SOUL.md (kepribadian & aturan dasar — hanya dibaca)</summary><pre className="hc-soul">{p.soul || '(kosong)'}</pre></details>
                </div>}
                {p && tab === 'otomatis' && <OtomatisIsi ai={id} />}
            </div>
        </div>,
        document.body
    );
}
