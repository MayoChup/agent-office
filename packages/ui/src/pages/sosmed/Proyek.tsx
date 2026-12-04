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
    langsung?: boolean; ideAsal?: string; galat?: string; materi?: { valid: boolean; alasan: string; ringkas: string; fakta: Array<{ teks: string; sumber: string }>; perluKonfirmasi: string[]; web: boolean } | null;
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
    if (k.galat) return { teks: 'Perlu dicek', kelas: 'perlu' };
    if (t[2].status === 'jalan') return { teks: 'Dirender', kelas: 'jalan' };
    if (t[2].status === 'ok') return { teks: 'Siap tinjau', kelas: 'tinjau' };
    if (t[1].status === 'perlu') return { teks: 'Perlu rekam', kelas: 'perlu' };
    return { teks: 'Draft', kelas: 'draft' };
}

const HARI = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];
const tambah = (t: string, n: number) => new Date(Date.parse(`${t}T00:00:00Z`) + n * 86400_000).toISOString().slice(0, 10);
const senin = (t: string) => { const d = new Date(`${t}T00:00:00Z`).getUTCDay(); return tambah(t, d === 0 ? -6 : 1 - d); };
const q = (akun: string) => `akun=${encodeURIComponent(akun)}`;

/** Planner konten: kalender mingguan, satu folder per konten (boleh beberapa per hari). */
export function TabProyek({ akun, konten, gaya, hari, kabar, muat, ideRekomendasi }: { akun: string; konten: KontenP[]; gaya: GayaN[]; hari: string; kabar: (m: string) => void; muat: () => void; ideRekomendasi: Array<{ id: string; judul: string; gaya: string }> }) {
    const d = useApi<{ proyek: Ringkas[] }>(`${API}/ringkas?${q(akun)}`, 30_000);
    const sv = useApi<{ pekerja: PekerjaInfo[] }>(`${API}?${q(akun)}&konten=-`, 120_000);
    const [awal, setAwal] = useState(() => senin(hari));
    const [pilih, setPilih] = useState<string | null>(null);
    const [baru, setBaru] = useState<string | null>(null);
    const [rekam, setRekam] = useState<KontenP[] | null>(null);
    const [kirim, setKirim] = useState('');
    const peta = useMemo(() => new Map((d.data?.proyek || []).map((p) => [p.kontenId, p])), [d.data]);
    const adaJalan = (d.data?.proyek || []).some((p) => p.status === 'menyusun' || (p.render && ['antre', 'jalan'].includes(p.render.status))) || konten.some((k) => k.tgl >= awal && k.tgl <= tambah(awal, 6) && k.langsung && k.status === 'rencana' && !k.galat);
    useInterval(() => { d.reload(); muat(); }, adaJalan ? 6000 : null);
    const unik = useMemo(() => { const m = new Map<string, KontenP>(); for (const k of konten) m.set(k.id, k); return [...m.values()]; }, [konten]);
    const hariMinggu = Array.from({ length: 7 }, (_, i) => tambah(awal, i));
    const per = (t: string) => unik.filter((k) => k.tgl === t).sort((a, b) => (a.jam || '').localeCompare(b.jam || ''));
    const minggu = unik.filter((k) => k.tgl >= awal && k.tgl <= hariMinggu[6]);
    const wajahPerluRekam = minggu.filter((k) => VIDEO(k.format) && (k.voiceover || k.naskah) && (peta.get(k.id) ? peta.get(k.id)!.gaya === 'wajah' && !peta.get(k.id)!.rekaman : k.gayaId === 'real') && !['terjadwal', 'mengunggah', 'terbit', 'manual'].includes(k.status) && !k.aset);
    const topik = minggu.filter((k) => k.status === 'rencana' && !k.galat);
    const namaGaya = (k: KontenP) => { const p = peta.get(k.id); const id = p?.gayaKonten || k.gayaId || ''; const wajah = p ? p.gaya === 'wajah' : id === 'real'; const g = gaya.find((x) => x.id === id); return wajah ? 'Wajah' : `Animasi${g && g.id !== 'real' ? ` · ${g.nama}` : ''}`; };
    const jalankan = (nama: string, pr: Promise<any>, ok: string) => { setKirim(nama); pr.then(() => { kabar(ok); muat(); d.reload(); }).catch((e) => kabar(String(e.message || e))).finally(() => setKirim('')); };
    const k = pilih ? unik.find((x) => x.id === pilih) || null : null;
    return (
        <section className="pj">
            <div className="pj-atas">
                <div className="pj-nav">
                    <button className="btn small" aria-label="Minggu sebelumnya" onClick={() => setAwal(tambah(awal, -7))}>‹</button>
                    <b>{new Date(`${awal}T00:00:00`).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })} – {new Date(`${hariMinggu[6]}T00:00:00`).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })}</b>
                    <button className="btn small" aria-label="Minggu berikutnya" onClick={() => setAwal(tambah(awal, 7))}>›</button>
                    {awal !== senin(hari) && <button className="btn small" onClick={() => setAwal(senin(hari))}>Minggu ini</button>}
                </div>
                <div className="pj-tombol">
                    <button className="btn small" disabled={!!kirim || hariMinggu[6] < hari} onClick={() => jalankan('isi', apiPost(`/api/kantor/sosmed/isi-minggu?${q(akun)}`, { mulai: awal < hari ? hari : awal }), 'Tim menyusun topik untuk slot kosong minggu ini. Periksa dulu, lalu tekan "Tulis semua naskah".')}><Ikon e="🗓️" /> Isi 1 minggu</button>
                    {topik.length > 0 && <button className="btn small" disabled={!!kirim} onClick={() => jalankan('naskah', apiPost(`/api/kantor/sosmed/naskah-minggu?${q(akun)}`, { mulai: awal }), `Naskah ditulis untuk ${topik.length} topik (riset materi + pola terbukti), satu per satu.`)}><Ikon e="✍️" /> Tulis semua naskah ({topik.length})</button>}
                    {wajahPerluRekam.length > 0 && <button className="btn small primary" onClick={() => setRekam(wajahPerluRekam)}><Ikon e="🎥" /> Mode syuting ({wajahPerluRekam.length})</button>}
                </div>
            </div>
            <div className="pj-minggu">
                {hariMinggu.map((t, i) => (
                    <div key={t} className={`pj-hari ${t === hari ? 'kini' : ''} ${t < hari ? 'lalu' : ''}`}>
                        <div className="pj-hari-h"><span>{HARI[i]}</span><b>{Number(t.slice(8))}</b></div>
                        {per(t).map((x) => { const st = labelStatus(x, tahapan(x, peta.get(x.id))); return (
                            <button key={x.id} type="button" className={`pj-folder ${pilih === x.id ? 'on' : ''}`} onClick={() => setPilih(pilih === x.id ? null : x.id)}>
                                <small>{x.jam || ''}{x.jam ? ' · ' : ''}{FMT[x.format] || x.format}</small>
                                <b>{x.judul}</b>
                                <span className={`pj-st ${st.kelas}`}>{st.teks}</span>
                                {VIDEO(x.format) && <small className="pj-gaya">{namaGaya(x).startsWith('Wajah') ? '🎥' : '✨'} {namaGaya(x)}</small>}
                            </button>); })}
                        {t >= hari && <button type="button" className="pj-tambah" onClick={() => setBaru(t)}>＋ Folder</button>}
                    </div>
                ))}
            </div>
            {k && <DetailFolder akun={akun} k={k} p={peta.get(k.id)} namaGaya={namaGaya(k)} pekerja={sv.data?.pekerja || []} kabar={kabar} muat={() => { d.reload(); muat(); }} rekam={() => setRekam([k])} tutup={() => setPilih(null)} />}
            {baru && <FormFolder akun={akun} tgl={baru} gaya={gaya} ide={ideRekomendasi} kabar={kabar} tutup={() => setBaru(null)} selesai={(id) => { setBaru(null); setPilih(id); muat(); }} />}
            {rekam && rekam.length > 0 && <Perekam key={rekam[0].id} akun={akun} k={rekam[0]} proyek={peta.get(rekam[0].id)} pekerja={sv.data?.pekerja || []} kabar={kabar} sisa={rekam.length - 1}
                tutup={() => setRekam(null)} selesai={() => { const sisa = rekam.slice(1); setRekam(sisa.length ? sisa : null); d.reload(); muat(); if (!sisa.length) setPilih(rekam[0].id); }} />}
        </section>
    );
}

function DetailFolder({ akun, k, p, namaGaya, pekerja, kabar, muat, rekam, tutup }: { akun: string; k: KontenP; p?: Ringkas; namaGaya: string; pekerja: PekerjaInfo[]; kabar: (m: string) => void; muat: () => void; rekam: () => void; tutup: () => void }) {
    const [pct, setPct] = useState<number | null>(null);
    const t = tahapan(k, p), wajah = p ? p.gaya === 'wajah' : k.gayaId === 'real', naskah = k.voiceover || k.naskah;
    const tulis = (ulang?: boolean) => apiPost(`/api/kantor/sosmed/konten/${k.id}/kembangkan?${q(akun)}`, ulang ? { ulang: true } : {}).then(() => { kabar('Tim meriset materi & menulis naskah dengan pola terbukti.'); muat(); }).catch((e) => kabar(String(e.message || e)));
    const menulis = k.langsung && k.status === 'rencana' && !k.galat && !!k.ideAsal;
    return (
        <div className="pj-detail sb-card">
            <div className="pj-detail-h">
                <div><small>{k.kode ? `${k.kode} · ` : ''}{tglPanjang(k.tgl)}{k.jam ? ` · ${k.jam}` : ''} · {FMT[k.format] || k.format}</small><h3>{k.judul}</h3>
                    <span className="pj-meta"><span>{k.pilar || 'Konten'}</span><span>{k.pola?.nama ? `Pola: ${k.pola.nama}` : 'Pola: –'}</span>{VIDEO(k.format) && <span>{namaGaya}</span>}</span></div>
                <button className="btn small" onClick={tutup}>Tutup</button>
            </div>
            <span className="pj-tahap">{t.map((x) => <span key={x.nama} className={x.status}><i aria-hidden>{x.status === 'ok' ? '✓' : x.status === 'jalan' ? '…' : x.status === 'lewat' ? '–' : '○'}</i>{x.nama}{x.ket ? ` ${x.ket}` : ''}</span>)}</span>
            {k.galat && <div className="fin-alert">{k.galat} <button className="btn small" onClick={() => tulis(true)}>Coba lagi</button></div>}
            {menulis && <p className="sv-tunggu"><span className="sv-titik" /> Meriset materi & menulis naskah…</p>}
            {k.status === 'rencana' && !menulis && !k.galat && <div className="pj-rekam"><div><b>Topik ini belum punya naskah</b><small>Tim mengecek fakta (dengan sumber), memilih pola terbukti dari Bank pola, lalu menulis naskahnya.</small></div><button className="btn primary" onClick={() => tulis()}>Tulis naskah</button></div>}
            {k.materi && <details className="pj-naskah"><summary>Materi & sumber{k.materi.web ? '' : ' (tanpa cek web)'}</summary><p>{k.materi.ringkas}</p><ul className="pj-fakta">{k.materi.fakta.map((f, i) => <li key={i}>{f.teks}{f.sumber && <> — <a href={f.sumber} target="_blank" rel="noreferrer">sumber</a></>}</li>)}</ul>{k.materi.perluKonfirmasi.length > 0 && <small className="sb-note">Perlu dikonfirmasi: {k.materi.perluKonfirmasi.join('; ')}</small>}</details>}
            {wajah && naskah && VIDEO(k.format) && <div className="pj-rekam">
                <div><b><Ikon e="🎥" /> {p?.rekaman ? 'Rekaman sudah ada' : 'Tinggal rekam'}</b><small>Rekam langsung di aplikasi (naskah tampil di layar), atau rekam pakai kamera HP lalu unggah dari galeri. Setelah masuk, video langsung diedit & dirender.</small></div>
                <div className="pj-rekam-aksi">
                    <button className="btn primary" disabled={pct !== null} onClick={rekam}>{p?.rekaman ? 'Rekam ulang' : 'Rekam di aplikasi'}</button>
                    <label className={`btn ${pct !== null ? 'disabled' : ''}`}>{pct !== null ? `Mengunggah ${pct}%` : 'Unggah dari galeri'}<input type="file" accept="video/*" hidden disabled={pct !== null} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (!f) return; setPct(0); kirimRekaman(akun, k, p?.id, f, pekerja, kabar, setPct).then(() => muat()).catch((er) => kabar(String(er.message || er))).finally(() => setPct(null)); }} /></label>
                </div>
            </div>}
            {naskah && <details className="pj-naskah" open={!p}><summary>Naskah{k.hook ? ` · hook: “${k.hook}”` : ''}</summary><p>{naskahBaca(naskah)}</p>{k.rekam && <small className="sb-note">Petunjuk rekam: {k.rekam}</small>}</details>}
            {naskah && VIDEO(k.format) && <StudioVideo key={`${k.id}-${p?.id || 'baru'}-${p?.rekaman ? 1 : 0}-${p?.render?.status || ''}`} akun={akun} k={k} kabar={kabar} muat={muat} />}
            {naskah && !VIDEO(k.format) && <small className="sb-note">Desain gambar/carousel dibuat di kartu konten (tab Hari ini / Kalender).</small>}
        </div>
    );
}

function FormFolder({ akun, tgl, gaya, ide, kabar, tutup, selesai }: { akun: string; tgl: string; gaya: GayaN[]; ide: Array<{ id: string; judul: string; gaya: string }>; kabar: (m: string) => void; tutup: () => void; selesai: (id: string) => void }) {
    useEffect(() => { const f = (e: KeyboardEvent) => { if (e.key === 'Escape') tutup(); }; window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f); }, []); // eslint-disable-line react-hooks/exhaustive-deps
    const [teks, setTeks] = useState(''), [ideId, setIdeId] = useState(''), [format, setFormat] = useState('reel'), [gayaId, setGayaId] = useState(''), [jam, setJam] = useState(''), [kirim, setKirim] = useState(false);
    const buat = async () => {
        setKirim(true);
        try { const r = await apiPost<{ konten: { id: string } }>(`/api/kantor/sosmed/folder?${q(akun)}`, { tgl, jam: jam || undefined, format, ide: ideId ? undefined : teks, ideId: ideId || undefined, gayaId: gayaId || undefined }); kabar('Folder dibuat. Tim meriset materi lalu menulis naskahnya (±1–3 menit).'); selesai(r.konten.id); }
        catch (e: any) { kabar(String(e.message || e)); } finally { setKirim(false); }
    };
    return (
        <div className="sv-modal" role="dialog" aria-modal="true" aria-label="Folder baru" onClick={(e) => { if (e.target === e.currentTarget) tutup(); }}>
            <div className="sv-modal-isi sb-card pj-form">
                <div className="sd-h"><h3><Ikon e="📁" /> Folder baru · {tglPanjang(tgl)}</h3><button className="btn small" onClick={tutup}>Tutup</button></div>
                <label>Ide Bapak<textarea rows={2} maxLength={300} placeholder='mis. "bunga pinjol vs kartu kredit"' value={teks} onChange={(e) => { setTeks(e.target.value); setIdeId(''); }} /></label>
                {ide.length > 0 && <div className="pj-ide"><small>atau pilih rekomendasi AI</small>{ide.slice(0, 8).map((x) => <button key={x.id} type="button" className={ideId === x.id ? 'on' : ''} aria-pressed={ideId === x.id} onClick={() => { setIdeId(ideId === x.id ? '' : x.id); setTeks(''); if (x.gaya === 'wajah') setGayaId('real'); }}>{x.judul}</button>)}</div>}
                <div className="sv-atur">
                    <label>Format<select value={format} onChange={(e) => setFormat(e.target.value)}>{Object.entries(FMT).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
                    {VIDEO(format) && <label>Gaya<select value={gayaId} onChange={(e) => setGayaId(e.target.value)}><option value="">Animasi (otomatis)</option>{gaya.map((g) => <option key={g.id} value={g.id}>{g.id === 'real' ? 'Wajah + animasi' : g.nama}</option>)}</select></label>}
                    <label>Jam upload<input type="time" value={jam} onChange={(e) => setJam(e.target.value)} /></label>
                </div>
                <small className="sb-note">Tim mengecek dulu kebenaran idenya (dengan sumber). Kalau tidak terbukti, Bapak diberi tahu — naskah tidak ditulis seolah fakta.</small>
                <div className="sv-simpan"><button className="btn primary" disabled={kirim || (!ideId && teks.trim().length < 3)} onClick={buat}>{kirim ? 'Membuat…' : 'Buat folder'}</button></div>
            </div>
        </div>
    );
}

/* ── Perekam: kamera depan + naskah berjalan di layar, lalu unggah & render otomatis ── */
function Perekam({ akun, k, proyek, pekerja, kabar, tutup, selesai, sisa = 0 }: { akun: string; k: KontenP; proyek?: Ringkas; pekerja: PekerjaInfo[]; kabar: (m: string) => void; tutup: () => void; selesai: () => void; sisa?: number }) {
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
        try { setPct(0); await kirimRekaman(akun, k, proyek?.id, f instanceof File ? f : new File([f], nama, { type: f.type }), pekerja, kabar, setPct); selesai(); }
        catch (e: any) { kabar(String(e.message || e)); setPct(null); }
    };
    const ext = (rekaman?.blob.type || '').includes('mp4') ? 'mp4' : 'webm';
    return (
        <div className="pr" role="dialog" aria-modal="true" aria-label="Rekam video">
            <div className="pr-layar">
                {!merekam && <div className="pr-judul">{k.judul}{sisa > 0 ? ` · ${sisa} lagi setelah ini` : ""}</div>}
                {rekaman ? <video src={rekaman.url} controls playsInline className="pr-video" /> : <video ref={video} muted playsInline className="pr-video cermin" />}
                {!rekaman && <div className="pr-naskah" ref={gulir} style={{ fontSize: ukuran }}><div className="pr-spasi" />{naskah.split('\n').map((l, i) => <p key={i}>{l}</p>)}<div className="pr-spasi" /></div>}
                {merekam && <div className="pr-waktu"><span className="pr-merah" /> {Math.floor(detik / 60)}:{String(Math.floor(detik % 60)).padStart(2, '0')}</div>}
                {galat && <div className="pr-galat">{galat}</div>}
            </div>
            <div className="pr-kendali">
                {pct !== null ? <div className="pr-kirim"><div className="sv-prog"><div style={{ width: `${pct}%` }} /></div><small>Mengunggah {pct}%…</small></div>
                    : rekaman ? <>
                        <button className="btn" onClick={() => { URL.revokeObjectURL(rekaman.url); setRekaman(null); }}>Ulangi</button>
                        <button className="btn primary" onClick={() => kirim(rekaman.blob, `rekaman ${k.kode || k.id}.${ext}`)}>{sisa > 0 ? `Pakai & lanjut (${sisa} lagi)` : 'Pakai & edit otomatis'}</button>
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

/** Unggah rekaman (dari kamera aplikasi atau galeri) → simpan ke folder konten → edit & render otomatis. */
export async function kirimRekaman(akun: string, k: KontenP, proyekId: string | undefined, file: File, pekerja: PekerjaInfo[], kabar: (m: string) => void, onPct: (n: number) => void) {
    const rasio = k.format === 'video' ? '16:9' : '9:16';
    // Proyek belum ada → dibuat dengan gaya wajah (adegan disusun dari naskah sambil video diunggah).
    let id = proyekId;
    if (!id) { const r = await apiPost<{ proyek: { id: string } }>(`${API}/buat`, { akun, konten: k.id, gayaKonten: 'real', gaya: 'wajah', rasio }); id = r.proyek.id; }
    const { folder } = await apiPost<{ folder: string }>(`${API}/${id}/folder`, {});
    const up = await unggahBerkas(folder, file, onPct);
    await apiPost(`${API}/${id}/rekaman`, { path: up.path });
    kabar('Rekaman tersimpan — video langsung diedit & dirender.');
    renderSetelahSiap(akun, k.id, id!, k.judul, rasio, pekerja, kabar);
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
