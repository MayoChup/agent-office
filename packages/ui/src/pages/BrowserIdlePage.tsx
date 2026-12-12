import React, { useCallback, useEffect, useRef, useState } from 'react';
import { apiGet, apiPost, serverBase, tokenLogin } from '../kantor/connection';
import { useAktif } from '../kantor/aktif';
import { Ikon } from '../components/Ikon';

const B = '/api/kantor/browser-idle';
interface Info {
    status: 'tutup' | 'menyiapkan' | 'mengunduh' | 'jalan' | 'mengalah' | 'galat';
    galat: string; persen: number; mode: string; url: string; ukuran: 'laptop' | 'hp'; jeda: boolean; terbuka: boolean;
    judul: string; lebar: number; tinggi: number; popup: boolean; ram: { chrome: number; bebas: number; total: number };
}
type Ev = Record<string, unknown>;

const KET: Record<Info['status'], string> = {
    tutup: 'Tab tertutup', menyiapkan: 'Membuka Chrome di server…', mengunduh: 'Mengunduh Chrome ke server (sekali saja)…',
    jalan: 'Berjalan di server', mengalah: 'Diistirahatkan sementara: server sedang render video. Tab dibuka lagi otomatis.', galat: 'Ada masalah'
};
const KHUSUS = new Set(['Enter', 'Backspace', 'Tab', 'Escape', 'Delete', 'ArrowLeft', 'ArrowUp', 'ArrowRight', 'ArrowDown', 'Home', 'End', 'PageUp', 'PageDown']);
const modDari = (e: { altKey: boolean; ctrlKey: boolean; metaKey: boolean; shiftKey: boolean }) => (e.altKey ? 1 : 0) | (e.ctrlKey ? 2 : 0) | (e.metaKey ? 4 : 0) | (e.shiftKey ? 8 : 0);

export function BrowserIdlePage() {
    const aktif = useAktif();
    const [info, setInfo] = useState<Info | null>(null);
    const [alamat, setAlamat] = useState('');
    const [ubahAlamat, setUbahAlamat] = useState(false);
    const [gambar, setGambar] = useState('');
    const [pesan, setPesan] = useState('');
    const [ketik, setKetik] = useState('');
    const [sibuk, setSibuk] = useState(false);
    const layar = useRef<HTMLDivElement>(null);
    const antre = useRef<Ev[]>([]);
    const tekan = useRef(false);
    const gerakT = useRef(0);

    const muat = useCallback(() => apiGet<Info>(B).then((x) => { setInfo(x); setPesan(''); }).catch((e) => setPesan(String(e.message || e))), []);
    useEffect(() => { if (!aktif) return; muat(); const t = setInterval(muat, 3000); return () => clearInterval(t); }, [aktif, muat]);
    useEffect(() => { if (info && !ubahAlamat) setAlamat(info.url || ''); }, [info?.url, ubahAlamat]); // eslint-disable-line react-hooks/exhaustive-deps

    const jalan = info?.status === 'jalan';
    // Ambil gambar layar terus-menerus selama halaman ini dibuka & tab berjalan (server menahan sampai ada gambar baru).
    useEffect(() => {
        if (!aktif || !jalan) return;
        let hidup = true, nomor = 0, url = '';
        (async () => {
            while (hidup) {
                if (document.visibilityState !== 'visible') { await new Promise((r) => setTimeout(r, 1000)); continue; }
                try {
                    const res = await fetch(`${serverBase()}${B}/layar?setelah=${nomor}`, { headers: { Authorization: `Bearer ${tokenLogin()}` } });
                    if (res.status === 200) {
                        nomor = Number(res.headers.get('X-Nomor')) || nomor + 1;
                        const u = URL.createObjectURL(await res.blob());
                        if (!hidup) { URL.revokeObjectURL(u); break; }
                        setGambar(u); if (url) setTimeout(((x) => () => URL.revokeObjectURL(x))(url), 2000); url = u;
                    } else await new Promise((r) => setTimeout(r, 1000));
                } catch { await new Promise((r) => setTimeout(r, 2000)); }
            }
        })();
        return () => { hidup = false; };
    }, [aktif, jalan]);

    // Kirim klik/ketikan berkelompok (± tiap 50 md). Tidak memakai apiPost karena klik yang sama boleh dikirim dua kali.
    useEffect(() => {
        let kirim = false;
        const t = setInterval(async () => {
            if (kirim || !antre.current.length) return;
            const ev = antre.current.splice(0, 60); kirim = true;
            try { await fetch(`${serverBase()}${B}/input`, { method: 'POST', headers: { Authorization: `Bearer ${tokenLogin()}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ ev }) }); } catch { /* sambungan putus: abaikan */ }
            kirim = false;
        }, 50);
        return () => clearInterval(t);
    }, []);
    const kirimEv = (e: Ev) => { antre.current.push(e); };

    const aksi = async (jalur: string, body: unknown = {}) => {
        setSibuk(true);
        try { setInfo(await apiPost<Info>(`${B}/${jalur}`, body)); setPesan(''); } catch (e: any) { setPesan(String(e.message || e)); } finally { setSibuk(false); }
    };

    /* ── Klik, geser & gulir di layar ── */
    const posisi = (e: { clientX: number; clientY: number }) => {
        const img = layar.current?.querySelector('img'); if (!img) return null;
        const r = img.getBoundingClientRect(); if (!r.width || !r.height) return null;
        return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height };
    };
    const onDown = (e: React.PointerEvent) => {
        const p = posisi(e); if (!p) return;
        e.preventDefault(); layar.current?.focus({ preventScroll: true });
        (e.target as Element).setPointerCapture?.(e.pointerId);
        tekan.current = true;
        kirimEv({ t: 'gerak', ...p }); kirimEv({ t: 'tekan', ...p, tombol: e.button === 2 ? 'right' : 'left', mod: modDari(e) });
    };
    const onMove = (e: React.PointerEvent) => {
        const kini = Date.now(); if (kini - gerakT.current < (tekan.current ? 30 : 120)) return;
        if (!tekan.current && e.pointerType !== 'mouse') return;
        const p = posisi(e); if (!p) return;
        gerakT.current = kini; kirimEv({ t: 'gerak', ...p, tahan: tekan.current });
    };
    const onUp = (e: React.PointerEvent) => {
        if (!tekan.current) return; tekan.current = false;
        const p = posisi(e); if (!p) return;
        kirimEv({ t: 'lepas', ...p, tombol: e.button === 2 ? 'right' : 'left', mod: modDari(e) });
    };
    useEffect(() => {
        const el = layar.current; if (!el) return;
        const roda = (e: WheelEvent) => { const p = posisi(e); if (!p) return; e.preventDefault(); kirimEv({ t: 'roda', ...p, dx: e.deltaX, dy: e.deltaY }); };
        el.addEventListener('wheel', roda, { passive: false });
        return () => el.removeEventListener('wheel', roda);
    }, [gambar !== '']); // eslint-disable-line react-hooks/exhaustive-deps
    const gulir = (dy: number) => kirimEv({ t: 'roda', x: 0.5, y: 0.5, dy });

    /* ── Keyboard (laptop): layar yang sedang diklik menerima ketikan ── */
    const onKey = (e: React.KeyboardEvent) => {
        const mod = modDari(e);
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'v') return; // biarkan peristiwa tempel
        if (e.key.length === 1 || KHUSUS.has(e.key)) { e.preventDefault(); kirimEv({ t: 'kunci', key: e.key, mod }); }
    };
    const onPaste = (e: React.ClipboardEvent) => { const t = e.clipboardData.getData('text'); if (t) { e.preventDefault(); kirimEv({ t: 'teks', teks: t }); } };
    const kirimKetik = () => { if (!ketik) return; kirimEv({ t: 'teks', teks: ketik }); setKetik(''); };

    const st = info?.status;
    const bisaKendali = jalan && !info?.jeda;
    const rasio = info?.lebar ? `${info.lebar} / ${info.tinggi}` : '1280 / 900';

    return (
        <div className="pg bi">
            <div className="pg-head">
                <div>
                    <h2>Browser Idle</h2>
                    <p>Satu tab Chrome yang tetap jalan di server walaupun aplikasi ini ditutup. Cocok untuk game idle.</p>
                </div>
            </div>

            <section className="bi-kendali">
                <div className="bi-status">
                    <span className={`dot ${st === 'jalan' ? (info?.jeda ? 'wait' : 'ok') : st === 'galat' ? 'bad' : st === 'tutup' || !st ? '' : 'wait'}`} />
                    <b>{!info ? 'Memeriksa…' : info.jeda && jalan ? 'Diistirahatkan (game dijeda)' : KET[info.status]}{st === 'mengunduh' ? ` ${info?.persen || 0}%` : ''}</b>
                    {info && info.status !== 'tutup' && <small>Chrome {info.ram.chrome} MB · RAM server bebas {info.ram.bebas} dari {info.ram.total} MB</small>}
                </div>
                <div className="bi-tombol">
                    {!info?.terbuka || st === 'galat'
                        ? <button className="btn primary" disabled={sibuk} onClick={() => aksi('buka', alamat.trim() ? { url: alamat.trim() } : {})}><Ikon e="🌐" /> Buka tab</button>
                        : <button className="btn" disabled={sibuk} onClick={() => aksi('tutup')}>Tutup tab</button>}
                    {jalan && <button className="btn" disabled={sibuk} onClick={() => aksi('jeda', { jeda: !info?.jeda })}>{info?.jeda ? 'Jalankan lagi' : 'Istirahatkan'}</button>}
                    <div className="oc-mode" role="group" aria-label="Ukuran layar">
                        <button className={info?.ukuran !== 'hp' ? 'on' : ''} onClick={() => aksi('ukuran', { ukuran: 'laptop' })}>Laptop</button>
                        <button className={info?.ukuran === 'hp' ? 'on' : ''} onClick={() => aksi('ukuran', { ukuran: 'hp' })}>HP</button>
                    </div>
                </div>
            </section>

            <form className="bi-alamat" onSubmit={(e) => { e.preventDefault(); if (!alamat.trim()) return; setUbahAlamat(false); aksi(jalan ? 'pergi' : 'buka', { url: alamat.trim() }); }}>
                <button type="button" className="icon-btn" title="Kembali" aria-label="Kembali" disabled={!jalan} onClick={() => aksi('kembali')}><Ikon e="↶" /></button>
                <button type="button" className="icon-btn" title="Muat ulang" aria-label="Muat ulang" disabled={!jalan} onClick={() => aksi('muat-ulang')}><Ikon e="↻" /></button>
                <input value={alamat} onChange={(e) => { setAlamat(e.target.value); setUbahAlamat(true); }} onBlur={() => setTimeout(() => setUbahAlamat(false), 300)}
                    placeholder="Alamat website game, mis. contohgame.com" inputMode="url" autoCapitalize="off" autoCorrect="off" spellCheck={false} aria-label="Alamat website" />
                <button className="btn primary" disabled={sibuk || !alamat.trim()}>Buka</button>
            </form>

            {jalan && info?.mode === 'cadangan' && (
                <p className="bi-popup">Server belum punya layar virtual, jadi Chrome berjalan dalam mode kendali otomatis. Game biasa tetap jalan, tapi login Google kemungkinan ditolak. Supaya Chrome jalan sebagai browser biasa, jalankan sekali di VPS: <code>sudo apt-get install -y xvfb xdotool ffmpeg</code>, lalu tekan Tutup tab dan Buka tab lagi.</p>
            )}
            {(pesan || (st === 'galat' && info?.galat)) && <p className="bi-galat" role="alert">{pesan || info?.galat}</p>}
            {info?.popup && jalan && (
                <div className="bi-popup">
                    <span>Sedang menampilkan jendela pop-up{info.judul ? `: ${info.judul}` : ''}. Setelah login selesai, jendela ini tertutup sendiri.</span>
                    <button className="btn small" onClick={() => aksi('tutup-popup')}>Tutup pop-up</button>
                </div>
            )}

            <div ref={layar} className={`bi-layar ${bisaKendali ? '' : 'mati'}`} tabIndex={0} onKeyDown={bisaKendali ? onKey : undefined} onPaste={bisaKendali ? onPaste : undefined}
                style={{ aspectRatio: rasio, maxWidth: info?.ukuran === 'hp' ? 440 : undefined }} aria-label="Layar tab di server. Klik untuk berinteraksi, lalu ketik dengan keyboard.">
                {gambar && jalan
                    ? <img src={gambar} alt={info?.judul || 'Layar tab'} draggable={false} onContextMenu={(e) => e.preventDefault()}
                        onPointerDown={bisaKendali ? onDown : undefined} onPointerMove={bisaKendali ? onMove : undefined} onPointerUp={bisaKendali ? onUp : undefined} onPointerCancel={bisaKendali ? onUp : undefined} />
                    : <div className="bi-kosong">
                        {st === 'tutup' || !info ? <><Ikon e="🎮" /><p>Tab belum dibuka. Isi alamat website gamenya, lalu tekan <b>Buka</b>.</p></>
                            : st === 'galat' ? <p>Tab tidak bisa dibuka. Lihat keterangan di atas.</p>
                                : st === 'mengalah' ? <p>Server sedang merender video. Tab dibuka lagi otomatis setelah selesai.</p>
                                    : <p>{st ? KET[st] : ''}</p>}
                    </div>}
                {info?.jeda && jalan && <div className="bi-jeda">Diistirahatkan. Tekan <b>Jalankan lagi</b> untuk melanjutkan game.</div>}
            </div>

            {jalan && (
                <div className="bi-ketik">
                    <input value={ketik} onChange={(e) => setKetik(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); kirimKetik(); } }}
                        placeholder="Ketik di sini untuk HP (klik kolom di layar dulu)" autoCapitalize="off" autoCorrect="off" spellCheck={false} aria-label="Teks untuk dikirim ke tab" disabled={!bisaKendali} />
                    <button className="btn" disabled={!bisaKendali || !ketik} onClick={kirimKetik}>Kirim</button>
                    <button className="btn" disabled={!bisaKendali} onClick={() => kirimEv({ t: 'kunci', key: 'Backspace' })} aria-label="Hapus satu huruf">⌫</button>
                    <button className="btn" disabled={!bisaKendali} onClick={() => kirimEv({ t: 'kunci', key: 'Enter' })}>Enter</button>
                    <button className="btn" disabled={!bisaKendali} onClick={() => gulir(-400)} aria-label="Gulir ke atas">▲</button>
                    <button className="btn" disabled={!bisaKendali} onClick={() => gulir(400)} aria-label="Gulir ke bawah">▼</button>
                </div>
            )}

            <p className="bi-cat">
                Login (termasuk Google) Bapak ketik sendiri di layar ini dan tersimpan di Chrome server. Kantor tidak mencatat ketikan.
                Gambar layar hanya dikirim saat halaman ini dibuka. Saat ditutup, game tetap jalan di server.
                Kalau server sedang merender video, tab diistirahatkan sebentar supaya RAM cukup.
            </p>
        </div>
    );
}
