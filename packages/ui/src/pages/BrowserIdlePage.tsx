import React, { useCallback, useEffect, useRef, useState } from 'react';
import { apiGet, apiPost, serverBase, tokenLogin } from '../kantor/connection';
import { useAktif } from '../kantor/aktif';
import { Ikon } from '../components/Ikon';

const B = '/api/kantor/browser-idle';
interface Info {
    status: 'tutup' | 'menyiapkan' | 'mengunduh' | 'jalan' | 'mengalah' | 'galat';
    galat: string; persen: number; mode: string; url: string; ukuran: 'laptop' | 'hp'; jeda: boolean; terbuka: boolean;
    judul: string; lebar: number; tinggi: number; popup: boolean; ram: { chrome: number; bebas: number; total: number };
    klik: { titik: Titik[]; menit: number; aktif: boolean; ukuran: 'laptop' | 'hp'; terakhir: number; berikutnya: number; catatan: string; jalan: boolean };
}
type Ev = Record<string, unknown>;
interface Titik { x: number; y: number; jeda: number }
const NOMOR = ['①', '②', '③', '④', '⑤'];
const jam = (t: number) => (t ? new Date(t).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) : '–');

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
    const [pilih, setPilih] = useState(false);
    const [draf, setDraf] = useState<Titik[]>([]);
    const [menit, setMenit] = useState('');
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
        if (pilih) { e.preventDefault(); setDraf((d) => (d.length >= 5 ? d : [...d, { ...p, jeda: 1 }])); return; } // mode atur titik: tidak diteruskan ke game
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
                {gambar && jalan && (pilih ? draf : info?.klik.ukuran === info?.ukuran ? info?.klik.titik || [] : []).map((t, i) => (
                    <span key={i} className={`bi-titik ${pilih ? 'baru' : ''}`} style={{ left: `${t.x * 100}%`, top: `${t.y * 100}%` }} aria-hidden="true">{i + 1}</span>
                ))}
                {pilih && <div className="bi-pilih-ket">Ketuk tempat yang mau diklik, berurutan ({draf.length}/5)</div>}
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


            {info && (
                <section className="bi-klik" aria-label="Klik otomatis">
                    <div className="bi-klik-h">
                        <h3>Klik otomatis</h3>
                        <span className={`bi-klik-st ${info.klik.aktif ? 'on' : ''}`}>
                            {info.klik.jalan ? 'Sedang mengklik…' : info.klik.aktif ? `Aktif · tiap ${info.klik.menit} menit · berikutnya ${jam(info.klik.berikutnya)}` : 'Nonaktif'}
                        </span>
                    </div>
                    {pilih ? (
                        <>
                            <p className="bi-klik-ket">Ketuk layar game di tempat yang mau diklik, urut dari klik pertama. Maksimal 5 titik. Ketukan ini tidak diteruskan ke game.</p>
                            {draf.length > 0 && <ol className="bi-titik-daftar">{draf.map((t, i) => (
                                <li key={i}><b>{NOMOR[i]}</b> Klik{i < draf.length - 1 && <>, lalu tunggu <input type="number" min={0.2} max={600} step={0.5} value={t.jeda} onChange={(e) => { const v = Number(e.target.value); setDraf((d) => d.map((x, j) => (j === i ? { ...x, jeda: v } : x))); }} aria-label={`Jeda setelah klik ${i + 1}, detik`} /> detik</>}
                                    <button className="icon-btn" aria-label={`Hapus titik ${i + 1}`} onClick={() => setDraf((d) => d.filter((_, j) => j !== i))}>✕</button></li>
                            ))}</ol>}
                            <div className="bi-klik-tombol">
                                <button className="btn primary" disabled={!draf.length || sibuk} onClick={async () => { await aksi('klik', { titik: draf }); setPilih(false); }}>Simpan {draf.length} titik</button>
                                <button className="btn" onClick={() => { setPilih(false); setDraf([]); }}>Batal</button>
                            </div>
                        </>
                    ) : (
                        <>
                            {info.klik.titik.length > 0 ? (
                                <ol className="bi-titik-daftar">{info.klik.titik.map((t, i) => (
                                    <li key={i}><b>{NOMOR[i]}</b> Klik{i < info.klik.titik.length - 1 ? `, lalu tunggu ${t.jeda} detik` : ''}</li>
                                ))}</ol>
                            ) : <p className="bi-klik-ket">Belum ada titik klik. Buka tab game dulu, lalu tekan <b>Atur titik klik</b>.</p>}
                            {info.klik.titik.length > 0 && info.klik.ukuran !== info.ukuran && (
                                <p className="bi-popup">Titik klik diatur untuk ukuran {info.klik.ukuran === 'hp' ? 'HP' : 'Laptop'}, sedangkan sekarang ukurannya {info.ukuran === 'hp' ? 'HP' : 'Laptop'}. Klik otomatis dilewati sampai ukurannya sama, atau atur ulang titiknya.</p>
                            )}
                            <div className="bi-klik-jadwal">
                                <label htmlFor="bi-menit">Jalankan tiap</label>
                                <input id="bi-menit" type="number" min={1} max={1440} step={1} value={menit !== '' ? menit : info.klik.menit}
                                    onChange={(e) => setMenit(e.target.value)} onBlur={async () => { if (menit !== '' && Number(menit) !== info.klik.menit) await aksi('klik', { menit: Number(menit) }); setMenit(''); }} />
                                <span>menit</span>
                            </div>
                            <div className="bi-klik-tombol">
                                <button className="btn" disabled={!jalan || !!info.jeda} onClick={() => { setDraf([]); setPilih(true); layar.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }); }}>{info.klik.titik.length ? 'Atur ulang titik' : 'Atur titik klik'}</button>
                                <button className={`btn ${info.klik.aktif ? '' : 'primary'}`} disabled={!info.klik.titik.length} onPointerDown={(e) => e.preventDefault()} onClick={async () => { const m = menit; setMenit(''); await aksi('klik', m !== '' ? { menit: Number(m), aktif: !info.klik.aktif } : { aktif: !info.klik.aktif }); }}>{info.klik.aktif ? 'Matikan' : 'Aktifkan'}</button>
                                <button className="btn" disabled={!info.klik.titik.length || !jalan || info.klik.jalan} onClick={() => aksi('klik/coba')}>Coba sekarang</button>
                            </div>
                            {info.klik.terakhir > 0 && <p className="bi-klik-ket">Terakhir jalan {jam(info.klik.terakhir)}: {info.klik.catatan}</p>}
                        </>
                    )}
                </section>
            )}

            <p className="bi-cat">
                Login (termasuk Google) Bapak ketik sendiri di layar ini dan tersimpan di Chrome server. Kantor tidak mencatat ketikan.
                Gambar layar hanya dikirim saat halaman ini dibuka. Saat ditutup, game tetap jalan di server.
                Kalau server sedang merender video, tab diistirahatkan sebentar supaya RAM cukup. Klik otomatis memakai posisi di layar, jadi jangan geser halaman game setelah titiknya diatur.
            </p>
        </div>
    );
}
