import React, { useMemo, useState } from 'react';
import { apiGet, apiPost } from '../../kantor/connection';
import { Ikon } from '../../components/Ikon';
import { konfirmasi } from '../../components/Konfirmasi';
import { useKembali } from '../../kantor/kembali';
import { NAMA_HARI_RAYA, tglPanjang } from './data';
import { DataCrm, EventCrm, Produk, Segmen, SEGMEN, KELOMPOK, KATEGORI, masukKelompok, Avatar, Kosong, Lembar, tglPendek, jamDari } from './data';

/* ── Event nasabah ─────────────────────────────────────── */
const STATUS_U = { diundang: 'Diundang', ikut: 'Ikut', tidak: 'Tidak bisa', hadir: 'Hadir' } as const;
export function EventView({ d, muat, buka }: { d: DataCrm; muat: () => void; buka: (id: string) => void }) {
    const [form, setForm] = useState<Partial<EventCrm> | null>(null);
    const [aktif, setAktif] = useState<string | null>(null);
    const ev = d.event.find((e) => e.id === aktif);
    if (ev) return <DetailEvent e={ev} d={d} muat={muat} kembali={() => setAktif(null)} buka={buka} ubah={() => setForm(ev)} />;
    return (
        <section className="cr-sec">
            <div className="cr-alat"><p className="cr-redup">Buat event (padel, golf, gathering) → daftar nasabah yang cocok keluar otomatis dari hobinya.</p><button className="btn primary" onClick={() => setForm({ saring: { hobi: [] } })}><Ikon n="plus" /> Event</button></div>
            {!d.event.length && <Kosong ikon="party-popper" judul="Belum ada event" teks="Contoh: Padel santai nasabah, Sabtu pagi. Undangan disusun personal per orang, dikirim satu ketuk." />}
            <div className="cr-ev-list">{[...d.event].sort((a, b) => b.tanggal.localeCompare(a.tanggal)).map((e) => {
                const u = Object.values(e.undangan);
                return <button key={e.id} className="sb-card cr-ev" onClick={() => setAktif(e.id)}><b>{e.judul}</b><span>{e.tanggal ? `${tglPendek(e.tanggal)}${e.tanggal.length > 10 ? ` · ${jamDari(e.tanggal)}` : ''}` : 'tanggal belum diisi'}{e.tempat ? ` · ${e.tempat}` : ''}</span><small>{u.length} diundang · {u.filter((x) => x === 'ikut' || x === 'hadir').length} ikut · {u.filter((x) => x === 'hadir').length} hadir</small></button>;
            })}</div>
            {form && <FormEvent d={d} awal={form} onTutup={() => setForm(null)} onSimpan={(id) => { setForm(null); muat(); setAktif(id); }} />}
        </section>
    );
}
function FormEvent({ d, awal, onTutup, onSimpan }: { d: DataCrm; awal: Partial<EventCrm>; onTutup: () => void; onSimpan: (id: string) => void }) {
    useKembali(true, onTutup);
    const [f, setF] = useState<any>({ ...awal, hobiTeks: (awal.saring?.hobi || []).join(', ') });
    const semuaHobi = useMemo(() => [...new Set(d.nasabah.flatMap((n) => n.hobi.map((h) => h.toLowerCase())))].sort(), [d.nasabah]);
    return (
        <Lembar judul={f.id ? 'Ubah event' : 'Event baru'} onTutup={onTutup} kaki={<button className="btn primary" disabled={!String(f.judul || '').trim()} onClick={async () => { const r = await apiPost<{ event: EventCrm }>('/api/kantor/crm/event', { ...f, saring: { hobi: String(f.hobiTeks || '').split(',').map((x: string) => x.trim().toLowerCase()).filter(Boolean), segmen: f.saring?.segmen || [] } }); onSimpan(r.event.id); }}>Simpan</button>}>
            <div className="cr-form">
                <label className="cr-f lebar"><span>Nama event</span><input className="input" autoFocus placeholder="Padel santai nasabah" value={f.judul || ''} onChange={(e) => setF({ ...f, judul: e.target.value })} /></label>
                <label className="cr-f"><span>Tanggal & jam</span><input className="input" type="datetime-local" value={f.tanggal || ''} onChange={(e) => setF({ ...f, tanggal: e.target.value })} /></label>
                <label className="cr-f"><span>Kuota (opsional)</span><input className="input" inputMode="numeric" value={f.kuota || ''} onChange={(e) => setF({ ...f, kuota: e.target.value.replace(/\D/g, '') })} /></label>
                <label className="cr-f lebar"><span>Tempat</span><input className="input" value={f.tempat || ''} onChange={(e) => setF({ ...f, tempat: e.target.value })} /></label>
                <label className="cr-f lebar"><span>Undang yang hobinya (pisahkan koma)</span><input className="input" placeholder="padel, tenis" value={f.hobiTeks} onChange={(e) => setF({ ...f, hobiTeks: e.target.value })} />{semuaHobi.length > 0 && <div className="cr-chip kecil">{semuaHobi.slice(0, 20).map((h) => <button type="button" key={h} onClick={() => setF({ ...f, hobiTeks: [...new Set([...String(f.hobiTeks).split(',').map((x: string) => x.trim()).filter(Boolean), h])].join(', ') })}>{h}</button>)}</div>}</label>
                <div className="cr-f lebar"><span>Segmen (kosong = semua)</span><div className="cr-chip kecil">{KELOMPOK.map(({ k: s, label }) => { const on = (f.saring?.segmen || []).includes(s); return <button type="button" key={s} className={on ? 'on' : ''} onClick={() => setF({ ...f, saring: { ...(f.saring || {}), segmen: on ? f.saring.segmen.filter((x: string) => x !== s) : [...(f.saring?.segmen || []), s] } })}>{label}</button>; })}</div></div>
                <label className="cr-f lebar"><span>Catatan</span><input className="input" value={f.catatan || ''} onChange={(e) => setF({ ...f, catatan: e.target.value })} /></label>
            </div>
        </Lembar>
    );
}
function DetailEvent({ e, d, muat, kembali, buka, ubah }: { e: EventCrm; d: DataCrm; muat: () => void; kembali: () => void; buka: (id: string) => void; ubah: () => void }) {
    useKembali(true, kembali);
    const hobi = (e.saring.hobi || []).map((h) => h.toLowerCase()), seg = e.saring.segmen || [];
    const calon = d.nasabah.filter((n) => !e.undangan[n.id] && (!hobi.length || n.hobi.some((h) => hobi.some((x) => h.toLowerCase().includes(x)))) && (!seg.length || seg.some((k) => masukKelompok(n, k as any))));
    const diundang = d.nasabah.filter((n) => e.undangan[n.id]);
    const [pilih, setPilih] = useState<Set<string>>(new Set());
    const [draf, setDraf] = useState<Record<string, string>>({});
    const [busy, setBusy] = useState<string | null>(null);
    const set = async (undangan: Record<string, string | null>) => { await apiPost('/api/kantor/crm/event', { id: e.id, undangan }); muat(); };
    const susun = async (nid: string) => {
        const n = d.nasabah.find((x) => x.id === nid); if (!n?.jid) return;
        setBusy(nid);
        try {
            const r = await apiPost<any>(`/api/kantor/crm/chat/${encodeURIComponent(n.jid)}/analisis`, { niat: `Undang secara personal ke event "${e.judul}" ${e.tanggal ? `pada ${tglPendek(e.tanggal)}${e.tanggal.length > 10 ? ` jam ${jamDari(e.tanggal)}` : ''}` : ''}${e.tempat ? ` di ${e.tempat}` : ''}. Kaitkan dengan hobinya. Santai, bukan jualan.` });
            setDraf((x) => ({ ...x, [nid]: r.analisis?.hasil?.usulan?.[0]?.teks || '' }));
        } catch (er: any) { alert(er?.message || er); }
        setBusy(null);
    };
    const kirim = async (nid: string) => {
        const n = d.nasabah.find((x) => x.id === nid); const t = draf[nid]?.trim(); if (!n?.jid || !t) return;
        await apiPost(`/api/kantor/crm/chat/${encodeURIComponent(n.jid)}/kirim`, { teks: t });
        setDraf((x) => { const y = { ...x }; delete y[nid]; return y; });
    };
    const hitung = (s: string) => Object.values(e.undangan).filter((x) => x === s).length;
    return (
        <section className="cr-sec">
            <div className="cr-alat"><button className="btn" onClick={kembali}><Ikon n="chevron-left" /> Semua event</button><span className="cr-chip-sp" /><button className="btn" onClick={ubah}><Ikon n="pencil" /> Ubah</button><button className="cr-link bahaya" onClick={async () => { if (await konfirmasi(`Hapus event "${e.judul}"?`, { ok: 'Hapus', bahaya: true })) { await apiPost(`/api/kantor/crm/event/${e.id}/hapus`, {}); kembali(); muat(); } }}>Hapus</button></div>
            <div className="sb-card cr-ev-h"><h2>{e.judul}</h2><p>{e.tanggal ? `${tglPendek(e.tanggal)}${e.tanggal.length > 10 ? ` · ${jamDari(e.tanggal)}` : ''}` : ''}{e.tempat ? ` · ${e.tempat}` : ''}{e.kuota ? ` · kuota ${e.kuota}` : ''}</p>
                <div className="cr-ev-angka">{(Object.keys(STATUS_U) as Array<keyof typeof STATUS_U>).map((k) => <div key={k}><b className="mono">{hitung(k)}</b><small>{STATUS_U[k]}</small></div>)}</div></div>
            <div className="cr-ev-grid">
                <section className="sb-card">
                    <h3 className="cr-h3">Calon undangan <small>{calon.length} cocok{hobi.length ? ` (hobi: ${hobi.join(', ')})` : ''}</small></h3>
                    {!calon.length && <p className="cr-redup">Tidak ada lagi nasabah yang cocok. Tambah hobi di profil nasabah supaya muncul di sini.</p>}
                    {calon.map((n) => <label key={n.id} className="cr-baris tipis pilih"><input type="checkbox" checked={pilih.has(n.id)} onChange={(ev) => { const s = new Set(pilih); ev.target.checked ? s.add(n.id) : s.delete(n.id); setPilih(s); }} /><Avatar n={n} size={32} /><span className="cr-baris-isi"><b>{n.nama}</b><small>{n.hobi.join(', ')} · {n.prioritas ? 'Prioritas · ' : ''}{KATEGORI[n.kategori]}</small></span></label>)}
                    {calon.length > 0 && <div className="cr-ev-aksi"><button className="cr-link" onClick={() => setPilih(new Set(calon.map((n) => n.id)))}>Pilih semua</button><button className="btn primary" disabled={!pilih.size} onClick={async () => { await set(Object.fromEntries([...pilih].map((id) => [id, 'diundang']))); setPilih(new Set()); }}>Masukkan {pilih.size || ''} ke daftar undangan</button></div>}
                </section>
                <section className="sb-card">
                    <h3 className="cr-h3">Daftar undangan <small>susun pesan personal, kirim satu ketuk</small></h3>
                    {!diundang.length && <p className="cr-redup">Belum ada. Pilih dari calon undangan.</p>}
                    {diundang.map((n) => (
                        <div key={n.id} className="cr-undang">
                            <div className="cr-undang-h"><Avatar n={n} size={32} /><button className="cr-link besar" onClick={() => buka(n.id)}>{n.nama}</button>
                                <select className="cr-pilih" value={e.undangan[n.id]} onChange={(ev) => void set({ [n.id]: ev.target.value })}>{Object.entries(STATUS_U).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
                                <button className="ang-buang" onClick={() => void set({ [n.id]: null })} aria-label="Keluarkan"><Ikon n="circle-x" /></button></div>
                            {draf[n.id] !== undefined ? <div className="cr-undang-draf"><textarea className="textarea" rows={3} value={draf[n.id]} onChange={(ev) => setDraf({ ...draf, [n.id]: ev.target.value })} /><button className="btn primary" onClick={() => void kirim(n.id)}>Kirim</button></div>
                                : e.undangan[n.id] === 'diundang' && <button className="btn" disabled={!n.jid || busy === n.id} onClick={() => void susun(n.id)}>{busy === n.id ? 'Menyusun…' : n.jid ? 'Susun undangan' : 'Nomor WA belum ada'}</button>}
                        </div>
                    ))}
                </section>
            </div>
        </section>
    );
}

/* ── Produk ─────────────────────────────────────────────── */
export function ProdukView({ d, muat }: { d: DataCrm; muat: () => void }) {
    const [form, setForm] = useState<Partial<Produk> | null>(null);
    const kelompok = [...new Set(d.produk.map((p) => p.kelompok))];
    const punya = (nama: string) => d.nasabah.filter((n) => n.produk.includes(nama)).length;
    return (
        <section className="cr-sec">
            <div className="cr-alat"><p className="cr-redup">Isi produk dipakai AI saat menyusun chat. AI hanya boleh menyebut yang tertulis di sini — angka bunga/biaya tidak pernah dikarang.</p><button className="btn primary" onClick={() => setForm({ tahap: ['Mulai', 'Selesai'], batasHari: [3, 7], poin: [], dokumen: [] })}><Ikon n="plus" /> Produk</button></div>
            {kelompok.map((k) => (
                <div key={k}>
                    <h3 className="cr-h3">{k}</h3>
                    <div className="cr-produk-grid">{d.produk.filter((p) => p.kelompok === k).map((p) => (
                        <button key={p.id} className="sb-card cr-produk-kartu" onClick={() => setForm(p)}>
                            <b>{p.nama}</b><small>{p.untuk}</small>
                            <span>{p.tahap.length} tahap · {p.dokumen.length} dokumen{p.faq?.length ? ` · ${p.faq.length} FAQ` : ''}</span>
                            <em>{punya(p.nama)} nasabah memiliki</em>
                        </button>
                    ))}</div>
                </div>
            ))}
            {form && <FormProduk awal={form} onTutup={() => setForm(null)} onSimpan={() => { setForm(null); muat(); }} />}
        </section>
    );
}
function FormProduk({ awal, onTutup, onSimpan }: { awal: Partial<Produk>; onTutup: () => void; onSimpan: () => void }) {
    useKembali(true, onTutup);
    const baris = (a?: string[]) => (a || []).join('\n');
    const [f, setF] = useState<any>({ ...awal, poinT: baris(awal.poin), dokT: baris(awal.dokumen), larT: baris(awal.larangan), tahapT: (awal.tahap || []).map((t, i) => `${t} | ${awal.batasHari?.[i] ?? 7}`).join('\n'), faq: awal.faq || [] });
    const pecah = (t: string) => String(t || '').split('\n').map((x) => x.trim()).filter(Boolean);
    const simpan = async () => {
        const tahap = pecah(f.tahapT).map((l) => { const [a, b] = l.split('|'); return { t: a.trim(), b: Number(b) || 7 }; });
        await apiPost('/api/kantor/crm/produk', { id: f.id, nama: f.nama, kelompok: f.kelompok, untuk: f.untuk, poin: pecah(f.poinT), dokumen: pecah(f.dokT), larangan: pecah(f.larT), tahap: tahap.map((x) => x.t), batasHari: tahap.map((x) => x.b), faq: f.faq });
        onSimpan();
    };
    return (
        <Lembar lebar judul={f.id ? f.nama : 'Produk baru'} onTutup={onTutup} kaki={<>{f.id && <button className="cr-link bahaya" onClick={async () => { if (await konfirmasi(`Hapus produk ${f.nama}?`, { ok: 'Hapus', bahaya: true })) { await apiPost(`/api/kantor/crm/produk/${f.id}/hapus`, {}); onSimpan(); } }}>Hapus</button>}<button className="btn primary" onClick={() => void simpan()}>Simpan</button></>}>
            <div className="cr-form">
                <label className="cr-f"><span>Nama produk</span><input className="input" value={f.nama || ''} onChange={(e) => setF({ ...f, nama: e.target.value })} /></label>
                <label className="cr-f"><span>Kelompok</span><select className="select" value={f.kelompok || 'Funding'} onChange={(e) => setF({ ...f, kelompok: e.target.value })}><option>Funding</option><option>Transaksi</option><option>Lainnya</option></select></label>
                <label className="cr-f lebar"><span>Untuk siapa</span><input className="input" value={f.untuk || ''} onChange={(e) => setF({ ...f, untuk: e.target.value })} /></label>
                <label className="cr-f lebar"><span>Poin jualan resmi (satu per baris)</span><textarea className="textarea" rows={4} value={f.poinT} onChange={(e) => setF({ ...f, poinT: e.target.value })} /></label>
                <label className="cr-f"><span>Tahap proses | batas hari (satu per baris)</span><textarea className="textarea mono" rows={6} value={f.tahapT} onChange={(e) => setF({ ...f, tahapT: e.target.value })} /></label>
                <label className="cr-f"><span>Syarat dokumen (satu per baris)</span><textarea className="textarea" rows={6} value={f.dokT} onChange={(e) => setF({ ...f, dokT: e.target.value })} /></label>
                <label className="cr-f lebar"><span>Yang tidak boleh diucapkan (satu per baris)</span><textarea className="textarea" rows={3} placeholder="mis. jangan menjanjikan bunga tertentu" value={f.larT} onChange={(e) => setF({ ...f, larT: e.target.value })} /></label>
                <div className="cr-f lebar"><span>FAQ</span>
                    {f.faq.map((q: any, i: number) => (
                        <div key={i} className="cr-faq">
                            <input className="input" placeholder="Pertanyaan" value={q.q} onChange={(e) => setF({ ...f, faq: f.faq.map((x: any, j: number) => (j === i ? { ...x, q: e.target.value } : x)) })} />
                            <textarea className="textarea" rows={2} placeholder="Jawaban" value={q.a} onChange={(e) => setF({ ...f, faq: f.faq.map((x: any, j: number) => (j === i ? { ...x, a: e.target.value } : x)) })} />
                            <div><label className="cr-saklar kecil"><input type="checkbox" checked={!!q.otomatis} onChange={(e) => setF({ ...f, faq: f.faq.map((x: any, j: number) => (j === i ? { ...x, otomatis: e.target.checked } : x)) })} /><span>Boleh dijawab otomatis</span></label><button className="cr-link bahaya" onClick={() => setF({ ...f, faq: f.faq.filter((_: any, j: number) => j !== i) })}>Hapus</button></div>
                        </div>
                    ))}
                    <button className="ang-tambah" onClick={() => setF({ ...f, faq: [...f.faq, { q: '', a: '', otomatis: false }] })}><Ikon n="plus" /> Tambah FAQ</button>
                </div>
            </div>
        </Lembar>
    );
}

/* ── Nomor WhatsApp: pegawai (catat janji) & nasabah (CRM) ── */
interface InfoWa { crm: 'utama' | 'nasabah'; akun: Array<{ akun: 'utama' | 'nasabah'; tertaut: boolean; nomor: string | null; status: string }>; pair: { status: 'minta' | 'kode' | 'ok' | 'gagal'; kode?: string; pesan?: string; nomor: string } | null }
const fmtNomor = (n: string | null) => (n ? `0${n.replace(/^62/, '')}`.replace(/(\d{4})(\d{4})(\d+)/, '$1-$2-$3') : '–');
function NomorWa() {
    const [info, setInfo] = useState<InfoWa | null>(null); const [nomor, setNomor] = useState(''); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
    const muat = () => apiGet<InfoWa>('/api/kantor/crm/wa').then(setInfo).catch(() => undefined);
    React.useEffect(() => { void muat(); }, []);
    const menunggu = info?.pair && (info.pair.status === 'minta' || info.pair.status === 'kode');
    React.useEffect(() => { const t = setInterval(() => void muat(), menunggu ? 2500 : 30_000); return () => clearInterval(t); }, [menunggu]);
    const tautkan = async () => { setErr(''); setBusy(true); try { await apiPost('/api/kantor/crm/wa/tautkan', { nomor }); await muat(); } catch (e: any) { setErr(String(e.message || e)); } setBusy(false); };
    const ST: Record<string, string> = { tersambung: 'Tersambung', menyambung: 'Menyambung…', mati: 'Tidak tersambung', keluar: 'Terlepas dari HP', belum: 'Belum disambungkan' };
    const baris = (a: InfoWa['akun'][number], judul: string, guna: string) => (
        <div className="cr-wa-akun">
            <span className={`cr-wa-titik ${a.status}`} />
            <div><b>{judul}</b><small>{guna}</small></div>
            <div className="cr-wa-nomor">{a.nomor && <span className="mono">{fmtNomor(a.nomor)}</span>}<small>{ST[a.status] || a.status}</small></div>
        </div>
    );
    if (!info) return null;
    const [utama, nas] = [info.akun.find((a) => a.akun === 'utama')!, info.akun.find((a) => a.akun === 'nasabah')!];
    return (
        <div className="sb-card">
            <h3 className="cr-h3"><Ikon n="message-circle" /> Nomor WhatsApp</h3>
            {baris(utama, 'Nomor pegawai', info.crm === 'utama' ? 'Catat janji ke Kalender · sementara juga dipakai CRM' : 'Catat janji ke Kalender · chat tidak masuk CRM')}
            {baris(nas, 'Nomor nasabah', 'Khusus CRM · janji yang disetujui masuk Kalender')}
            {nas.tertaut ? (
                <div className="cr-alat"><span className="cr-redup">Semua chat nomor ini otomatis masuk CRM.</span><button className="cr-link bahaya" onClick={async () => { if (await konfirmasi('Lepas nomor nasabah dari kantor? CRM kembali memakai nomor pegawai. Hapus juga "Kantor" di WhatsApp → Perangkat tertaut di HP itu.', { ok: 'Lepas', bahaya: true })) { await apiPost('/api/kantor/crm/wa/lepas', {}); void muat(); } }}>Lepas nomor</button></div>
            ) : info.pair?.status === 'kode' && info.pair.kode ? (
                <div className="cr-wa-kode">
                    <p>Di HP nomor <b>{fmtNomor(info.pair.nomor)}</b>: buka WhatsApp → <b>Perangkat tertaut</b> → <b>Tautkan perangkat</b> → <b>Tautkan dengan nomor telepon saja</b>, lalu ketik kode ini:</p>
                    <div className="cr-wa-kode-isi mono">{info.pair.kode.slice(0, 4)}-{info.pair.kode.slice(4)}</div>
                    <small className="cr-redup">Kode berganti tiap 2 menit — pakai yang tampil di sini. Halaman ini menunggu sampai tersambung.</small>
                    <div><button className="btn" onClick={async () => { await apiPost('/api/kantor/crm/wa/batal', {}); void muat(); }}>Batal</button></div>
                </div>
            ) : info.pair?.status === 'minta' ? (
                <p className="cr-redup"><Ikon n="hourglass" /> Meminta kode tautan ke WhatsApp…</p>
            ) : (
                <div className="cr-wa-form">
                    {info.pair?.status === 'ok' && <p className="cr-catatan-kecil"><Ikon n="circle-check" /> {info.pair.pesan}</p>}
                    {info.pair?.status === 'gagal' && <div className="error">{info.pair.pesan}</div>}
                    <label className="cr-f"><span>Sambungkan nomor nasabah</span><div className="cr-baris-input"><input className="input mono" inputMode="tel" placeholder="0812xxxxxxxx" value={nomor} onChange={(e) => setNomor(e.target.value)} /><button className="btn primary" disabled={busy || nomor.replace(/\D/g, '').length < 9} onClick={() => void tautkan()}>Minta kode</button></div></label>
                    {err && <div className="error">{err}</div>}
                </div>
            )}
        </div>
    );
}

/* ── Pengaturan kecil: gaya chat & jadwal sapa ─────────── */
export function Pengaturan({ d, muat }: { d: DataCrm; muat: () => void }) {
    const [jarak, setJarak] = useState(d.jarak); const [gaya, setGaya] = useState(d.gaya.catatan || ''); const [ok, setOk] = useState('');
    return (
        <section className="cr-sec cr-atur">
            <NomorWa />
            <div className="sb-card">
                <h3 className="cr-h3"><Ikon n="message-circle-more" /> Gaya chat saya</h3>
                <p className="cr-redup">AI belajar dari {d.gaya.jumlahContoh} pesan yang Bapak kirim. Tulis aturan tambahan di sini kalau ada yang ingin dipaksa.</p>
                <textarea className="textarea" rows={4} placeholder='mis. selalu "Pak/Bu", jangan pakai "kak", emoji paling 1, tutup dengan 🙏' value={gaya} onChange={(e) => setGaya(e.target.value)} />
            </div>
            <div className="sb-card">
                <h3 className="cr-h3"><Ikon n="hand" /> Jadwal sapa</h3>
                <p className="cr-redup">Lewat dari ini, nasabah masuk daftar "perlu disapa" (kunjungan: 3× lipat).</p>
                <div className="cr-form">{(['prioritas', 'aktif', 'prospek'] as Segmen[]).map((s) => <label key={s} className="cr-f"><span>{SEGMEN[s]} (hari)</span><input className="input mono" inputMode="numeric" value={jarak[s]} onChange={(e) => setJarak({ ...jarak, [s]: Number(e.target.value.replace(/\D/g, '')) || 1 })} /></label>)}</div>
            </div>
            <div className="sb-card">
                <h3 className="cr-h3"><Ikon n="calendar-days" /> Tanggal hari raya <span className="cr-pil oto">otomatis</span></h3>
                <p className="cr-redup">Dihitung sendiri setiap tahun (Idulfitri/Iduladha pakai kriteria Kemenag). Bapak tidak perlu mengisi apa pun.</p>
                <div className="cr-raya">{Object.entries(NAMA_HARI_RAYA).map(([k, v]) => <div key={k}><span>{v}</span>{(d.hariRaya?.[k] || []).map((t) => <b key={t}>{tglPanjang(t)}</b>)}</div>)}</div>
            </div>
            <div className="cr-alat"><span>{ok}</span><button className="btn primary" onClick={async () => { await apiPost('/api/kantor/crm/pengaturan', { jarak, gayaCatatan: gaya }); setOk('Tersimpan.'); muat(); }}>Simpan pengaturan</button></div>
        </section>
    );
}
export { apiGet };
