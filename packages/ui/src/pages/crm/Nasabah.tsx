import React, { useMemo, useState } from 'react';
import { apiGet, apiPost } from '../../kantor/connection';
import { Ikon } from '../../components/Ikon';
import { konfirmasi } from '../../components/Konfirmasi';
import { useKembali } from '../../kantor/kembali';
import { KartuUcapan } from './Kartu';
import { DataCrm, Nasabah, Keluarga, NAMA_HARI_RAYA, tglPanjang, KATEGORI, KELOMPOK, Kelompok, masukKelompok, LabelKelompok, TAHAP, Avatar, TitikKontak, TombolFoto, Lembar, Kosong, sejak, useFoto, tglPendek, jamDari } from './data';
import { PetaSurya } from './Kerja';

/* ── Daftar nasabah ─────────────────────────────────────── */
type Urut = 'sapa' | 'nama' | 'baru';
export function DaftarNasabah({ d, buka, baru }: { d: DataCrm; buka: (id: string) => void; baru: () => void }) {
    const [q, setQ] = useState('');
    const [seg, setSeg] = useState<Kelompok | ''>('');
    const [urut, setUrut] = useState<Urut>('sapa');
    const xs = useMemo(() => {
        const s = q.trim().toLowerCase();
        const f = d.nasabah.filter((n) => (!seg || masukKelompok(n, seg)) && (!s || [n.nama, n.panggilan, n.pekerjaan, n.kantor, n.bidangUsaha, ...n.hobi, ...n.produk, ...n.keluarga.map((k) => k.nama)].some((v) => v && v.toLowerCase().includes(s))));
        const nilai = (n: Nasabah) => (n.kontak.hChat ?? 9999) / Math.max(1, n.kontak.batas);
        return f.sort((a, b) => (urut === 'nama' ? a.nama.localeCompare(b.nama) : urut === 'baru' ? b.id.localeCompare(a.id) : nilai(b) - nilai(a)));
    }, [d.nasabah, q, seg, urut]);
    const hitung = (k: Kelompok) => d.nasabah.filter((n) => masukKelompok(n, k)).length;
    return (
        <section className="cr-sec">
            <div className="cr-alat">
                <label className="cr-cari"><Ikon n="search" /><input placeholder="Cari nama, hobi, produk, anak…" value={q} onChange={(e) => setQ(e.target.value)} /></label>
                <button className="btn primary" onClick={baru}><Ikon n="plus" /> Nasabah</button>
            </div>
            <div className="cr-chip">
                <button className={!seg ? 'on' : ''} onClick={() => setSeg('')}>Semua <small>{d.nasabah.length}</small></button>
                {KELOMPOK.map(({ k, label }) => <button key={k} className={seg === k ? 'on' : ''} onClick={() => setSeg(k)}>{label} <small>{hitung(k)}</small></button>)}
                <span className="cr-chip-sp" />
                <select className="cr-pilih" value={urut} onChange={(e) => setUrut(e.target.value as Urut)} aria-label="Urutkan">
                    <option value="sapa">Paling lama tidak dihubungi</option><option value="nama">Nama A–Z</option><option value="baru">Terbaru ditambahkan</option>
                </select>
            </div>
            {!xs.length ? <Kosong ikon="users" judul={d.nasabah.length ? 'Tidak ada yang cocok' : 'Belum ada nasabah'} teks={d.nasabah.length ? undefined : 'Tambah manual, atau buka tab Chat lalu tautkan chat WhatsApp ke nasabah.'} aksi={!d.nasabah.length && <button className="btn primary" onClick={baru}><Ikon n="plus" /> Tambah nasabah</button>} />
                : <div className="cr-list">{xs.map((n) => <BarisNasabah key={n.id} n={n} d={d} onClick={() => buka(n.id)} />)}</div>}
        </section>
    );
}
function BarisNasabah({ n, d, onClick }: { n: Nasabah; d: DataCrm; onClick: () => void }) {
    const pel = d.peluang.filter((p) => p.nasabahId === n.id && !['closing', 'batal'].includes(p.tahap)).length;
    const pro = d.proses.filter((p) => p.nasabahId === n.id && !p.selesai);
    return (
        <button className="cr-baris" onClick={onClick}>
            <Avatar n={n} size={44} />
            <span className="cr-baris-isi">
                <b>{n.nama}<LabelKelompok n={n} /></b>
                <small>{[n.bidangUsaha || n.pekerjaan || n.kantor, n.hobi.slice(0, 2).join(', ')].filter(Boolean).join(' · ')}</small>
                <span className="cr-baris-meta">
                    <span><TitikKontak k={n.kontak} /> chat {sejak(n.terakhirChat)}</span>
                    {pel > 0 && <span>{pel} peluang</span>}
                    {pro.length > 0 && <span className={pro.some((p) => p.status.lewat) ? 'telat' : ''}>{pro.length} proses</span>}
                </span>
            </span>
            <Ikon n="chevron-right" />
        </button>
    );
}

/* ── Form nasabah ───────────────────────────────────────── */
export function FormNasabah({ awal, onTutup, onSimpan, daftar }: { awal?: Partial<Nasabah>; onTutup: () => void; onSimpan: (n: Nasabah) => void; daftar?: Nasabah[] }) {
    useKembali(true, onTutup);
    const [f, setF] = useState<any>(() => ({ kategori: 'individu', prioritas: false, hobi: [], keluarga: [], ...awal, hobiTeks: (awal?.hobi || []).join(', '), ultah: awal?.ultah || '' }));
    const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
    const set = (k: string, v: any) => setF((x: any) => ({ ...x, [k]: v }));
    const simpan = async () => {
        if (!String(f.nama || '').trim()) return setErr('Nama wajib diisi.');
        setBusy(true); setErr('');
        try {
            const r = await apiPost<{ nasabah: Nasabah }>('/api/kantor/crm/nasabah', { ...f, hobi: String(f.hobiTeks || '').split(',').map((x: string) => x.trim()).filter(Boolean), keluarga: (f.keluarga || []).filter((k: Keluarga) => k.nama?.trim()) });
            onSimpan(r.nasabah);
        } catch (e: any) { setErr(String(e.message || e)); }
        setBusy(false);
    };
    const lokasiSaya = () => navigator.geolocation?.getCurrentPosition((p) => setF((x: any) => ({ ...x, lat: +p.coords.latitude.toFixed(6), lng: +p.coords.longitude.toFixed(6) })), () => setErr('Lokasi tidak bisa diambil (izin lokasi ditolak?).'));
    return (
        <Lembar judul={f.id ? 'Ubah nasabah' : 'Nasabah baru'} onTutup={onTutup} kaki={<><button className="btn" onClick={onTutup}>Batal</button><button className="btn primary" disabled={busy} onClick={() => void simpan()}>{busy ? 'Menyimpan…' : 'Simpan'}</button></>}>
            <div className="cr-form">
                <div className="cr-form-foto"><Avatar n={{ nama: f.nama || '?', foto: f.foto, segmen: f.segmen }} size={64} /><TombolFoto label={f.foto ? 'Ganti foto' : 'Foto profil'} kamera={false} onFoto={(id) => set('foto', id)} /></div>
                <label className="cr-f lebar"><span>Nama lengkap</span><input className="input" value={f.nama || ''} onChange={(e) => set('nama', e.target.value)} autoFocus /></label>
                <label className="cr-f"><span>Dipanggil</span><input className="input" placeholder="Pak Budi, Koh Andi…" value={f.panggilan || ''} onChange={(e) => set('panggilan', e.target.value)} /></label>
                <label className="cr-f"><span>Nomor WhatsApp</span><input className="input" inputMode="tel" placeholder="0812…" value={f.wa || ''} onChange={(e) => set('wa', e.target.value)} /></label>
                <label className="cr-f"><span>Segmen</span><select className="select" value={f.kategori} onChange={(e) => set('kategori', e.target.value)}>{Object.entries(KATEGORI).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
                <label className="cr-saklar cr-f-saklar"><input type="checkbox" checked={!!f.prioritas} onChange={(e) => set('prioritas', e.target.checked)} /><span><b>Nasabah Prioritas</b><small>Bisa bersamaan dengan Pebisnis/Payroll</small></span></label>
                <label className="cr-f"><span>Pekerjaan / jabatan</span><input className="input" value={f.pekerjaan || ''} onChange={(e) => set('pekerjaan', e.target.value)} /></label>
                <label className="cr-f"><span>Kantor / nama usaha</span><input className="input" value={f.kantor || ''} onChange={(e) => set('kantor', e.target.value)} /></label>
                <label className="cr-f"><span>Bidang usaha</span><input className="input" placeholder="mis. kafe, toko bangunan, sawit" value={f.bidangUsaha || ''} onChange={(e) => set('bidangUsaha', e.target.value)} /></label>
                <label className="cr-f"><span>Awal kenal dari</span><input className="input" placeholder="mis. event cabang 2024, walk-in" value={f.kenalDari || ''} onChange={(e) => set('kenalDari', e.target.value)} /></label>
                <label className="cr-f lebar"><span>Dikenalkan oleh nasabah (opsional)</span><select className="select" value={f.kenalLewat || ''} onChange={(e) => set('kenalLewat', e.target.value)}><option value="">—</option>{(daftar || []).filter((x) => x.id !== f.id).map((x) => <option key={x.id} value={x.id}>{x.nama}</option>)}</select><small>Otomatis tercatat di peta relasi sebagai "direferensikan oleh".</small></label>
                <label className="cr-f"><span>Ulang tahun</span><input className="input" type="date" value={f.ultah || ''} onChange={(e) => set('ultah', e.target.value)} /></label>
                <label className="cr-f"><span>Enaknya dikunjungi</span><input className="input" placeholder="mis. sore, Sabtu pagi" value={f.jamKunjung || ''} onChange={(e) => set('jamKunjung', e.target.value)} /></label>
                <label className="cr-f"><span>Jadi nasabah sejak</span><input className="input" type="date" value={f.sejakNasabah || ''} onChange={(e) => set('sejakNasabah', e.target.value)} /></label>
                <label className="cr-f"><span>Tanggal menikah</span><input className="input" type="date" value={f.tglNikah || ''} onChange={(e) => set('tglNikah', e.target.value)} /></label>
                <label className="cr-f"><span>Usaha berdiri sejak</span><input className="input" type="date" value={f.tglUsaha || ''} onChange={(e) => set('tglUsaha', e.target.value)} /></label>
                <div className="cr-f"><span>Hari raya yang dirayakan</span><div className="cr-chip kecil">{Object.entries(NAMA_HARI_RAYA).map(([k, v]) => { const on = (f.hariRaya || []).includes(k); return <button type="button" key={k} className={on ? 'on' : ''} onClick={() => set('hariRaya', on ? f.hariRaya.filter((x: string) => x !== k) : [...(f.hariRaya || []), k])}>{v}</button>; })}</div></div>
                <label className="cr-f lebar"><span>Kesukaan</span><input className="input" placeholder="mis. kopi susu gula aren, tidak makan pedas, fans Persib" value={f.kesukaan || ''} onChange={(e) => set('kesukaan', e.target.value)} /></label>
                <label className="cr-f lebar"><span>Hobi (pisahkan koma)</span><input className="input" placeholder="padel, golf, mancing" value={f.hobiTeks} onChange={(e) => set('hobiTeks', e.target.value)} /></label>
                <label className="cr-f lebar"><span>Alamat</span><input className="input" value={f.alamat || ''} onChange={(e) => set('alamat', e.target.value)} /></label>
                <div className="cr-f lebar cr-lokasi"><span>Titik lokasi</span><div><b className="mono">{f.lat != null ? `${f.lat}, ${f.lng}` : 'belum ada'}</b><button className="btn" type="button" onClick={lokasiSaya}><Ikon n="map-pin" /> Pakai lokasi saya</button>{f.lat != null && <button className="btn" type="button" onClick={() => setF((x: any) => ({ ...x, lat: '', lng: '' }))}>Hapus</button>}</div><small>Dipakai untuk rute & jarak tempuh. Tidak dikirim ke AI.</small></div>
                <div className="cr-f lebar"><span>Keluarga</span>
                    {(f.keluarga as Keluarga[]).map((k, i) => (
                        <div key={i} className="cr-kel">
                            <input className="input" placeholder="Nama" value={k.nama} onChange={(e) => set('keluarga', f.keluarga.map((x: Keluarga, j: number) => (j === i ? { ...x, nama: e.target.value } : x)))} />
                            <input className="input" placeholder="Hubungan (anak, istri…)" value={k.hubungan} onChange={(e) => set('keluarga', f.keluarga.map((x: Keluarga, j: number) => (j === i ? { ...x, hubungan: e.target.value } : x)))} />
                            <input className="input" type="date" title="Ulang tahun" value={k.ultah || ''} onChange={(e) => set('keluarga', f.keluarga.map((x: Keluarga, j: number) => (j === i ? { ...x, ultah: e.target.value } : x)))} />
                            <button className="ang-buang" type="button" onClick={() => set('keluarga', f.keluarga.filter((_: any, j: number) => j !== i))} aria-label="Hapus"><Ikon n="trash" /></button>
                        </div>
                    ))}
                    <button className="ang-tambah" type="button" onClick={() => set('keluarga', [...f.keluarga, { nama: '', hubungan: '' }])}><Ikon n="plus" /> Tambah anggota keluarga</button>
                </div>
                <label className="cr-f lebar"><span>Catatan</span><textarea className="textarea" rows={3} value={f.catatan || ''} onChange={(e) => set('catatan', e.target.value)} /><small>Nomor rekening/KTP di sini otomatis disensor — simpan di Brankas.</small></label>
                <label className="cr-f lebar"><span>Hal sensitif (opsional)</span><input className="input" placeholder="mis. baru kehilangan orang tua — dipakai AI supaya bersikap peka" value={f.sensitif || ''} onChange={(e) => set('sensitif', e.target.value)} /></label>
                <label className="cr-f lebar"><span>Cara menyapa (untuk AI)</span><input className="input" placeholder='mis. selalu "Pak Haji", formal, tanpa emoji' value={f.gayaSapa || ''} onChange={(e) => set('gayaSapa', e.target.value)} /></label>
            </div>
            {err && <div className="error">{err}</div>}
        </Lembar>
    );
}

/* ── Detail nasabah ─────────────────────────────────────── */
export function DetailNasabah(p: { id: string; d: DataCrm; muat: () => void; onTutup: () => void; keChat: (jid: string) => void; edit: (n: Nasabah) => void; janjian: (n: Nasabah) => void; checkin: (n: Nasabah) => void; keRelasi: (id: string) => void }) {
    useKembali(true, p.onTutup);
    return <Lembar lebar judul="Nasabah" onTutup={p.onTutup}><ProfilNasabah {...p} /></Lembar>;
}

/** Isi profil lengkap (dipakai di lembar Nasabah & halaman Profil di chat). */
export function ProfilNasabah({ id, d, muat, onTutup, keChat, edit, janjian, checkin, keRelasi, diChat, keKartu }: { id: string; d: DataCrm; muat: () => void; onTutup: () => void; keChat?: (jid: string) => void; edit: (n: Nasabah) => void; janjian: (n: Nasabah) => void; checkin: (n: Nasabah) => void; keRelasi?: (id: string) => void; diChat?: boolean; keKartu?: () => void }) {
    const n = d.nasabah.find((x) => x.id === id);
    const [brankas, setBrankas] = useState(false);
    if (!n) return null;
    const pel = d.peluang.filter((p) => p.nasabahId === n.id);
    const pro = d.proses.filter((p) => p.nasabahId === n.id);
    const kun = d.kunjungan.filter((k) => k.nasabahId === n.id).sort((a, b) => b.at - a.at);
    const jan = d.janji.filter((j) => j.nasabahId === n.id && j.status === 'rencana').sort((a, b) => a.mulai.localeCompare(b.mulai));
    const usul = d.usulan.filter((u) => u.nasabahId === n.id);
    const relasi = n.relasi.map((r) => ({ ...r, n: d.nasabah.find((x) => x.id === r.ke) }));
    const balik = d.nasabah.filter((x) => x.id !== n.id && x.relasi.some((r) => r.ke === n.id));
    const ubahLangsung = async (x: Partial<Nasabah>) => { await apiPost('/api/kantor/crm/nasabah', { id: n.id, ...x }); muat(); };
    const terimaUsulan = async (uid: string, terima: boolean) => { await apiPost(`/api/kantor/crm/usulan/${uid}`, { terima }); muat(); };
    return (
        <>
            <div className="cr-det">
                <header className="cr-det-h">
                    <Avatar n={n} size={72} />
                    <div>
                        <h2>{n.nama}</h2>
                        <p>{[n.panggilan && `"${n.panggilan}"`, n.pekerjaan, n.kantor].filter(Boolean).join(' · ') || KATEGORI[n.kategori]}</p>
                        <div className="cr-det-tag"><LabelKelompok n={n} /><span><TitikKontak k={n.kontak} /> chat {sejak(n.terakhirChat)}</span><span><TitikKontak k={n.kontak} jenis="kunjung" /> dikunjungi {sejak(n.terakhirKunjungan)}</span></div>
                    </div>
                </header>
                <div className="cr-det-aksi">
                    {!diChat && keChat && <button className="btn primary" disabled={!n.jid} onClick={() => n.jid && keChat(n.jid)} title={n.jid ? '' : 'Isi nomor WA dulu'}><Ikon n="message-circle" /> Chat</button>}
                    <button className="btn" onClick={() => janjian(n)}><Ikon n="calendar" /> Janji</button>
                    <button className="btn" onClick={() => checkin(n)}><Ikon n="map-pin" /> Check-in</button>
                    <button className="btn" onClick={() => edit(n)}><Ikon n="pencil" /> Ubah</button>
                </div>

                {usul.length > 0 && (
                    <section className="cr-blok cr-usul">
                        <h4><Ikon n="wand-sparkles" /> Usulan dari chat <small>setujui supaya tercatat</small></h4>
                        {usul.map((u) => <div key={u.id} className="cr-usul-r"><span><em>{u.jenis}</em> {u.ringkas}</span><button className="btn" onClick={() => void terimaUsulan(u.id, false)}>Abaikan</button><button className="btn primary" onClick={() => void terimaUsulan(u.id, true)}>Catat</button></div>)}
                    </section>
                )}

                <div className="cr-det-grid">
                    <section className="cr-blok">
                        <h4>Tentang</h4>
                        <dl className="cr-dl">
                            {n.kantor && <><dt>Kantor / usaha</dt><dd>{n.kantor}{n.bidangUsaha ? ` · ${n.bidangUsaha}` : ''}</dd></>}
                            {!n.kantor && n.bidangUsaha && <><dt>Bidang usaha</dt><dd>{n.bidangUsaha}</dd></>}
                            <dt>Awal kenal</dt><dd>{[n.kenalDari, n.kenalLewat && `dikenalkan ${d.nasabah.find((x) => x.id === n.kenalLewat)?.nama || ''}`].filter(Boolean).join(' · ') || '–'}</dd>
                            <dt>Ulang tahun</dt><dd>{n.ultah ? new Date(`${n.ultah}T12:00:00`).toLocaleDateString('id-ID', { day: 'numeric', month: 'long' }) : '–'}</dd>
                            <dt>WhatsApp</dt><dd className="mono">{n.wa || '–'}</dd>
                            <dt>Alamat</dt><dd>{n.alamat || '–'}{n.lat != null && <a className="cr-link" href={`https://www.google.com/maps/dir/?api=1&destination=${n.lat},${n.lng}`} target="_blank" rel="noreferrer"> · rute</a>}</dd>
                            <dt>Enaknya ditemui</dt><dd>{n.jamKunjung || '–'}</dd>
                            {n.kesukaan && <><dt>Kesukaan</dt><dd>{n.kesukaan}</dd></>}
                            <dt>Nasabah sejak</dt><dd>{tglPanjang(n.sejakNasabah)}</dd>
                            {n.tglNikah && <><dt>Menikah</dt><dd>{tglPanjang(n.tglNikah)}</dd></>}
                            {n.tglUsaha && <><dt>Usaha berdiri</dt><dd>{tglPanjang(n.tglUsaha)}</dd></>}
                            {!!n.hariRaya?.length && <><dt>Hari raya</dt><dd>{n.hariRaya.map((h) => NAMA_HARI_RAYA[h]).join(', ')}</dd></>}
                            <dt>Hobi</dt><dd>{n.hobi.length ? n.hobi.map((h) => <span key={h} className="cr-pil">{h}</span>) : '–'}</dd>
                            {!!n.minat?.length && <><dt>Minat</dt><dd>{n.minat.map((h) => <span key={h} className="cr-pil biru">{h}</span>)}</dd></>}
                        </dl>
                        {n.sensitif && <p className="cr-sensitif"><Ikon n="heart" /> {n.sensitif}</p>}
                    </section>
                    <section className="cr-blok">
                        <h4>Keluarga</h4>
                        {n.keluarga.length ? <ul className="cr-kel-list">{n.keluarga.map((k, i) => <li key={i}><b>{k.nama}</b><span>{k.hubungan}{k.ultah ? ` · ultah ${new Date(`${k.ultah}T12:00:00`).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })}` : ''}{k.catatan ? ` · ${k.catatan}` : ''}</span></li>)}</ul> : <p className="cr-redup">Belum ada. Tambah lewat Ubah, atau setujui usulan dari chat.</p>}
                    </section>
                    <section className="cr-blok">
                        <h4>Produk <small>{n.produk.length} dimiliki</small></h4>
                        <div className="cr-produk">{d.produk.map((p) => { const punya = n.produk.includes(p.nama); return <button key={p.id} className={punya ? 'on' : ''} onClick={() => void ubahLangsung({ produk: punya ? n.produk.filter((x) => x !== p.nama) : [...n.produk, p.nama] })} title={punya ? 'Ketuk untuk hapus' : 'Ketuk kalau sudah dimiliki'}>{punya && <Ikon n="circle-check" />}{p.nama}</button>; })}</div>
                    </section>
                    <section className="cr-blok">
                        <h4>Peluang &amp; proses</h4>
                        {!pel.length && !pro.length && <p className="cr-redup">Belum ada. Tambah dari tab Pipeline atau Proses.</p>}
                        {pel.map((p) => <div key={p.id} className="cr-mini"><b>{p.produk}</b><span>{TAHAP.find((t) => t.k === p.tahap)?.label || (p.tahap === 'batal' ? 'Batal' : p.tahap)}{p.nilai ? ` · Rp${p.nilai.toLocaleString('id-ID')}` : ''}</span></div>)}
                        {pro.map((p) => <div key={p.id} className={`cr-mini ${p.status.lewat ? 'telat' : ''}`}><b>{p.produk}</b><span>{p.selesai ? 'Selesai' : `${p.tahapList[p.tahap]} · ${p.status.hari} hari${p.status.lewat ? ' · lewat batas' : ''}`}</span></div>)}
                    </section>
                    <section className="cr-blok">
                        <h4>Jadwal &amp; kunjungan</h4>
                        {jan.map((j) => <div key={j.id} className="cr-mini"><b>{tglPendek(j.mulai)} {jamDari(j.mulai)}</b><span>{j.judul}</span></div>)}
                        {kun.slice(0, 5).map((k) => <Kunj key={k.id} k={k} />)}
                        {!jan.length && !kun.length && <p className="cr-redup">Belum ada janji atau kunjungan.</p>}
                    </section>
                    <section className="cr-blok">
                        <h4>Relasi {keRelasi && <button className="cr-link" onClick={() => keRelasi(n.id)}>Buka di tab Relasi</button>}</h4>
                        {(relasi.length > 0 || balik.length > 0 || n.keluarga.length > 0) && <div className="cr-surya-kecil"><PetaSurya d={d} n={n} /></div>}
                        {!relasi.length && !balik.length && <p className="cr-redup">Belum ada relasi. Tambah di tab Relasi.</p>}
                        {relasi.map((r, i) => <div key={i} className="cr-mini"><b>{r.n?.nama || r.ke.replace(/^~/, '')}</b><span>{r.jenis}</span></div>)}
                        {balik.map((x) => <div key={x.id} className="cr-mini"><b>{x.nama}</b><span>{x.relasi.find((r) => r.ke === n.id)?.jenis}</span></div>)}
                    </section>
                    <BahanObrolan n={n} />
                    <MomenHadiah n={n} muat={muat} keKartu={keKartu} />
                    {n.catatan && <section className="cr-blok lebar"><h4>Catatan</h4><p className="cr-catatan">{n.catatan}</p></section>}
                    <section className="cr-blok lebar">
                        <h4><Ikon n="lock" /> Brankas <small>KTP & rekening · terenkripsi, tidak dibaca AI</small></h4>
                        <div className="cr-brankas-r">
                            <span>{n.brankas ? <>KTP <b className="mono">{n.brankas.ktp || '–'}</b> · Rek <b className="mono">{n.brankas.norek.join(', ') || '–'}</b></> : 'Kosong'}</span>
                            <button className="btn" onClick={() => setBrankas(true)}>{n.brankas ? 'Buka' : 'Isi'}</button>
                        </div>
                    </section>
                    <section className="cr-blok lebar cr-pengaturan">
                        <label className="cr-saklar"><input type="checkbox" checked={!!n.ultahOtomatis} onChange={(e) => void ubahLangsung({ ultahOtomatis: e.target.checked })} /><span><b>Ucapan otomatis</b><small>Ulang tahun, hari raya, ulang tahun jadi nasabah, pernikahan & usaha — dikirim 07.30 WIB dengan jeda 10 menit untuk dibatalkan. Kalau mati, tetap disiapkan sebagai draf satu ketuk.</small></span></label>
                        {n.ultahOtomatis && <label className="cr-saklar kecil sub"><input type="checkbox" checked={!!n.ultahKeluarga} onChange={(e) => void ubahLangsung({ ultahKeluarga: e.target.checked })} /><span>Termasuk ulang tahun keluarganya</span></label>}
                        <label className="cr-saklar"><input type="checkbox" checked={!!n.otomatis} onChange={(e) => void ubahLangsung({ otomatis: e.target.checked })} /><span><b>Balasan otomatis untuk chat ringan</b><small>Salam, terima kasih, konfirmasi janji, FAQ "boleh otomatis". Angka, keluhan & hal penting tetap ke Bapak. Ada jeda 90 detik untuk dibatalkan.</small></span></label>
                        <button className="cr-link bahaya" onClick={async () => { if (await konfirmasi(`Hapus ${n.nama} beserta peluang, proses, kunjungan & brankasnya? Tidak bisa dibatalkan.`, { ok: 'Hapus', bahaya: true })) { await apiPost(`/api/kantor/crm/nasabah/${n.id}/hapus`, {}); onTutup(); muat(); } }}>Hapus nasabah</button>
                    </section>
                </div>
            </div>
            {brankas && <BrankasLembar n={n} adaPin={d.pinBrankas} onTutup={() => setBrankas(false)} muat={muat} />}
        </>
    );
}
function Kunj({ k }: { k: { at: number; catatan?: string; foto: string[]; hasil?: string } }) {
    return (
        <div className="cr-kunj">
            <b>{new Date(k.at).toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric', month: 'short' })}</b>
            <span>{k.hasil || k.catatan || 'Kunjungan'}</span>
            {k.foto.length > 0 && <div className="cr-kunj-foto">{k.foto.slice(0, 4).map((f) => <FotoKecil key={f} id={f} />)}</div>}
        </div>
    );
}
export function FotoKecil({ id }: { id: string }) { const u = useFoto(id); return u ? <a href={u} target="_blank" rel="noreferrer"><img src={u} alt="" /></a> : <span className="cr-foto-ph" />; }

function BrankasLembar({ n, adaPin, onTutup, muat }: { n: Nasabah; adaPin: boolean; onTutup: () => void; muat: () => void }) {
    const [pin, setPin] = useState(''); const [pin2, setPin2] = useState('');
    const [isi, setIsi] = useState<{ ktp?: string; norek: string[] } | null>(null);
    const [setuju, setSetuju] = useState(!!n.brankas?.setuju);
    const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
    React.useEffect(() => { if (!isi) return; const t = setTimeout(() => { setIsi(null); setPin(''); }, 60_000); return () => clearTimeout(t); }, [isi]);
    const jalan = async (f: () => Promise<void>) => { setBusy(true); setErr(''); try { await f(); } catch (e: any) { setErr(String(e.message || e)); } setBusy(false); };
    return (
        <Lembar judul={<><Ikon n="lock" /> Brankas · {n.nama}</>} onTutup={onTutup}>
            {!adaPin ? (
                <div className="cr-form">
                    <p className="cr-redup lebar">Buat PIN brankas 6–8 angka (beda dari sandi kantor). Isi brankas hanya bisa dibuka dengan PIN ini, server pun tidak bisa membacanya. <b>Kalau PIN lupa, isinya tidak bisa dipulihkan.</b></p>
                    <label className="cr-f"><span>PIN baru</span><input className="input mono" type="password" inputMode="numeric" value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 8))} /></label>
                    <label className="cr-f"><span>Ulangi PIN</span><input className="input mono" type="password" inputMode="numeric" value={pin2} onChange={(e) => setPin2(e.target.value.replace(/\D/g, '').slice(0, 8))} /></label>
                    <button className="btn primary lebar" disabled={busy || pin.length < 6 || pin !== pin2} onClick={() => void jalan(async () => { await apiPost('/api/kantor/crm/brankas/pin', { pin }); setPin(''); setPin2(''); muat(); })}>Buat PIN</button>
                </div>
            ) : !isi ? (
                <div className="cr-form">
                    <label className="cr-f lebar"><span>PIN brankas</span><input className="input mono" type="password" inputMode="numeric" autoFocus value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 8))} onKeyDown={(e) => { if (e.key === 'Enter' && pin.length >= 6) void jalan(async () => { const r = await apiPost<{ isi: any }>(`/api/kantor/crm/brankas/${n.id}/buka`, { pin }); setIsi({ ktp: r.isi.ktp || '', norek: r.isi.norek?.length ? r.isi.norek : [''] }); }); }} /></label>
                    <button className="btn primary lebar" disabled={busy || pin.length < 6} onClick={() => void jalan(async () => { const r = await apiPost<{ isi: any }>(`/api/kantor/crm/brankas/${n.id}/buka`, { pin }); setIsi({ ktp: r.isi.ktp || '', norek: r.isi.norek?.length ? r.isi.norek : [''] }); })}>Buka brankas</button>
                </div>
            ) : (
                <div className="cr-form">
                    <p className="cr-redup lebar">Tertutup otomatis 1 menit lagi.</p>
                    <label className="cr-f lebar"><span>Nomor KTP (16 angka)</span><input className="input mono" inputMode="numeric" value={isi.ktp || ''} onChange={(e) => setIsi({ ...isi, ktp: e.target.value.replace(/\D/g, '').slice(0, 16) })} /></label>
                    {isi.norek.map((r, i) => <label key={i} className="cr-f lebar"><span>Nomor rekening {i + 1}</span><input className="input mono" inputMode="numeric" value={r} onChange={(e) => setIsi({ ...isi, norek: isi.norek.map((x, j) => (j === i ? e.target.value.replace(/\D/g, '').slice(0, 20) : x)) })} /></label>)}
                    {isi.norek.length < 5 && <button className="ang-tambah lebar" onClick={() => setIsi({ ...isi, norek: [...isi.norek, ''] })}><Ikon n="plus" /> Tambah rekening</button>}
                    <label className="cr-saklar lebar"><input type="checkbox" checked={setuju} onChange={(e) => setSetuju(e.target.checked)} /><span><b>Nasabah setuju datanya saya simpan</b></span></label>
                    <button className="btn primary lebar" disabled={busy} onClick={() => void jalan(async () => { await apiPost(`/api/kantor/crm/brankas/${n.id}/simpan`, { pin, ktp: isi.ktp, norek: isi.norek, setuju }); setIsi(null); setPin(''); muat(); onTutup(); })}>Simpan &amp; tutup</button>
                </div>
            )}
            {err && <div className="error">{err}</div>}
        </Lembar>
    );
}

/** Bahan obrolan hari ini dari berita kantor yang relevan dengan nasabah. */
export function BahanObrolan({ n }: { n: Nasabah }) {
    const [x, setX] = useState<{ bahan: Array<{ judul: string; kaitan: string; sapa: string }>; kosong?: string } | null>(null);
    const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
    const ambil = async (paksa = false) => { setBusy(true); setErr(''); try { setX(await apiGet<any>(`/api/kantor/crm/bahan/${n.id}${paksa ? '?paksa=1' : ''}`)); } catch (e: any) { setErr(String(e.message || e)); } setBusy(false); };
    return (
        <section className="cr-blok lebar">
            <h4><Ikon n="newspaper" /> Bahan obrolan hari ini <small>dari berita kantor, sesuai hobi & usahanya</small>{x && <button className="cr-link" disabled={busy} onClick={() => void ambil(true)}>Cari ulang</button>}</h4>
            {!x && !busy && <button className="btn" onClick={() => void ambil()}>Cari bahan obrolan</button>}
            {busy && <div className="cr-usulan-skel kolom"><i /><i /></div>}
            {x && !busy && (x.bahan.length ? x.bahan.map((b, i) => <div key={i} className="cr-bahan"><b>{b.judul}</b><small>{b.kaitan}</small><p>"{b.sapa}"</p></div>) : <p className="cr-redup">{x.kosong || 'Tidak ada berita yang relevan hari ini.'}</p>)}
            {err && <div className="error">{err}</div>}
        </section>
    );
}

/** Riwayat ucapan & pelacak hadiah. */
export function MomenHadiah({ n, muat, keKartu }: { n: Nasabah; muat: () => void; keKartu?: () => void }) {
    const [tambah, setTambah] = useState(false);
    const [h, setH] = useState({ tgl: new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10), barang: '', catatan: '' });
    const [kartu, setKartu] = useState(false);
    const hadiah = [...(n.hadiah || [])].sort((a, b) => b.tgl.localeCompare(a.tgl));
    const ucapan = [...(n.riwayatUcapan || [])].reverse().slice(0, 4);
    const simpan = async (list: any[]) => { await apiPost('/api/kantor/crm/nasabah', { id: n.id, hadiah: list }); muat(); };
    return (
        <section className="cr-blok lebar">
            <h4><Ikon n="gift" /> Momen &amp; hadiah <button className="cr-link" onClick={() => (keKartu ? keKartu() : setKartu(true))}>Buat kartu ucapan</button></h4>
            <div className="cr-momen">
                <div>
                    <h5>Ucapan terakhir</h5>
                    {ucapan.length ? ucapan.map((u, i) => <div key={i} className="cr-mini"><b>{new Date(u.at).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })}</b><span>{u.teks.slice(0, 90)}{u.teks.length > 90 ? '…' : ''} · {u.cara}</span></div>) : <p className="cr-redup">Belum ada ucapan tercatat.</p>}
                </div>
                <div>
                    <h5>Hadiah {n.prioritas && <small>nasabah Prioritas</small>}</h5>
                    {hadiah.length ? hadiah.map((x) => <div key={x.id} className="cr-mini"><b>{tglPanjang(x.tgl)}</b><span>{x.barang}{x.catatan ? ` · ${x.catatan}` : ''}</span><button className="cr-link bahaya" onClick={() => void simpan((n.hadiah || []).filter((y) => y.id !== x.id))}>Hapus</button></div>) : <p className="cr-redup">Belum ada hadiah tercatat.</p>}
                    {tambah ? (
                        <div className="cr-hadiah-f">
                            <input className="input" type="date" value={h.tgl} onChange={(e) => setH({ ...h, tgl: e.target.value })} />
                            <input className="input" placeholder="Hadiah, mis. parsel lebaran" value={h.barang} onChange={(e) => setH({ ...h, barang: e.target.value })} />
                            <input className="input" placeholder="Catatan (opsional)" value={h.catatan} onChange={(e) => setH({ ...h, catatan: e.target.value })} />
                            <div><button className="btn" onClick={() => setTambah(false)}>Batal</button><button className="btn primary" disabled={!h.barang.trim()} onClick={async () => { await simpan([...(n.hadiah || []), { ...h }]); setTambah(false); setH({ ...h, barang: '', catatan: '' }); }}>Simpan</button></div>
                        </div>
                    ) : <button className="ang-tambah" onClick={() => setTambah(true)}><Ikon n="plus" /> Catat hadiah</button>}
                </div>
            </div>
            {kartu && <KartuUcapan n={n} onTutup={() => setKartu(false)} />}
        </section>
    );
}
