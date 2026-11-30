import React, { useMemo, useState } from 'react';
import { apiGet, apiPost } from '../../kantor/connection';
import { useApi } from '../../kantor/api';
import { Ikon } from '../../components/Ikon';
import { IkonWarna } from '../../components/IkonWarna';
import { konfirmasi } from '../../components/Konfirmasi';
import { useKembali } from '../../kantor/kembali';
import { DataCrm, Nasabah, Peluang, Proses, TAHAP, TahapPeluang, Avatar, Kosong, Lembar, TombolFoto, sejak, tglPendek, jamDari, hariWib, rpRingkas, teksPesan } from './data';
import { FotoKecil } from './Nasabah';
import { KartuUcapanUsul, DicatatOto } from './Chat';

/* ── Hari ini ───────────────────────────────────────────── */
interface DataHari { janji: Array<{ id: string; judul: string; mulai: string; menit: number; tempat?: string; nama?: string; nasabahId?: string; tempuh: number | null }>; proses: Array<Proses & { nama?: string }>; sapa: Array<{ id: string; nama: string; segmen: string; hChat: number | null; batas: number; foto?: string }>; ultah: Array<{ id: string; nama: string; siapa: string; tgl: string; oto: boolean }>; ucapan: Array<{ id: string; nasabahId: string; ringkas: string; isi: any; nama?: string; jenis: string; dari: string; at: number }>; belumDibalas: Array<{ jid: string; nama: string; teks: string; waktu: number }>; usulan: number; peluangAktif: number; otomatis: Array<{ nasabahId: string; teks: string; at: number }> }
export function HariIni({ d, buka, keChat, ke, muat }: { d: DataCrm; buka: (id: string) => void; keChat: (jid: string) => void; ke: (tab: string) => void; muat?: () => void }) {
    const h = useApi<DataHari>('/api/kantor/crm/hari-ini', 60_000);
    const x = h.data;
    const sekarang = new Date();
    const salam = sekarang.getHours() < 11 ? 'Selamat pagi' : sekarang.getHours() < 15 ? 'Selamat siang' : sekarang.getHours() < 18 ? 'Selamat sore' : 'Selamat malam';
    const AKSES = [
        { ikon: 'ai' as const, label: 'Chat nasabah', badge: x?.belumDibalas.length ? `${x.belumDibalas.length} belum dibalas` : undefined, tab: 'chat' },
        { ikon: 'watchlist' as const, label: 'Nasabah', badge: `${d.nasabah.length} orang`, tab: 'nasabah' },
        { ikon: 'trend' as const, label: 'Pipeline', badge: x?.peluangAktif ? `${x.peluangAktif} peluang` : undefined, tab: 'pipeline' },
        { ikon: 'portofolio' as const, label: 'Proses produk', badge: x?.proses.length ? `${x.proses.length} perlu dikejar` : undefined, tab: 'proses' },
        { ikon: 'recap' as const, label: 'Jadwal', badge: x?.janji.length ? `${x.janji.length} hari ini` : undefined, tab: 'jadwal' },
        { ikon: 'radar' as const, label: 'Peta relasi', tab: 'relasi' },
        { ikon: 'alert' as const, label: 'Event', badge: d.event.length ? `${d.event.length} event` : undefined, tab: 'event' },
        { ikon: 'catat' as const, label: 'Produk', badge: `${d.produk.length} produk`, tab: 'produk' },
    ];
    return (
        <div className="cr-hari">
            <section className="cr-sorot">
                <div>
                    <small>{salam}, Pak Rico</small>
                    <h2>{x ? (x.janji.length ? `${x.janji.length} janji hari ini` : 'Hari ini belum ada janji') : 'Menyiapkan hari ini…'}</h2>
                    <p>{x ? [x.proses.length && `${x.proses.length} proses lewat batas`, x.sapa.length && `${x.sapa.length} nasabah perlu disapa`, x.belumDibalas.length && `${x.belumDibalas.length} chat belum dibalas`].filter(Boolean).join(' · ') || 'Semua beres. Saatnya cari nasabah baru.' : ''}</p>
                </div>
                <IkonWarna n="recap" size={88} />
            </section>
            <section className="sb-card bt-akses">
                <h3>Akses cepat</h3>
                <div className="bt-grid">{AKSES.map((a) => <button key={a.label} onClick={() => ke(a.tab)}><span className="bt-ik"><IkonWarna n={a.ikon} size={40} /></span><b>{a.label}</b>{a.badge ? <small>{a.badge}</small> : <small className="bt-kosong">&nbsp;</small>}</button>)}</div>
            </section>
            <div className="cr-hari-grid">
                <section className="sb-card">
                    <h3 className="cr-h3"><Ikon n="calendar" /> Jadwal hari ini <button className="cr-link" onClick={() => ke('jadwal')}>Semua</button></h3>
                    {x?.janji.length ? <ol className="cr-timeline">{x.janji.map((j) => <li key={j.id}>{j.tempuh != null && <span className="cr-tempuh"><Ikon n="car" /> ±{j.tempuh} menit perjalanan</span>}<button onClick={() => j.nasabahId && buka(j.nasabahId)}><b className="mono">{jamDari(j.mulai)}</b><span><b>{j.judul}</b><small>{j.tempat || ''}</small></span></button></li>)}</ol> : <p className="cr-redup">Tidak ada janji. Lihat daftar "perlu disapa" untuk mengisi hari.</p>}
                </section>
                <section className="sb-card">
                    <h3 className="cr-h3"><Ikon n="message-circle" /> Belum dibalas</h3>
                    {x?.belumDibalas.length ? x.belumDibalas.map((c) => <button key={c.jid} className="cr-baris tipis" onClick={() => keChat(c.jid)}><span className="cr-baris-isi"><b>{c.nama}</b><small>{teksPesan(c.teks)}</small></span><small>{sejak(c.waktu)}</small></button>) : <p className="cr-redup">Semua chat nasabah sudah dibalas.</p>}
                    {!!x?.otomatis.length && <p className="cr-catatan-kecil"><Ikon n="bot" /> {x.otomatis.length} balasan otomatis dalam 24 jam terakhir.</p>}
                </section>
                <section className="sb-card">
                    <h3 className="cr-h3"><Ikon n="hourglass" /> Proses perlu dikejar <button className="cr-link" onClick={() => ke('proses')}>Semua</button></h3>
                    {x?.proses.length ? x.proses.map((p) => <button key={p.id} className="cr-baris tipis telat" onClick={() => buka(p.nasabahId)}><span className="cr-baris-isi"><b>{p.nama} · {p.produk}</b><small>{p.tahapList[p.tahap]} sudah {p.status.hari} hari (batas {p.status.batas})</small></span><Ikon n="chevron-right" /></button>) : <p className="cr-redup">Tidak ada proses yang lewat batas.</p>}
                </section>
                <section className="sb-card">
                    <h3 className="cr-h3"><Ikon n="hand" /> Perlu disapa</h3>
                    {x?.sapa.length ? x.sapa.slice(0, 10).map((s) => <button key={s.id} className="cr-baris tipis" onClick={() => buka(s.id)}><Avatar n={{ nama: s.nama, foto: s.foto, segmen: s.segmen as any }} size={32} /><span className="cr-baris-isi"><b>{s.nama}</b><small>{s.hChat == null ? 'belum pernah di-chat' : `${s.hChat} hari tidak di-chat (target ${s.batas} hari)`}</small></span><Ikon n="chevron-right" /></button>) : <p className="cr-redup">Semua nasabah masih dalam jadwal sapa.</p>}
                </section>
                {!!(d.otoLog || []).length && <section className="sb-card"><DicatatOto log={d.otoLog || []} d={d} muat={() => muat?.()} tampilNama /></section>}
                {!!x?.ucapan.length && (
                    <section className="sb-card">
                        <h3 className="cr-h3"><Ikon n="gift" /> Ucapan siap kirim</h3>
                        {x.ucapan.map((u) => { const n = d.nasabah.find((y) => y.id === u.nasabahId); return n ? <KartuUcapanUsul key={u.id} u={u as any} n={n} muat={() => h.reload()} /> : null; })}
                    </section>
                )}
                {!!x?.ultah.length && (
                    <section className="sb-card">
                        <h3 className="cr-h3"><Ikon n="gift" /> Ulang tahun 7 hari ke depan</h3>
                        {x.ultah.map((u, i) => <button key={i} className="cr-baris tipis" onClick={() => buka(u.id)}><span className="cr-baris-isi"><b>{u.siapa}</b><small>{u.siapa !== u.nama ? `keluarga ${u.nama} · ` : ''}{new Date(`2026-${u.tgl}T12:00:00`).toLocaleDateString('id-ID', { day: 'numeric', month: 'long' })}</small></span><em className={`cr-pil ${u.oto ? 'biru' : ''}`}>{u.oto ? 'otomatis 07.30' : 'draf pagi itu'}</em></button>)}
                    </section>
                )}
            </div>
        </div>
    );
}

/* ── Pipeline ───────────────────────────────────────────── */
export function Pipeline({ d, muat, buka }: { d: DataCrm; muat: () => void; buka: (id: string) => void }) {
    const [form, setForm] = useState<Partial<Peluang> | null>(null);
    const nama = (id: string) => d.nasabah.find((n) => n.id === id)?.nama || '?';
    const aktif = d.peluang.filter((p) => p.tahap !== 'batal');
    const pindah = async (p: Peluang, tahap: TahapPeluang) => { await apiPost('/api/kantor/crm/peluang', { id: p.id, tahap }); muat(); };
    const total = (t: TahapPeluang) => aktif.filter((p) => p.tahap === t).reduce((a, p) => a + (p.nilai || 0), 0);
    return (
        <section className="cr-sec">
            <div className="cr-alat"><p className="cr-redup">Geser kartu dengan tombol ‹ › atau ubah tahapnya. Closing otomatis mencatat produk dimiliki nasabah.</p><button className="btn primary" onClick={() => setForm({ tahap: 'prospek' })}><Ikon n="plus" /> Peluang</button></div>
            <div className="cr-kanban">
                {TAHAP.map((t, ti) => {
                    const xs = aktif.filter((p) => p.tahap === t.k).sort((a, b) => b.diubah - a.diubah);
                    return (
                        <div key={t.k} className={`cr-kolom ${t.k}`}>
                            <h4>{t.label} <small>{xs.length}{total(t.k) ? ` · ${rpRingkas(total(t.k))}` : ''}</small></h4>
                            {xs.map((p) => (
                                <div key={p.id} className="cr-kartu">
                                    <button className="cr-kartu-isi" onClick={() => setForm(p)}><b>{p.produk}</b><span>{nama(p.nasabahId)}</span>{p.nilai ? <em className="mono">{rpRingkas(p.nilai)}</em> : null}{p.catatan && <small>{p.catatan}</small>}</button>
                                    <div className="cr-kartu-geser">
                                        <button disabled={ti === 0} onClick={() => void pindah(p, TAHAP[ti - 1].k)} aria-label="Mundur"><Ikon n="chevron-left" /></button>
                                        <button className="cr-link" onClick={() => buka(p.nasabahId)}>Nasabah</button>
                                        <button disabled={ti === TAHAP.length - 1} onClick={() => void pindah(p, TAHAP[ti + 1].k)} aria-label="Maju"><Ikon n="chevron-right" /></button>
                                    </div>
                                </div>
                            ))}
                            {!xs.length && <p className="cr-kolom-kosong">Kosong</p>}
                        </div>
                    );
                })}
            </div>
            {form && <FormPeluang d={d} awal={form} onTutup={() => setForm(null)} onSimpan={() => { setForm(null); muat(); }} />}
        </section>
    );
}
export function FormPeluang({ d, awal, onTutup, onSimpan }: { d: DataCrm; awal: Partial<Peluang>; onTutup: () => void; onSimpan: () => void }) {
    useKembali(true, onTutup);
    const [f, setF] = useState<any>({ ...awal, nilaiTeks: awal.nilai ? String(awal.nilai) : '' });
    const [err, setErr] = useState('');
    const simpan = async (x: any = {}) => { try { await apiPost('/api/kantor/crm/peluang', { ...f, nilai: Number(String(f.nilaiTeks).replace(/\D/g, '')) || undefined, ...x }); onSimpan(); } catch (e: any) { setErr(String(e.message || e)); } };
    return (
        <Lembar judul={f.id ? 'Peluang' : 'Peluang baru'} onTutup={onTutup} kaki={<>{f.id && <button className="btn" onClick={() => { const alasan = prompt('Alasan batal? (mis. kalah bunga, tidak butuh)'); if (alasan !== null) void simpan({ tahap: 'batal', alasan }); }}>Batal/kalah</button>}<button className="btn primary" onClick={() => void simpan()}>Simpan</button></>}>
            <div className="cr-form">
                <label className="cr-f lebar"><span>Nasabah</span><select className="select" value={f.nasabahId || ''} onChange={(e) => setF({ ...f, nasabahId: e.target.value })}><option value="">Pilih…</option>{d.nasabah.map((n) => <option key={n.id} value={n.id}>{n.nama}</option>)}</select></label>
                <label className="cr-f"><span>Produk</span><select className="select" value={f.produk || ''} onChange={(e) => setF({ ...f, produk: e.target.value })}><option value="">Pilih…</option>{d.produk.map((p) => <option key={p.id} value={p.nama}>{p.nama}</option>)}</select></label>
                <label className="cr-f"><span>Tahap</span><select className="select" value={f.tahap} onChange={(e) => setF({ ...f, tahap: e.target.value })}>{TAHAP.map((t) => <option key={t.k} value={t.k}>{t.label}</option>)}</select></label>
                <label className="cr-f"><span>Perkiraan nilai (Rp, opsional)</span><input className="input mono" inputMode="numeric" value={f.nilaiTeks ? Number(String(f.nilaiTeks).replace(/\D/g, '')).toLocaleString('id-ID') : ''} onChange={(e) => setF({ ...f, nilaiTeks: e.target.value.replace(/\D/g, '') })} /></label>
                <label className="cr-f lebar"><span>Catatan</span><input className="input" value={f.catatan || ''} onChange={(e) => setF({ ...f, catatan: e.target.value })} /></label>
            </div>
            {err && <div className="error">{err}</div>}
        </Lembar>
    );
}

/* ── Proses produk ──────────────────────────────────────── */
export function ProsesView({ d, muat, buka }: { d: DataCrm; muat: () => void; buka: (id: string) => void }) {
    const [baru, setBaru] = useState(false); const [lihat, setLihat] = useState<'jalan' | 'selesai'>('jalan');
    const xs = d.proses.filter((p) => (lihat === 'jalan' ? !p.selesai : !!p.selesai)).sort((a, b) => Number(b.status.lewat) - Number(a.status.lewat) || (b.status.hari - b.status.batas) - (a.status.hari - a.status.batas));
    const nama = (id: string) => d.nasabah.find((n) => n.id === id)?.nama || '?';
    return (
        <section className="cr-sec">
            <div className="cr-alat">
                <div className="cr-chip kecil">{([['jalan', 'Berjalan'], ['selesai', 'Selesai']] as const).map(([k, l]) => <button key={k} className={lihat === k ? 'on' : ''} onClick={() => setLihat(k)}>{l} <small>{d.proses.filter((p) => (k === 'jalan' ? !p.selesai : !!p.selesai)).length}</small></button>)}</div>
                <button className="btn primary" onClick={() => setBaru(true)}><Ikon n="plus" /> Proses</button>
            </div>
            {!xs.length && <Kosong ikon="hourglass" judul={lihat === 'jalan' ? 'Tidak ada proses berjalan' : 'Belum ada yang selesai'} teks="Catat tiap pengajuan (kartu kredit, QRIS, EDC, Prioritas…) supaya bisa dikejar dan nasabah tidak digantung." />}
            <div className="cr-proses-list">{xs.map((p) => <KartuProses key={p.id} p={p} nama={nama(p.nasabahId)} muat={muat} buka={() => buka(p.nasabahId)} />)}</div>
            {baru && <ProsesBaru d={d} onTutup={() => setBaru(false)} onSimpan={() => { setBaru(false); muat(); }} />}
        </section>
    );
}
function KartuProses({ p, nama, muat, buka }: { p: Proses; nama: string; muat: () => void; buka: () => void }) {
    const ubah = async (x: any) => { await apiPost(`/api/kantor/crm/proses/${p.id}`, x); muat(); };
    const dok = Object.entries(p.dokumen), lengkap = dok.filter(([, v]) => v).length;
    return (
        <article className={`sb-card cr-proses ${p.status.lewat ? 'telat' : ''} ${p.selesai ? 'selesai' : ''}`}>
            <header><button className="cr-link besar" onClick={buka}>{nama}</button><b>{p.produk}</b>{p.status.lewat && <em>lewat batas {p.status.hari - p.status.batas} hari</em>}</header>
            <ol className="cr-tahap">{p.tahapList.map((t, i) => <li key={t} className={i < p.tahap ? 'lewat' : i === p.tahap ? 'kini' : ''}><button onClick={() => void ubah({ tahap: i })} title={`Pindah ke ${t}`}><i />{t}</button></li>)}</ol>
            <p className="cr-redup">{p.selesai ? `Selesai ${new Date(p.selesai).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })}` : `Tahap "${p.tahapList[p.tahap]}" sudah ${p.status.hari} hari · batas ${p.status.batas} hari`}</p>
            {dok.length > 0 && <details className="cr-dok"><summary>Dokumen {lengkap}/{dok.length}</summary><div>{dok.map(([k, v]) => <label key={k} className="cr-saklar kecil"><input type="checkbox" checked={v} onChange={(e) => void ubah({ dokumen: { [k]: e.target.checked } })} /><span>{k}</span></label>)}</div></details>}
            <div className="cr-proses-aksi">
                {!p.selesai && p.tahap < p.tahapList.length - 1 && <button className="btn primary" onClick={() => void ubah({ tahap: p.tahap + 1 })}>Lanjut: {p.tahapList[p.tahap + 1]}</button>}
                <button className="cr-link bahaya" onClick={async () => { if (await konfirmasi('Hapus proses ini?', { ok: 'Hapus', bahaya: true })) void ubah({ hapus: true }); }}>Hapus</button>
            </div>
        </article>
    );
}
function ProsesBaru({ d, onTutup, onSimpan }: { d: DataCrm; onTutup: () => void; onSimpan: () => void }) {
    useKembali(true, onTutup);
    const [n, setN] = useState(''); const [p, setP] = useState(''); const [c, setC] = useState(''); const [err, setErr] = useState('');
    return (
        <Lembar judul="Proses baru" onTutup={onTutup} kaki={<button className="btn primary" disabled={!n || !p} onClick={async () => { try { await apiPost('/api/kantor/crm/proses', { nasabahId: n, produk: p, catatan: c }); onSimpan(); } catch (e: any) { setErr(String(e.message || e)); } }}>Mulai proses</button>}>
            <div className="cr-form">
                <label className="cr-f lebar"><span>Nasabah</span><select className="select" value={n} onChange={(e) => setN(e.target.value)}><option value="">Pilih…</option>{d.nasabah.map((x) => <option key={x.id} value={x.id}>{x.nama}</option>)}</select></label>
                <label className="cr-f lebar"><span>Produk</span><select className="select" value={p} onChange={(e) => setP(e.target.value)}><option value="">Pilih…</option>{d.produk.map((x) => <option key={x.id} value={x.id}>{x.nama}</option>)}</select></label>
                {p && <p className="cr-redup lebar">Tahap: {d.produk.find((x) => x.id === p)?.tahap.join(' → ')}</p>}
                <label className="cr-f lebar"><span>Catatan</span><input className="input" value={c} onChange={(e) => setC(e.target.value)} /></label>
            </div>
            {err && <div className="error">{err}</div>}
        </Lembar>
    );
}

/* ── Jadwal ─────────────────────────────────────────────── */
export function Jadwal({ d, muat, buka, janjiBaru }: { d: DataCrm; muat: () => void; buka: (id: string) => void; janjiBaru: (n?: Nasabah) => void }) {
    const hari = Array.from({ length: 7 }, (_, i) => hariWib(Date.now() + i * 86400_000));
    const nama = (id?: string) => (id ? d.nasabah.find((n) => n.id === id)?.nama : undefined);
    const ubah = async (id: string, status: string) => { await apiPost('/api/kantor/crm/janji', { id, status }); muat(); };
    return (
        <section className="cr-sec">
            <div className="cr-alat"><p className="cr-redup">Janji dari chat yang Bapak setujui otomatis masuk ke sini. Jarak tempuh dihitung dari janji sebelumnya.</p><button className="btn primary" onClick={() => janjiBaru()}><Ikon n="plus" /> Janji</button></div>
            <div className="cr-minggu">
                {hari.map((h) => {
                    const xs = d.janji.filter((j) => j.mulai.startsWith(h) && j.status !== 'batal').sort((a, b) => a.mulai.localeCompare(b.mulai));
                    return (
                        <div key={h} className={`cr-hari-kol ${h === hari[0] ? 'kini' : ''}`}>
                            <h4>{h === hari[0] ? 'Hari ini' : tglPendek(h)}</h4>
                            {xs.map((j) => (
                                <div key={j.id} className={`cr-janji ${j.status}`}>
                                    <b className="mono">{jamDari(j.mulai)}</b>
                                    <span><b>{j.judul}</b><small>{[nama(j.nasabahId), j.tempat].filter(Boolean).join(' · ')}{j.dariChat ? ' · dari chat' : ''}</small></span>
                                    <div>
                                        {j.nasabahId && <button className="cr-link" onClick={() => buka(j.nasabahId!)}>Profil</button>}
                                        {j.lat != null && <a className="cr-link" href={`https://www.google.com/maps/dir/?api=1&destination=${j.lat},${j.lng}`} target="_blank" rel="noreferrer">Rute</a>}
                                        {j.status === 'rencana' && <button className="cr-link" onClick={() => void ubah(j.id, 'selesai')}>Selesai</button>}
                                        {j.status === 'rencana' && <button className="cr-link bahaya" onClick={() => void ubah(j.id, 'batal')}>Batal</button>}
                                    </div>
                                </div>
                            ))}
                            {!xs.length && <p className="cr-kolom-kosong">Kosong</p>}
                        </div>
                    );
                })}
            </div>
        </section>
    );
}
export function FormJanji({ d, n: nAwal, onTutup, onSimpan }: { d: DataCrm; n?: Nasabah; onTutup: () => void; onSimpan: () => void }) {
    useKembali(true, onTutup);
    const [nid, setNid] = useState(nAwal?.id || '');
    const n = d.nasabah.find((x) => x.id === nid);
    const [mulai, setMulai] = useState(''); const [menit, setMenit] = useState(60); const [judul, setJudul] = useState(''); const [tempat, setTempat] = useState(nAwal?.alamat || '');
    const [slot, setSlot] = useState<Array<{ mulai: string; alasan: string }> | null>(null);
    const [err, setErr] = useState('');
    const usul = async () => { if (!nid) return; const r = await apiGet<{ slot: any[] }>(`/api/kantor/crm/usul-slot/${nid}?menit=${menit}`); setSlot(r.slot); };
    return (
        <Lembar judul="Janji ketemu" onTutup={onTutup} kaki={<button className="btn primary" disabled={!mulai} onClick={async () => { try { await apiPost('/api/kantor/crm/janji', { nasabahId: nid || undefined, mulai, menit, judul: judul || undefined, tempat: tempat || undefined }); onSimpan(); } catch (e: any) { setErr(String(e.message || e)); } }}>Simpan janji</button>}>
            <div className="cr-form">
                <label className="cr-f lebar"><span>Nasabah</span><select className="select" value={nid} onChange={(e) => { setNid(e.target.value); setSlot(null); setTempat(d.nasabah.find((x) => x.id === e.target.value)?.alamat || ''); }}><option value="">(tanpa nasabah)</option>{d.nasabah.map((x) => <option key={x.id} value={x.id}>{x.nama}</option>)}</select></label>
                <label className="cr-f"><span>Durasi</span><select className="select" value={menit} onChange={(e) => setMenit(Number(e.target.value))}>{[30, 45, 60, 90, 120].map((m) => <option key={m} value={m}>{m} menit</option>)}</select></label>
                <label className="cr-f"><span>Waktu</span><input className="input" type="datetime-local" value={mulai} onChange={(e) => setMulai(e.target.value)} /></label>
                {nid && <div className="cr-f lebar"><button className="btn" onClick={() => void usul()}><Ikon n="wand-sparkles" /> Usulkan jam terbaik</button>{n && n.lat == null && <small>Lokasi {n.nama} belum diisi — jarak tempuh diperkirakan 20 menit.</small>}
                    {slot?.map((s) => <button key={s.mulai} className={`cr-slot ${mulai === s.mulai ? 'on' : ''}`} onClick={() => setMulai(s.mulai)}><b>{tglPendek(s.mulai)} · {jamDari(s.mulai)}</b><small>{s.alasan.split(' — ')[1]}</small></button>)}
                    {slot && !slot.length && <small>Tidak ada slot kosong 6 hari ke depan.</small>}
                </div>}
                <label className="cr-f lebar"><span>Judul (opsional)</span><input className="input" placeholder={n ? `Ketemu ${n.panggilan || n.nama}` : 'Janji'} value={judul} onChange={(e) => setJudul(e.target.value)} /></label>
                <label className="cr-f lebar"><span>Tempat</span><input className="input" value={tempat} onChange={(e) => setTempat(e.target.value)} /></label>
            </div>
            {err && <div className="error">{err}</div>}
        </Lembar>
    );
}
export function FormCheckin({ n, onTutup, onSimpan }: { n: Nasabah; onTutup: () => void; onSimpan: () => void }) {
    useKembali(true, onTutup);
    const [catatan, setCatatan] = useState(''); const [hasil, setHasil] = useState(''); const [foto, setFoto] = useState<string[]>([]);
    const [lok, setLok] = useState<{ lat: number; lng: number } | null>(null); const [simpanLok, setSimpanLok] = useState(n.lat == null);
    const [err, setErr] = useState('');
    React.useEffect(() => { navigator.geolocation?.getCurrentPosition((p) => setLok({ lat: +p.coords.latitude.toFixed(6), lng: +p.coords.longitude.toFixed(6) }), () => undefined, { timeout: 8000 }); }, []);
    return (
        <Lembar judul={`Check-in · ${n.nama}`} onTutup={onTutup} kaki={<button className="btn primary" onClick={async () => { try { await apiPost('/api/kantor/crm/kunjungan', { nasabahId: n.id, catatan, hasil, foto, ...(lok || {}), simpanLokasi: simpanLok }); onSimpan(); } catch (e: any) { setErr(String(e.message || e)); } }}>Simpan kunjungan</button>}>
            <div className="cr-form">
                <p className="cr-redup lebar"><Ikon n="map-pin" /> {lok ? `Lokasi tercatat (${lok.lat}, ${lok.lng})` : 'Mengambil lokasi…'}</p>
                {lok && n.lat == null && <label className="cr-saklar lebar"><input type="checkbox" checked={simpanLok} onChange={(e) => setSimpanLok(e.target.checked)} /><span>Simpan sebagai lokasi {n.nama}</span></label>}
                <label className="cr-f lebar"><span>Hasil singkat</span><input className="input" placeholder="mis. tertarik QRIS, minta proposal giro" value={hasil} onChange={(e) => setHasil(e.target.value)} /></label>
                <label className="cr-f lebar"><span>Catatan</span><textarea className="textarea" rows={4} placeholder="Apa yang dibahas, info keluarga/usaha baru, tindak lanjut…" value={catatan} onChange={(e) => setCatatan(e.target.value)} /></label>
                <div className="cr-f lebar"><span>Foto kunjungan</span><div className="cr-kunj-foto">{foto.map((f) => <FotoKecil key={f} id={f} />)}<TombolFoto label="Tambah foto" onFoto={(id) => setFoto((x) => [...x, id])} /></div><small>Jangan foto KTP / buku tabungan di sini.</small></div>
            </div>
            {err && <div className="error">{err}</div>}
        </Lembar>
    );
}

/* ── Peta relasi (tata surya) ───────────────────────────── */
/** Peta tata surya satu nasabah (dipakai di tab Relasi & profil di chat). */
export function PetaSurya({ d, n, onPilih }: { d: DataCrm; n: Nasabah; onPilih?: (id: string) => void }) {
    const setPusat = (id: string) => onPilih?.(id);
    const orbit = useMemo(() => {
        const dalam = n.keluarga.map((k) => ({ label: k.nama, sub: k.hubungan, jenis: 'keluarga' }));
        const luar: any[] = [];
        for (const r of n.relasi) { const o = d.nasabah.find((x) => x.id === r.ke); luar.push({ label: o?.nama || r.ke.replace(/^~/, ''), sub: r.jenis, id: o?.id, foto: o?.foto, segmen: o?.segmen }); }
        for (const o of d.nasabah) if (o.id !== n.id && o.relasi.some((r) => r.ke === n.id) && !luar.some((x) => x.id === o.id)) luar.push({ label: o.nama, sub: o.relasi.find((r) => r.ke === n.id)!.jenis, id: o.id, foto: o.foto, segmen: o.segmen });
        return { dalam, luar };
    }, [n, d.nasabah]);
    const W = 640, H = 520, cx = W / 2, cy = H / 2;
    const titik = (i: number, nTot: number, r: number, geser = 0) => { const a = (i / Math.max(1, nTot)) * Math.PI * 2 - Math.PI / 2 + geser; return { x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r }; };
    return (
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Peta relasi ${n?.nama}`}>
                        <circle cx={cx} cy={cy} r={120} className="orbit" /><circle cx={cx} cy={cy} r={215} className="orbit" />
                        {orbit.dalam.map((o, i) => { const p = titik(i, orbit.dalam.length, 120); return <line key={`ld${i}`} x1={cx} y1={cy} x2={p.x} y2={p.y} className="benang keluarga" />; })}
                        {orbit.luar.map((o, i) => { const p = titik(i, orbit.luar.length, 215, 0.3); return <line key={`ll${i}`} x1={cx} y1={cy} x2={p.x} y2={p.y} className="benang" />; })}
                        {/* Benang merah antar-orbit: relasi di antara orang-orang di sekitar pusat */}
                        {orbit.luar.map((a, i) => orbit.luar.map((b, j) => {
                            if (j <= i || !a.id || !b.id) return null;
                            const na = d.nasabah.find((x) => x.id === a.id), nb = d.nasabah.find((x) => x.id === b.id);
                            if (!na?.relasi.some((r) => r.ke === b.id) && !nb?.relasi.some((r) => r.ke === a.id)) return null;
                            const p = titik(i, orbit.luar.length, 215, 0.3), q = titik(j, orbit.luar.length, 215, 0.3);
                            return <line key={`m${i}-${j}`} x1={p.x} y1={p.y} x2={q.x} y2={q.y} className="benang merah" />;
                        }))}
                        <g className="pusat"><circle cx={cx} cy={cy} r={46} /><text x={cx} y={cy - 2} textAnchor="middle">{(n?.panggilan || n?.nama || '').split(' ').slice(0, 2).join(' ')}</text><text x={cx} y={cy + 16} textAnchor="middle" className="sub">pusat</text></g>
                        {orbit.dalam.map((o, i) => { const p = titik(i, orbit.dalam.length, 120); return <g key={`d${i}`} className="planet keluarga"><circle cx={p.x} cy={p.y} r={24} /><text x={p.x} y={p.y + 4} textAnchor="middle">{o.label.split(' ')[0].slice(0, 9)}</text><text x={p.x} y={p.y + 40} textAnchor="middle" className="sub">{o.sub}</text></g>; })}
                        {orbit.luar.map((o, i) => { const p = titik(i, orbit.luar.length, 215, 0.3); return <g key={`l${i}`} className={`planet ${o.id ? 'nasabah' : ''} ${o.segmen === 'prioritas' ? 'prio' : ''}`} onClick={() => o.id && setPusat(o.id)} style={{ cursor: o.id ? 'pointer' : 'default' }}><circle cx={p.x} cy={p.y} r={28} /><text x={p.x} y={p.y + 4} textAnchor="middle">{(o.id ? o.label.split(' ')[0] : o.label.replace(/\s*\(.*\)/, '')).slice(0, 11)}</text><text x={p.x} y={p.y + 44} textAnchor="middle" className="sub">{o.sub}</text></g>; })}
                    </svg>
    );
}

export function Relasi({ d, muat, buka, pusatAwal }: { d: DataCrm; muat: () => void; buka: (id: string) => void; pusatAwal?: string | null }) {
    const [pusat, setPusat] = useState<string>(pusatAwal || d.nasabah[0]?.id || '');
    const [tambah, setTambah] = useState(false);
    const n = d.nasabah.find((x) => x.id === pusat);
    // Simpul: nasabah dengan relasi terbanyak (pembawa referensi).
    const simpul = useMemo(() => d.nasabah.map((x) => ({ x, k: x.relasi.length + d.nasabah.filter((o) => o.relasi.some((r) => r.ke === x.id)).length })).filter((o) => o.k > 0).sort((a, b) => b.k - a.k).slice(0, 6), [d.nasabah]);
    if (!d.nasabah.length) return <Kosong ikon="orbit" judul="Belum ada nasabah" teks="Tambah nasabah dulu, lalu hubungkan siapa kenal siapa." />;
    return (
        <section className="cr-sec">
            <div className="cr-alat">
                <select className="select cr-pilih-besar" value={pusat} onChange={(e) => setPusat(e.target.value)}>{d.nasabah.map((x) => <option key={x.id} value={x.id}>{x.nama}</option>)}</select>
                <button className="btn primary" disabled={!n} onClick={() => setTambah(true)}><Ikon n="link" /> Hubungkan</button>
            </div>
            <div className="cr-relasi">
                <div className="sb-card cr-surya">
                    {n && <PetaSurya d={d} n={n} onPilih={setPusat} />}
                    <p className="cr-redup">Orbit dalam = keluarga · orbit luar = relasi · garis merah = mereka juga saling kenal. Ketuk planet nasabah untuk pindah ke tengah.</p>
                </div>
                <aside className="sb-card">
                    <h3 className="cr-h3"><Ikon n="crown" /> Simpul relasi</h3>
                    <p className="cr-redup">Orang dengan koneksi terbanyak — rawat khusus, mereka pembawa nasabah baru.</p>
                    {simpul.length ? simpul.map(({ x, k }) => <button key={x.id} className="cr-baris tipis" onClick={() => setPusat(x.id)}><Avatar n={x} size={32} /><span className="cr-baris-isi"><b>{x.nama}</b><small>{k} koneksi</small></span></button>) : <p className="cr-redup">Belum ada koneksi tercatat.</p>}
                    {n && <button className="btn lebar" onClick={() => buka(n.id)}>Buka profil {n.nama.split(' ')[0]}</button>}
                </aside>
            </div>
            {tambah && n && <TambahRelasi d={d} n={n} onTutup={() => setTambah(false)} onSimpan={() => { setTambah(false); muat(); }} />}
        </section>
    );
}
function TambahRelasi({ d, n, onTutup, onSimpan }: { d: DataCrm; n: Nasabah; onTutup: () => void; onSimpan: () => void }) {
    useKembali(true, onTutup);
    const [ke, setKe] = useState(''); const [bebas, setBebas] = useState(''); const [jenis, setJenis] = useState('teman');
    const JENIS_R = ['mereferensikan', 'direferensikan oleh', 'rekan kerja', 'atasan', 'bawahan', 'teman', 'tetangga', 'saudara', 'rekan bisnis', 'satu komunitas'];
    return (
        <Lembar judul={`Hubungkan ${n.nama}`} onTutup={onTutup} kaki={<button className="btn primary" disabled={!ke && !bebas.trim()} onClick={async () => { await apiPost('/api/kantor/crm/nasabah', { id: n.id, relasi: [...n.relasi, { ke: ke || `~${bebas.trim()}`, jenis }] }); onSimpan(); }}>Hubungkan</button>}>
            <div className="cr-form">
                <label className="cr-f lebar"><span>Dengan nasabah</span><select className="select" value={ke} onChange={(e) => setKe(e.target.value)}><option value="">(bukan nasabah — tulis nama di bawah)</option>{d.nasabah.filter((x) => x.id !== n.id).map((x) => <option key={x.id} value={x.id}>{x.nama}</option>)}</select></label>
                {!ke && <label className="cr-f lebar"><span>Nama orang</span><input className="input" value={bebas} onChange={(e) => setBebas(e.target.value)} /></label>}
                <label className="cr-f lebar"><span>Hubungannya</span><select className="select" value={jenis} onChange={(e) => setJenis(e.target.value)}>{JENIS_R.map((j) => <option key={j}>{j}</option>)}</select></label>
                {n.relasi.length > 0 && <div className="cr-f lebar"><span>Relasi sekarang</span>{n.relasi.map((r, i) => <div key={i} className="cr-mini"><b>{d.nasabah.find((x) => x.id === r.ke)?.nama || r.ke.replace(/^~/, '')}</b><span>{r.jenis}</span><button className="cr-link bahaya" onClick={async () => { await apiPost('/api/kantor/crm/nasabah', { id: n.id, relasi: n.relasi.filter((_, j) => j !== i) }); onSimpan(); }}>Hapus</button></div>)}</div>}
            </div>
        </Lembar>
    );
}
