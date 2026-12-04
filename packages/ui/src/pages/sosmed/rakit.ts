/**
 * Render di perangkat yang sedang dipakai (seperti CapCut): VPS menyiapkan suara & subtitle,
 * lalu browser ini merakit videonya (Remotion web renderer) dan mengirim MP4 ke kantor.
 * Berjalan di tingkat modul — tetap jalan walau Bapak pindah halaman, selama aplikasi terbuka.
 */
import { apiPost, serverBase, tokenLogin, apiBlob } from '../../kantor/connection';

const API = '/api/kantor/studio-video';
const LS_ID = 'kantor:perangkat-id';

export function idPerangkat(): string {
    try {
        let id = localStorage.getItem(LS_ID);
        if (!id) { id = Math.random().toString(36).slice(2) + Date.now().toString(36); localStorage.setItem(LS_ID, id); }
        return id;
    } catch { return 'sesi-' + Math.random().toString(36).slice(2); }
}
export function namaPerangkat(): string {
    const ua = navigator.userAgent;
    const jenis = /iPhone|Android.+Mobile|Mobile/.test(ua) ? 'HP' : /iPad|Tablet|Android/.test(ua) ? 'Tablet' : 'Laptop/PC';
    const br = /Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'browser';
    return `${jenis} (${br})`;
}

/** Agen Studio menyala di komputer ini? (penanda lokal 127.0.0.1:47321) */
export async function agenDiSini(): Promise<string | null> {
    try {
        const c = new AbortController(); const t = setTimeout(() => c.abort(), 800);
        const r = await fetch('http://127.0.0.1:47321/halo', { signal: c.signal }); clearTimeout(t);
        const j = await r.json(); return j?.agen === 'studio' && j.id ? String(j.id) : null;
    } catch { return null; }
}

/** Bisakah browser ini merakit video ukuran ini? */
export async function bisaRakit(w: number, h: number): Promise<boolean> {
    try {
        if (typeof (window as any).VideoEncoder === 'undefined') return false;
        const { canRenderMediaOnWeb } = await import('@remotion/web-renderer');
        const r = await canRenderMediaOnWeb({ width: w, height: h, container: 'mp4' });
        if (r.canRender) return true;
        const r2 = await canRenderMediaOnWeb({ width: w, height: h, container: 'webm' });
        return r2.canRender;
    } catch { return false; }
}

type Status = { persen: number; langkah: string };
const aktif = new Map<string, Status>();
const pendengar = new Set<() => void>();
export function statusRakit(id: string) { return aktif.get(id) || null; }
export function dengarRakit(fn: () => void) { pendengar.add(fn); return () => { pendengar.delete(fn); }; }
const kabar = () => pendengar.forEach((f) => f());

const absolut = (u: string) => (u && u.startsWith('/') ? `${serverBase()}${u}` : u);
function propsAbsolut(p: any) {
    return {
        ...p,
        tema: { ...p.tema, fontUrl: absolut(p.tema?.fontUrl || '') },
        adegan: (p.adegan || []).map((a: any) => ({ ...a, gambar: (a.gambar || []).map((g: any) => ({ ...g, media: { ...g.media, url: absolut(g.media.url) } })) })),
        suara: p.suara ? { url: absolut(p.suara.url) } : null,
        rekaman: p.rekaman ? { url: absolut(p.rekaman.url) } : null,
        musik: p.musik ? { ...p.musik, url: absolut(p.musik.url) } : null,
        sfx: (p.sfx || []).map((s: any) => ({ ...s, url: absolut(s.url) }))
    };
}
async function ambilProyek(akun: string, kontenId: string, id: string): Promise<any | null> {
    const b = await apiBlob(`${API}?akun=${encodeURIComponent(akun)}&konten=${encodeURIComponent(kontenId)}`);
    const j = JSON.parse(await b.text());
    return (j.proyek || []).find((x: any) => x.id === id) || null;
}
const tidur = (ms: number) => new Promise((r) => setTimeout(r, ms));

function kirimVideo(id: string, blob: Blob, nama: string, onPct: (n: number) => void): Promise<void> {
    return new Promise((ok, gagal) => {
        const xhr = new XMLHttpRequest();
        const jenis = blob.type.includes('webm') ? 'webm' : 'mp4';
        xhr.open('POST', `${serverBase()}${API}/${id}/rakit/hasil?browser=${encodeURIComponent(idPerangkat())}&nama=${encodeURIComponent(nama)}&jenis=${jenis}`);
        xhr.setRequestHeader('Authorization', `Bearer ${tokenLogin()}`); xhr.setRequestHeader('Content-Type', 'application/octet-stream');
        xhr.upload.onprogress = (e) => { if (e.lengthComputable) onPct(e.loaded / e.total); };
        xhr.onload = () => { let j: any = {}; try { j = JSON.parse(xhr.responseText); } catch { /* */ } if (xhr.status < 300) ok(); else gagal(new Error(j.error || `HTTP ${xhr.status}`)); };
        xhr.onerror = () => gagal(new Error('Koneksi terputus saat mengirim video')); xhr.send(blob);
    });
}

/**
 * Mulai memantau render milik perangkat ini: tunggu bahan dari VPS, rakit, kirim.
 * Aman dipanggil berkali-kali (satu proses per proyek).
 */
export function pantauRakit(akun: string, kontenId: string, id: string, judul: string, selesai?: (ok: boolean, pesan: string) => void) {
    if (aktif.has(id)) return;
    const set = (persen: number, langkah: string) => { aktif.set(id, { persen, langkah }); kabar(); };
    set(5, 'Menyiapkan suara & subtitle di server');
    let kunci: any = null;
    (async () => {
        try {
            // 1) Tunggu VPS menyiapkan suara & subtitle.
            let p: any = null;
            for (let i = 0; i < 400; i++) {
                p = await ambilProyek(akun, kontenId, id).catch(() => null);
                const r = p?.render;
                if (!r || r.cara !== 'browser' || r.browser !== idPerangkat() || ['selesai', 'gagal', 'batal'].includes(r.status)) { aktif.delete(id); kabar(); return; }
                if (r.tahap === 'rakit' && r.bahan) break;
                set(Math.max(5, r.persen || 0), r.langkah || 'Menyiapkan suara & subtitle');
                await tidur(3000);
            }
            const props = propsAbsolut(p.render.bahan);
            // 2) Rakit di perangkat ini.
            try { kunci = await (navigator as any).wakeLock?.request('screen'); } catch { /* tidak didukung */ }
            set(40, 'Merakit video di perangkat ini');
            const [{ renderMediaOnWeb, canRenderMediaOnWeb }, { VideoKonten, lamaFrame, UKURAN }] = await Promise.all([import('@remotion/web-renderer'), import('@agent-office/studio-video')]);
            const u = UKURAN[props.rasio as keyof typeof UKURAN] || UKURAN['9:16'];
            const mp4 = (await canRenderMediaOnWeb({ width: u.w, height: u.h, container: 'mp4' })).canRender;
            const ctrl = new AbortController();
            let terakhir = 0, persen = 40;
            const lapor = async (langkah: string) => {
                const j = await apiPost<{ batal: boolean }>(`${API}/${id}/rakit/progres`, { browser: idPerangkat(), persen: Math.round(persen), langkah }).catch(() => ({ batal: false }));
                if (j.batal) ctrl.abort();
            };
            const hasil = await renderMediaOnWeb({
                composition: { component: VideoKonten as any, durationInFrames: lamaFrame(props), fps: props.fps || 30, width: u.w, height: u.h, id: 'Konten' },
                inputProps: props, container: mp4 ? 'mp4' : 'webm', signal: ctrl.signal, licenseKey: 'free-license',
                onProgress: (x: any) => {
                    persen = 40 + x.progress * 52; const langkah = `Merakit video ${Math.round(x.progress * 100)}%`;
                    set(persen, langkah);
                    if (Date.now() - terakhir > 3000) { terakhir = Date.now(); lapor(langkah); }
                }
            } as any);
            if (ctrl.signal.aborted) throw new Error('DIBATALKAN');
            const blob = await hasil.getBlob();
            // 3) Kirim ke kantor (diperiksa & disamakan kerasnya suara di server).
            persen = 93; set(93, 'Mengirim video ke kantor'); await lapor('Mengirim video ke kantor');
            await kirimVideo(id, blob, judul, (x) => set(93 + x * 4, `Mengirim video ${Math.round(x * 100)}%`));
            aktif.delete(id); kabar();
            selesai?.(true, `Video "${judul}" selesai dirakit di perangkat ini dan masuk konten (Siap tinjau).`);
        } catch (e: any) {
            const m = String(e?.message || e);
            aktif.delete(id); kabar();
            if (m === 'DIBATALKAN' || /abort/i.test(m)) { selesai?.(false, 'Render dibatalkan.'); return; }
            await apiPost(`${API}/${id}/rakit/gagal`, { browser: idPerangkat(), galat: m.slice(0, 180) }).catch(() => undefined);
            selesai?.(false, `Perangkat ini gagal merakit (${m.slice(0, 80)}). Dialihkan otomatis ke render cadangan.`);
        } finally { try { await kunci?.release(); } catch { /* */ } }
    })();
}
