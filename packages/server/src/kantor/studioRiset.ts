/**
 * Riset konten: radar niche Instagram (lewat Agen Studio di komputer Pak Rico), Bank pola, rekomendasi ide.
 * Metode: niche-radar (github.com/anuragn091/claude-instagram-niche-research, MIT) untuk radar & tren,
 * viral-outliers (github.com/w-avw/instagram-viral-reels-research-claude-skill, MIT) — metode Ava Yuergens (@personalbrandlaunch) —
 * untuk menyaring video viral, membedah naskahnya, dan menulis versi sendiri.
 */
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import type { Express, RequestHandler, Request } from 'express';

export interface Pola {
    id: string; kode: string; akun: string; link: string; views: number; follower: number; kali: number; rasio: number; kelas: 'viral' | 'naik'; tgl: string; durasi: number;
    nama: string; struktur: string; hookVerbal: string; hookTulisan: string; hookVisual: string; format: string; rumus: string; langkah: string[];
    kenapa: string; tidakBolehDiubah: string; cocok: 'wajah' | 'animasi' | 'keduanya'; bisaDibuat: boolean; alasanTolak?: string; topik: string;
    transkrip: Array<{ dari: number; teks: string }>; terpotong: boolean | null; caption: string; captionRumus: string;
    frame: { tugas: string; n: number } | null; status: 'aktif' | 'ditolak'; dipakai: number; at: number
}
export interface Ide { id: string; judul: string; alasan: string; polaId?: string; acuan: string[]; format: string; gaya: 'wajah' | 'animasi'; topik: string; at: number; dipakai?: boolean }
interface Radar { at: number; kataKunci: string[]; kreator: Array<{ user: string; follower: number; reels: number; median: number; nama: string }>; reels: any[]; jumlahPostingan: number }
interface RisetAkun { radar: Radar | null; pola: Pola[]; ide: Ide[]; otomatis: boolean; ideAt?: number }

type StudioApi = {
    pekerjaPc: () => Array<{ id: string; nama: string; online: boolean; sibuk: boolean; alat: Record<string, any>; versi: string }>;
    antreTugas: (jenis: string, pekerja: string, akun: string, data: any) => { id: string; status: string };
    tugas: (akun: string) => any[]; dirTugas: (id: string) => string;
    daftarPenangan: (jenis: string, fn: (t: any, hasil: any) => Promise<void> | void) => void;
};
export interface DepsRiset {
    app: Express; requireToken: RequestHandler; dataDir: string; studio: StudioApi;
    profil: (akun: string) => { nama: string; topik: string; audiens: string; tujuan: string; bahasa: string; niche: string; pilar: string[]; judulMendatang: string[] };
    semuaAkun: () => string[];
    /** AI tim sosmed; berat = boleh riset web (otak Claude) */
    kerja: (judul: string, prompt: string, berat?: boolean) => Promise<string>;
    /** model visi (baca teks di layar dari frame); boleh tidak ada */
    lihat?: (prompt: string, gambar: Array<{ mime: string; data: Buffer }>) => Promise<string>;
    kabari: (t: string) => Promise<any>;
}

const gid = () => crypto.randomBytes(5).toString('hex');
const teks = (x: any, n: number) => String(x ?? '').replace(/\r/g, '').trim().slice(0, n);
const satu = (x: any, n: number) => teks(x, n).replace(/\s+/g, ' ');
function json(raw: string): any { const a = (raw || '').indexOf('{'), b = (raw || '').lastIndexOf('}'); if (a < 0 || b <= a) return null; try { return JSON.parse(raw.slice(a, b + 1)); } catch { return null; } }
const rb = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(1).replace('.0', '')} jt` : n >= 1e3 ? `${Math.round(n / 1e3)} rb` : String(n));

/** Struktur & hook dari metode Ava Yuergens (dipakai untuk label pola). */
const STRUKTUR = ["Hero's Journey", 'About Me', 'The Lesson', 'Big Goal/Dream', 'Challenge to Victory', 'The Breakthrough', '3 Levels', '2 People', 'X vs X', 'Action-Result', 'Did You Know',
    'Tip/Hack', 'Myth', 'Viral Video Reaction', 'Step-By-Step', 'Common Mistake', 'Authority', 'Selling'];
const HOOK = ['Shock', 'Comprehensive', 'Common Mistake', 'Comparison', 'Question', 'Negative', 'Tutorial'];
const HOOK_VISUAL = ['Clone', 'Prop', 'Jump cuts', 'Comparison', 'Random mic', 'Teks besar', 'Tidak ada'];

export function pasangStudioRiset(d: DepsRiset) {
    const { app, requireToken, studio } = d;
    const file = (akun: string) => path.join(d.dataDir, `sosmed-riset-${akun.replace(/[^\w-]/g, '')}.json`);
    const cache = new Map<string, RisetAkun>();
    const baca = (akun: string): RisetAkun => {
        if (!cache.has(akun)) { let x: RisetAkun = { radar: null, pola: [], ide: [], otomatis: false }; try { x = { ...x, ...JSON.parse(fs.readFileSync(file(akun), 'utf8')) }; } catch { /* baru */ } cache.set(akun, x); }
        return cache.get(akun)!;
    };
    const simpan = (akun: string) => { try { fs.writeFileSync(file(akun) + '.tmp', JSON.stringify(baca(akun))); fs.renameSync(file(akun) + '.tmp', file(akun)); } catch (e: any) { console.warn('[Riset] simpan:', e?.message || e); } };
    const r = (fn: (req: Request) => any): RequestHandler => async (req, res) => { try { res.json({ ok: true, ...((await fn(req)) || {}) }); } catch (e: any) { res.status(400).json({ ok: false, error: String(e?.message || e) }); } };
    const pcRiset = () => studio.pekerjaPc().filter((w) => w.alat?.ig);

    /* ── Kata kunci radar dari profil & strategi akun ── */
    async function kataKunci(akun: string): Promise<string[]> {
        const p = d.profil(akun);
        const raw = await d.kerja(`Kata kunci radar Instagram: ${p.nama}`, [
            'Susun 18 kata kunci PENCARIAN Instagram untuk menemukan kreator & reels di niche ini.',
            `NICHE: ${p.niche || p.topik} | PENONTON: ${p.audiens} | TUJUAN: ${p.tujuan} | BAHASA AKUN: ${p.bahasa}`, p.pilar.length ? `PILAR: ${p.pilar.join(', ')}` : '',
            'Pakai kata yang DIKETIK penonton, bukan istilah industri. 12 kata kunci lokal (bahasa Indonesia, termasuk bahasa gaul yang umum) dan 6 internasional (bahasa Inggris).',
            'Campur 7 sudut: masalah penonton, hasil yang diinginkan, kategori/topik, cara/tutorial, kesalahan/mitos, perbandingan, istilah tren. 1–4 kata per kata kunci.',
            'Keluarkan JSON saja: {"lokal":["…"],"internasional":["…"]}'].filter(Boolean).join('\n'));
        const j = json(raw) || {};
        const kk = [...(j.lokal || []), ...(j.internasional || [])].map((x: any) => satu(x, 40)).filter(Boolean);
        if (kk.length < 4) throw new Error('Kata kunci radar tidak terbaca dari AI.');
        return [...new Set(kk)].slice(0, 20);
    }
    async function mulaiRadar(akun: string, pekerja?: string) {
        const pc = pcRiset(); const w = pc.find((x) => x.id === pekerja) || pc.find((x) => x.online && !x.sibuk) || pc[0];
        if (!w) throw new Error('Belum ada komputer dengan akun IG riset. Pasang Agen Studio di laptop lalu tekan "Sambungkan akun riset".');
        const x = baca(akun);
        const kk = await kataKunci(akun);
        const t = studio.antreTugas('radar', w.id, akun, { kataKunci: kk, maksKreator: 35, bedah: 8, sudah: x.pola.map((p) => p.kode) });
        x.otomatis = true; simpan(akun);
        return { tugas: t, komputer: w.nama, online: w.online };
    }

    /* ── Bedah satu video → kartu pola ── */
    async function bacaLayar(tugas: string, kode: string): Promise<string> {
        if (!d.lihat) return '';
        const g: Array<{ mime: string; data: Buffer }> = [];
        for (let i = 0; i < 6; i++) { try { g.push({ mime: 'image/jpeg', data: fs.readFileSync(path.join(studio.dirTugas(tugas), `${kode}-${i}.jpg`)) }); } catch { /* */ } }
        if (!g.length) return '';
        try {
            return await d.lihat(['Ini 6 frame berurutan dari satu video Reels (frame 1 = detik pertama).',
                'Tulis singkat: (1) TEKS DI LAYAR per frame persis seperti tertulis, (2) FORMAT video: talking head / faceless b-roll + teks / rekaman layar / grafis-poster / meme / skit / podcast / animasi, (3) HOOK VISUAL di frame 1 (prop, jump cut, perbandingan, teks besar, dll.), (4) siapa yang tampil & di mana. Jangan menebak yang tidak terlihat.'].join('\n'), g.slice(0, 4));
        } catch (e: any) { console.warn('[Riset] baca layar:', e?.message || e); return ''; }
    }
    async function bedahJadiPola(akun: string, tugas: string, b: any): Promise<Pola | null> {
        const p = d.profil(akun);
        const layar = await bacaLayar(tugas, b.code);
        const tr = (b.transkrip || []).map((x: any) => `[${Number(x.dari).toFixed(1).padStart(5)}s] ${x.teks}`).join('\n');
        const raw = await d.kerja(`Bedah video viral @${b.user}`, [
            'Kamu membedah satu video Reels yang terbukti viral menjadi POLA yang bisa ditiru, memakai metode outlier Ava Yuergens.',
            `METRIK: ${rb(b.views)} views · ${rb(b.follower)} follower (${b.rasio}× follower) · ${b.kali}× median kreator · ${b.durasi || '?'} detik · kelas ${b.kelas} · ${b.likes} suka · ${b.komentar} komentar${b.bagikan != null ? ` · ${b.bagikan} dibagikan` : ''}`,
            `TRANSKRIP SUARA (bisa kosong kalau videonya tanpa bicara):\n${tr || '(tidak ada ucapan terdeteksi)'}`,
            b.terpotong ? 'PERINGATAN: transkrip mulai setelah detik 2 — kalimat pembuka mungkin tidak terekam; hook diambil dari teks layar bila ada.' : '',
            layar ? `YANG TERLIHAT DI LAYAR (dari frame):\n${layar}` : 'TEKS DI LAYAR: tidak terbaca (tidak ada model visi).',
            `CAPTION ASLI:\n${teks(b.captionLengkap || b.caption, 1500)}`, '',
            'ATURAN:',
            '- Caption BUKAN naskah. Naskah = ucapan (transkrip) + teks di layar. Kalau ucapan & teks layar kosong, tulis apa adanya.',
            `- "struktur": pilih SATU dari [${STRUKTUR.join(', ')}] HANYA kalau tiap langkahnya bisa ditunjuk di transkrip/teks layar; kalau tidak, tulis "Tidak berlabel".`,
            `- "hookVerbal" (kalimat pembuka yang diucapkan), "hookTulisan" (teks di layar detik pertama), "hookVisual" (satu dari: ${HOOK_VISUAL.join(', ')}), "jenisHook" (satu dari: ${HOOK.join(', ')}).`,
            '- "rumus": kerangka isian dengan ___ untuk bagian yang diganti, mis. "Gaji ___ tapi tabungan nol? Ini ___ kesalahannya. Pertama ___." "langkah": daftar langkah rumus berurutan (satu langkah = satu kalimat di versi kita).',
            '- "kenapa": kenapa video ini berhasil — tunjuk detik/kalimat yang membawanya. "tidakBolehDiubah": 1–2 hal yang merusak pola kalau dihilangkan.',
            '- "captionRumus": bagaimana caption-nya disusun & tugasnya (CTA saja / judul / detail / iklan / seri).',
            `- "bisaDibuat": false kalau tidak bisa dibuat sendiri di kamar < 1 jam (animasi 3D, produksi besar, meme tanpa nilai, ulasan barang orang lain) ATAU tidak cocok dengan niche akun kita: ${p.niche || p.topik}. Isi "alasanTolak".`,
            '- "cocok": "wajah" (perlu orang bicara ke kamera), "animasi" (bisa teks/animasi/suara AI), atau "keduanya".',
            '- "nama": nama pola singkat dalam bahasa Indonesia (≤6 kata), mis. "Kesalahan umum + angka gaji". "topik": topik videonya (≤8 kata).',
            '- Jangan mengarang isi yang tidak ada di transkrip/teks layar.',
            'Keluarkan JSON saja: {"nama":"…","struktur":"…","jenisHook":"…","hookVerbal":"…","hookTulisan":"…","hookVisual":"…","format":"…","rumus":"…","langkah":["…"],"kenapa":"…","tidakBolehDiubah":"…","captionRumus":"…","cocok":"keduanya","bisaDibuat":true,"alasanTolak":"","topik":"…"}'
        ].filter(Boolean).join('\n'));
        const j = json(raw); if (!j || !satu(j.rumus, 10)) return null;
        return {
            id: gid(), kode: b.code, akun: b.user, link: `https://www.instagram.com/reel/${b.code}/`, views: b.views, follower: b.follower, kali: b.kali, rasio: b.rasio, kelas: b.kelas, tgl: b.tgl, durasi: b.durasi || 0,
            nama: satu(j.nama, 60) || satu(j.struktur, 60), struktur: [satu(j.struktur, 40), satu(j.jenisHook, 30)].filter(Boolean).join(' · '), hookVerbal: satu(j.hookVerbal, 240), hookTulisan: satu(j.hookTulisan, 160), hookVisual: satu(j.hookVisual, 40),
            format: satu(j.format, 80), rumus: teks(j.rumus, 600), langkah: (Array.isArray(j.langkah) ? j.langkah : []).map((x: any) => satu(x, 200)).filter(Boolean).slice(0, 10),
            kenapa: teks(j.kenapa, 500), tidakBolehDiubah: teks(j.tidakBolehDiubah, 300), cocok: ['wajah', 'animasi', 'keduanya'].includes(j.cocok) ? j.cocok : 'keduanya',
            bisaDibuat: j.bisaDibuat !== false, alasanTolak: satu(j.alasanTolak, 200) || undefined, topik: satu(j.topik, 80),
            transkrip: (b.transkrip || []).slice(0, 80), terpotong: b.terpotong ?? null, caption: teks(b.captionLengkap || b.caption, 2200), captionRumus: teks(j.captionRumus, 300),
            frame: { tugas, n: 6 }, status: j.bisaDibuat === false ? 'ditolak' : 'aktif', dipakai: 0, at: Date.now()
        };
    }

    /* ── Rekomendasi ide dari radar + Bank pola ── */
    async function buatIde(akun: string) {
        const x = baca(akun), p = d.profil(akun);
        const pola = x.pola.filter((y) => y.status === 'aktif').slice(-30);
        const reels = (x.radar?.reels || []).slice(0, 30);
        if (!pola.length && !reels.length) throw new Error('Belum ada hasil radar. Jalankan radar dulu.');
        const raw = await d.kerja(`Rekomendasi ide konten: ${p.nama}`, [
            `Kamu kepala konten akun Instagram. NICHE: ${p.niche || p.topik} | PENONTON: ${p.audiens} | TUJUAN: ${p.tujuan}${p.pilar.length ? ` | PILAR: ${p.pilar.join(', ')}` : ''}`,
            'Buat 12 ide konten video yang SPESIFIK untuk akun ini, berdasarkan bukti di bawah (video yang terbukti viral di niche & pola yang sudah dibedah).',
            `POLA TERBUKTI (id · nama · rumus · cocok):\n${pola.map((y) => `${y.id} · ${y.nama} · ${y.rumus} · ${y.cocok} · ${rb(y.views)} views`).join('\n') || '(belum ada)'}`,
            `VIDEO VIRAL & NAIK DI NICHE (kode · @akun · views · ×median · caption):\n${reels.map((y: any) => `${y.code} · @${y.user} · ${rb(y.views)} · ${y.kali}× · ${satu(y.caption, 120)}`).join('\n') || '(belum ada)'}`,
            p.judulMendatang.length ? `SUDAH ADA DI KALENDER (jangan diulang):\n${p.judulMendatang.slice(0, 30).join('\n')}` : '',
            'ATURAN: tiap ide memakai satu pola (isi "polaId") dan menyebut 1–3 kode video acuan ("acuan"). Variasikan pola — maks 2 ide per pola. Judul ≤ 80 huruf, sudah berbentuk sudut konten yang jelas.',
            'Jangan menjanjikan angka/fakta yang belum pasti; untuk keuangan/investasi: edukasi, bukan ajakan membeli produk/saham tertentu.',
            '"gaya": "wajah" kalau butuh orang bicara ke kamera, "animasi" kalau bisa dengan teks/animasi/suara AI. "alasan": 1 kalimat kenapa ide ini berpeluang (sebut buktinya).',
            'Keluarkan JSON saja: {"ide":[{"judul":"…","alasan":"…","polaId":"…","acuan":["kode"],"gaya":"animasi","topik":"…"}]}'
        ].filter(Boolean).join('\n'));
        const j = json(raw) || {};
        const sahPola = new Set(pola.map((y) => y.id)), sahKode = new Set([...reels.map((y: any) => y.code), ...pola.map((y) => y.kode)]);
        const baru: Ide[] = (Array.isArray(j.ide) ? j.ide : []).slice(0, 15).map((y: any) => ({
            id: gid(), judul: satu(y?.judul, 90), alasan: satu(y?.alasan, 240), polaId: sahPola.has(String(y?.polaId)) ? String(y.polaId) : undefined,
            acuan: (Array.isArray(y?.acuan) ? y.acuan : []).map(String).filter((k: string) => sahKode.has(k)).slice(0, 3), format: 'reel', gaya: y?.gaya === 'wajah' ? 'wajah' : 'animasi', topik: satu(y?.topik, 60), at: Date.now()
        })).filter((y: Ide) => y.judul);
        if (!baru.length) throw new Error('Ide dari AI tidak terbaca.');
        x.ide = [...baru, ...x.ide.filter((y) => !y.dipakai).slice(0, 12)].slice(0, 30); x.ideAt = Date.now(); simpan(akun);
        return baru;
    }

    /* ── Hasil tugas dari Agen Studio ── */
    studio.daftarPenangan('ig-masuk', async (_t, h) => { d.kabari(`🔎 Akun IG riset${h?.user ? ` @${h.user}` : ''} tersambung di komputer. Radar niche siap dijalankan dari Konten → Bank pola.`).catch(() => {}); });
    studio.daftarPenangan('radar', async (t, h) => {
        const akun = t.akun, x = baca(akun);
        x.radar = { at: Date.now(), kataKunci: h.kataKunci || [], kreator: (h.kreator || []).slice(0, 60), reels: (h.reels || []).slice(0, 120), jumlahPostingan: h.jumlahPostingan || 0 };
        simpan(akun);
        let n = 0;
        for (const b of h.bedah || []) {
            if (x.pola.some((p) => p.kode === b.code)) continue;
            try { const p = await bedahJadiPola(akun, t.id, b); if (p) { x.pola = [p, ...x.pola].slice(0, 200); n++; simpan(akun); } } catch (e: any) { console.warn('[Riset] bedah', b.code, e?.message || e); }
        }
        try { await buatIde(akun); } catch (e: any) { console.warn('[Riset] ide:', e?.message || e); }
        const viral = (h.reels || []).filter((y: any) => y.kelas === 'viral').length;
        d.kabari(`🔎 Radar niche selesai (${d.profil(akun).nama}): ${(h.kreator || []).length} kreator dibaca, ${viral} video viral, ${n} pola baru masuk Bank pola, ide konten baru siap dipilih.`).catch(() => {});
    });
    studio.daftarPenangan('radar:gagal', async (t) => { d.kabari(`⚠️ Radar niche gagal (${d.profil(t.akun).nama}): ${t.galat || ''}`).catch(() => {}); });

    /* ── Rute ── */
    app.get('/api/kantor/riset', requireToken, r((req) => {
        const akun = String(req.query.akun || 'utama'), x = baca(akun);
        return {
            radar: x.radar ? { ...x.radar, reels: x.radar.reels.slice(0, 60) } : null, pola: x.pola, ide: x.ide, otomatis: x.otomatis,
            komputer: studio.pekerjaPc().map((w) => ({ id: w.id, nama: w.nama, online: w.online, sibuk: w.sibuk, ig: String(w.alat?.ig || ''), versi: w.versi })),
            tugas: [...studio.tugas(akun), ...studio.tugas('*')].sort((a: any, b: any) => b.dibuat - a.dibuat).slice(0, 6)
        };
    }));
    app.post('/api/kantor/riset/akun-riset', requireToken, r((req) => {
        const w = studio.pekerjaPc().find((x) => x.id === String(req.body?.pekerja || '')) || studio.pekerjaPc().find((x) => x.online);
        if (!w) throw new Error('Belum ada komputer dengan Agen Studio yang menyala.');
        const v = w.versi.split('.').map(Number); if (w.versi && (v[0] < 1 || (v[0] === 1 && (v[1] || 0) < 2))) throw new Error(`Agen Studio di ${w.nama} masih versi lama (${w.versi}); tunggu ±1 menit sampai memperbarui diri.`);
        return { tugas: studio.antreTugas('ig-masuk', w.id, '*', {}) };
    }));
    app.post('/api/kantor/riset/radar', requireToken, r(async (req) => mulaiRadar(String(req.body?.akun || 'utama'), req.body?.pekerja)));
    app.post('/api/kantor/riset/ide', requireToken, r(async (req) => ({ ide: await buatIde(String(req.body?.akun || 'utama')) })));
    app.post('/api/kantor/riset/pola/:id', requireToken, r((req) => {
        const akun = String(req.body?.akun || 'utama'), x = baca(akun), p = x.pola.find((y) => y.id === String(req.params.id));
        if (!p) throw new Error('Pola tidak ditemukan.');
        const aksi = String(req.body?.aksi || '');
        if (aksi === 'hapus') x.pola = x.pola.filter((y) => y !== p);
        else if (aksi === 'tolak') p.status = 'ditolak';
        else if (aksi === 'aktifkan') p.status = 'aktif';
        simpan(akun); return {};
    }));
    app.post('/api/kantor/riset/ide/:id/hapus', requireToken, r((req) => { const akun = String(req.body?.akun || 'utama'), x = baca(akun); x.ide = x.ide.filter((y) => y.id !== String(req.params.id)); simpan(akun); return {}; }));
    app.get('/api/kantor/riset/frame/:tugas/:nama', requireToken, (req, res) => {
        const f = path.join(studio.dirTugas(String(req.params.tugas).replace(/[^\w-]/g, '')), String(req.params.nama).replace(/[^\w.-]/g, ''));
        if (!/\.jpg$/.test(f) || !fs.existsSync(f)) { res.status(404).end(); return; }
        res.setHeader('Cache-Control', 'private, max-age=86400'); res.type('image/jpeg').sendFile(f);
    });

    // Radar mingguan otomatis (setelah pernah dijalankan sekali): saat komputer riset menyala & tidak sibuk.
    setInterval(() => {
        for (const akun of d.semuaAkun()) {
            const x = baca(akun);
            if (!x.otomatis || (x.radar && Date.now() - x.radar.at < 7 * 86400_000)) continue;
            if (studio.tugas(akun).some((t: any) => t.jenis === 'radar' && (['antre', 'jalan'].includes(t.status) || Date.now() - t.dibuat < 12 * 3600_000))) continue;
            if (!pcRiset().some((w) => w.online && !w.sibuk)) continue;
            mulaiRadar(akun).catch((e) => console.warn('[Riset] radar otomatis:', e?.message || e));
        }
    }, 30 * 60_000).unref();

    return {
        /** Bagian prompt naskah: pola terbukti yang wajib dipakai + aturan penulisan (metode Ava Yuergens). */
        bagianPola(akun: string, polaId?: string, gaya?: string): { teks: string; ada: boolean } {
            const x = baca(akun);
            const aktif = x.pola.filter((y) => y.status === 'aktif' && (!gaya || y.cocok === 'keduanya' || y.cocok === gaya));
            const pilih = polaId ? x.pola.filter((y) => y.id === polaId) : aktif.slice(0, 12);
            if (!pilih.length) return { teks: '', ada: false };
            return {
                ada: true,
                teks: ['POLA KONTEN TERBUKTI VIRAL (dari Bank pola akun ini — hasil bedah video nyata):',
                    ...pilih.map((y) => `[${y.id}] ${y.nama} (${y.struktur}) — ${rb(y.views)} views, ${y.rasio}× follower\n  hook: "${y.hookVerbal || y.hookTulisan}" | rumus: ${y.rumus}\n  langkah: ${y.langkah.map((l, i) => `${i + 1}) ${l}`).join(' ')}\n  tidak boleh diubah: ${y.tidakBolehDiubah}`),
                    polaId ? 'WAJIB memakai pola di atas.' : 'PILIH SATU pola yang paling cocok dengan ide ini dan tulis id-nya di "polaId".',
                    'ATURAN MENULIS DENGAN POLA: rumusnya literal — yang diganti hanya bagian ___. Satu langkah rumus = satu kalimat (lebih banyak kalimat dari langkah = ada isi tambahan yang harus dibuang). Buka dengan hook versi kita dari pola itu. Nilai/isi adalah milik akun ini, bentuknya dari pola.',
                    'Jangan memakai istilah teknis yang tidak dipakai penonton. Jangan mengarang kalimat/klaim/angka: yang belum pasti tulis "(PERLU DIKONFIRMASI)".'].join('\n')
            };
        },
        namaPola(akun: string, id: string) { const p = baca(akun).pola.find((y) => y.id === id); return p ? { id: p.id, nama: p.nama } : null; },
        tandaiPola(akun: string, id: string) { const p = baca(akun).pola.find((y) => y.id === id); if (p) { p.dipakai++; simpan(akun); } },
        tandaiIde(akun: string, id: string) { const i = baca(akun).ide.find((y) => y.id === id); if (i) { i.dipakai = true; simpan(akun); } return i || null; },
        ide: (akun: string) => baca(akun).ide.filter((y) => !y.dipakai)
    };
}
