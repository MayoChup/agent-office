import React, { useEffect, useRef, useState } from 'react';
import { Ikon } from '../../components/Ikon';
import { Nasabah, Lembar } from './data';

/** Kartu ucapan bergambar (dibuat di HP, tidak dikirim ke server). Bagikan → WhatsApp, atau unduh. */
const TEMA = {
    ultah: { judul: 'Selamat Ulang Tahun', warna: ['#0f2a5c', '#060a14'], aksen: '#ffd166', bintik: ['#4d8dff', '#ffd166', '#7ef0a8', '#ff8fa3'] },
    raya: { judul: 'Selamat Hari Raya', warna: ['#0d3b2e', '#05110d'], aksen: '#f5d27a', bintik: ['#f5d27a', '#7ef0a8', '#ffffff'] },
    imlek: { judul: 'Gong Xi Fa Cai', warna: ['#6b0f17', '#1a0306'], aksen: '#ffd166', bintik: ['#ffd166', '#ff6b6b'] },
    natal: { judul: 'Selamat Natal', warna: ['#103a2a', '#070d0a'], aksen: '#ff8fa3', bintik: ['#ffffff', '#ff8fa3', '#7ef0a8'] },
    terima: { judul: 'Terima Kasih', warna: ['#1b2a4a', '#070a12'], aksen: '#8fb8ff', bintik: ['#8fb8ff', '#c4b5fd'] },
    anniv: { judul: 'Happy Anniversary', warna: ['#3b1a4a', '#0c0612'], aksen: '#ffb3c7', bintik: ['#ffb3c7', '#c4b5fd', '#ffd166'] },
} as const;
type Tema = keyof typeof TEMA;

function bungkus(ctx: CanvasRenderingContext2D, teks: string, lebar: number) {
    const out: string[] = [];
    for (const par of teks.split('\n')) {
        let baris = '';
        for (const kata of par.split(/\s+/)) { const coba = baris ? `${baris} ${kata}` : kata; if (ctx.measureText(coba).width > lebar && baris) { out.push(baris); baris = kata; } else baris = coba; }
        out.push(baris);
    }
    return out;
}

export function KartuUcapan({ n, onTutup, teksAwal, temaAwal, onKirim }: { n: Nasabah; onTutup: () => void; teksAwal?: string; temaAwal?: Tema; onKirim?: (gambar: string, teks: string) => Promise<void> }) {
    const [tema, setTema] = useState<Tema>(temaAwal || 'ultah');
    const [judul, setJudul] = useState<string>(TEMA[temaAwal || 'ultah'].judul);
    const [nama, setNama] = useState(n.panggilan || n.nama);
    const [pesan, setPesan] = useState(teksAwal || 'Semoga sehat selalu, bahagia bersama keluarga, dan semua rencananya dilancarkan.');
    const [pengirim, setPengirim] = useState('Rico');
    const [url, setUrl] = useState(''); const [kirim, setKirim] = useState<'' | 'kirim' | 'ok' | string>('');
    const kanvas = useRef<HTMLCanvasElement | null>(null);
    useEffect(() => { setJudul(TEMA[tema].judul); }, [tema]);
    useEffect(() => {
        const c = kanvas.current || (kanvas.current = document.createElement('canvas'));
        const W = 1080, H = 1350; c.width = W; c.height = H;
        const ctx = c.getContext('2d')!; const t = TEMA[tema];
        const g = ctx.createLinearGradient(0, 0, W * 0.4, H); g.addColorStop(0, t.warna[0]); g.addColorStop(1, t.warna[1]);
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
        // Bintik konfeti/cahaya — posisi tetap (deterministik) supaya kartu konsisten.
        let s = 7; const acak = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
        for (let i = 0; i < 70; i++) { ctx.globalAlpha = 0.25 + acak() * 0.55; ctx.fillStyle = t.bintik[i % t.bintik.length]; const r = 4 + acak() * 14; ctx.beginPath(); ctx.arc(acak() * W, acak() * H * 0.42, r, 0, Math.PI * 2); ctx.fill(); }
        ctx.globalAlpha = 0.12; ctx.fillStyle = t.aksen; ctx.beginPath(); ctx.arc(W * 0.85, H * 0.9, 380, 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha = 1;
        const font = (ukuran: number, tebal = 600) => `${tebal} ${ukuran}px 'Geist', 'Plus Jakarta Sans', system-ui, sans-serif`;
        ctx.fillStyle = '#ffffff'; ctx.font = font(96, 700); ctx.textBaseline = 'top';
        let y = 430; for (const b of bungkus(ctx, judul, W - 160)) { ctx.fillText(b, 80, y); y += 110; }
        ctx.fillStyle = t.aksen; ctx.font = font(64, 600); ctx.fillText(nama, 80, y + 10); y += 120;
        ctx.fillStyle = t.aksen; ctx.fillRect(80, y, 120, 6); y += 50;
        ctx.fillStyle = 'rgba(255,255,255,0.88)'; ctx.font = font(44, 400);
        for (const b of bungkus(ctx, pesan, W - 160).slice(0, 9)) { ctx.fillText(b, 80, y); y += 62; }
        ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.font = font(40, 500); ctx.fillText(`— ${pengirim}`, 80, H - 140);
        setUrl(c.toDataURL('image/png'));
    }, [tema, judul, nama, pesan, pengirim]);
    const bagikan = async () => {
        const blob = await (await fetch(url)).blob(); const file = new File([blob], `kartu-${(n.panggilan || n.nama).replace(/\s+/g, '-')}.png`, { type: 'image/png' });
        if ((navigator as any).canShare?.({ files: [file] })) { try { await (navigator as any).share({ files: [file], text: pesan }); return; } catch { /* dibatalkan */ } }
        const a = document.createElement('a'); a.href = url; a.download = file.name; a.click();
    };
    const keChat = async () => {
        if (!onKirim || !kanvas.current) return;
        setKirim('kirim');
        try { await onKirim(kanvas.current.toDataURL('image/jpeg', 0.9), pesan); setKirim('ok'); } catch (e: any) { setKirim(String(e?.message || e)); }
    };
    return (
        <Lembar lebar judul="Kartu ucapan" onTutup={onTutup} kaki={<><a className="btn" href={url} download={`kartu-${n.nama.replace(/\s+/g, '-')}.png`}><Ikon n="arrow-down" /> Unduh</a>{onKirim
            ? <button className="btn primary" disabled={kirim === 'kirim'} onClick={() => void keChat()}><Ikon n="send" /> {kirim === 'kirim' ? 'Memasukkan…' : 'Kirim ke chat ini'}</button>
            : <button className="btn primary" onClick={() => void bagikan()}><Ikon n="upload" /> Bagikan ke WhatsApp</button>}</>}>
            <div className="cr-kartu-ucap">
                <div className="cr-kartu-pratinjau">{url && <img src={url} alt="Pratinjau kartu ucapan" />}</div>
                <div className="cr-form">
                    <div className="cr-f lebar"><span>Tema</span><div className="cr-chip kecil">{(Object.keys(TEMA) as Tema[]).map((k) => <button key={k} className={tema === k ? 'on' : ''} onClick={() => setTema(k)}>{TEMA[k].judul}</button>)}</div></div>
                    <label className="cr-f lebar"><span>Judul</span><input className="input" value={judul} onChange={(e) => setJudul(e.target.value)} /></label>
                    <label className="cr-f lebar"><span>Untuk</span><input className="input" value={nama} onChange={(e) => setNama(e.target.value)} /></label>
                    <label className="cr-f lebar"><span>Pesan</span><textarea className="textarea" rows={4} value={pesan} onChange={(e) => setPesan(e.target.value)} /></label>
                    <label className="cr-f lebar"><span>Dari</span><input className="input" value={pengirim} onChange={(e) => setPengirim(e.target.value)} /></label>
                    {onKirim ? <p className="cr-redup lebar">Kartu dikirim sebagai gambar ke chat ini, dengan pesan di atas sebagai keterangan. Terkirim setelah Bapak menekan tombolnya.</p>
                        : <p className="cr-redup lebar">Kartu dibuat di perangkat ini. "Bagikan" membuka WhatsApp di HP (di laptop, kartu diunduh).</p>}
                    {kirim === 'ok' && <p className="cr-catatan-kecil lebar"><Ikon n="circle-check" /> Kartu masuk antrean kirim. Lihat di chat.</p>}
                    {kirim && kirim !== 'ok' && kirim !== 'kirim' && <div className="error lebar">{kirim}</div>}
                </div>
            </div>
        </Lembar>
    );
}
export type { Tema };
