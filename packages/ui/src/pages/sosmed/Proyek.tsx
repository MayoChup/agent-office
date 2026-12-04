import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useApi } from '../../kantor/api';
import { apiBlob, apiPost } from '../../kantor/connection';
import { useInterval } from '../../kantor/aktif';
import { Ikon } from '../../components/Ikon';
import { unggahBerkas } from './Studio';
import { StudioVideo, mulaiRender, type PekerjaInfo } from './StudioVideo';

/**
 * Folder proyek: satu folder per konten, diurutkan menurut tanggal upload di kalender.
 * Draft tetap terlihat (mis. rekaman belum ada), yang selesai pun tetap ada di sini.
 */
export interface KontenP {
    id: string; kode?: string; tgl: string; jam?: string; format: string; judul: string; pilar: string; tujuan: string; gayaId?: string; status: string;
    hook?: string; naskah?: string; voiceover?: string; rekam?: string; pola?: { id: string; nama: string } | null; aset?: { path: string } | null;
}
interface Ringkas { id: string; kontenId: string; status: string; gaya: 'animasi' | 'wajah'; tampilan: string; gayaKonten: string; rekaman: boolean; adegan: number; render: { status: string; persen: number; langkah: string; hasil: string } | null }
interface GayaN { id: string; nama: string }

const API = '/api/kantor/studio-video';
const VIDEO = (f: string) => f === 'reel' || f === 'story' || f === 'video';
const FMT: Record<string, string> = { reel: 'Reel', story: 'Story', video: 'Video panjang', feed: 'Feed', carousel: 'Carousel' };
const tglPanjang = (t: string) => new Date(`${t}T00:00:00`).toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric', month: 'short' });
/** Naskah untuk dibaca saat merekam: tanpa label struktur & tanda jeda. */
export function naskahBaca(t: string): string {
    return String(t || '').split(/\r?\n/).map((l) => l.replace(/^\s*(\[[^\]]*\]|\(?\d{1,2}[:.]\d{2}\)?|[-*•]+)\s*/, '').replace(/^\s*(HOOK|MASALAH|SOLUSI|CTA|PEMBUKA|ISI|PENUTUP|NARASI|VO|VOICE ?OVER|ADEGAN \d+)\s*[:：-]\s*/i, '').replace(/\s*\/\/+\s*/g, '\n').replace(/\s+\/\s+/g, ', ').trim()).filter(Boolean).join('\n');
}

type Tahap = { nama: string; status: 'ok' | 'jalan' | 'perlu' | 'nanti' | 'lewat'; ket?: string };
function tahapan(k: KontenP, p: Ringkas | undefined): Tahap[] {
    const wajah = p ? p.gaya === 'wajah' : k.gayaId === 'real';
    const naskah = !!(k.voiceover || k.naskah);
    const terbit = ['terjadwal', 'mengunggah', 'terbit', 'manual'].includes(k.status);
    const r = p?.render;
    const rendered = r?.status === 'selesai' || !!k.aset;
    return [
        { nama: 'Naskah', status: naskah ? 'ok' : ['rencana', 'sketsa'].includes(k.status) ? 'perlu' : 'nanti' },
        wajah ? { nama: 'Rekam', status: p?.rekaman || rendered ? 'ok' : naskah ? 'perlu' : 'nanti' } : { nama: 'Rekam', status: 'lewat', ket: 'animasi' },
        { nama: 'Edit & render', status: rendered ? 'ok' : r && ['antre', 'jalan'].includes(r.status) ? 'jalan' : r?.status === 'gagal' ? 'perlu' : (wajah ? p?.rekaman : naskah) ? 'perlu' : 'nanti', ket: r && ['antre', 'jalan'].includes(r.status) ? `${r.persen}%` : undefined },
        { nama: 'Setujui', status: terbit ? 'ok' : rendered ? 'perlu' : 'nanti' }
    ];
}
function labelStatus(k: KontenP, t: Tahap[]): { teks: string; kelas: string } {
    if (k.status === 'terbit' || k.status === 'manual') return { teks: 'Terbit', kelas: 'selesai' };
    if (k.status === 'terjadwal' || k.status === 'mengunggah') return { teks: 'Terjadwal', kelas: 'selesai' };
    if (t[2].status === 'jalan') return { teks: 'Dirender', kelas: 'jalan' };
    if (t[2].status === 'ok') return { teks: 'Siap tinjau', kelas: 'tinjau' };
    if (t[1].status === 'perlu') return { teks: 'Perlu rekam', kelas: 'perlu' };
    return { teks: 'Draft', kelas: 'draft' };
}

export function TabProyek({ akun, konten, gaya, hari, kabar, muat }: { akun: string; konten: KontenP[]; gaya: GayaN[]; hari: string; kabar: (m: string) => void; muat: () => void }) {
    const d = useApi<{ proyek: Ringkas[] }>(`${API}/ringkas?akun=${encodeURIComponent(akun)}`, 30_000);
    const sv = useApi<{ pekerja: PekerjaInfo[] }>(`${API}?akun=${encodeURIComponent(akun)}&konten=-`, 120_000);
    const [filter, setFilter] = useState<'semua' | 'draft' | 'selesai'>('semua');
    const [buka, setBuka] = useState<string | null>(null);
    const [rekam, setRekam] = useState<KontenP | null>(null);
    const [lalu, setLalu] = useState(false);
    const peta = useMemo(() => new Map((d.data?.proyek || []).map((p) => [p.kontenId, p])), [d.data]);
    const adaJalan = (d.data?.proyek || []).some((p) => p.status === 'menyusun' || (p.render && ['antre', 'jalan'].includes(p.render.status)));
    useInterval(() => d.reload(), adaJalan ? 5000 : null);
    const namaGaya = (k: KontenP) => { const p = peta.get(k.id); const id = p?.gayaKonten || k.gayaId || ''; const wajah = p ? p.gaya === 'wajah' : id === 'real'; const g = gaya.find((x) => x.id === id); return wajah ? 'Wajah + animasi' : `Animasi${g && g.id !== 'real' ? ` · ${g.nama}` : ''}`; };
    const daftar = useMemo(() => {
        const unik = new Map<string, KontenP>(); for (const k of konten) unik.set(k.id, k);
        return [...unik.values()].filter((k) => VIDEO(k.format)).sort((a, b) => a.tgl.localeCompare(b.tgl) || (a.jam || '').localeCompare(b.jam || ''));
    }, [konten]);
    const lolos = (k: KontenP) => { const s = labelStatus(k, tahapan(k, peta.get(k.id))).kelas; return filter === 'semua' || (filter === 'selesai' ? s === 'selesai' : s !== 'selesai'); };
    const nanti = daftar.filter((k) => k.tgl >= hari && lolos(k)), sudah = daftar.filter((k) => k.tgl < hari && lolos(k)).reverse();
    const grup = (xs: KontenP[]) => { const m = new Map<string, KontenP[]>(); for (const k of xs) m.set(k.tgl, [...(m.get(k.tgl) || []), k]); return [...m.entries()]; };
    const muatSemua = () => { d.reload(); muat(); };
    const baris = (k: KontenP) => {
        const p = peta.get(k.id), t = tahapan(k, p), st = labelStatus(k, t), terbuka = buka === k.id;
        const wajah = p ? p.gaya === 'wajah' : k.gayaId === 'real';
        return (
            <li key={k.id} className={`pj-item ${terbuka ? 'buka' : ''}`}>
                <button type="button" className="pj-h" aria-expanded={terbuka} onClick={() => setBuka(terbuka ? null : k.id)}>
                    <span className="pj-judul"><small>{k.kode ? `${k.kode} · ` : ''}{FMT[k.format] || k.format}{k.jam ? ` · ${k.jam}` : ''}</small><b>{k.judul}</b></span>
                    <span className={`pj-st ${st.kelas}`}>{st.teks}</span>
                    <span className="pj-meta">
                        <span title="Jenis konten">{k.pilar || 'Konten'}</span>
                        <span title="Pola konten">{k.pola?.nama ? `Pola: ${k.pola.nama}` : 'Pola: –'}</span>
                        <span title="Gaya edit"><Ikon e={wajah ? '🎥' : '✨'} /> {namaGaya(k)}</span>
                    </span>
                    <span className="pj-tahap" aria-label="Langkah">{t.map((x) => <span key={x.nama} className={x.status}><i aria-hidden>{x.status === 'ok' ? '✓' : x.status === 'jalan' ? '…' : x.status === 'lewat' ? '–' : '○'}</i>{x.nama}{x.ket ? ` ${x.ket}` : ''}</span>)}</span>
                </button>
                {terbuka && <div className="pj-isi">
                    {wajah && <div className="pj-rekam">
                        <div><b><Ikon e="🎥" /> {p?.rekaman ? 'Rekaman sudah ada' : 'Tinggal rekam'}</b><small>Naskah tampil di layar saat merekam. Setelah selesai, video langsung diedit & dirender.</small></div>
                        <button className="btn primary" disabled={!(k.voiceover || k.naskah)} onClick={() => setRekam(k)}>{p?.rekaman ? 'Rekam ulang' : 'Mulai rekam'}</button>
                    </div>}
                    {(k.voiceover || k.naskah) && <details className="pj-naskah" open={!p}><summary>Naskah</summary><p>{naskahBaca(k.voiceover || k.naskah || '')}</p>{k.rekam && <small className="sb-note">Petunjuk rekam: {k.rekam}</small>}</details>}
                    {!(k.voiceover || k.naskah) && <p className="sb-note">Naskah belum ada. Pilih sketsa di tab Hari ini / Kalender, tim akan menulis naskahnya.</p>}
                    {(k.voiceover || k.naskah) && <StudioVideo key={`${k.id}-${p?.id || 'baru'}-${p?.rekaman ? 1 : 0}-${p?.render?.status || ''}`} akun={akun} k={k} kabar={kabar} muat={muatSemua} />}
                </div>}
            </li>
        );
    };
    return (
        <section className="pj">
            <div className="pj-atas">
                <div className="sm-sub-tab" role="tablist">{([['semua', 'Semua'], ['draft', 'Belum selesai'], ['selesai', 'Selesai']] as const).map(([v, l]) => <button key={v} role="tab" aria-selected={filter === v} className={filter === v ? 'on' : ''} onClick={() => setFilter(v)}>{l}</button>)}</div>
                <small className="sb-note">Satu folder per konten video, urut tanggal upload.</small>
            </div>
            {!nanti.length && !sudah.length && <p className="sb-note">Belum ada konten video di kalender{filter !== 'semua' ? ' untuk filter ini' : ''}.</p>}
            {grup(nanti).map(([tgl, xs]) => <div key={tgl} className="pj-hari"><h4>{tgl === hari ? 'Hari ini' : tglPanjang(tgl)}</h4><ul>{xs.map(baris)}</ul></div>)}
            {sudah.length > 0 && <div className="pj-lalu">
                <button type="button" className="sv-link" aria-expanded={lalu} onClick={() => setLalu(!lalu)}>{lalu ? 'Sembunyikan' : 'Tampilkan'} {sudah.length} proyek sebelumnya</button>
                {lalu && grup(sudah).map(([tgl, xs]) => <div key={tgl} className="pj-hari"><h4>{tglPanjang(tgl)}</h4><ul>{xs.map(baris)}</ul></div>)}
            </div>}
            {rekam && <Perekam akun={akun} k={rekam} proyek={peta.get(rekam.id)} pekerja={sv.data?.pekerja || []} kabar={kabar} tutup={() => setRekam(null)} selesai={() => { setRekam(null); setBuka(rekam.id); muatSemua(); }} />}
        </section>
    );
}

/* ── Perekam: kamera depan + naskah berjalan di layar, lalu unggah & render otomatis ── */
function Perekam({ akun, k, proyek, pekerja, kabar, tutup, selesai }: { akun: string; k: KontenP; proyek?: Ringkas; pekerja: PekerjaInfo[]; kabar: (m: string) => void; tutup: () => void; selesai: () => void }) {
    const video = useRef<HTMLVideoElement>(null), gulir = useRef<HTMLDivElement>(null);
    const [aliran, setAliran] = useState<MediaStream | null>(null);
    const [galat, setGalat] = useState('');
    const [rekaman, setRekaman] = useState<{ blob: Blob; url: string } | null>(null);
    const [merekam, setMerekam] = useState(false);
    const [detik, setDetik] = useState(0);
    const [cepat, setCepat] = useState(1);
    const [ukuran, setUkuran] = useState(26);
    const [pct, setPct] = useState<number | null>(null);
    const rec = useRef<MediaRecorder | null>(null), potong = useRef<Blob[]>([]);
    const naskah = naskahBaca(k.voiceover || k.naskah || '');
    useEffect(() => {
        let s: MediaStream | null = null, batal = false;
        navigator.mediaDevices?.getUserMedia({ video: { facingMode: 'user', width: { ideal: 1080 }, height: { ideal: 1920 } }, audio: { echoCancellation: true, noiseSuppression: true } })
            .then((x) => { if (batal) { x.getTracks().forEach((t) => t.stop()); return; } s = x; setAliran(x); })
            .catch((e) => setGalat(e?.name === 'NotAllowedError' ? 'Izin kamera/mikrofon ditolak. Izinkan di pengaturan browser, atau unggah video yang sudah direkam.' : 'Kamera tidak bisa dibuka di perangkat ini. Unggah video yang sudah direkam.'));
        return () => { batal = true; s?.getTracks().forEach((t) => t.stop()); };
    }, []);
    useEffect(() => { if (video.current && aliran && !rekaman) { video.current.srcObject = aliran; video.current.play().catch(() => undefined); } }, [aliran, rekaman]);
    useEffect(() => {
        if (!merekam) return;
        const t0 = Date.now(); const id = setInterval(() => { setDetik((Date.now() - t0) / 1000); if (gulir.current) gulir.current.scrollTop += cepat * 0.9; }, 33);
        return () => clearInterval(id);
    }, [merekam, cepat]);
    const mulai = () => {
        if (!aliran) return;
        const tipe = ['video/mp4;codecs=avc1,mp4a', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'].find((x) => (window as any).MediaRecorder?.isTypeSupported?.(x)) || '';
        const r = new MediaRecorder(aliran, tipe ? { mimeType: tipe, videoBitsPerSecond: 8_000_000 } : undefined);
        potong.current = []; r.ondataavailable = (e) => { if (e.data.size) potong.current.push(e.data); };
        r.onstop = () => { const blob = new Blob(potong.current, { type: r.mimeType || 'video/webm' }); setRekaman({ blob, url: URL.createObjectURL(blob) }); };
        r.start(1000); rec.current = r; setDetik(0); if (gulir.current) gulir.current.scrollTop = 0; setMerekam(true);
    };
    const berhenti = () => { rec.current?.stop(); setMerekam(false); };
    const kirim = async (f: File | Blob, nama: string) => {
        try {
            setPct(0);
            // Proyek belum ada → dibuat dengan gaya wajah (adegan disusun dari naskah sambil video diunggah).
            let id = proyek?.id;
            if (!id) { const r = await apiPost<{ proyek: { id: string } }>(`${API}/buat`, { akun, konten: k.id, gayaKonten: 'real', gaya: 'wajah', rasio: k.format === 'video' ? '16:9' : '9:16' }); id = r.proyek.id; }
            const { folder } = await apiPost<{ folder: string }>(`${API}/${id}/folder`, {});
            const file = f instanceof File ? f : new File([f], nama, { type: f.type });
            const up = await unggahBerkas(folder, file, setPct);
            await apiPost(`${API}/${id}/rekaman`, { path: up.path });
            kabar('Rekaman tersimpan — video langsung diedit & dirender.');
            renderSetelahSiap(akun, k.id, id!, k.judul, k.format === 'video' ? '16:9' : '9:16', pekerja, kabar);
            selesai();
        } catch (e: any) { kabar(String(e.message || e)); setPct(null); }
    };
    const ext = (rekaman?.blob.type || '').includes('mp4') ? 'mp4' : 'webm';
    return (
        <div className="pr" role="dialog" aria-modal="true" aria-label="Rekam video">
            <div className="pr-layar">
                {rekaman ? <video src={rekaman.url} controls playsInline className="pr-video" /> : <video ref={video} muted playsInline className="pr-video cermin" />}
                {!rekaman && <div className="pr-naskah" ref={gulir} style={{ fontSize: ukuran }}><div className="pr-spasi" />{naskah.split('\n').map((l, i) => <p key={i}>{l}</p>)}<div className="pr-spasi" /></div>}
                {merekam && <div className="pr-waktu"><span className="pr-merah" /> {Math.floor(detik / 60)}:{String(Math.floor(detik % 60)).padStart(2, '0')}</div>}
                {galat && <div className="pr-galat">{galat}</div>}
            </div>
            <div className="pr-kendali">
                {pct !== null ? <div className="pr-kirim"><div className="sv-prog"><div style={{ width: `${pct}%` }} /></div><small>Mengunggah {pct}%…</small></div>
                    : rekaman ? <>
                        <button className="btn" onClick={() => { URL.revokeObjectURL(rekaman.url); setRekaman(null); }}>Ulangi</button>
                        <button className="btn primary" onClick={() => kirim(rekaman.blob, `rekaman ${k.kode || k.id}.${ext}`)}>Pakai & edit otomatis</button>
                    </> : <>
                        <button className="btn" onClick={tutup}>Tutup</button>
                        {!merekam && <label className="pr-atur">Teks<input type="range" min={18} max={44} value={ukuran} onChange={(e) => setUkuran(+e.target.value)} /></label>}
                        {!merekam && <label className="pr-atur">Gulir<input type="range" min={0} max={3} step={0.25} value={cepat} onChange={(e) => setCepat(+e.target.value)} /></label>}
                        <button className={`pr-tombol ${merekam ? 'on' : ''}`} disabled={!aliran} aria-label={merekam ? 'Berhenti merekam' : 'Mulai merekam'} onClick={merekam ? berhenti : mulai}><span /></button>
                        {!merekam && <label className="btn">Unggah video<input type="file" accept="video/*" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) kirim(f, f.name); }} /></label>}
                    </>}
            </div>
        </div>
    );
}

/** Setelah rekaman masuk: tunggu adegan selesai disusun, lalu render di perangkat ini. */
function renderSetelahSiap(akun: string, kontenId: string, id: string, judul: string, rasio: string, pekerja: PekerjaInfo[], kabar: (m: string) => void) {
    (async () => {
        for (let i = 0; i < 60; i++) {
            const j = await apiBlob(`${API}?akun=${encodeURIComponent(akun)}&konten=${encodeURIComponent(kontenId)}`).then((b) => b.text()).then((t) => JSON.parse(t)).catch(() => null);
            const st = j?.proyek?.find((x: any) => x.id === id)?.status;
            if (st === 'siap') { try { kabar(await mulaiRender(akun, { id, kontenId, judul, rasio }, pekerja, undefined, (_ok, m) => kabar(m))); } catch (e: any) { kabar(String(e.message || e)); } return; }
            if (st === 'gagal') { kabar('Adegan gagal disusun — buka proyeknya untuk mencoba lagi.'); return; }
            await new Promise((x) => setTimeout(x, 4000));
        }
    })();
}
