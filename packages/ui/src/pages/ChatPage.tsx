import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useKembali } from '../kantor/kembali';
import { apiGet, apiPost, getRoom, serverBase, tokenLogin } from '../kantor/connection';
import { antrekan, galatJaringan, isiAntrean, luring } from '../kantor/antrean';
import { eventBus } from '../events';
import { statusNotif, aktifkanNotif, matikanNotif, laporLihat, iosBrowser } from '../kantor/notif';
import { useAktif } from '../kantor/aktif';
import { useKantor, setChatOpen } from '../kantor/store';
import { Avatar } from '../components/Avatar';
import { RichText, pecahBalasan } from '../components/common/RichText';

import { Ikon } from '../components/Ikon';
import { konfirmasi } from '../components/Konfirmasi';
import { LiveBubble, PustakaPanel, CariPesan, ProfilAiPanel, type LiveInfo } from './chat/ChatHermes';
import { KartuChat, SaranPerintah, TombolMic, TombolDengar, IngatDialog, OtomatisPanel, dengar, bisaDengar, type KartuP } from './chat/ChatPlus';
interface ThreadInfo { id: string; nama: string; peran: string; terakhir: { nama: string; teks: string; at: number } | null; menulis: string[]; grup?: boolean; ikon?: string; anggota?: string[] }
interface Lampiran { rel: string; nama: string; ukuran: number; jenis: 'gambar' | 'berkas' }
interface Pesan { id: string; dari: string; nama: string; teks: string; at: number; status?: 'gagal'; berat?: boolean; lampiran?: Lampiran[]; sesi?: boolean; detik?: number; otak?: string; kartu?: KartuP; tok?: number; usd?: number; terjadwal?: string }
const isGrup = (t?: ThreadInfo) => !!t && (t.grup || t.id === 'grup');

const LS_SEEN = 'kantor:chat-seen';
const KANTOR = '__kantor';
const jam = (at: number) => new Date(at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' });
const tanggal = (at: number) => {
    const d = new Date(at + 7 * 3600_000).toISOString().slice(0, 10), now = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
    return d === now ? jam(at) : `${+d.slice(8, 10)}/${+d.slice(5, 7)}`;
};
const COLORS = ['#f59e0b', '#ec4899', '#22c55e', '#38bdf8', '#a78bfa', '#fb7185', '#2dd4bf', '#facc15'];
const warna = (id: string) => COLORS[Math.abs([...id].reduce((a, c) => a * 31 + c.charCodeAt(0), 7)) % COLORS.length];

function readSeen(): Record<string, number> { try { return JSON.parse(localStorage.getItem(LS_SEEN) || '{}'); } catch { return {}; } }

/* Simpanan chat di perangkat: daftar obrolan & pesan terakhir tiap thread tampil seketika, lalu diperbarui di belakang. */
const LS_DAFTAR = 'kantor:chat:daftar', LS_THREAD = 'kantor:chat:t:';
const cacheThread = new Map<string, { v: number; pesan: any[] }>();
function bacaLS<T>(k: string): T | null { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : null; } catch { return null; } }
function tulisLS(k: string, v: unknown) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* penuh: abaikan */ } }
function simpanThread(id: string, v: number, pesan: any[]) {
    cacheThread.set(id, { v, pesan });
    // Di perangkat cukup 40 pesan terakhir (teks dipotong) supaya ringan.
    tulisLS(LS_THREAD + id, { v: 0, pesan: pesan.slice(-40).map((m) => ({ ...m, teks: String(m.teks || '').slice(0, 4000) })) });
}
function ambilThread(id: string): { v: number; pesan: any[] } | null { return cacheThread.get(id) || bacaLS(LS_THREAD + id); }

export function ChatPage({ prefill }: { prefill?: string }) {
    const agents = useKantor((s) => s.agents);
    const [threads, setThreads] = useState<ThreadInfo[]>(() => bacaLS<ThreadInfo[]>(LS_DAFTAR) || []);
    const [open, setOpen] = useState<string | null>(() => { try { const c = sessionStorage.getItem('kantor:buka-chat'); if (c) { sessionStorage.removeItem('kantor:buka-chat'); return c; } } catch { /* */ } return window.innerWidth >= 768 ? 'grup' : null; });
    useKembali(!!open && window.innerWidth < 768, () => setOpen(null));
    const [grupForm, setGrupForm] = useState<ThreadInfo | 'baru' | null>(null);
    const [pustaka, setPustaka] = useState(false);
    const [otomatis, setOtomatis] = useState(false);
    useEffect(() => { const f = (e: Event) => { const id = (e as CustomEvent).detail?.id; if (id) { setOpen(id); try { sessionStorage.removeItem('kantor:buka-chat'); } catch { /* */ } } }; eventBus.addEventListener('buka-chat', f); return () => eventBus.removeEventListener('buka-chat', f); }, []);
    const [seen, setSeen] = useState<Record<string, number>>(readSeen);
    const [q, setQ] = useState('');
    const [err, setErr] = useState('');

    const aktif = useAktif();
    useEffect(() => {
        if (!aktif) return;
        let alive = true;
        const load = () => apiGet<{ thread: ThreadInfo[] }>('/api/kantor/chat').then((d) => { if (alive) { setThreads(d.thread); setErr(''); tulisLS(LS_DAFTAR, d.thread); } }).catch((e) => alive && setErr(String(e.message || e)));
        load();
        const t = setInterval(load, 5000);
        return () => { alive = false; clearInterval(t); };
    }, [aktif]);

    const markSeen = (id: string, at: number) => setSeen((s) => {
        if ((s[id] || 0) >= at) return s;
        const n = { ...s, [id]: at };
        try { localStorage.setItem(LS_SEEN, JSON.stringify(n)); } catch { /* */ }
        return n;
    });
    const skin = (id: string) => agents.find((a) => a.id === id)?.skin;
    // Seperti WA: obrolan dengan pesan terbaru naik ke atas.
    const list = threads.filter((t) => !q || `${t.nama} ${t.peran}`.toLowerCase().includes(q.toLowerCase()))
        .map((t, i) => ({ t, i })).sort((a, b) => (b.t.terakhir?.at || 0) - (a.t.terakhir?.at || 0) || a.i - b.i).map((x) => x.t);
    const cur = threads.find((t) => t.id === open);

    return (
        <div className={`wa ${open ? 'has-open' : ''}`}>
            <aside className="wa-list">
                <div className="wa-list-head">
                    <div className="wa-list-top"><h2><Ikon e="💬" /> Chat</h2><TombolNotif /><button className="btn small" onClick={() => setPustaka(true)} title="Pustaka berkas bersama"><Ikon e="📚" /></button><button className="btn small" onClick={() => setOtomatis(true)} title="Jadwal & target semua AI"><Ikon e="⏰" /></button><button className="btn small" onClick={() => setGrupForm('baru')}>＋ Grup</button></div>
                    <input className="input" placeholder="Cari chat, nama, atau isi pesan…" value={q} onChange={(e) => setQ(e.target.value)} />
                </div>
                {err && <div className="error" style={{ margin: 10 }}>{err}</div>}
                <CariPesan q={q} buka={(id) => { setOpen(id); setQ(''); }} />
                <div className="wa-items">
                    {list.map((t) => {
                        const unread = t.terakhir && t.terakhir.nama !== 'Pak Rico' && t.terakhir.at > (seen[t.id] || 0) && open !== t.id;
                        const s = skin(t.id);
                        return (
                            <button key={t.id} className={`wa-item ${open === t.id ? 'active' : ''}`} onClick={() => setOpen(t.id)}>
                                <div className="wa-ava">{isGrup(t) ? <span className="wa-group-ico">{t.ikon || <Ikon e="👥" />}</span> : s !== undefined ? <Avatar skin={s} size={42} /> : <span className="wa-group-ico"><Ikon e="🤖" /></span>}</div>
                                <div className="wa-item-main">
                                    <div className="wa-item-top"><b>{t.nama}{t.peran && !isGrup(t) ? <span className="wa-jabatan"> - {t.peran}</span> : null}</b>{t.terakhir && <span className={unread ? 'unread' : ''}>{tanggal(t.terakhir.at)}</span>}</div>
                                    <div className="wa-item-sub">
                                        {t.menulis.length ? <em>{isGrup(t) ? `${t.menulis.map((id) => threads.find((x) => x.id === id)?.nama || id).join(', ')} mengetik…` : 'mengetik…'}</em>
                                            : t.terakhir ? <span>{isGrup(t) || t.terakhir.nama === 'Pak Rico' ? `${t.terakhir.nama === 'Pak Rico' ? 'Anda' : namaPeran(threads, t.terakhir.nama)}: ` : ''}{polos(t.terakhir.teks)}</span>
                                                : <span className="wa-role">{t.peran}</span>}
                                        {unread && <i className="wa-dot" />}
                                    </div>
                                </div>
                            </button>
                        );
                    })}
                    <button className={`wa-item ${open === KANTOR ? 'active' : ''}`} onClick={() => setOpen(KANTOR)}>
                        <div className="wa-ava"><span className="wa-group-ico"><Ikon e="🏢" /></span></div>
                        <div className="wa-item-main">
                            <div className="wa-item-top"><b>Obrolan kantor</b></div>
                            <div className="wa-item-sub"><span className="wa-role">Celoteh tokoh kantor 2D & kabar papan tugas</span></div>
                        </div>
                    </button>
                </div>
            </aside>
            <section className="wa-thread">
                {open === KANTOR ? <KantorThread onBack={() => setOpen(null)} prefill={prefill} />
                    : cur ? <Thread key={cur.id} info={cur} threads={threads} skin={skin} onBack={() => setOpen(null)} onSeen={(at) => markSeen(cur.id, at)} onInfo={() => setGrupForm(cur)} />
                        : <div className="wa-empty">Pilih chat di sebelah kiri.<br /><small>Chat pribadi langsung ke AI Hermes (pakai ingatan & skill masing-masing). Di Grup Kantor semua AI membaca; yang menjawab yang paling relevan atau yang di-@sebut.</small></div>}
            </section>
            {pustaka && <PustakaPanel tutup={() => setPustaka(false)} />}
            {otomatis && <OtomatisPanel roster={threads.filter((t) => !isGrup(t)).map((t) => ({ id: t.id, nama: t.nama }))} tutup={() => setOtomatis(false)} />}
            {grupForm && <FormGrup awal={grupForm === 'baru' ? null : grupForm} threads={threads} tutup={() => setGrupForm(null)} selesai={(id) => { setGrupForm(null); if (id) setOpen(id); else setOpen(null); }} />}
        </div>
    );
}

function Thread({ info, threads, skin, onBack, onSeen, onInfo }: { info: ThreadInfo; threads: ThreadInfo[]; skin: (id: string) => number | undefined; onBack: () => void; onSeen: (at: number) => void; onInfo: () => void }) {
    const [pesan, setPesan] = useState<Pesan[]>(() => (ambilThread(info.id)?.pesan as Pesan[]) || []);
    const [menulis, setMenulis] = useState<string[]>([]);
    const [live, setLive] = useState<LiveInfo[]>([]);
    const [profil, setProfil] = useState<string | null>(null);
    const [menuK, setMenuK] = useState(false);
    const [pilihPustaka, setPilihPustaka] = useState(false);
    const [ingat, setIngat] = useState<{ ai: string; nama: string; teks: string } | null>(null);
    const [editId, setEditId] = useState<string | null>(null);
    const [antreSaja, setAntreSaja] = useState(false);
    const [otoAi, setOtoAi] = useState(false);
    const versi = useRef(cacheThread.get(info.id)?.v || 0);
    // Draf per obrolan: pindah thread lalu kembali, tulisan tidak hilang.
    const kunciDraf = `kantor:draf:${info.id}`;
    const [text, setTextRaw] = useState(() => { try { return sessionStorage.getItem(kunciDraf) || ''; } catch { return ''; } });
    const setText = (v: string | ((t: string) => string)) => setTextRaw((t) => { const n = typeof v === 'function' ? v(t) : v; try { if (n) sessionStorage.setItem(kunciDraf, n); else sessionStorage.removeItem(kunciDraf); } catch { /* */ } return n; });
    const [sending, setSending] = useState(false);
    const [err, setErr] = useState('');
    const endRef = useRef<HTMLDivElement>(null);
    const bodyRef = useRef<HTMLDivElement>(null);
    useEffect(() => { const f = (e: Event) => { const t = String((e as CustomEvent).detail?.teks || ''); setText((x) => (x.startsWith('>') ? x.replace(/^(>.*\n)+/, '') : x).replace(/^/, t)); inputRef.current?.focus(); }; eventBus.addEventListener('chat-balas', f); return () => eventBus.removeEventListener('chat-balas', f); }, []); // eslint-disable-line react-hooks/exhaustive-deps
    const diBawah = useRef(true);
    const [baru, setBaru] = useState(0);
    const keBawah = (halus = false) => { const b = bodyRef.current; if (b) b.scrollTo({ top: b.scrollHeight, behavior: halus ? 'smooth' : 'auto' }); setBaru(0); };
    const inputRef = useRef<HTMLTextAreaElement>(null);
    const grup = isGrup(info), kustom = grup && info.id !== 'grup';
    const anggota = threads.filter((t) => !isGrup(t) && (!kustom || info.anggota?.includes(t.id)));
    const [lamp, setLamp] = useState<Lampiran[]>([]);
    const [unggah, setUnggah] = useState<Array<{ id: string; nama: string; persen: number; error?: string }>>([]);
    const fileRef = useRef<HTMLInputElement>(null);
    const pilihFile = (files: FileList | null) => {
        for (const f of Array.from<File>(files || [])) {
            if (f.size > 50e6) { setErr(`${f.name} lebih dari 50 MB.`); continue; }
            const id = `${Date.now()}-${Math.random()}`;
            setUnggah((u) => [...u, { id, nama: f.name, persen: 0 }]);
            const xhr = new XMLHttpRequest();
            xhr.open('POST', `${serverBase()}/api/kantor/chat/${encodeURIComponent(info.id)}/unggah?nama=${encodeURIComponent(f.name)}&ukuran=${f.size}`);
            xhr.setRequestHeader('Authorization', `Bearer ${tokenLogin()}`);
            xhr.setRequestHeader('Content-Type', 'application/octet-stream');
            xhr.upload.onprogress = (e) => { if (e.lengthComputable) setUnggah((u) => u.map((x) => (x.id === id ? { ...x, persen: Math.round((e.loaded / e.total) * 100) } : x))); };
            xhr.onload = () => {
                let r: any = {}; try { r = JSON.parse(xhr.responseText); } catch { /* */ }
                if (xhr.status < 300 && r.path) { setLamp((l) => [...l, { rel: r.path, nama: r.path.split('/').pop(), ukuran: r.size || f.size, jenis: /^image\//.test(f.type) ? 'gambar' : 'berkas' }]); setUnggah((u) => u.filter((x) => x.id !== id)); }
                else setUnggah((u) => u.map((x) => (x.id === id ? { ...x, error: r.error || `HTTP ${xhr.status}` } : x)));
            };
            xhr.onerror = () => setUnggah((u) => u.map((x) => (x.id === id ? { ...x, error: 'Koneksi terputus' } : x)));
            xhr.send(f);
        }
    };
    // Beri tahu server chat ini sedang dibuka → tidak ada notifikasi dobel.
    useEffect(() => {
        const lapor = () => laporLihat(document.visibilityState === 'visible' ? info.id : null);
        lapor(); const t = setInterval(lapor, 15_000); document.addEventListener('visibilitychange', lapor);
        return () => { clearInterval(t); document.removeEventListener('visibilitychange', lapor); laporLihat(null); };
    }, [info.id]);

    const infoId = useRef(info.id);
    // Pindah obrolan → langsung tampilkan simpanan obrolan itu (tanpa layar kosong), lalu perbarui.
    useEffect(() => { infoId.current = info.id; const c = ambilThread(info.id); setPesan((c?.pesan as Pesan[]) || []); versi.current = cacheThread.get(info.id)?.v || 0; }, [info.id]);
    const load = async () => {
        try {
            const id0 = info.id;
            const d = await apiGet<{ pesan?: Pesan[]; menulis: string[]; v?: number; sama?: boolean; live?: LiveInfo[] }>(`/api/kantor/chat/${encodeURIComponent(id0)}${versi.current ? `?v=${versi.current}` : ''}`);
            if (id0 !== infoId.current) return; // sudah pindah obrolan
            setMenulis(d.menulis); setLive(d.live || []); setErr('');
            if (d.sama || !d.pesan) return; // tidak ada pesan baru sejak terakhir dimuat
            versi.current = d.v || 0; simpanThread(id0, versi.current, d.pesan);
            const tunda = isiAntrean(`/api/kantor/chat/${encodeURIComponent(id0)}`).map((it) => ({ id: it.id, dari: 'owner', nama: 'Pak Rico', teks: String((it.body as any)?.teks || ''), at: it.at, tertunda: true } as any as Pesan));
            setPesan([...d.pesan, ...tunda]);
            const last = d.pesan[d.pesan.length - 1];
            if (last) onSeen(last.at);
        } catch (e: any) { setErr(String(e.message || e)); }
    };
    const aktif = useAktif();
    useEffect(() => { const f = () => void load(); eventBus.addEventListener('antrean-terkirim', f); return () => eventBus.removeEventListener('antrean-terkirim', f); }, [info.id]); // eslint-disable-line react-hooks/exhaustive-deps
    useEffect(() => {
        if (!aktif) return;
        load();
        const t = setInterval(load, live.length ? 1200 : 2500); // saat AI sedang menulis, perbarui lebih cepat
        return () => clearInterval(t);
    }, [info.id, aktif, live.length > 0]); // eslint-disable-line react-hooks/exhaustive-deps
    const ulang = async () => { try { await apiPost(`/api/kantor/chat/${encodeURIComponent(info.id)}/ulang`, {}); versi.current = 0; setTimeout(load, 300); } catch (e: any) { setErr(String(e.message || e)); } };
    const ringkas = async () => { setMenuK(false); try { await apiPost(`/api/kantor/chat/${encodeURIComponent(info.id)}`, { teks: '/ringkas' }); setTimeout(load, 500); } catch (e: any) { setErr(String(e.message || e)); } };
    const bukanSistem = pesan.filter((m) => m.dari !== 'sistem');
    const terakhirM = bukanSistem[bukanSistem.length - 1];
    const idAkhirAi = terakhirM && terakhirM.dari !== 'owner' ? terakhirM.id : undefined;
    const idAkhirSaya = [...pesan].reverse().find((m) => m.dari === 'owner')?.id;
    const stop = async () => { try { await apiPost(`/api/kantor/chat/${encodeURIComponent(info.id)}/stop`, {}); setTimeout(load, 600); } catch (e: any) { setErr(String(e.message || e)); } };
    const sesiBaru = async () => { setMenuK(false); if (!(await konfirmasi('Mulai sesi baru? Pesan lama tetap tersimpan, tapi tidak dibawa lagi ke ingatan percakapan AI.'))) return; try { await apiPost(`/api/kantor/chat/${encodeURIComponent(info.id)}/sesi-baru`, {}); setTimeout(load, 300); } catch (e: any) { setErr(String(e.message || e)); } };
    // Seperti WA: pesan baru → turun otomatis kalau Bapak memang di bawah; kalau sedang membaca ke atas, muncul tombol "pesan baru".
    const jumlahLalu = useRef(0);
    useEffect(() => {
        const tambah = pesan.length - jumlahLalu.current; const pertama = jumlahLalu.current === 0;
        jumlahLalu.current = pesan.length;
        const terakhirSaya = pesan[pesan.length - 1]?.dari === 'owner';
        if (pertama || diBawah.current || terakhirSaya) requestAnimationFrame(() => keBawah(!pertama));
        else if (tambah > 0) setBaru((n) => n + tambah);
    }, [pesan.length]);
    useEffect(() => { if (diBawah.current) requestAnimationFrame(() => keBawah(true)); }, [menulis.length, live.length, live.map((x) => x.teks.length + x.aktivitas.length).join()]);

    const send = async (e?: React.FormEvent) => {
        e?.preventDefault();
        const t = text.trim();
        if ((!t && !lamp.length) || sending || unggah.some((u) => !u.error)) return;
        setSending(true);
        const jalur = `/api/kantor/chat/${encodeURIComponent(info.id)}`;
        if (editId) {
            try { await apiPost(`${jalur}/edit`, { id: editId, teks: t }); setEditId(null); setText(''); versi.current = 0; setTimeout(load, 300); }
            catch (e: any) { setErr(String(e.message || e)); }
            setSending(false); return;
        }
        const tunda = () => { const it = antrekan(jalur, { teks: t, lampiran: lamp }); setPesan((p) => [...p, { id: it.id, dari: 'owner', nama: 'Pak Rico', teks: t, at: it.at, lampiran: lamp.length ? lamp : undefined, tertunda: true } as any]); setText(''); setLamp([]); setUnggah([]); };
        try {
            if (luring()) tunda();
            else {
                const d = await apiPost<{ pesan: Pesan }>(jalur, { teks: t, lampiran: lamp, mode: antreSaja ? 'antre' : 'alih' });
                setAntreSaja(false);
                setPesan((p) => [...p, d.pesan]);
                setText(''); setLamp([]); setUnggah([]);
                setTimeout(load, 800);
            }
        } catch (e: any) { if (galatJaringan(e)) tunda(); else setErr(String(e.message || e)); }
        setSending(false);
        inputRef.current?.focus();
    };

    const items = useMemo(() => {
        const out: Array<{ day?: string; m?: Pesan }> = [];
        let prevDay = '';
        for (const m of pesan) {
            const day = new Date(m.at + 7 * 3600_000).toISOString().slice(0, 10);
            if (day !== prevDay) { out.push({ day }); prevDay = day; }
            out.push({ m });
        }
        return out;
    }, [pesan]);
    const s = skin(info.id);
    const nama = (id: string) => threads.find((x) => x.id === id)?.nama || id;

    return (
        <>
            <header className="wa-head">
                <button className="icon-btn wa-back" onClick={onBack} aria-label="Kembali">‹</button>
                <button type="button" className="hc-kepala" onClick={() => !grup && setProfil(info.id)} title={grup ? '' : `Profil, skill & instruksi ${info.nama}`} disabled={grup}>
                    <div className="wa-ava sm">{grup ? <span className="wa-group-ico">{info.ikon || <Ikon e="👥" />}</span> : s !== undefined ? <Avatar skin={s} size={36} /> : <span className="wa-group-ico"><Ikon e="🤖" /></span>}</div>
                    <div className="wa-head-main">
                        <b>{info.nama}{!grup && info.peran ? ` - ${info.peran}` : ''}</b>
                        <span>{live.length ? <em>{grup ? `${live.map((x) => x.nama).join(', ')} sedang bekerja…` : `sedang bekerja · ${live[0].otak}`}</em> : menulis.length ? <em>{grup ? `${menulis.map(nama).join(', ')} mengetik…` : 'mengetik…'}</em> : grup ? anggota.map((a) => a.nama).join(', ') : `${info.peran} · ketuk untuk profil`}</span>
                    </div>
                </button>
                <div className="hc-menu-wrap">
                    <button className="icon-btn" onClick={() => setMenuK(!menuK)} aria-label="Menu chat" aria-expanded={menuK}>⋮</button>
                    {menuK && <div className="hc-menu" onMouseLeave={() => setMenuK(false)}>
                        {!grup && <button onClick={() => { setMenuK(false); setProfil(info.id); }}>Profil, skill & instruksi</button>}
                        <button onClick={() => void sesiBaru()}>Mulai sesi baru</button>
                        <button onClick={() => void ringkas()}>Rangkum sesi ini</button>
                        {!grup && <button onClick={() => { setMenuK(false); setOtoAi(true); }}>Jadwal & target {info.nama}</button>}
                        <button onClick={() => { setMenuK(false); setPilihPustaka(true); }}>Pustaka berkas bersama</button>
                        {kustom && <button onClick={() => { setMenuK(false); onInfo(); }}>Info grup</button>}
                    </div>}
                </div>
            </header>
            <div className="wa-body" ref={bodyRef} onScroll={(e) => { const b = e.currentTarget; diBawah.current = b.scrollHeight - b.scrollTop - b.clientHeight < 80; if (diBawah.current && baru) setBaru(0); }}>
                {pesan.length === 0 && (
                    <div className="wa-note">{kustom ? `Grup ini berisi ${anggota.map((a) => a.nama).join(', ')}. Tulis @Nama untuk memanggil orang tertentu; tanpa tag, yang paling relevan yang menjawab.` : grup ? 'Semua AI kantor ada di grup ini. Tulis @Nama untuk memanggil orang tertentu, atau @semua untuk para kepala divisi.' : `Chat langsung dengan ${info.nama}. Balasan bisa butuh 10–60 detik karena ${info.nama} benar-benar bekerja (pakai skill & ingatannya).`}</div>
                )}
                {items.map((it, i) => it.day ? <div key={`d${i}`} className="wa-day"><span>{dayLabel(it.day)}</span></div> : it.m!.kartu ? <KartuChat key={it.m!.id} thread={info.id} id={it.m!.id} k={it.m!.kartu} teks={it.m!.teks} at={it.m!.at} muat={() => { versi.current = 0; void load(); }} /> : it.m!.dari === 'sistem' ? <div key={it.m!.id} className={`wa-day wa-sistem ${it.m!.sesi ? 'hc-sesi' : ''}`}><span>{it.m!.sesi ? `Sesi baru · ${jam(it.m!.at)} — AI mulai dari awal, pesan di atas tidak dibawa` : it.m!.teks}</span></div> : (
                    <Bubble key={it.m!.id} m={it.m!} grup={grup} peran={threads.find((x) => x.id === it.m!.dari)?.peran}
                        akhirAi={it.m!.id === idAkhirAi && !live.length} akhirSaya={it.m!.id === idAkhirSaya && !(it.m as any).tertunda}
                        onUlang={() => void ulang()} onEdit={() => { setEditId(it.m!.id); setText(it.m!.teks); inputRef.current?.focus(); }}
                        onIngat={() => setIngat({ ai: grup ? it.m!.dari : info.id, nama: grup ? it.m!.nama : info.nama, teks: it.m!.teks })} />
                ))}
                {live.map((x) => <LiveBubble key={`l-${x.ai}`} x={x} grup={grup} warna={warna(x.ai)} />)}
                {menulis.filter((id) => !live.some((x) => x.ai === id)).map((id) => <div key={`t-${id}`} className="wa-bubble them typing">{grup && <div className="wa-name" style={{ color: warna(id) }}>{nama(id)}</div>}<span className="dots"><i /><i /><i /></span></div>)}
                <div ref={endRef} />
            </div>
            {baru > 0 && <button type="button" className="wa-baru" onClick={() => keBawah(true)}>↓ {baru} pesan baru</button>}
            {err && <div className="error" style={{ margin: '0 12px 6px' }}>{err}</div>}
            {grup && (
                <div className="wa-mentions">
                    {[...(kustom ? [] : ['semua']), ...anggota.map((a) => a.nama)].map((n) => (
                        <button key={n} type="button" onClick={() => { setText((t) => `${t}${t && !t.endsWith(' ') ? ' ' : ''}@${n} `); inputRef.current?.focus(); }}>@{n}</button>
                    ))}
                </div>
            )}
            {(lamp.length > 0 || unggah.length > 0) && (
                <div className="wa-lamp-antre">
                    {lamp.map((l) => <span key={l.rel} className="wa-lamp-chip">{l.jenis === 'gambar' ? <Ikon e="🖼" /> : <Ikon e="📄" />} {l.nama}<button type="button" onClick={() => setLamp((x) => x.filter((y) => y.rel !== l.rel))} aria-label="Hapus lampiran">×</button></span>)}
                    {unggah.map((u) => <span key={u.id} className={`wa-lamp-chip ${u.error ? 'gagal' : ''}`}><Ikon e="⏳" /> {u.nama} {u.error ? `· ${u.error}` : `${u.persen}%`}{u.error && <button type="button" onClick={() => setUnggah((x) => x.filter((y) => y.id !== u.id))}>×</button>}</span>)}
                </div>
            )}
            {editId && <div className="hp-bar"><Ikon e="✏️" /> Mengedit pesan — balasan lama akan diganti<button type="button" className="btn small" onClick={() => { setEditId(null); setText(''); }}>Batal</button></div>}
            {!editId && live.length > 0 && text.trim() && <div className="hp-bar">{antreSaja ? 'Pesan akan diantrekan sampai AI selesai.' : `↪ Mengirim sekarang akan menghentikan ${live.map((x) => x.nama).join(', ')} dan mengalihkan ke pesan ini.`}<button type="button" className="btn small" onClick={() => setAntreSaja(!antreSaja)}>{antreSaja ? 'Alihkan saja' : 'Antrekan saja'}</button></div>}
            <SaranPerintah teks={text} pilih={(k) => { setText(k); inputRef.current?.focus(); }} />
            <form className="wa-input" onSubmit={send}>
                <input ref={fileRef} type="file" multiple hidden onChange={(e) => { pilihFile(e.target.files); e.target.value = ''; }} />
                <button type="button" className="wa-klip" onClick={() => fileRef.current?.click()} aria-label="Lampirkan file atau gambar" title="Lampirkan file atau gambar"><Ikon e="📎" /></button>
                <button type="button" className="wa-klip" onClick={() => setPilihPustaka(true)} aria-label="Lampirkan dari pustaka berkas" title="Lampirkan file yang sudah pernah dikirim (tanpa unggah ulang)"><Ikon e="📚" /></button>
                <TombolMic onTeks={(t) => { setText(t); const el = inputRef.current; if (el) { el.style.height = 'auto'; el.style.height = `${Math.min(120, el.scrollHeight)}px`; } }} />
                <textarea ref={inputRef} rows={1} placeholder={`${grup ? 'Tulis ke grup…' : `Tulis ke ${info.nama}…`}${window.innerWidth >= 768 ? ' (/ untuk perintah)' : ''}`} value={text}
                    onChange={(e) => { setText(e.target.value); e.target.style.height = 'auto'; e.target.style.height = `${Math.min(120, e.target.scrollHeight)}px`; }}
                    onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && window.innerWidth >= 768) { e.preventDefault(); send(); } }} />
                {live.length > 0 && !text.trim() && !lamp.length
                    ? <button className="wa-send hc-stop" type="button" onClick={() => void stop()} aria-label="Hentikan balasan" title="Hentikan balasan">■</button>
                    : <button className="wa-send" type="submit" disabled={(!text.trim() && !lamp.length) || sending || unggah.some((u) => !u.error)} aria-label={editId ? 'Kirim ulang' : live.length && !antreSaja ? 'Alihkan ke pesan ini' : 'Kirim'} title={live.length && !antreSaja ? 'Hentikan & alihkan' : undefined}>{editId ? '✓' : live.length && !antreSaja ? '↪' : '➤'}</button>}
            </form>
            {profil && <ProfilAiPanel id={profil} tutup={() => setProfil(null)} />}
            {ingat && <IngatDialog ai={ingat.ai} nama={ingat.nama} teks={ingat.teks} tutup={() => setIngat(null)} />}
            {otoAi && <OtomatisPanel ai={info.id} nama={info.nama} tutup={() => setOtoAi(false)} />}
            {pilihPustaka && <PustakaPanel tutup={() => setPilihPustaka(false)} pilih={(l) => setLamp((x) => (x.some((y) => y.rel === l.rel) ? x : [...x, l]))} />}
        </>
    );
}

/** "Joni" → "Joni - Kepala Kantor" (nama di pratinjau pesan terakhir). */
function namaPeran(threads: ThreadInfo[], nama: string) { const t = threads.find((x) => x.nama === nama || nama.startsWith(`${x.nama} `)); return t?.peran && t.id !== 'grup' ? `${nama} - ${t.peran}` : nama; }

function Bubble({ m, grup, peran, akhirAi, akhirSaya, onUlang, onEdit, onIngat }: { m: Pesan; grup: boolean; peran?: string; akhirAi?: boolean; akhirSaya?: boolean; onUlang: () => void; onEdit: () => void; onIngat: () => void }) {
    const me = m.dari === 'owner';
    const [salin, setSalin] = useState(false);
    // Tekan lama (HP) / klik kanan (laptop) = menu Balas & Salin, seperti WA.
    const [menu, setMenu] = useState(false);
    const tekan = useRef<ReturnType<typeof setTimeout> | null>(null);
    const mulaiTekan = () => { tekan.current = setTimeout(() => { setMenu(true); try { navigator.vibrate?.(10); } catch { /* */ } }, 450); };
    const batalTekan = () => { if (tekan.current) clearTimeout(tekan.current); };
    const balas = () => { const p = polos(m.teks || ''); eventBus.dispatchEvent(new CustomEvent('chat-balas', { detail: { teks: `> ${me ? 'Saya' : m.nama}: ${p.slice(0, 140)}${p.length > 140 ? '…' : ''}\n` } })); setMenu(false); };
    const gagal = m.status === 'gagal' || (!me && /^\W*\S+ gagal membalas:/.test(m.teks || ''));
    if (gagal) {
        const sebab = (m.teks || '').replace(/^\W*\S+ gagal membalas:\s*/, '');
        return (
            <div className="wa-gagal" role="status">
                <Ikon e="⚠" /> <span><b>{m.nama} belum bisa membalas.</b> Kirim pesan lagi sebentar lagi.{sebab && <small title={sebab}>Detail teknis: {sebab.slice(0, 120)}</small>}</span>
                <span className="wa-time">{jam(m.at)}</span>
            </div>
        );
    }
    // Balasan AI yang panjang dipecah jadi beberapa gelembung (seperti orang mengetik beberapa pesan).
    const bagian = me || !m.teks ? [m.teks] : pecahBalasan(m.teks);
    const copy = () => { try { void navigator.clipboard.writeText(m.teks); setSalin(true); setTimeout(() => setSalin(false), 1500); } catch { /* */ } };
    return (
        <>
            {bagian.map((teks, i) => {
                const akhir = i === bagian.length - 1;
                return (
                    <div key={i} className={`wa-bubble ${me ? 'me' : 'them'} ${i ? 'lanjut' : ''}`} onTouchStart={mulaiTekan} onTouchEnd={batalTekan} onTouchMove={batalTekan} onContextMenu={(e) => { e.preventDefault(); setMenu(true); }}>
                        {menu && akhir && <div className="wa-menu" onClick={(e) => e.stopPropagation()}><button onClick={balas}>Balas</button><button onClick={() => { copy(); setMenu(false); }}>Salin</button>
                            {!me && bisaDengar() && <button onClick={() => { dengar(m.id, m.teks); setMenu(false); }}>Dengarkan</button>}
                            {!me && <button onClick={() => { onIngat(); setMenu(false); }}>Ingat ini</button>}
                            {akhirAi && <button onClick={() => { onUlang(); setMenu(false); }}>Ulang jawaban</button>}
                            {me && akhirSaya && <button onClick={() => { onEdit(); setMenu(false); }}>Edit & kirim ulang</button>}
                            <button onClick={() => setMenu(false)}>Tutup</button></div>}
                        {i === 0 && m.terjadwal && <div className="hp-terjadwal">{m.terjadwal}</div>}
                        {i === 0 && grup && !me && <div className="wa-name" style={{ color: warna(m.dari) }}>{m.nama}{peran ? <span className="wa-jabatan"> - {peran}</span> : null}</div>}
                        {i === 0 && !!m.lampiran?.length && <div className="wa-lamp">{m.lampiran.map((l) => <LampiranView key={l.rel} l={l} />)}</div>}
                        {teks && <div className="wa-text">{me && !/^>/m.test(teks) ? teks : <RichText text={teks} />}</div>}
                        {akhir && (
                            <div className="wa-time">
                                {!me && m.teks && m.teks.length > 80 && <button type="button" className="wa-salin" onClick={copy} aria-label="Salin pesan">{salin ? 'Tersalin' : 'Salin'}</button>}
                                {!me && m.teks && <TombolDengar id={m.id} teks={m.teks} />}
                                {akhirAi && <button type="button" className="wa-salin" onClick={onUlang} aria-label="Buat ulang jawaban" title="Buat ulang jawaban">↻</button>}
                                {me && akhirSaya && <button type="button" className="wa-salin hp-edit" onClick={onEdit} aria-label="Edit pesan" title="Edit & kirim ulang">✎</button>}
                                {!me && m.tok ? <span className="hc-detik" title="Perkiraan token (panjang teks ÷ 3,8)">~{m.tok >= 1000 ? `${(m.tok / 1000).toFixed(1).replace('.', ',')}rb` : m.tok} tok</span> : null}
                                {m.berat && <span className="wa-berat" title="Dikerjakan dengan model berbayar (Claude) atas keputusan Joni"><Ikon e="⚡" /> Claude</span>}{!m.berat && m.otak && <span className="wa-berat" title="Otak chat dipilih di profil AI">{m.otak}</span>}{!me && m.detik != null && <span className="hc-detik" title="Lama mengerjakan">{m.detik < 60 ? `${m.detik} dtk` : `${Math.round(m.detik / 60)} mnt`}</span>}{jam(m.at)}{me && ((m as any).tertunda ? <span className="wa-ticks" title="Menunggu sinyal, dikirim otomatis"><Ikon n="clock" size={12} /></span> : <span className="wa-ticks">✓✓</span>)}
                            </div>
                        )}
                    </div>
                );
            })}
        </>
    );
}

/** Pratinjau pesan di daftar obrolan: tanpa tanda markdown. */
const polos = (s: string) => s.replace(/```[\s\S]*?```/g, ' [kode] ').replace(/^\s*#{1,4}\s+/gm, '').replace(/\*\*|__|`|^\s*>\s?|^\s*[-*•]\s+/gm, '').replace(/\|/g, ' ').replace(/\s+/g, ' ').trim();

function dayLabel(d: string) {
    const today = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
    const yest = new Date(Date.now() + 7 * 3600_000 - 86400_000).toISOString().slice(0, 10);
    if (d === today) return 'Hari ini';
    if (d === yest) return 'Kemarin';
    const x = new Date(`${d}T00:00:00Z`);
    return x.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'short', timeZone: 'UTC' });
}

/** Obrolan kantor lama (tokoh 2D, AI gratis) + kabar papan tugas. */
function KantorThread({ onBack, prefill }: { onBack: () => void; prefill?: string }) {
    const chat = useKantor((s) => s.chat);
    const owner = useKantor((s) => s.owner);
    const [text, setText] = useState(prefill || '');
    const endRef = useRef<HTMLDivElement>(null);
    useEffect(() => { setChatOpen(true); return () => setChatOpen(false); }, []);
    useEffect(() => { endRef.current?.scrollIntoView({ block: 'end' }); }, [chat.length]);
    const send = (e: React.FormEvent) => {
        e.preventDefault();
        const room = getRoom();
        if (!text.trim() || !room) return;
        room.send('chat', { text: text.trim() });
        setText('');
    };
    return (
        <>
            <header className="wa-head">
                <button className="icon-btn wa-back" onClick={onBack} aria-label="Kembali">‹</button>
                <div className="wa-ava sm"><span className="wa-group-ico"><Ikon e="🏢" /></span></div>
                <div className="wa-head-main"><b>Obrolan kantor</b><span>Tokoh 2D ngobrol santai (AI gratis) & kabar papan tugas</span></div>
            </header>
            <div className="wa-body">
                {chat.map((m) => {
                    const me = m.sender === owner;
                    if (/Kantor|Kanban|Papan/.test(m.sender)) return <div key={m.id} className="wa-sys">{m.sender}: {m.text}</div>;
                    return (
                        <div key={m.id} className={`wa-bubble ${me ? 'me' : 'them'}`}>
                            {!me && <div className="wa-name" style={{ color: warna(m.sender) }}>{m.sender}</div>}
                            <div className="wa-text">{m.text}</div>
                            <div className="wa-time">{jam(m.at)}</div>
                        </div>
                    );
                })}
                <div ref={endRef} />
            </div>
            <form className="wa-input" onSubmit={send}>
                <textarea rows={1} placeholder="Ngobrol santai dengan tokoh kantor…" value={text} onChange={(e) => setText(e.target.value)} />
                <button className="wa-send" type="submit" disabled={!text.trim()}>➤</button>
            </form>
        </>
    );
}

/* ── Lampiran: gambar tampil langsung, berkas bisa diunduh. Tautan sementara 10 menit dari Berkas. ── */
const tautanCache = new Map<string, { url: string; exp: number }>();
async function tautan(rel: string, unduh = false) {
    const k = `${rel}|${unduh}`; const c = tautanCache.get(k);
    if (c && c.exp > Date.now()) return c.url;
    const r = await apiPost<{ url: string }>('/api/kantor/berkas/tautan', { p: rel, unduh });
    const url = `${serverBase()}${r.url}`; tautanCache.set(k, { url, exp: Date.now() + 8 * 60_000 }); return url;
}
const ukuran = (n: number) => (n > 1e6 ? `${(n / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1e3))} KB`);
function LampiranView({ l }: { l: Lampiran }) {
    const [src, setSrc] = useState('');
    const [gagal, setGagal] = useState(false);
    useEffect(() => { if (l.jenis === 'gambar') tautan(l.rel).then(setSrc).catch(() => setGagal(true)); }, [l.rel, l.jenis]);
    const buka = async (unduh: boolean) => { try { window.open(await tautan(l.rel, unduh), '_blank', 'noopener'); } catch { setGagal(true); } };
    if (l.jenis === 'gambar' && !gagal) return <button type="button" className="wa-gambar" onClick={() => buka(false)} title={l.nama}>{src ? <img src={src} alt={l.nama} onError={() => { tautanCache.delete(`${l.rel}|false`); setGagal(true); }} /> : <span>Memuat gambar…</span>}</button>;
    return <button type="button" className="wa-berkas" onClick={() => buka(true)} title={`Unduh ${l.nama}`}><span><Ikon e="📄" /></span><span><b>{l.nama}</b><small>{ukuran(l.ukuran)} · ketuk untuk unduh</small></span></button>;
}

/* ── Tombol notifikasi HP ── */
function TombolNotif() {
    const [st, setSt] = useState<string>('');
    const [msg, setMsg] = useState('');
    useEffect(() => { statusNotif().then(setSt); }, []);
    if (!st || st === 'tidak-didukung') return iosBrowser() ? <button className="icon-btn" title="Notifikasi" onClick={() => setMsg('Di iPhone: buka situs ini di Safari → Bagikan → "Tambah ke Layar Utama", lalu buka dari ikon Kantor untuk menyalakan notifikasi.')}><Ikon e="🔕" /></button> : null;
    const klik = async () => {
        setMsg('');
        try {
            if (st === 'aktif') { await matikanNotif(); setSt('mati'); setMsg('Notifikasi chat dimatikan di perangkat ini.'); }
            else { await aktifkanNotif(); setSt('aktif'); setMsg('Notifikasi aktif — kami kirim satu notifikasi uji.'); }
        } catch (e: any) { setMsg(String(e.message || e)); statusNotif().then(setSt); }
    };
    return (
        <span className="wa-notif">
            <button className={`icon-btn ${st === 'aktif' ? 'on' : ''}`} onClick={klik} title={st === 'aktif' ? 'Notifikasi aktif — ketuk untuk mematikan' : st === 'ditolak' ? 'Izin notifikasi ditolak di browser' : 'Nyalakan notifikasi chat di perangkat ini'}>{st === 'aktif' ? <Ikon e="🔔" /> : <Ikon e="🔕" />}</button>
            {msg && <span className="wa-notif-msg" role="status" onClick={() => setMsg('')}>{msg}</span>}
        </span>
    );
}

/* ── Buat / ubah grup (nama, ikon emoji, anggota) ── */
const EMOJI = ['👥', '💼', '📈', '💰', '🎬', '🧠', '📚', '🏠', '🚀', '⚡', '🎯', '🌏', '🛒', '🏋️', '🍜', '✈️', '🎮', '📰', '🧾', '🗂️', '💡', '🔥', '🌱', '❤️', '⭐', '🤝', '🛠️', '📊', '🎨', '🧪'];
function FormGrup({ awal, threads, tutup, selesai }: { awal: ThreadInfo | null; threads: ThreadInfo[]; tutup: () => void; selesai: (id: string | null) => void }) {
    const ai = threads.filter((t) => !isGrup(t));
    const [nama, setNama] = useState(awal?.nama || '');
    const [ikon, setIkon] = useState(awal?.ikon || '👥');
    const [anggota, setAnggota] = useState<string[]>(awal?.anggota || []);
    const [q, setQ] = useState('');
    const [err, setErr] = useState('');
    const [kirim, setKirim] = useState(false);
    const simpan = async () => {
        setKirim(true); setErr('');
        try { const r = await apiPost<{ grup: { id: string } }>('/api/kantor/chat-grup', { id: awal?.id, nama, ikon, anggota }); selesai(r.grup.id); }
        catch (e: any) { setErr(String(e.message || e)); }
        setKirim(false);
    };
    const hapus = async () => { if (!awal || !(await konfirmasi(`Hapus grup "${awal.nama}" beserta isi chatnya?`))) return; await apiPost(`/api/kantor/chat-grup/${awal.id}/hapus`, {}); selesai(null); };
    const daftar = ai.filter((a) => !q || `${a.nama} ${a.peran}`.toLowerCase().includes(q.toLowerCase()));
    return (
        <div className="wa-modal-bg" onClick={tutup}>
            <div className="wa-modal" role="dialog" aria-label={awal ? 'Info grup' : 'Grup baru'} onClick={(e) => e.stopPropagation()}>
                <header><b>{awal ? 'Info grup' : 'Grup baru'}</b><button className="icon-btn" onClick={tutup} aria-label="Tutup">×</button></header>
                <div className="wa-grup-id">
                    <span className="wa-grup-ikon">{ikon}</span>
                    <input className="input" placeholder="Nama grup" value={nama} maxLength={50} onChange={(e) => setNama(e.target.value)} autoFocus />
                </div>
                <div className="wa-emoji">{EMOJI.map((e) => <button key={e} type="button" className={ikon === e ? 'on' : ''} onClick={() => setIkon(e)}>{e}</button>)}
                    <input className="input" aria-label="Emoji lain" placeholder="lain" value={EMOJI.includes(ikon) ? '' : ikon} onChange={(e) => setIkon(Array.from(e.target.value).slice(-1).join('') || '👥')} /></div>
                <div className="wa-anggota-h"><b>Anggota ({anggota.length})</b><input className="input" placeholder="Cari AI…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
                <div className="wa-anggota">
                    {daftar.map((a) => {
                        const on = anggota.includes(a.id);
                        return <label key={a.id} className={on ? 'on' : ''}><input type="checkbox" checked={on} onChange={() => setAnggota(on ? anggota.filter((x) => x !== a.id) : [...anggota, a.id])} /><span><b>{a.nama}</b><small>{a.peran}</small></span></label>;
                    })}
                </div>
                {err && <div className="error">{err}</div>}
                <footer>
                    {awal && <button className="btn danger" onClick={hapus}>Hapus grup</button>}
                    <button className="btn primary" disabled={kirim || !nama.trim() || !anggota.length} onClick={simpan}>{awal ? 'Simpan' : 'Buat grup'}</button>
                </footer>
            </div>
        </div>
    );
}
