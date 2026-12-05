import React, { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import { useApi } from '../../kantor/api';
import { apiPost, serverBase } from '../../kantor/connection';
import { useInterval } from '../../kantor/aktif';
import { Ikon } from '../../components/Ikon';
import { konfirmasi } from '../../components/Konfirmasi';
import { FormBuat, Thumb, unggahBerkas, type DataGudang } from './Studio';
import { KULIT } from '@agent-office/studio-video/src/kulit';
import { agenDiSini, bisaRakit, dengarRakit, idPerangkat, namaPerangkat, pantauRakit, statusRakit } from './rakit';

/**
 * Studio video: resep adegan → pratinjau langsung → render di perangkat Bapak (Agen Studio) atau VPS cadangan.
 * Hasil MP4 masuk ke konten dengan status "Siap tinjau"; tidak ada yang terbit tanpa Setujui.
 */
const Pratinjau = lazy(() => import('./PratinjauVideo'));

type Posisi = 'penuh' | 'popup' | 'bagi' | 'latar';
interface MediaRef { ref: string; kredit?: string; lisensi?: string; judul?: string }
interface Gambar { id: string; media: MediaRef; posisi: Posisi; mulai: number; durasi: number }
interface Adegan { id: string; narasi: string; teksLayar: string; ikon?: string; gambar: Gambar[]; sfx?: string; sorot?: string[]; visual?: any; ilustrasi?: any }
interface Render { id: string; status: 'antre' | 'jalan' | 'selesai' | 'gagal' | 'batal'; pilih: string; pekerja?: string; persen: number; langkah: string; log: string[]; galat?: string; hasil?: string; selesai?: number; cara?: 'agen' | 'browser'; tahap?: 'bahan' | 'rakit'; browser?: string; perangkat?: string }
type Tampilan = string;
interface GayaK { id: string; nama: string; jenis: string; deskripsi: string }
interface Proyek {
    id: string; kontenId: string; judul: string; status: 'menyusun' | 'siap' | 'gagal'; galat?: string; gaya: 'animasi' | 'wajah'; tampilan?: Tampilan; gayaKonten?: string; menggambar?: boolean; rasio: '9:16' | '16:9' | '4:5' | '1:1'; fps: number;
    caption: { aktif: boolean; gaya: 'sorot' | 'pop' | 'bersih'; posisi: 'bawah' | 'tengah' };
    tema: { latar: string; latar2: string; teks: string; aksen: string; font: string }; adegan: Adegan[];
    suara: { mesin: 'otomatis' | 'voicestudio' | 'piper' | 'tanpa'; kecepatan: number }; rekaman?: MediaRef | null; potongJeda: boolean; suaraRekaman?: 'asli' | 'ai';
    musik?: (MediaRef & { volume: number }) | null; musikKueri?: string; sfxAktif: boolean; akhir?: { teks: string } | null;
    meta?: { waktu: unknown[] } | null; render?: Render | null; props: any;
}
export interface PekerjaInfo { id: string; nama: string; os: string; vps: boolean; online: boolean; sibuk: string; alat: Record<string, any>; versi: string; terakhir: number }
interface DataSV { proyek: Proyek[]; pekerja: PekerjaInfo[]; sfx: string[]; font: string[]; gayaKonten?: GayaK[] }
const TAMPILAN_ID: Tampilan[] = ['standar', 'kinetik', 'motion2d', 'papantulis', 'kolase'];
const FONT_TAMPILAN: Partial<Record<string, string>> = { kinetik: 'ArchivoBlack', papantulis: 'Caveat', kolase: 'Syne', motion2d: 'Outfit', ...Object.fromEntries(Object.values(KULIT).map((k) => [k.id, k.font])) };
const DAFTAR_KULIT = Object.values(KULIT);
/** Sama dengan server: gaya konten → gaya video. */
function dariGaya(id: string): { gaya: 'animasi' | 'wajah'; tampilan: Tampilan } { return id === 'real' ? { gaya: 'wajah', tampilan: 'standar' } : { gaya: 'animasi', tampilan: (TAMPILAN_ID as string[]).includes(id) ? (id as Tampilan) : 'standar' }; }

const q = (akun: string) => `akun=${encodeURIComponent(akun)}`;
const API = '/api/kantor/studio-video';
const POSISI: Record<Posisi, string> = { popup: 'Kartu melayang', penuh: 'Layar penuh', bagi: 'Setengah layar', latar: 'Jadi latar' };
const RASIO = ['9:16', '4:5', '1:1', '16:9'] as const;
const absolut = (u: string) => (u && u.startsWith('/') ? `${serverBase()}${u}` : u);
const gid = () => Math.random().toString(16).slice(2, 14);

/** Ubah URL relatif di props jadi URL server (aplikasi HP bisa beda alamat). */
function propsAbsolut(p: any) {
    if (!p) return p;
    return {
        ...p,
        tema: { ...p.tema, fontUrl: absolut(p.tema?.fontUrl || '') },
        adegan: (p.adegan || []).map((a: any) => ({ ...a, gambar: (a.gambar || []).map((g: any) => ({ ...g, media: { ...g.media, url: absolut(g.media.url) } })) })),
        rekaman: p.rekaman ? { url: absolut(p.rekaman.url) } : null,
        musik: p.musik ? { ...p.musik, url: absolut(p.musik.url) } : null
    };
}

export function StudioVideo({ akun, k, kabar, muat }: { akun: string; k: { id: string; judul: string; format: string; gayaId?: string }; kabar: (m: string) => void; muat: () => void }) {
    const d = useApi<DataSV>(`${API}?${q(akun)}&konten=${encodeURIComponent(k.id)}`, 60_000);
    const p = d.data?.proyek[0];
    const jalan = !!p && (p.status === 'menyusun' || !!p.menggambar || (!!p.render && ['antre', 'jalan'].includes(p.render.status)));
    useInterval(() => d.reload(), jalan ? 4000 : null);
    const [selesaiTerakhir, setSelesai] = useState('');
    useEffect(() => { if (p?.render?.status === 'selesai' && p.render.id !== selesaiTerakhir) { if (selesaiTerakhir) muat(); setSelesai(p.render.id); } }, [p?.render?.status, p?.render?.id]); // eslint-disable-line react-hooks/exhaustive-deps
    if (!d.data) return null;
    if (!p) return <BuatVideo akun={akun} k={k} kabar={kabar} muat={() => d.reload()} daftarGaya={d.data.gayaKonten || []} />;
    if (p.status === 'menyusun') return <section className="sm-blok sv"><div className="sm-blok-h"><b><Ikon e="🎬" /> Studio video</b></div><p className="sv-tunggu"><span className="sv-titik" /> Vino menyusun adegan, mencari gambar ilustrasi & musik bebas royalti… (±1 menit)</p></section>;
    if (p.status === 'gagal') return <section className="sm-blok sv"><div className="sm-blok-h"><b><Ikon e="🎬" /> Studio video</b></div><div className="fin-alert">Gagal menyusun: {p.galat || 'tidak diketahui'}</div><BuatVideo akun={akun} k={k} kabar={kabar} muat={() => d.reload()} ulang daftarGaya={d.data.gayaKonten || []} /></section>;
    return <Editor key={p.id} akun={akun} p={p} data={d.data} kabar={kabar} muat={() => d.reload()} k={k} />;
}

function BuatVideo({ akun, k, kabar, muat, ulang, daftarGaya }: { akun: string; k: { id: string; format: string; gayaId?: string }; kabar: (m: string) => void; muat: () => void; ulang?: boolean; daftarGaya: GayaK[] }) {
    const [idGaya, setIdGaya] = useState<string>(k.gayaId || '');
    const gaya = idGaya ? dariGaya(idGaya).gaya : 'animasi';
    const [rasio, setRasio] = useState<string>(k.format === 'video' ? '16:9' : '9:16');
    const [kirim, setKirim] = useState(false);
    const buat = async () => {
        setKirim(true);
        try { await apiPost(`${API}/buat`, { akun, konten: k.id, gayaKonten: idGaya || undefined, ...(idGaya ? {} : { gaya: 'animasi' }), rasio, ulang: !!ulang }); kabar('Vino mulai menyusun adegan video dari naskah.'); muat(); }
        catch (e: any) { kabar(String(e.message || e)); } finally { setKirim(false); }
    };
    return (
        <section className="sm-blok sv sv-buat">
            {!ulang && <div className="sm-blok-h"><b><Ikon e="🎬" /> Studio video</b><small className="sb-note" style={{ margin: 0 }}>dirender di perangkat Bapak</small></div>}
            <p className="sb-note">Naskah dipecah jadi adegan, lengkap dengan teks layar, gambar ilustrasi, subtitle per kata, efek suara, dan musik. Bapak bisa mengubah semuanya sebelum dirender.</p>
            <div className="sv-pilih-gaya" role="radiogroup" aria-label="Gaya video">
                {[{ id: '', nama: 'Animasi standar', jenis: 'animasi', deskripsi: '' }, ...daftarGaya].map((g) => (
                    <button key={g.id || 'std'} type="button" role="radio" aria-checked={idGaya === g.id} className={idGaya === g.id ? 'on' : ''} onClick={() => setIdGaya(g.id)}>
                        <Ikon e={g.id === 'real' ? '🎥' : '✨'} /><b>{g.id === 'real' ? 'Wajah + animasi' : g.nama}</b><small>{ketGaya(g)}</small>
                    </button>
                ))}
            </div>
            {gaya === 'wajah' && <small className="sb-note">Setelah adegan siap, Bapak tinggal merekam sambil membaca naskah lalu unggah. Editnya otomatis.</small>}
            <div className="sv-baris">
                <label>Ukuran<select value={rasio} onChange={(e) => setRasio(e.target.value)}>{RASIO.map((r) => <option key={r} value={r}>{r}{r === '9:16' ? ' (Reels/TikTok)' : r === '16:9' ? ' (YouTube)' : r === '4:5' ? ' (Feed)' : ''}</option>)}</select></label>
                <button className="btn primary" disabled={kirim} onClick={buat}>{kirim ? 'Mengirim…' : ulang ? 'Susun ulang' : 'Buat video'}</button>
            </div>
        </section>
    );
}

function ketGaya(g: GayaK): string {
    if (!g.id) return 'Teks bergerak, ikon & gambar ilustrasi. Tanpa merekam.';
    if (g.id === 'real') return 'Rekaman Bapak bicara ke kamera + teks, gambar & subtitle.';
    const t = dariGaya(g.id).tampilan;
    if (t === 'kinetik') return 'Kata-kata besar muncul seirama suara.';
    if (t === 'motion2d') return 'Bentuk & ikon datar bergerak, warna terbatas.';
    if (t === 'papantulis') return 'Kertas putih, tulisan tangan tergambar sendiri.';
    if (t === 'kolase') return 'Kertas tempel, judul seperti stiker.';
    return 'Animasi standar + gambar ilustrasi bergaya ini.';
}

/* ── Editor adegan ── */
function Editor({ akun, p, data, kabar, muat, k }: { akun: string; p: Proyek; data: DataSV; kabar: (m: string) => void; muat: () => void; k: { id: string; format: string; gayaId?: string } }) {
    const [draf, setDraf] = useState<Proyek>(p);
    const [ubah, setUbah] = useState(false);
    const [simpanJalan, setSimpanJalan] = useState(false);
    const [pilihGambar, setPilihGambar] = useState<string | null>(null);
    const [bukaAdegan, setBukaAdegan] = useState<string | null>(p.adegan[0]?.id || null);
    // Data server baru (mis. gambar ditambah / render jalan) → ikut, kecuali Bapak sedang mengubah.
    useEffect(() => { if (!ubah) setDraf(p); }, [p]); // eslint-disable-line react-hooks/exhaustive-deps
    const set = (x: Partial<Proyek>) => { setDraf({ ...draf, ...x }); setUbah(true); };
    const setA = (id: string, x: Partial<Adegan>) => set({ adegan: draf.adegan.map((a) => (a.id === id ? { ...a, ...x } : a)) });
    const urlGambar = useMemo(() => { const m = new Map<string, string>(); for (const a of p.props?.adegan || []) for (const g of a.gambar || []) m.set(g.id, absolut(g.media.url)); return m; }, [p.props]);

    // Props pratinjau: dari server, lalu ditimpa isi draf supaya perubahan langsung terlihat.
    const propsPratinjau = useMemo(() => {
        const s = propsAbsolut(p.props); if (!s) return null;
        const lama = new Map<string, any>((s.adegan || []).map((a: any) => [a.id, a]));
        const narasiSama = draf.adegan.length === p.adegan.length && draf.adegan.every((a, i) => a.narasi === p.adegan[i]?.narasi);
        return {
            ...s, gaya: draf.gaya, rasio: draf.rasio, tampilan: draf.tampilan || 'standar', bisu: draf.gaya === 'animasi' && draf.suara.mesin === 'tanpa', rekamanBisu: draf.gaya === 'wajah' && draf.suaraRekaman === 'ai', caption: draf.caption, akhir: draf.akhir || null,
            tema: { ...s.tema, latar: draf.tema.latar, latar2: draf.tema.latar2, teks: draf.tema.teks, aksen: draf.tema.aksen },
            musik: s.musik && draf.musik ? { ...s.musik, volume: draf.musik.volume } : null,
            waktu: narasiSama ? s.waktu : null, kata: narasiSama ? s.kata : null,
            adegan: draf.adegan.map((a) => {
                const g0 = lama.get(a.id);
                return { id: a.id, narasi: a.narasi, teksLayar: a.teksLayar, ikon: a.ikon, sorot: a.sorot, sfx: a.sfx, visual: a.visual || null, ilustrasi: a.ilustrasi || null, gambar: a.gambar.map((g) => ({ id: g.id, posisi: g.posisi, mulai: g.mulai, durasi: g.durasi, media: { url: urlGambar.get(g.id) || '', kredit: g.media.kredit, lisensi: g.media.lisensi } })).filter((g) => g.media.url || g0) };
            })
        };
    }, [p.props, draf, urlGambar]); // eslint-disable-line react-hooks/exhaustive-deps

    const simpan = async (): Promise<boolean> => {
        setSimpanJalan(true);
        try {
            await apiPost(`${API}/${p.id}/ubah`, { gaya: draf.gaya, tampilan: draf.tampilan || 'standar', gayaKonten: draf.gayaKonten || '', rasio: draf.rasio, caption: draf.caption, tema: draf.tema, suara: draf.suara, suaraRekaman: draf.suaraRekaman || 'asli', potongJeda: draf.potongJeda, sfxAktif: draf.sfxAktif, akhir: draf.akhir || null, musikVolume: draf.musik?.volume, adegan: draf.adegan });
            setUbah(false); muat(); return true;
        } catch (e: any) { kabar(String(e.message || e)); return false; } finally { setSimpanJalan(false); }
    };
    const aksi = (pr: Promise<any>, ok?: string) => pr.then(() => { if (ok) kabar(ok); setUbah(false); muat(); }).catch((e) => kabar(String(e.message || e)));
    const tambahAdegan = (setelah: number) => { const a: Adegan = { id: `baru-${gid()}`, narasi: '', teksLayar: '', gambar: [] }; const xs = [...draf.adegan]; xs.splice(setelah + 1, 0, a); set({ adegan: xs }); setBukaAdegan(a.id); };
    const geser = (i: number, arah: -1 | 1) => { const xs = [...draf.adegan]; const j = i + arah; if (j < 0 || j >= xs.length) return; [xs[i], xs[j]] = [xs[j], xs[i]]; set({ adegan: xs }); };
    const r = p.render;
    const sedangRender = !!r && ['antre', 'jalan'].includes(r.status);
    const totalDetik = draf.adegan.reduce((n, a) => n + Math.max(1.5, a.narasi.split(/\s+/).filter(Boolean).length / 2.6 + 0.4), 0);

    return (
        <section className="sm-blok sv">
            <div className="sm-blok-h"><b><Ikon e="🎬" /> Studio video</b><small className="sb-note" style={{ margin: 0 }}>{draf.adegan.length} adegan · ±{Math.round(totalDetik + 2)} detik</small></div>
            <div className="sv-grid">
                <div className="sv-kiri">
                    <div className={`sv-layar r${draf.rasio.replace(':', '-')}`}>
                        {propsPratinjau ? <Suspense fallback={<div className="sv-muat">Memuat pratinjau…</div>}><Pratinjau props={propsPratinjau} /></Suspense> : null}
                    </div>
                    <small className="sb-note">Pratinjau memakai perkiraan waktu bicara. Suara asli, subtitle per kata & efek suara dibuat saat render.</small>
                    <PanelRender akun={akun} p={p} pekerja={data.pekerja} ubah={ubah} simpan={simpan} kabar={kabar} muat={muat} />
                </div>
                <div className="sv-kanan">
                    <div className="sv-atur">
                        <label>Gaya video<select value={draf.gaya === 'animasi' && KULIT[draf.tampilan as keyof typeof KULIT] ? `kulit:${draf.tampilan}` : draf.gayaKonten || (draf.gaya === 'wajah' ? 'real' : '')} onChange={(e) => {
                            const val = e.target.value;
                            if (val.startsWith('kulit:')) { const id = val.slice(6), font = FONT_TAMPILAN[id]; set({ gaya: 'animasi', tampilan: id, tema: font && data.font.includes(font) ? { ...draf.tema, font } : draf.tema }); return; }
                            const x = dariGaya(val), font = FONT_TAMPILAN[x.tampilan]; set({ gayaKonten: val || undefined, gaya: x.gaya, tampilan: x.tampilan, tema: font && data.font.includes(font) ? { ...draf.tema, font } : draf.tema });
                        }}>
                            <optgroup label="Gaya gambar (digambar AI per adegan)">{DAFTAR_KULIT.map((g) => <option key={g.id} value={`kulit:${g.id}`}>{g.nama}</option>)}</optgroup>
                            <optgroup label="Gaya teks & bentuk"><option value="">Animasi standar</option>
                            {(data.gayaKonten || []).map((g) => <option key={g.id} value={g.id}>{g.id === 'real' ? 'Wajah + animasi (Real)' : g.nama}</option>)}</optgroup>
                        </select></label>
                        <label>Ukuran<select value={draf.rasio} onChange={(e) => set({ rasio: e.target.value as any })}>{RASIO.map((x) => <option key={x}>{x}</option>)}</select></label>
                        <label>Subtitle<select value={draf.caption.aktif ? draf.caption.gaya : 'mati'} onChange={(e) => set({ caption: e.target.value === 'mati' ? { ...draf.caption, aktif: false } : { ...draf.caption, aktif: true, gaya: e.target.value as any } })}><option value="sorot">Sorot kata</option><option value="pop">Muncul per kata</option><option value="bersih">Bersih</option><option value="mati">Tanpa subtitle</option></select></label>
                        <label>Letak subtitle<select value={draf.caption.posisi} disabled={!draf.caption.aktif} onChange={(e) => set({ caption: { ...draf.caption, posisi: e.target.value as any } })}><option value="bawah">Bawah</option><option value="tengah">Tengah</option></select></label>
                        {draf.gaya === 'wajah'
                            ? <label>Suara<select value={draf.suaraRekaman || 'asli'} onChange={(e) => set({ suaraRekaman: e.target.value as any })}><option value="asli">Suara saya (dari rekaman)</option><option value="ai">Suara AI (rekaman dibisukan)</option></select></label>
                            : <label>Suara<select value={draf.suara.mesin} onChange={(e) => set({ suara: { ...draf.suara, mesin: e.target.value as any } })}><option value="otomatis">Suara AI (otomatis)</option><option value="voicestudio">Suara AI · VoiceStudio</option><option value="piper">Suara AI · cadangan</option><option value="tanpa">Tanpa suara (teks & musik)</option></select></label>}
                        <label>Kecepatan bicara<select value={draf.suara.kecepatan} onChange={(e) => set({ suara: { ...draf.suara, kecepatan: +e.target.value } })}>{[0.9, 1, 1.1, 1.2].map((v) => <option key={v} value={v}>{v}×</option>)}</select></label>
                        <label>Font<select value={draf.tema.font} onChange={(e) => set({ tema: { ...draf.tema, font: e.target.value } })}>{(data.font.length ? data.font : [draf.tema.font]).map((f) => <option key={f}>{f}</option>)}</select></label>
                        <div className="sv-warna">{([['latar', 'Latar'], ['latar2', 'Latar 2'], ['teks', 'Teks'], ['aksen', 'Sorotan']] as const).map(([kk, l]) => <label key={kk} title={l}><input type="color" value={draf.tema[kk]} onChange={(e) => set({ tema: { ...draf.tema, [kk]: e.target.value } })} /><small>{l}</small></label>)}</div>
                    </div>
                    {draf.gaya === 'animasi' && KULIT[draf.tampilan as keyof typeof KULIT] && <div className="sv-gambar-ai">
                        <span>{p.menggambar ? <><span className="sv-titik" /> AI sedang menggambar ilustrasi tiap adegan…</> : <><b>{KULIT[draf.tampilan as keyof typeof KULIT].nama}</b> · {KULIT[draf.tampilan as keyof typeof KULIT].ket}. {draf.adegan.filter((a) => a.ilustrasi).length}/{draf.adegan.length} adegan sudah bergambar{ubah ? ' — simpan dulu supaya AI menggambar' : ''}.</>}</span>
                        <button className="btn small" disabled={!!p.menggambar || ubah} onClick={async () => { if (await konfirmasi('Gambar ulang ilustrasi semua adegan? (memakai 1 tugas Claude)')) aksi(apiPost(`${API}/${p.id}/ilustrasi`, {}), 'AI menggambar ulang ilustrasi.'); }}>Gambar ulang semua</button>
                    </div>}
                    {((draf.gaya === 'animasi' && draf.suara.mesin !== 'tanpa' && draf.suara.mesin !== 'piper') || (draf.gaya === 'wajah' && draf.suaraRekaman === 'ai')) && <small className="sb-note">Suara AI terbaik dari VoiceStudio di laptop. Suara bawaannya (OmniVoice) hanya untuk non-komersial — kalau akun ini menghasilkan uang (endorse, jualan), pilih mesin suara lain di VoiceStudio.</small>}
                    {draf.gaya === 'animasi' && draf.suara.mesin === 'tanpa' && <small className="sb-note">Tanpa suara: narasi tampil sebagai teks di layar, lama tiap adegan mengikuti waktu baca, subtitle dimatikan.</small>}
                    {draf.gaya === 'wajah' && <Rekaman akun={akun} p={draf} pekerja={data.pekerja} kabar={kabar} muat={muat} setPotong={(v) => set({ potongJeda: v })} />}
                    <ol className="sv-adegan">
                        {draf.adegan.map((a, i) => {
                            const buka = bukaAdegan === a.id;
                            return (
                                <li key={a.id} className={buka ? 'buka' : ''}>
                                    <button type="button" className="sv-adegan-h" aria-expanded={buka} onClick={() => setBukaAdegan(buka ? null : a.id)}>
                                        <span className="sv-no">{i + 1}</span>
                                        <span className="sv-ringkas"><b>{a.teksLayar || 'Tanpa teks layar'}</b><small>{a.narasi || 'Narasi kosong'}</small></span>
                                        {a.gambar.length > 0 && <span className="sv-jml" title="Gambar ilustrasi"><Ikon e="🖼️" /> {a.gambar.length}</span>}
                                    </button>
                                    {buka && <div className="sv-adegan-isi">
                                        <label className="lebar">Narasi (dibacakan)<textarea rows={3} maxLength={600} value={a.narasi} onChange={(e) => setA(a.id, { narasi: e.target.value })} /></label>
                                        <label>Teks layar<input maxLength={80} value={a.teksLayar} onChange={(e) => setA(a.id, { teksLayar: e.target.value })} /></label>
                                        <label>Kata disorot<input placeholder="pisahkan dengan koma" value={(a.sorot || []).join(', ')} onChange={(e) => setA(a.id, { sorot: e.target.value.split(',').map((s) => s.trim()).filter(Boolean).slice(0, 4) })} /></label>
                                        <label>Ikon<input maxLength={8} placeholder="emoji, mis. 💡" value={a.ikon || ''} onChange={(e) => setA(a.id, { ikon: e.target.value || undefined })} /></label>
                                        <label>Efek suara<select value={a.sfx || ''} onChange={(e) => setA(a.id, { sfx: e.target.value || undefined })}><option value="">Tanpa</option>{data.sfx.map((s) => <option key={s}>{s}</option>)}</select></label>
                                        {draf.gaya === 'animasi' && <EditVisual a={a} ubah={(visual) => setA(a.id, { visual })} />}
                                        <div className="lebar sv-gambar">
                                            <small>Gambar ilustrasi</small>
                                            {a.gambar.map((g) => (
                                                <div key={g.id} className="sv-gbr">
                                                    {urlGambar.get(g.id) ? <img src={urlGambar.get(g.id)} alt={g.media.judul || 'gambar'} loading="lazy" /> : <span className="sv-gbr-kosong">simpan dulu</span>}
                                                    <div className="sv-gbr-atur">
                                                        <select aria-label="Posisi gambar" value={g.posisi} onChange={(e) => setA(a.id, { gambar: a.gambar.map((x) => (x.id === g.id ? { ...x, posisi: e.target.value as Posisi } : x)) })}>{(Object.keys(POSISI) as Posisi[]).map((x) => <option key={x} value={x}>{POSISI[x]}</option>)}</select>
                                                        <label>Mulai<input type="number" min={0} max={60} step={0.1} value={g.mulai} onChange={(e) => setA(a.id, { gambar: a.gambar.map((x) => (x.id === g.id ? { ...x, mulai: +e.target.value } : x)) })} />s</label>
                                                        <label>Lama<input type="number" min={0.3} max={60} step={0.1} value={g.durasi} onChange={(e) => setA(a.id, { gambar: a.gambar.map((x) => (x.id === g.id ? { ...x, durasi: +e.target.value } : x)) })} />s</label>
                                                        <button className="btn small" onClick={() => setA(a.id, { gambar: a.gambar.filter((x) => x.id !== g.id) })}>Lepas</button>
                                                    </div>
                                                    {g.media.kredit && <small className="sv-kredit">{g.media.kredit}{g.media.lisensi ? ` · ${g.media.lisensi}` : ''}</small>}
                                                </div>
                                            ))}
                                            {a.gambar.length < 6 && <button className="btn small" disabled={a.id.startsWith('baru-')} title={a.id.startsWith('baru-') ? 'Simpan adegan baru dulu' : ''} onClick={async () => { if (ubah && !(await simpan())) return; setPilihGambar(a.id); }}><Ikon e="➕" /> Gambar</button>}
                                        </div>
                                        <div className="lebar sv-adegan-aksi">
                                            <button className="btn small" disabled={i === 0} onClick={() => geser(i, -1)}>↑ Naik</button>
                                            <button className="btn small" disabled={i === draf.adegan.length - 1} onClick={() => geser(i, 1)}>↓ Turun</button>
                                            <button className="btn small" onClick={() => tambahAdegan(i)}>+ Adegan setelahnya</button>
                                            {draf.gaya === 'animasi' && KULIT[draf.tampilan as keyof typeof KULIT] && <button className="btn small" disabled={!!p.menggambar || ubah || a.id.startsWith('baru-')} onClick={() => aksi(apiPost(`${API}/${p.id}/ilustrasi`, { adegan: [a.id] }), 'AI menggambar ulang adegan ini.')}>{a.ilustrasi ? 'Gambar ulang' : 'Gambar'}</button>}
                                            <button className="btn small sv-hapus" disabled={draf.adegan.length <= 1} onClick={() => set({ adegan: draf.adegan.filter((x) => x.id !== a.id) })}>Hapus adegan</button>
                                        </div>
                                    </div>}
                                </li>
                            );
                        })}
                    </ol>
                    <Musik akun={akun} p={draf} kabar={kabar} muat={muat} setVol={(v) => draf.musik && set({ musik: { ...draf.musik, volume: v } })} />
                    <div className="sv-atur">
                        <label className="lebar">Ajakan penutup (2 detik terakhir)<input maxLength={60} value={draf.akhir?.teks || ''} placeholder="kosongkan kalau tidak perlu" onChange={(e) => set({ akhir: e.target.value ? { teks: e.target.value } : null })} /></label>
                        <label className="st-cek"><input type="checkbox" checked={draf.sfxAktif} onChange={(e) => set({ sfxAktif: e.target.checked })} /> Efek suara saat ganti adegan</label>
                    </div>
                    <div className="sv-simpan">
                        {ubah && <span className="sb-note">Ada perubahan yang belum disimpan.</span>}
                        <button className="btn" disabled={!ubah || simpanJalan} onClick={() => { setDraf(p); setUbah(false); }}>Batalkan</button>
                        <button className="btn primary" disabled={!ubah || simpanJalan} onClick={() => simpan().then((ok) => ok && kabar('Perubahan video disimpan.'))}>{simpanJalan ? 'Menyimpan…' : 'Simpan'}</button>
                    </div>
                    <details className="sv-lain"><summary>Lainnya</summary>
                        <div className="sm-aksi kecil">
                            <button className="btn small" disabled={sedangRender} onClick={async () => { if (await konfirmasi('Susun ulang semua adegan dari naskah? Perubahan adegan yang sudah Bapak buat akan diganti.')) aksi(apiPost(`${API}/buat`, { akun, konten: k.id, gaya: draf.gaya, rasio: draf.rasio, ulang: true }), 'Vino menyusun ulang adegan.'); }}>Susun ulang dari naskah</button>
                            <button className="btn small sv-hapus" disabled={sedangRender} onClick={async () => { if (await konfirmasi('Hapus proyek video ini? Video yang sudah dirender tetap ada di konten.', { bahaya: true })) aksi(apiPost(`${API}/${p.id}/hapus`, {}), 'Proyek video dihapus.'); }}>Hapus proyek video</button>
                        </div>
                    </details>
                </div>
            </div>
            {pilihGambar && <PilihGambar akun={akun} proyek={p.id} adegan={pilihGambar} kueri={draf.adegan.find((a) => a.id === pilihGambar)?.teksLayar || ''} tutup={() => setPilihGambar(null)} kabar={kabar} selesai={() => { setPilihGambar(null); setUbah(false); muat(); }} />}
        </section>
    );
}

/** Mulai render di perangkat yang sedang dipakai (Agen Studio di komputer ini → browser ini → VPS). */
export async function mulaiRender(akun: string, p: { id: string; kontenId: string; judul: string; rasio: string }, pekerja: PekerjaInfo[], paksa?: string, selesai?: (ok: boolean, m: string) => void): Promise<string> {
    const UK: Record<string, [number, number]> = { '9:16': [1080, 1920], '16:9': [1920, 1080], '4:5': [1080, 1350], '1:1': [1080, 1080] };
    const [w, h] = UK[p.rasio] || UK['9:16'];
    let body: any;
    if (paksa) body = { pekerja: paksa };
    else {
        const agen = await agenDiSini();
        if (agen && pekerja.some((x) => x.id === agen && x.online)) body = { pekerja: agen };
        else if (await bisaRakit(w, h)) body = { cara: 'browser', browser: idPerangkat(), perangkat: namaPerangkat() };
        else body = { pekerja: 'otomatis' };
    }
    await apiPost(`${API}/${p.id}/render?${q(akun)}`, body);
    if (body.cara === 'browser') { pantauRakit(akun, p.kontenId, p.id, p.judul, selesai); return 'Render dimulai di perangkat ini. Biarkan aplikasi tetap terbuka sampai selesai.'; }
    const nama = pekerja.find((x) => x.id === body.pekerja)?.nama;
    return body.pekerja === 'otomatis' ? 'Render dikerjakan server (VPS).' : `Render dikerjakan ${nama || 'perangkat'}.`;
}

/** Visual pendukung di tengah adegan (angka bergerak, daftar, perbandingan, grafik, kutipan). */
const JENIS_VISUAL: Array<[string, string]> = [['', 'Tidak ada (judul saja)'], ['angka', 'Angka bergerak'], ['daftar', 'Daftar poin'], ['banding', 'Perbandingan (vs)'], ['grafik', 'Grafik batang'], ['kutipan', 'Kutipan']];
function EditVisual({ a, ubah }: { a: Adegan; ubah: (v: any) => void }) {
    const v = a.visual || null, j = v?.jenis || '';
    const set = (x: any) => ubah({ ...v, ...x });
    const ganti = (jenis: string) => ubah(!jenis ? null : jenis === 'angka' ? { jenis, nilai: 0, akhiran: '', label: '' } : jenis === 'daftar' ? { jenis, butir: ['', ''] } : jenis === 'banding' ? { jenis, kiri: { judul: '' }, kanan: { judul: '' } } : jenis === 'grafik' ? { jenis, label: ['', ''], nilai: [0, 0], satuan: '' } : { jenis, teks: '', oleh: '' });
    const baris = (t: string) => t.split('\n').map((x) => x.trim()).filter(Boolean);
    return (
        <div className="lebar sv-visual">
            <label>Visual di tengah adegan<select value={j} onChange={(e) => ganti(e.target.value)}>{JENIS_VISUAL.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
            {j === 'angka' && <div className="sv-visual-isi">
                <label>Awalan<input maxLength={6} placeholder="Rp" value={v.awalan || ''} onChange={(e) => set({ awalan: e.target.value })} /></label>
                <label>Angka<input type="number" value={v.nilai} onChange={(e) => set({ nilai: +e.target.value })} /></label>
                <label>Akhiran<input maxLength={14} placeholder="%, juta, detik" value={v.akhiran || ''} onChange={(e) => set({ akhiran: e.target.value })} /></label>
                <label className="lebar">Keterangan<input maxLength={50} value={v.label || ''} onChange={(e) => set({ label: e.target.value })} /></label>
            </div>}
            {j === 'daftar' && <label>Poin (satu per baris, 2–5)<textarea rows={3} value={(v.butir || []).join('\n')} onChange={(e) => set({ butir: e.target.value.split('\n').slice(0, 5) })} /></label>}
            {j === 'banding' && <div className="sv-visual-isi">
                <label>Kiri<input maxLength={28} value={v.kiri?.judul || ''} onChange={(e) => set({ kiri: { ...v.kiri, judul: e.target.value } })} /></label>
                <label>Keterangan kiri<input maxLength={60} value={v.kiri?.isi || ''} onChange={(e) => set({ kiri: { ...v.kiri, isi: e.target.value } })} /></label>
                <label>Kanan<input maxLength={28} value={v.kanan?.judul || ''} onChange={(e) => set({ kanan: { ...v.kanan, judul: e.target.value } })} /></label>
                <label>Keterangan kanan<input maxLength={60} value={v.kanan?.isi || ''} onChange={(e) => set({ kanan: { ...v.kanan, isi: e.target.value } })} /></label>
            </div>}
            {j === 'grafik' && <div className="sv-visual-isi">
                <label>Label (satu per baris)<textarea rows={3} value={(v.label || []).join('\n')} onChange={(e) => set({ label: e.target.value.split('\n').slice(0, 6) })} /></label>
                <label>Nilai (satu per baris)<textarea rows={3} value={(v.nilai || []).join('\n')} onChange={(e) => set({ nilai: baris(e.target.value).map(Number).slice(0, 6) })} /></label>
                <label>Satuan<input maxLength={8} placeholder="%" value={v.satuan || ''} onChange={(e) => set({ satuan: e.target.value })} /></label>
            </div>}
            {j === 'kutipan' && <div className="sv-visual-isi">
                <label className="lebar">Kutipan<textarea rows={2} maxLength={120} value={v.teks || ''} onChange={(e) => set({ teks: e.target.value })} /></label>
                <label>Oleh<input maxLength={40} value={v.oleh || ''} onChange={(e) => set({ oleh: e.target.value })} /></label>
            </div>}
            {(j === 'angka' || j === 'grafik') && <small className="sb-note">Angka harus sama dengan yang disebut di narasi — kalau tidak, visual ini tidak ditampilkan (supaya tidak ada angka karangan).</small>}
        </div>
    );
}

/* ── Panel render: satu tombol — dirender di perangkat yang sedang dipakai ── */
function PanelRender({ akun, p, pekerja, ubah, simpan, kabar, muat }: { akun: string; p: Proyek; pekerja: PekerjaInfo[]; ubah: boolean; simpan: () => Promise<boolean>; kabar: (m: string) => void; muat: () => void }) {
    const [kirim, setKirim] = useState(false);
    const [lain, setLain] = useState(false);
    const [, segarkan] = useState(0);
    useEffect(() => dengarRakit(() => segarkan((x) => x + 1)), []);
    const r = p.render;
    const milikKu = !!r && r.cara === 'browser' && r.browser === idPerangkat();
    const jalan = !!r && ['antre', 'jalan'].includes(r.status);
    // Render milik perangkat ini (mis. halaman dibuka ulang) → lanjutkan merakit.
    useEffect(() => { if (jalan && milikKu && !statusRakit(p.id)) pantauRakit(akun, p.kontenId, p.id, p.judul, (ok, m) => { kabar(m); muat(); }); }, [jalan, milikKu, p.id]); // eslint-disable-line react-hooks/exhaustive-deps
    const lokal = statusRakit(p.id);
    const persen = lokal ? lokal.persen : r?.persen || 0, langkah = lokal ? lokal.langkah : r?.langkah || '';
    const namaPekerja = (id?: string) => pekerja.find((w) => w.id === id)?.nama || '';
    const render = async (paksa?: string) => {
        setKirim(true);
        try {
            if (ubah && !(await simpan())) return;
            kabar(await mulaiRender(akun, p, pekerja, paksa, (ok, m) => { kabar(m); muat(); })); muat();
        } catch (e: any) { kabar(String(e.message || e)); } finally { setKirim(false); }
    };
    return (
        <div className="sv-render">
            {jalan ? <>
                <div className="sv-prog"><div style={{ width: `${Math.max(3, persen)}%` }} /></div>
                <div className="sv-prog-ket"><span>{langkah}{!milikKu && r!.pekerja ? ` · ${namaPekerja(r!.pekerja)}` : !milikKu && r!.perangkat ? ` · ${r!.perangkat}` : ''}</span><b>{Math.round(persen)}%</b></div>
                {milikKu && r!.tahap === 'rakit' && <small className="sb-note">Sedang dirakit di perangkat ini — jangan tutup aplikasi. Boleh pindah halaman.</small>}
                <button className="btn small" onClick={() => apiPost(`${API}/${p.id}/batal-render`, {}).then(() => { kabar('Render dibatalkan.'); muat(); }).catch((e) => kabar(String(e.message || e)))}>Batalkan render</button>
            </> : <>
                {r?.status === 'selesai' && <div className="sv-hasil"><Ikon e="✅" /> Video selesai dan masuk ke konten dengan status <b>Siap tinjau</b>. Periksa lalu tekan Setujui sebelum terbit.</div>}
                {r?.status === 'gagal' && <div className="fin-alert">Render gagal: {r.galat || r.langkah}</div>}
                <button className="btn primary sv-render-btn" disabled={kirim || (p.gaya === 'wajah' && !p.rekaman)} onClick={() => render()}>{kirim ? 'Memulai…' : r?.status === 'selesai' ? 'Render ulang' : 'Render video'}</button>
                {p.gaya === 'wajah' && !p.rekaman ? <small className="sb-note">Unggah rekaman wajah dulu.</small> : <small className="sb-note">Dirender di perangkat yang sedang Bapak pakai. Suara & subtitle disiapkan server.</small>}
            </>}
            <button type="button" className="sv-link" aria-expanded={lain} onClick={() => setLain(!lain)}><Ikon e="⋯" /> Lainnya</button>
            {lain && <div className="sv-render-lain">
                {!jalan && <div className="sm-aksi kecil">
                    <button className="btn small" disabled={kirim} onClick={() => render('otomatis')}>Render di server saja</button>
                    {pekerja.filter((w) => !w.vps && w.online).map((w) => <button key={w.id} className="btn small" disabled={kirim} onClick={() => render(w.id)}>Render di {w.nama}</button>)}
                </div>}
                <small className="sb-note">Agen Studio (opsional) di laptop/PC memberi suara terbaik lewat VoiceStudio; laptop yang terpasang Agen Studio otomatis memakainya.</small>
                <PerangkatRender pekerja={pekerja} kabar={kabar} muat={muat} />
            </div>}
        </div>
    );
}

/* ── Perangkat render: kode sambung + perintah pasang ── */
export function PerangkatRender({ pekerja, kabar, muat }: { pekerja: PekerjaInfo[]; kabar: (m: string) => void; muat: () => void }) {
    const [kode, setKode] = useState<{ kode: string; exp: number } | null>(null);
    const [os, setOs] = useState<'win' | 'mac'>(() => (/Mac|iPhone|iPad/.test(navigator.userAgent) ? 'mac' : 'win'));
    const server = (serverBase() || window.location.origin).replace(/\/$/, '');
    const perintah = !kode ? '' : os === 'win'
        ? `$env:KANTOR_SERVER='${server}'; $env:KANTOR_KODE='${kode.kode}'; irm ${server}/api/kantor/studio-agen/pasang.ps1 | iex`
        : `curl -fsSL ${server}/api/kantor/studio-agen/pasang.sh | bash -s -- ${server} ${kode.kode}`;
    const [tersalin, setTersalin] = useState(false);
    const ALAT: Array<[string, string]> = [['voicestudio', 'VoiceStudio'], ['piper', 'Piper'], ['whisper', 'Subtitle (whisper)'], ['autoEditor', 'Potong jeda'], ['earshot', 'Efek suara']];
    return (
        <div className="sv-perangkat">
            {pekerja.map((w) => (
                <div key={w.id} className="sv-pk">
                    <div className="sv-pk-h"><span className={`sv-dot ${w.online ? 'on' : ''}`} aria-hidden /> <b>{w.nama}</b><small>{w.vps ? 'cadangan, dipakai kalau komputer mati' : w.online ? (w.sibuk ? 'sedang merender' : 'menyala') : `terakhir ${new Date(w.terakhir).toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short' })}`}</small>
                        {!w.vps && <button className="btn small" onClick={async () => { if (await konfirmasi(`Lepas ${w.nama}? Komputer itu tidak akan menerima tugas render lagi.`)) apiPost(`${API}/pekerja/${w.id}/hapus`, {}).then(() => { kabar('Perangkat dilepas.'); muat(); }).catch((e) => kabar(String(e.message || e))); }}>Lepas</button>}
                    </div>
                    {w.alat && Object.keys(w.alat).length > 0 && <div className="sv-alat">{ALAT.map(([kk, l]) => <span key={kk} className={w.alat[kk] ? 'ada' : ''}>{w.alat[kk] ? '✓' : '–'} {l}</span>)}{w.alat.cpu ? <span>{w.alat.cpu} CPU · {w.alat.ram}</span> : null}</div>}
                </div>
            ))}
            <div className="sv-pasang">
                <b>Tambah komputer</b>
                <ol>
                    <li>Tekan <i>Buat kode</i> (berlaku 15 menit).</li>
                    <li>{os === 'win' ? 'Di komputer Windows: buka PowerShell (tekan Start, ketik "PowerShell"), tempel perintah, Enter.' : 'Di Mac: buka Terminal, tempel perintah, Enter.'}</li>
                    <li>Tunggu ±3–5 menit. Komputer akan muncul di daftar ini dan menyala otomatis setiap dihidupkan.</li>
                </ol>
                <div className="sv-baris">
                    <div className="sm-sub-tab" role="tablist">{([['win', 'Windows'], ['mac', 'Mac / Linux']] as const).map(([v, l]) => <button key={v} role="tab" aria-selected={os === v} className={os === v ? 'on' : ''} onClick={() => setOs(v)}>{l}</button>)}</div>
                    <button className="btn small primary" onClick={() => apiPost<{ kode: string; exp: number }>(`${API}/pekerja/kode`, {}).then(setKode).catch((e) => kabar(String(e.message || e)))}>{kode ? 'Buat kode baru' : 'Buat kode'}</button>
                </div>
                {kode && <><pre className="sv-cmd">{perintah}</pre>
                    <div className="sv-baris"><small className="sb-note">Kode {kode.kode} · berlaku sampai {new Date(kode.exp).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}</small>
                        <button className="btn small" onClick={() => { navigator.clipboard?.writeText(perintah).then(() => { setTersalin(true); setTimeout(() => setTersalin(false), 1600); }).catch(() => undefined); }}>{tersalin ? '✓ Tersalin' : 'Salin perintah'}</button></div></>}
                <small className="sb-note">Suara terbaik: pasang VoiceStudio di komputer yang sama dan biarkan terbuka. Tanpa itu, kantor memakai suara cadangan.</small>
            </div>
        </div>
    );
}

/* ── Rekaman wajah ── */
function Rekaman({ akun, p, pekerja, kabar, muat, setPotong }: { akun: string; p: Proyek; pekerja: PekerjaInfo[]; kabar: (m: string) => void; muat: () => void; setPotong: (v: boolean) => void }) {
    const [pct, setPct] = useState<number | null>(null);
    const unggah = async (f: File) => {
        try {
            setPct(0);
            const { folder } = await apiPost<{ folder: string }>(`${API}/${p.id}/folder`, {});
            const r = await unggahBerkas(folder, f, setPct);
            await apiPost(`${API}/${p.id}/rekaman`, { path: r.path });
            kabar('Rekaman tersimpan — langsung diedit & dirender otomatis.');
            try { kabar(await mulaiRender(akun, p, pekerja, undefined, (_ok, m) => { kabar(m); muat(); })); } catch (e: any) { kabar(String(e.message || e)); }
            muat();
        } catch (e: any) { kabar(String(e.message || e)); } finally { setPct(null); }
    };
    return (
        <div className="sv-rekaman">
            <div><b><Ikon e="🎥" /> Rekaman wajah</b><small>{p.rekaman ? p.rekaman.judul || 'Sudah diunggah' : 'Rekam dari HP sambil membaca narasi, lalu unggah di sini.'}</small></div>
            <label className="st-cek"><input type="checkbox" checked={p.potongJeda} onChange={(e) => setPotong(e.target.checked)} /> Potong jeda napas</label>
            <label className="btn small">{pct !== null ? `Mengunggah ${pct}%` : p.rekaman ? 'Ganti rekaman' : 'Unggah rekaman'}<input type="file" accept="video/*" hidden disabled={pct !== null} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) unggah(f); }} /></label>
            {p.rekaman && <button className="btn small" onClick={() => apiPost(`${API}/${p.id}/ubah`, { rekaman: null }).then(muat).catch((e) => kabar(String(e.message || e)))}>Lepas</button>}
        </div>
    );
}

/* ── Musik latar (Openverse, bebas royalti) ── */
function Musik({ akun, p, kabar, muat, setVol }: { akun: string; p: Proyek; kabar: (m: string) => void; muat: () => void; setVol: (v: number) => void }) {
    const [cari, setCari] = useState(false);
    const [kata, setKata] = useState(p.musikKueri || '');
    const [hasil, setHasil] = useState<any[] | null>(null);
    const [jalan, setJalan] = useState('');
    const telusuri = () => { setHasil(null); setJalan('cari'); fetchJson(`${API}/cari-musik?q=${encodeURIComponent(kata || 'upbeat')}`).then((j) => setHasil(j.hasil || [])).catch((e) => kabar(String(e.message || e))).finally(() => setJalan('')); };
    const pakai = (m: any) => { setJalan(m.id); apiPost(`${API}/${p.id}/musik`, { openverse: m }).then(() => { kabar('Musik dipasang.'); setCari(false); muat(); }).catch((e) => kabar(String(e.message || e))).finally(() => setJalan('')); };
    return (
        <div className="sv-musik">
            <div className="sv-musik-h">
                <div><b><Ikon e="🎵" /> Musik latar</b><small>{p.musik ? `${p.musik.judul || 'Musik'} · ${p.musik.lisensi || ''}` : 'Belum ada musik'}</small></div>
                {p.musik && <label className="sv-vol">Volume<input type="range" min={0} max={1} step={0.05} value={p.musik.volume} onChange={(e) => setVol(+e.target.value)} /></label>}
                <button className="btn small" onClick={() => { setCari(!cari); if (!cari && !hasil) telusuri(); }}>{cari ? 'Tutup' : p.musik ? 'Ganti' : 'Cari musik'}</button>
                {p.musik && <button className="btn small" onClick={() => apiPost(`${API}/${p.id}/musik`, {}).then(muat).catch((e) => kabar(String(e.message || e)))}>Lepas</button>}
            </div>
            {cari && <div className="sv-cari">
                <form className="sv-baris" onSubmit={(e) => { e.preventDefault(); telusuri(); }}><input value={kata} placeholder="mis. lofi santai, upbeat corporate" onChange={(e) => setKata(e.target.value)} /><button className="btn small" disabled={jalan === 'cari'}>Cari</button></form>
                <small className="sb-note">Dari Openverse: CC0/domain publik dulu, lalu CC BY (kredit otomatis dicatat).</small>
                {!hasil ? <p className="sb-note">Mencari…</p> : !hasil.length ? <p className="sb-note">Tidak ada hasil. Coba kata lain dalam bahasa Inggris.</p> :
                    <ul className="sv-musik-l">{hasil.slice(0, 10).map((m) => (
                        <li key={m.id}><div><b>{m.judul || 'Tanpa judul'}</b><small>{m.kredit} · {m.lisensi}{m.durasi ? ` · ${Math.floor(m.durasi / 60)}:${String(m.durasi % 60).padStart(2, '0')}` : ''}</small></div>
                            <audio controls preload="none" src={m.url} /><button className="btn small primary" disabled={!!jalan} onClick={() => pakai(m)}>{jalan === m.id ? 'Mengunduh…' : 'Pakai'}</button></li>
                    ))}</ul>}
            </div>}
        </div>
    );
}

async function fetchJson(path: string): Promise<any> {
    const { apiBlob } = await import('../../kantor/connection');
    const b = await apiBlob(path); const j = JSON.parse(await b.text());
    if (j.ok === false) throw new Error(j.error || 'Gagal');
    return j;
}

/* ── Pilih gambar: Gudang · Unggah dari HP · Openverse · Buat dengan AI ── */
function PilihGambar({ akun, proyek, adegan, kueri, tutup, kabar, selesai }: { akun: string; proyek: string; adegan: string; kueri: string; tutup: () => void; kabar: (m: string) => void; selesai: () => void }) {
    const [tab, setTab] = useState<'gudang' | 'unggah' | 'openverse' | 'ai'>('gudang');
    const g = useApi<DataGudang>(`/api/kantor/sosmed/gudang?${q(akun)}`, 120_000);
    const [kata, setKata] = useState(kueri);
    const [hasil, setHasil] = useState<any[] | null>(null);
    const [jalan, setJalan] = useState('');
    const [pct, setPct] = useState<number | null>(null);
    const kirim = (body: any, id: string) => { setJalan(id); apiPost(`${API}/${proyek}/gambar`, { adegan, ...body }).then(() => { kabar('Gambar ditambahkan ke adegan.'); selesai(); }).catch((e) => kabar(String(e.message || e))).finally(() => setJalan('')); };
    const telusuri = () => { setHasil(null); fetchJson(`${API}/cari-gambar?q=${encodeURIComponent(kata || 'business')}`).then((j) => setHasil(j.hasil || [])).catch((e) => { setHasil([]); kabar(String(e.message || e)); }); };
    useEffect(() => { if (tab === 'openverse' && !hasil) telusuri(); }, [tab]); // eslint-disable-line react-hooks/exhaustive-deps
    const gambarGudang = (g.data?.item || []).filter((x) => !x.calon && /\.(png|jpe?g|webp|gif)$/i.test(x.path));
    const unggah = async (f: File) => {
        try { setPct(0); const { folder } = await apiPost<{ folder: string }>(`${API}/${proyek}/folder`, {}); const r = await unggahBerkas(folder, f, setPct); kirim({ path: r.path }, 'unggah'); }
        catch (e: any) { kabar(String(e.message || e)); } finally { setPct(null); }
    };
    return (
        <div className="sv-modal" role="dialog" aria-modal="true" aria-label="Tambah gambar ilustrasi" onClick={(e) => { if (e.target === e.currentTarget) tutup(); }}>
            <div className="sv-modal-isi sb-card">
                <div className="sd-h"><h3><Ikon e="🖼️" /> Tambah gambar</h3><button className="btn small" onClick={tutup}>Tutup</button></div>
                <div className="sm-sub-tab" role="tablist">{([['gudang', 'Gudang aset'], ['unggah', 'Unggah'], ['openverse', 'Cari gratis'], ['ai', 'Buat dengan AI']] as const).map(([v, l]) => <button key={v} role="tab" aria-selected={tab === v} className={tab === v ? 'on' : ''} onClick={() => setTab(v)}>{l}</button>)}</div>
                {tab === 'gudang' && (!g.data ? <p className="sb-note">Memuat…</p> : !gambarGudang.length ? <p className="sb-note">Gudang aset masih kosong. Unggah di tab Gudang aset atau pakai tab lain.</p> :
                    <div className="gd-grid">{gambarGudang.map((x) => <button key={x.id} className="gd-item pilih" disabled={!!jalan} onClick={() => kirim({ path: x.path }, x.id)}><Thumb akun={akun} id={x.id} alt={x.nama} besar /><span>{jalan === x.id ? 'Menambah…' : x.nama}</span></button>)}</div>)}
                {tab === 'unggah' && <div className="sv-unggah">
                    <p className="sb-note">Foto dari HP/komputer: screenshot, foto produk, grafik. Disimpan di folder konten ini.</p>
                    <label className="btn primary">{pct !== null ? `Mengunggah ${pct}%` : 'Pilih foto'}<input type="file" accept="image/png,image/jpeg,image/webp" hidden disabled={pct !== null} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) unggah(f); }} /></label>
                </div>}
                {tab === 'openverse' && <div>
                    <form className="sv-baris" onSubmit={(e) => { e.preventDefault(); telusuri(); }}><input value={kata} placeholder="kata kunci (bahasa Inggris lebih banyak hasil)" onChange={(e) => setKata(e.target.value)} /><button className="btn small">Cari</button></form>
                    <small className="sb-note">Foto berlisensi bebas pakai dari Openverse; kredit pembuat ikut dicatat di video.</small>
                    {!hasil ? <p className="sb-note">Mencari…</p> : !hasil.length ? <p className="sb-note">Tidak ada hasil.</p> :
                        <div className="sv-ov">{hasil.map((h) => <button key={h.id} disabled={!!jalan} onClick={() => kirim({ openverse: h }, h.id)} title={`${h.judul} — ${h.kredit} (${h.lisensi})`}><img src={h.thumb} alt={h.judul} loading="lazy" referrerPolicy="no-referrer" /><span>{jalan === h.id ? 'Mengunduh…' : h.lisensi}</span></button>)}</div>}
                </div>}
                {tab === 'ai' && (g.data ? <FormBuat akun={akun} g={g.data} awal={{ jenis: 'lain', nama: kata.slice(0, 60), prompt: '' }} tutup={() => setTab('gudang')} selesai={() => g.reload()} kabar={kabar} /> : <p className="sb-note">Memuat…</p>)}
                {tab === 'ai' && <small className="sb-note">Hasil AI masuk ke Gudang aset untuk dipilih dulu; setelah itu ambil dari tab Gudang aset.</small>}
            </div>
        </div>
    );
}
