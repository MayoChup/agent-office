import React, { useEffect, useMemo, useRef, useState } from 'react';
import { apiGet, apiPost } from '../../kantor/connection';
import { useApi } from '../../kantor/api';
import { useInterval } from '../../kantor/aktif';
import { Ikon } from '../../components/Ikon';
import { DataCrm, Nasabah, Usulan, Avatar, Kosong, waktuChat, sejak, KATEGORI, tglPendek, jamDari, Lembar, LembarMenyatu, TAHAP, teksPesan, type OtoLog } from './data';
import { ProfilNasabah, BahanObrolan, MomenHadiah } from './Nasabah';
import { KartuUcapan, Tema } from './Kartu';
import { FormJanji, FormCheckin, FormPeluang } from './Kerja';
export interface AksiNasabah { edit: (n: Nasabah) => void; janjian: (n: Nasabah) => void; checkin: (n: Nasabah) => void; keRelasi: (id: string) => void }

interface ItemChat { jid: string; nama: string; terakhir: { teks: string; waktu: number; dariSaya: boolean }; belumDibalas: boolean; nasabahId: string | null; namaNasabah: string | null; foto: string | null; segmen: string | null }
interface Pesan { id: string; dariSaya: boolean; teks: string; waktu: number; otomatis?: boolean; kantor?: boolean; jenisMedia?: string }
interface Analisis { usulan: Array<{ teks: string; tujuan: string }>; tangkap: Array<{ jenis: string; ringkas: string }>; ringan: boolean; otomatis?: string; alasanTidakOtomatis?: string }
interface Menunggu { id: string; jid: string; teks: string; otomatis?: boolean; tunggu?: number; gambar?: number }

export function ChatCrm({ d, muat, aksi, jidAwal }: { d: DataCrm; muat: () => void; aksi: AksiNasabah; jidAwal?: string | null }) {
    const daftar = useApi<{ chat: ItemChat[]; waTersambung: boolean; menunggu: Menunggu[] }>('/api/kantor/crm/chat', 15_000);
    const [jid, setJid] = useState<string | null>(jidAwal || null);
    useEffect(() => { if (jidAwal) setJid(jidAwal); }, [jidAwal]);
    const [q, setQ] = useState(''); const [saring, setSaring] = useState<'semua' | 'nasabah' | 'belum'>('nasabah');
    const xs = useMemo(() => (daftar.data?.chat || []).filter((c) => (saring === 'semua' || (saring === 'nasabah' ? !!c.nasabahId : c.belumDibalas)) && (!q.trim() || `${c.namaNasabah || ''} ${c.nama}`.toLowerCase().includes(q.trim().toLowerCase()))), [daftar.data, saring, q]);
    // Nasabah yang belum pernah chat sejak CRM aktif tetap bisa dibuka dari profil (jid dari nomor).
    const aktif = (daftar.data?.chat || []).find((c) => c.jid === jid);
    const nasabahAktif = jid ? d.nasabah.find((n) => n.jid === jid) || null : null;
    return (
        <section className={`cr-chat ${jid ? 'buka' : ''}`}>
            <aside className="cr-chat-list">
                {daftar.data && !daftar.data.waTersambung && <div className="cr-wa-mati"><Ikon n="triangle-exclamation-point" /> WhatsApp kantor sedang tidak tersambung. Pesan baru belum masuk & kiriman menunggu.</div>}
                <label className="cr-cari"><Ikon n="search" /><input placeholder="Cari chat" value={q} onChange={(e) => setQ(e.target.value)} /></label>
                <div className="cr-chip kecil">{([['nasabah', 'Nasabah'], ['belum', 'Belum dibalas'], ['semua', 'Semua']] as const).map(([k, l]) => <button key={k} className={saring === k ? 'on' : ''} onClick={() => setSaring(k)}>{l}</button>)}</div>
                <div className="cr-chat-item-wrap">
                    {!xs.length && <Kosong ikon="message-circle" judul={saring === 'nasabah' ? 'Belum ada chat nasabah' : 'Belum ada chat'} teks={saring === 'nasabah' ? 'Chat WhatsApp baru akan muncul di sini. Buka "Semua" untuk menautkan chat ke nasabah.' : 'Pesan WhatsApp baru (sejak CRM aktif) akan muncul di sini.'} />}
                    {xs.map((c) => (
                        <button key={c.jid} className={`cr-chat-item ${jid === c.jid ? 'on' : ''}`} onClick={() => setJid(c.jid)}>
                            <Avatar n={{ nama: c.namaNasabah || c.nama, foto: c.foto, segmen: c.segmen as any }} size={42} />
                            <span><b>{c.namaNasabah || c.nama}{!c.nasabahId && <em> · belum ditautkan</em>}</b><small>{c.terakhir.dariSaya ? 'Anda: ' : ''}{teksPesan(c.terakhir.teks)}</small></span>
                            <span className="cr-chat-jam"><small>{waktuChat(c.terakhir.waktu)}</small>{c.belumDibalas && <i />}</span>
                        </button>
                    ))}
                </div>
            </aside>
            {jid ? <Percakapan key={jid} jid={jid} nama={aktif?.nama || nasabahAktif?.nama || jid.split('@')[0]} d={d} muat={() => { muat(); daftar.reload(); }} kembali={() => setJid(null)} aksi={aksi} menunggu={(daftar.data?.menunggu || []).filter((m) => m.jid === jid)} />
                : <div className="cr-chat-kosong"><Kosong ikon="message-circle" judul="Pilih chat" teks="AI menyiapkan usulan balasan dengan gaya Bapak. Bapak yang menekan Kirim." /></div>}
        </section>
    );
}

type Hal = 'profil' | 'ringkas' | 'setuju' | 'janji' | 'proses' | 'kartu' | 'kunjungan' | 'tawar' | 'hadiah';
function Percakapan({ jid, nama, d, muat, kembali, aksi, menunggu }: { jid: string; nama: string; d: DataCrm; muat: () => void; kembali: () => void; aksi: AksiNasabah; menunggu: Menunggu[] }) {
    const [isi, setIsi] = useState<{ pesan: Pesan[]; nasabah: Nasabah | null; analisis: { at: number; untuk: string; hasil: Analisis } | null; usulan: Usulan[] } | null>(null);
    const [teks, setTeks] = useState(''); const [dariUsul, setDariUsul] = useState<string | undefined>();
    const [mikir, setMikir] = useState(false); const [err, setErr] = useState('');
    const [kirimStatus, setKirimStatus] = useState<Record<string, 'tunggu' | 'ok' | string>>({});
    const [hal, setHal] = useState<Hal | null>(null); const [tautkan, setTautkan] = useState(false); const [niatBuka, setNiatBuka] = useState(false);
    const [kartuAwal, setKartuAwal] = useState<{ teks?: string; tema?: Tema; usulId?: string }>({}); const [janjiForm, setJanjiForm] = useState(false);
    const bawah = useRef<HTMLDivElement>(null);
    const muatIsi = () => apiGet<any>(`/api/kantor/crm/chat/${encodeURIComponent(jid)}`).then(setIsi).catch((e) => setErr(String(e.message || e)));
    useEffect(() => { void muatIsi(); }, [jid]); // eslint-disable-line react-hooks/exhaustive-deps
    useInterval(() => void muatIsi(), 5000);
    useEffect(() => { bawah.current?.scrollIntoView({ block: 'end' }); }, [isi?.pesan.length]);
    const n = isi?.nasabah ? d.nasabah.find((x) => x.id === isi.nasabah!.id) || isi.nasabah : null;
    const terakhir = isi?.pesan[isi.pesan.length - 1];
    const segar = !!isi?.analisis && !!terakhir && isi.analisis.untuk === terakhir.id;
    const analisis = isi?.analisis?.hasil;
    const mintaUsulan = async (niat?: string) => {
        if (!n) return setTautkan(true);
        setMikir(true); setErr('');
        try { const r = await apiPost<any>(`/api/kantor/crm/chat/${encodeURIComponent(jid)}/analisis`, { niat }); setIsi((x) => (x ? { ...x, analisis: r.analisis, usulan: r.usulan } : x)); } catch (e: any) { setErr(String(e.message || e)); }
        setMikir(false);
    };
    const sudahMinta = useRef(false);
    useEffect(() => { if (isi && n && terakhir && !terakhir.dariSaya && !segar && !sudahMinta.current) { sudahMinta.current = true; void mintaUsulan(); } }, [isi?.pesan.length, n?.id]); // eslint-disable-line react-hooks/exhaustive-deps
    const kirim = async () => {
        const t = teks.trim(); if (!t) return;
        setErr('');
        try {
            const r = await apiPost<{ id: string }>(`/api/kantor/crm/chat/${encodeURIComponent(jid)}/kirim`, { teks: t, usul: dariUsul });
            setTeks(''); setDariUsul(undefined); setKirimStatus((s) => ({ ...s, [r.id]: 'tunggu' }));
            for (let i = 0; i < 20; i++) {
                await new Promise((ok) => setTimeout(ok, 1500));
                const h = await apiGet<{ hasil: { ok: boolean; error?: string } | null }>(`/api/kantor/crm/kirim/${r.id}`);
                if (h.hasil) { setKirimStatus((s) => ({ ...s, [r.id]: h.hasil!.ok ? 'ok' : h.hasil!.error || 'gagal' })); if (h.hasil.ok) void muatIsi(); break; }
            }
        } catch (e: any) { setErr(String(e.message || e)); }
    };
    const gagal = Object.values(kirimStatus).filter((v) => v !== 'tunggu' && v !== 'ok');
    const sedang = Object.values(kirimStatus).filter((v) => v === 'tunggu').length;
    const nSetuju = (isi?.usulan.length || 0) + menunggu.filter((m) => m.otomatis).length;
    const proses = n ? d.proses.filter((p) => p.nasabahId === n.id && !p.selesai) : [];
    const RAIL: Array<{ k: Hal; ikon: string; label: string; badge?: number; merah?: boolean }> = [
        { k: 'profil', ikon: 'user', label: 'Profil' }, { k: 'ringkas', ikon: 'scroll-text', label: 'Ringkasan' },
        { k: 'setuju', ikon: 'circle-check', label: 'Persetujuan', badge: nSetuju }, { k: 'janji', ikon: 'calendar', label: 'Janji' },
        { k: 'proses', ikon: 'hourglass', label: 'Proses', badge: proses.length, merah: proses.some((p) => p.status.lewat) },
        { k: 'kartu', ikon: 'image', label: 'Kartu ucapan' }, { k: 'kunjungan', ikon: 'map-pin', label: 'Kunjungan' },
        { k: 'tawar', ikon: 'briefcase', label: 'Tawarkan' }, { k: 'hadiah', ikon: 'gift', label: 'Hadiah' },
    ];
    const pilihHal = (k: Hal) => { setJanjiForm(false); if (k === 'kartu' && hal !== 'kartu') setKartuAwal({}); setHal(hal === k ? null : k); };
    const bukaKartu = (awal: { teks?: string; tema?: Tema; usulId?: string }) => { setKartuAwal(awal); setHal('kartu'); };
    const kirimKartu = async (gambar: string, keterangan: string) => {
        const r = await apiPost<{ id: string }>(`/api/kantor/crm/chat/${encodeURIComponent(jid)}/kirim-gambar`, { data: gambar, teks: keterangan, usul: kartuAwal.usulId });
        setKirimStatus((s) => ({ ...s, [r.id]: 'tunggu' }));
        void muatIsi(); muat();
    };
    return (
        <>
            <div className="cr-percakapan">
                <header className="cr-pc-h">
                    <button className="cr-kembali" onClick={kembali} aria-label="Kembali"><Ikon n="chevron-left" /></button>
                    <button className="cr-pc-siapa" onClick={() => (n ? pilihHal('profil') : setTautkan(true))} title={n ? 'Lihat profil' : 'Tautkan ke nasabah'}>
                        <Avatar n={{ nama: n?.nama || nama, foto: n?.foto, segmen: n?.segmen }} size={38} />
                        <span className="cr-pc-nama">
                            <b>{n?.nama || nama}</b>
                            <small>{n ? <>{n.prioritas ? 'Prioritas · ' : ''}{KATEGORI[n.kategori]} · chat {sejak(n.terakhirChat)}</> : 'Belum ditautkan — ketuk untuk menautkan'}</small>
                        </span>
                    </button>
                    {!n && <button className="btn primary" onClick={() => setTautkan(true)}><Ikon n="link" /> Tautkan</button>}
                </header>
                <div className="cr-pc-tengah">
                    <div className="cr-pc-kolom">
                        <div className="cr-pc-isi">
                            {!isi && <p className="cr-redup">Memuat…</p>}
                            {isi && !isi.pesan.length && <Kosong ikon="message-circle" judul="Belum ada pesan" teks="Pesan baru sejak CRM aktif akan tampil di sini. Bapak bisa mulai chat duluan." />}
                            {isi?.pesan.map((m, i) => {
                                const tglBaru = i === 0 || new Date(isi.pesan[i - 1].waktu).toDateString() !== new Date(m.waktu).toDateString();
                                return (
                                    <React.Fragment key={m.id || i}>
                                        {tglBaru && <div className="cr-pc-tgl">{new Date(m.waktu).toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long' })}</div>}
                                        <div className={`cr-bubble ${m.dariSaya ? 'saya' : ''}`}><span>{m.jenisMedia && <em className="cr-media"><Ikon n="image" /> {m.jenisMedia === 'gambar' ? 'Gambar' : m.jenisMedia}</em>}{m.teks === '[Gambar]' ? '' : /^\[lokasi (-?[\d.]+),(-?[\d.]+)\]$/.test(m.teks) ? <a href={`https://www.google.com/maps?q=${m.teks.slice(8, -1)}`} target="_blank" rel="noreferrer">Membagikan lokasi · buka peta</a> : m.teks}</span><small>{m.otomatis ? 'otomatis · ' : ''}{new Date(m.waktu).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}</small></div>
                                    </React.Fragment>
                                );
                            })}
                            {menunggu.map((m) => <TungguKirim key={m.id} m={m} onBatal={muat} />)}
                            <div ref={bawah} />
                        </div>
                        <div className="cr-pc-kaki">
                            {(sedang > 0 || gagal.length > 0) && <div className={`cr-kirim-st ${gagal.length ? 'gagal' : ''}`}>{gagal.length ? <><Ikon n="triangle-exclamation-point" /> {gagal[gagal.length - 1]}</> : <><Ikon n="hourglass" /> Mengirim lewat WhatsApp…</>}</div>}
                            {n && (
                                <div className="cr-usulan">
                                    <div className="cr-usulan-h">
                                        <span><Ikon n="wand-sparkles" /> Usulan AI {analisis && !segar && <em>(ada pesan baru)</em>}</span>
                                        <button className="cr-link" disabled={mikir} onClick={() => setNiatBuka(true)}>Mau bilang apa?</button>
                                        <button className="cr-link" disabled={mikir} onClick={() => void mintaUsulan()}>{mikir ? 'Menyusun…' : analisis ? 'Susun ulang' : 'Minta usulan'}</button>
                                    </div>
                                    {mikir && <div className="cr-usulan-skel"><i /><i /><i /></div>}
                                    {!mikir && analisis?.usulan.length ? <div className="cr-usulan-list">{analisis.usulan.map((u, i) => <button key={i} onClick={() => { setTeks(u.teks); setDariUsul(u.teks); }}><small>{u.tujuan}</small>{u.teks}</button>)}</div> : null}
                                </div>
                            )}
                            <form className="cr-tulis" onSubmit={(e) => { e.preventDefault(); void kirim(); }}>
                                <textarea rows={Math.min(5, Math.max(1, teks.split('\n').length))} placeholder="Tulis pesan…" value={teks} onChange={(e) => setTeks(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && window.matchMedia('(min-width: 768px)').matches) { e.preventDefault(); void kirim(); } }} />
                                <button className="btn primary" type="submit" disabled={!teks.trim()} aria-label="Kirim"><Ikon n="arrow-right" /> <span className="cr-hp-sembunyi">Kirim</span></button>
                            </form>
                            {err && <div className="error">{err}</div>}
                        </div>
                    </div>
                    {n && (
                        <nav className="cr-rail" aria-label="Alat chat">
                            {RAIL.map((r) => <button key={r.k} className={hal === r.k ? 'on' : ''} onClick={() => pilihHal(r.k)} aria-pressed={hal === r.k} title={r.label}><Ikon n={r.ikon} /><small>{r.label}</small>{!!r.badge && <i className={r.merah ? 'merah' : ''}>{r.badge}</i>}</button>)}
                        </nav>
                    )}
                    {n && hal && (
                        <section className="cr-hal" aria-label={RAIL.find((r) => r.k === hal)?.label}>
                            <header><b>{RAIL.find((r) => r.k === hal)?.label}</b><button className="cr-link" onClick={() => setHal(null)}>Kembali ke chat</button></header>
                            <div className="cr-hal-isi">
                                {hal === 'profil' && <ProfilNasabah id={n.id} d={d} muat={muat} onTutup={() => setHal(null)} diChat edit={aksi.edit} janjian={() => { setHal('janji'); setJanjiForm(true); }} checkin={() => setHal('kunjungan')} keRelasi={aksi.keRelasi} keKartu={() => bukaKartu({})} />}
                                {hal === 'ringkas' && <HalRingkas n={n} jid={jid} jumlah={isi?.pesan.length || 0} sejakT={isi?.pesan[0]?.waktu} muat={muat} />}
                                {hal === 'setuju' && <HalSetuju usulan={isi?.usulan || []} menunggu={menunggu} analisis={analisis} n={n} d={d} muat={() => { void muatIsi(); muat(); }} keKartu={bukaKartu} keKunjungan={() => setHal('kunjungan')} />}
                                {hal === 'janji' && !janjiForm && <HalJanji n={n} d={d} isiTeks={(t) => { setTeks(t); setHal(null); }} janjiBaru={() => setJanjiForm(true)} />}
                                {hal === 'proses' && <HalProses n={n} d={d} isiTeks={(t) => { setTeks(t); setHal(null); }} />}
                                <LembarMenyatu.Provider value>
                                    {hal === 'janji' && janjiForm && <FormJanji d={d} n={n} onTutup={() => setJanjiForm(false)} onSimpan={() => { setJanjiForm(false); muat(); }} />}
                                    {hal === 'kartu' && <KartuUcapan key={`${kartuAwal.usulId || ''}${kartuAwal.tema || ''}`} n={n} teksAwal={kartuAwal.teks} temaAwal={kartuAwal.tema} onTutup={() => setHal(null)} onKirim={kirimKartu} />}
                                    {hal === 'kunjungan' && <HalKunjungan n={n} d={d} muat={muat} tutup={() => setHal(null)} />}
                                    {hal === 'tawar' && <HalTawar n={n} d={d} muat={muat} minta={(niat) => { setHal(null); void mintaUsulan(niat); }} />}
                                    {hal === 'hadiah' && <div className="cr-hal-blok lebar-penuh"><MomenHadiah n={n} muat={muat} keKartu={() => bukaKartu({})} /></div>}
                                </LembarMenyatu.Provider>
                            </div>
                        </section>
                    )}
                </div>
            </div>
            {tautkan && <Tautkan jid={jid} nama={nama} d={d} onTutup={() => setTautkan(false)} onSelesai={() => { setTautkan(false); void muatIsi(); muat(); }} />}
            {niatBuka && <NiatLembar d={d} n={n!} onTutup={() => setNiatBuka(false)} pilih={(niat) => { setNiatBuka(false); void mintaUsulan(niat); }} />}
        </>
    );
}

function TungguKirim({ m, onBatal }: { m: Menunggu; onBatal: () => void }) {
    const [, ulang] = useState(0);
    useInterval(() => ulang((x) => x + 1), 1000);
    const sisa = m.tunggu ? Math.max(0, Math.round((m.tunggu - Date.now()) / 1000)) : 0;
    return (
        <div className="cr-bubble saya tunggu">
            <span>{m.gambar && <em className="cr-media"><Ikon n="image" /> Kartu ucapan</em>}{m.teks}</span>
            <small>{m.otomatis ? `Balasan otomatis · terkirim ${sisa ? `${sisa} dtk lagi` : 'sebentar lagi'}` : 'Menunggu dikirim'}</small>
            <button className="cr-link bahaya" onClick={async () => { await apiPost(`/api/kantor/crm/kirim/${m.id}/batal`, {}); onBatal(); }}>Batalkan</button>
        </div>
    );
}

const LABEL_U: Record<string, string> = { hariraya: 'Hari raya', selesai: 'Janji selesai', ucapan: 'Ucapan', janji: 'Janji ketemu', hobi: 'Hobi', keluarga: 'Keluarga', minat: 'Minat produk', keluhan: 'Keluhan', proses: 'Proses', catatan: 'Catatan', produk: 'Produk' };
/** Tampilkan **tebal** dari ringkasan AI. */
function Tebal({ t }: { t: string }) { return <>{t.split('\n').filter((l) => l.trim()).map((l, i) => <p key={i}>{l.split(/(\*\*[^*]+\*\*)/).map((x, j) => (x.startsWith('**') ? <b key={j}>{x.slice(2, -2)}</b> : x))}</p>)}</>; }

function HalRingkas({ n, jid, jumlah, sejakT, muat }: { n: Nasabah; jid: string; jumlah: number; sejakT?: number; muat: () => void }) {
    const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
    const perbarui = async () => { setBusy(true); setErr(''); try { await apiPost(`/api/kantor/crm/chat/${encodeURIComponent(jid)}/ringkas`, {}); muat(); } catch (e: any) { setErr(String(e.message || e)); } setBusy(false); };
    const sudah = useRef(false);
    useEffect(() => { if (!n.ringkasan && jumlah > 0 && !sudah.current) { sudah.current = true; void perbarui(); } }, []); // eslint-disable-line react-hooks/exhaustive-deps
    return (
        <div className="cr-hal-blok">
            <p className="cr-redup">{jumlah} pesan tersimpan{sejakT ? ` sejak ${new Date(sejakT).toLocaleDateString('id-ID', { day: 'numeric', month: 'long' })}` : ''}{n.ringkasan ? ` · diringkas ${sejak(n.ringkasan.at)}` : ''}</p>
            {busy && <div className="cr-usulan-skel kolom"><i /><i /><i /></div>}
            {!busy && n.ringkasan && <div className="cr-ringkas"><Tebal t={n.ringkasan.teks} /></div>}
            {!busy && !n.ringkasan && !jumlah && <p className="cr-redup">Belum ada percakapan untuk diringkas.</p>}
            <button className="btn" disabled={busy || !jumlah} onClick={() => void perbarui()}><Ikon n="refresh-cw" /> {busy ? 'Meringkas…' : 'Perbarui ringkasan'}</button>
            {err && <div className="error">{err}</div>}
            {n.kesukaan && <p className="cr-catatan-kecil"><Ikon n="heart" /> Kesukaan: {n.kesukaan}</p>}
            <BahanObrolan n={n} />
        </div>
    );
}
function HalSetuju({ usulan, menunggu, analisis, n, d, muat, keKartu, keKunjungan }: { usulan: Usulan[]; menunggu: Menunggu[]; analisis?: Analisis; n: Nasabah; d: DataCrm; muat: () => void; keKartu?: (a: { teks?: string; tema?: Tema; usulId?: string }) => void; keKunjungan?: () => void }) {
    const terima = async (u: Usulan, ya: boolean) => { await apiPost(`/api/kantor/crm/usulan/${u.id}`, { terima: ya }); muat(); };
    const oto = menunggu.filter((m) => m.otomatis);
    return (
        <div className="cr-hal-blok">
            {!usulan.length && !oto.length && <Kosong ikon="circle-check" judul="Tidak ada yang perlu disetujui" teks="Janji dan hal yang butuh keputusan Bapak akan muncul di sini. Info pribadi dari chat langsung tercatat sendiri." />}
            {oto.map((m) => <div key={m.id} className="cr-tangkap"><small>Balasan otomatis menunggu</small><p>"{m.teks}"</p><div><button className="btn" onClick={async () => { await apiPost(`/api/kantor/crm/kirim/${m.id}/batal`, {}); muat(); }}>Batalkan</button></div></div>)}
            {usulan.filter((u) => u.jenis === 'ucapan').map((u) => <KartuUcapanUsul key={u.id} u={u} n={n} muat={muat} keKartu={keKartu} />)}
            {usulan.filter((u) => u.jenis === 'selesai').map((u) => (
                <div key={u.id} className="cr-tangkap">
                    <small>Janji selesai</small><p>{u.ringkas}</p>
                    <div><button className="btn" onClick={() => void terima(u, false)}>Tutup</button><button className="btn primary" onClick={() => { void terima(u, false); keKunjungan?.(); }}>Isi hasil</button></div>
                </div>
            ))}
            {usulan.filter((u) => u.jenis !== 'ucapan' && u.jenis !== 'selesai').map((u) => (
                <div key={u.id} className={`cr-tangkap ${u.jenis}`}>
                    <small>{LABEL_U[u.jenis] || u.jenis}</small><p>{u.ringkas}</p>
                    {u.jenis === 'janji' && u.isi?.mulai && <p className="cr-redup">{tglPendek(u.isi.mulai)} · {jamDari(u.isi.mulai)}{u.isi.tempat ? ` · ${u.isi.tempat}` : ''}</p>}
                    <div><button className="btn" onClick={() => void terima(u, false)}>Abaikan</button><button className="btn primary" onClick={() => void terima(u, true)}>{u.jenis === 'janji' ? 'Setujui & masukkan jadwal' : 'Setujui & catat'}</button></div>
                </div>
            ))}
            <DicatatOto log={(d.otoLog || []).filter((o) => o.nasabahId === n.id)} d={d} muat={muat} />
            {analisis && !analisis.ringan && analisis.alasanTidakOtomatis && n.otomatis && <p className="cr-catatan-kecil"><Ikon n="hand" /> Pesan terakhir tidak dibalas otomatis: {analisis.alasanTidakOtomatis}</p>}
        </div>
    );
}
/** Info yang dicatat otomatis dari chat — masing-masing bisa dibatalkan satu ketuk. */
export function DicatatOto({ log, d, muat, tampilNama }: { log: OtoLog[]; d: DataCrm; muat: () => void; tampilNama?: boolean }) {
    const [batal, setBatal] = useState<Record<string, boolean>>({});
    const xs = [...log].filter((o) => !batal[o.id]).sort((a, b) => b.at - a.at).slice(0, 8);
    if (!xs.length) return null;
    return (
        <div className="cr-oto">
            <h5><Ikon n="wand-sparkles" /> Dicatat otomatis dari chat <small>14 hari terakhir</small></h5>
            {xs.map((o) => (
                <div key={o.id} className="cr-oto-baris">
                    <span>{tampilNama && <b>{d.nasabah.find((x) => x.id === o.nasabahId)?.nama || ''} · </b>}{o.ringkas}<small> · {sejak(o.at)}</small></span>
                    {o.jenis !== 'baru' && <button className="cr-link" onClick={async () => { await apiPost(`/api/kantor/crm/oto/${o.id}/batal`, {}); setBatal((b) => ({ ...b, [o.id]: true })); muat(); }}>Batalkan</button>}
                </div>
            ))}
        </div>
    );
}
/** Draf ucapan (ultah, hari raya, terima kasih, momen…) — bisa diubah, kirim satu ketuk, atau jadikan kartu bergambar. */
export function KartuUcapanUsul({ u, n, muat, keKartu }: { u: Usulan; n: Nasabah; muat: () => void; keKartu?: (a: { teks?: string; tema?: Tema; usulId?: string }) => void }) {
    const [teks, setTeks] = useState<string>(u.isi?.teks || '');
    const [kartu, setKartu] = useState(false); const [err, setErr] = useState('');
    const tema = /^hariraya:imlek/.test(u.isi?.untuk || '') ? 'imlek' : /^hariraya:natal/.test(u.isi?.untuk || '') ? 'natal' : /^hariraya:/.test(u.isi?.untuk || '') ? 'raya' : /^(terimakasih|nasabah|kepuasan):/.test(u.isi?.untuk || '') ? 'terima' : /^nikah:/.test(u.isi?.untuk || '') ? 'anniv' : 'ultah';
    const aksi = async (terima: boolean) => { setErr(''); try { await apiPost(`/api/kantor/crm/usulan/${u.id}`, { terima, data: { teks } }); muat(); } catch (e: any) { setErr(String(e.message || e)); } };
    return (
        <div className="cr-tangkap ucapan">
            <small>Ucapan · {u.ringkas.replace(' — draf ucapan siap', '')}</small>
            <textarea className="textarea" rows={3} value={teks} onChange={(e) => setTeks(e.target.value)} />
            <div><button className="btn" onClick={() => void aksi(false)}>Abaikan</button><button className="btn" onClick={() => (keKartu ? keKartu({ teks, tema: tema as Tema, usulId: u.id }) : setKartu(true))}><Ikon n="image" /> Kartu</button><button className="btn primary" disabled={!teks.trim()} onClick={() => void aksi(true)}>Kirim</button></div>
            {err && <div className="error">{err}</div>}
            {kartu && <KartuUcapan n={n} teksAwal={teks} temaAwal={tema as any} onTutup={() => setKartu(false)} />}
        </div>
    );
}
function HalJanji({ n, d, isiTeks, janjiBaru }: { n: Nasabah; d: DataCrm; isiTeks: (t: string) => void; janjiBaru: () => void }) {
    const [slot, setSlot] = useState<Array<{ mulai: string; alasan: string }> | null>(null);
    const jan = d.janji.filter((j) => j.nasabahId === n.id && j.status === 'rencana').sort((a, b) => a.mulai.localeCompare(b.mulai));
    useEffect(() => { void apiGet<{ slot: any[] }>(`/api/kantor/crm/usul-slot/${n.id}?menit=60`).then((r) => setSlot(r.slot)).catch(() => setSlot([])); }, [n.id]);
    const sapa = n.panggilan || n.nama.split(' ')[0];
    return (
        <div className="cr-hal-blok">
            <h5>Janji yang sudah ada</h5>
            {jan.length ? jan.map((j) => <div key={j.id} className="cr-mini"><b>{tglPendek(j.mulai)} {jamDari(j.mulai)}</b><span>{j.judul}{j.tempat ? ` · ${j.tempat}` : ''}</span></div>) : <p className="cr-redup">Belum ada janji dengan {sapa}.</p>}
            <h5>Usulan jam terbaik <small>sudah memperhitungkan jarak tempuh</small></h5>
            {!slot && <div className="cr-usulan-skel kolom"><i /><i /></div>}
            {slot?.map((s) => <button key={s.mulai} className="cr-slot" onClick={() => isiTeks(`${sapa}, kalau ${tglPendek(s.mulai)} jam ${jamDari(s.mulai)} saya mampir, bisa?`)}><b>{tglPendek(s.mulai)} · {jamDari(s.mulai)}</b><small>{s.alasan.split(' — ')[1]}</small><em>Ketuk untuk tulis ajakan</em></button>)}
            {slot && !slot.length && <p className="cr-redup">Tidak ada slot kosong 6 hari ke depan.</p>}
            <button className="btn" onClick={janjiBaru}><Ikon n="plus" /> Buat janji manual</button>
        </div>
    );
}
function HalProses({ n, d, isiTeks }: { n: Nasabah; d: DataCrm; isiTeks: (t: string) => void }) {
    const pro = d.proses.filter((p) => p.nasabahId === n.id);
    const sapa = n.panggilan || n.nama.split(' ')[0];
    return (
        <div className="cr-hal-blok">
            {!pro.length && <Kosong ikon="hourglass" judul="Tidak ada proses" teks="Pengajuan produk (kartu kredit, QRIS, EDC…) untuk nasabah ini akan tampil di sini." />}
            {pro.map((p) => (
                <div key={p.id} className={`cr-tangkap ${p.status.lewat ? 'keluhan' : ''}`}>
                    <small>{p.produk}</small>
                    <p>{p.selesai ? 'Selesai' : `${p.tahapList[p.tahap]} · ${p.status.hari} hari (batas ${p.status.batas})`}</p>
                    <ol className="cr-tahap kecil">{p.tahapList.map((t, i) => <li key={t} className={i < p.tahap ? 'lewat' : i === p.tahap ? 'kini' : ''}><span><i />{t}</span></li>)}</ol>
                    {!p.selesai && <div><button className="btn primary" onClick={() => isiTeks(`${sapa}, update ${p.produk}: sekarang sudah tahap ${p.tahapList[p.tahap].toLowerCase()}. Nanti saya kabari lagi begitu lanjut 🙏`)}>Tulis update ke nasabah</button></div>}
                </div>
            ))}
        </div>
    );
}

function HalKunjungan({ n, d, muat, tutup }: { n: Nasabah; d: DataCrm; muat: () => void; tutup: () => void }) {
    const [ulang, setUlang] = useState(0); const [ok, setOk] = useState(false);
    const kunj = d.kunjungan.filter((k) => k.nasabahId === n.id).sort((a, b) => b.at - a.at).slice(0, 3);
    return (
        <div className="cr-hal-blok">
            {ok && <p className="cr-catatan-kecil"><Ikon n="circle-check" /> Kunjungan tersimpan. Draf ucapan terima kasih ada di Persetujuan.</p>}
            <FormCheckin key={ulang} n={n} onTutup={tutup} onSimpan={() => { setOk(true); setUlang((x) => x + 1); muat(); }} />
            {!!kunj.length && <><h5>Kunjungan terakhir</h5>{kunj.map((k, i) => <div key={i} className="cr-mini"><b>{new Date(k.at).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })}</b><span>{k.hasil || k.catatan || 'Kunjungan'}</span></div>)}</>}
        </div>
    );
}
function HalTawar({ n, d, muat, minta }: { n: Nasabah; d: DataCrm; muat: () => void; minta: (niat: string) => void }) {
    const [catat, setCatat] = useState<string | null>(null); const [ok, setOk] = useState('');
    const belum = d.produk.filter((p) => !n.produk.includes(p.nama));
    const peluang = d.peluang.filter((p) => p.nasabahId === n.id && p.tahap !== 'batal' && p.tahap !== 'closing');
    return (
        <div className="cr-hal-blok">
            {!!peluang.length && <><h5>Peluang berjalan</h5>{peluang.map((p) => <div key={p.id} className="cr-mini"><b>{p.produk}</b><span>{TAHAP.find((t) => t.k === p.tahap)?.label || p.tahap}{p.catatan ? ` · ${p.catatan}` : ''}</span></div>)}</>}
            <h5>Produk yang belum dimiliki <small>ketuk untuk minta AI menyusun tawaran halus</small></h5>
            <div className="cr-produk">{belum.map((p) => <button key={p.id} onClick={() => minta(`Tawarkan ${p.nama} secara halus, kaitkan dengan profil/obrolan`)}>{p.nama}</button>)}</div>
            {ok && <p className="cr-catatan-kecil"><Ikon n="circle-check" /> {ok}</p>}
            {catat === null ? <button className="btn" onClick={() => setCatat('')}><Ikon n="plus" /> Catat sebagai peluang</button>
                : <FormPeluang d={d} awal={{ nasabahId: n.id, tahap: 'prospek' }} onTutup={() => setCatat(null)} onSimpan={() => { setCatat(null); setOk('Peluang tercatat di Pipeline.'); muat(); }} />}
        </div>
    );
}

function Tautkan({ jid, nama, d, onTutup, onSelesai }: { jid: string; nama: string; d: DataCrm; onTutup: () => void; onSelesai: () => void }) {
    const [q, setQ] = useState(''); const [namaBaru, setNamaBaru] = useState(nama);
    const xs = d.nasabah.filter((n) => !q.trim() || n.nama.toLowerCase().includes(q.trim().toLowerCase())).slice(0, 30);
    const tautkan = async (nasabahId?: string) => { await apiPost('/api/kantor/crm/tautkan', { jid, nasabahId, nama: namaBaru }); onSelesai(); };
    return (
        <Lembar judul="Tautkan chat ke nasabah" onTutup={onTutup}>
            <div className="cr-form">
                <label className="cr-f lebar"><span>Nasabah baru</span><div className="cr-baris-input"><input className="input" value={namaBaru} onChange={(e) => setNamaBaru(e.target.value)} /><button className="btn primary" onClick={() => void tautkan()}>Buat &amp; tautkan</button></div></label>
                <label className="cr-f lebar"><span>Atau pilih nasabah yang sudah ada</span><input className="input" placeholder="Cari nama" value={q} onChange={(e) => setQ(e.target.value)} /></label>
                <div className="cr-list lebar">{xs.map((n) => <button key={n.id} className="cr-baris" onClick={() => void tautkan(n.id)}><Avatar n={n} size={36} /><span className="cr-baris-isi"><b>{n.nama}</b><small>{n.wa || 'tanpa nomor'}</small></span></button>)}</div>
            </div>
        </Lembar>
    );
}

function NiatLembar({ d, n, onTutup, pilih }: { d: DataCrm; n: Nasabah; onTutup: () => void; pilih: (niat: string) => void }) {
    const [bebas, setBebas] = useState('');
    const cepat = ['Tanya kabar & basa-basi personal', 'Minta waktu untuk ketemu minggu ini', 'Ucapkan terima kasih sudah jadi nasabah', 'Follow up proses yang sedang berjalan'];
    const belum = d.produk.filter((p) => !n.produk.includes(p.nama));
    return (
        <Lembar judul="Mau bilang apa?" onTutup={onTutup}>
            <div className="cr-niat">
                {cepat.map((c) => <button key={c} onClick={() => pilih(c)}>{c}</button>)}
                <h5>Tawarkan produk (halus, sesuai profil)</h5>
                <div className="cr-produk">{belum.map((p) => <button key={p.id} onClick={() => pilih(`Tawarkan ${p.nama} secara halus, kaitkan dengan profil/obrolan`)}>{p.nama}</button>)}</div>
                <form className="cr-baris-input" onSubmit={(e) => { e.preventDefault(); if (bebas.trim()) pilih(bebas.trim()); }}><input className="input" placeholder="Atau tulis sendiri, mis. ajak ke event padel Sabtu" value={bebas} onChange={(e) => setBebas(e.target.value)} /><button className="btn primary">Susun</button></form>
            </div>
        </Lembar>
    );
}
