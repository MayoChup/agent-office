/**
 * Fitur ala Hermes Agent untuk chat kantor (dipasang dari index.ts lewat pasangHermesPlus):
 *  1. Belajar sendiri: usulan skill otomatis setelah tugas berat (Bapak menyetujui), pemakaian skill, skill basi → arsip.
 *  2. Ingatan yang bisa diatur (MEMORY.md / USER.md milik Hermes) + "Ingat ini" + ringkasan sesi otomatis yang bisa dicari
 *     dan diselipkan ke prompt saat relevan, plus usulan ingatan berkala (nudge).
 *  3. Jadwal tugas dengan bahasa biasa untuk AI mana pun (kantor yang menjalankan, hasil masuk chat AI itu).
 *  4. Target jangka panjang per AI: dilaporkan berkala, progres tercatat.
 *  5. Perintah garis miring (/baru, /ulang, /jadwal …).
 *  6. Suara → teks (Groq Whisper / Gemini) untuk pesan suara.
 *  7. Cadangan berkas: file di Berkas yang diubah AI dicadangkan otomatis dan bisa dikembalikan.
 * Batas: folder "Pribadi/" di Berkas tidak pernah dibaca/dicadangkan. Ingatan menolak PIN/password/nomor kartu/rekening.
 */
import fs from 'fs';
import fsp from 'fs/promises';
import path from 'path';
import crypto from 'crypto';
import express, { type Express, type RequestHandler } from 'express';
import type { Percakapan, SelesaiJalan, Pesan } from './percakapan';
import { TANDA_SESI } from './percakapan';
import type { ProfilAi } from './profilAi';
import type { ModelRouter } from './model';
import type { Panggil } from './panggil';
import { extractJson } from './freeLlm';
import { hariDari, jamDari, ringkasHari } from './perintahJadwal';
import { poppler } from './pdfBaca';

interface Anggota { id: string; nama: string; peran: string }
export interface DepsPlus {
    app: Express; requireToken: RequestHandler; dataDir: string; berkasRoot: string; ownerName: string;
    percakapan: Percakapan; profil: ProfilAi; roster: () => Anggota[]; router: () => ModelRouter | undefined;
}

const HARI_MS = 86400_000;
const wibParts = (ms: number) => { const d = new Date(ms + 7 * 3600_000); return { y: d.getUTCFullYear(), m: d.getUTCMonth(), d: d.getUTCDate(), h: d.getUTCHours(), mi: d.getUTCMinutes(), w: d.getUTCDay() }; };
const dariWib = (y: number, m: number, d: number, h: number, mi: number) => Date.UTC(y, m, d, h, mi) - 7 * 3600_000;
const tglWib = (ms: number) => new Date(ms).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' });
const SENSITIF = /\b(pin|password|passwd|kata ?sandi|sandi|otp|cvv|token|api ?key|kunci api)\b|\d{12,}|\d{4}[ -]\d{4}[ -]\d{4}/i;
function bacaJson<T>(f: string, awal: T): T { try { return { ...awal, ...JSON.parse(fs.readFileSync(f, 'utf8')) }; } catch { return awal; } }
function tulisJson(f: string, x: unknown) { const t = `${f}.tmp`; fs.writeFileSync(t, JSON.stringify(x)); fs.renameSync(t, f); }
const KATA_UMUM = new Set('yang untuk dengan dari pada dalam akan atau juga sudah belum bisa tidak saya kamu bapak tolong apakah kenapa bagaimana tentang seperti karena kalau sama lagi masih harus hari ini itu ada adalah gimana dong deh aja saja kita kami mereka buat bikin coba'.split(' '));
const kata = (s: string) => [...new Set(s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter((w) => w.length >= 4 && !KATA_UMUM.has(w)))];

/* ───────────────────────── 1 · Ingatan Hermes (MEMORY.md / USER.md) ───────────────────────── */
export const BERKAS_INGAT = ['MEMORY.md', 'USER.md'] as const;
export type BerkasIngat = typeof BERKAS_INGAT[number];
export class Ingatan {
    constructor(private profil: ProfilAi) {}
    private f(ai: string, b: BerkasIngat) { return path.join(this.profil.profilDir(ai), 'memories', b); }
    batas(ai: string, b: BerkasIngat) {
        let cfg = ''; try { cfg = fs.readFileSync(path.join(this.profil.profilDir(ai), 'config.yaml'), 'utf8'); } catch { /* */ }
        const k = b === 'USER.md' ? 'user_char_limit' : 'memory_char_limit';
        return Number(new RegExp(`^\\s*${k}:\\s*(\\d+)`, 'm').exec(cfg)?.[1]) || (b === 'USER.md' ? 1375 : 2200);
    }
    private baca(ai: string, b: BerkasIngat): { entri: string[]; format: 'tanda' | 'paragraf' } {
        let t = ''; try { t = fs.readFileSync(this.f(ai, b), 'utf8'); } catch { /* belum ada */ }
        if (!t.trim() || t.includes('§')) return { entri: t.split(/\n?§\n?/).map((x) => x.trim()).filter(Boolean), format: 'tanda' };
        return { entri: t.split(/\n\s*\n/).map((x) => x.trim()).filter(Boolean), format: 'paragraf' };
    }
    private gabung(entri: string[], format: 'tanda' | 'paragraf') { return entri.join(format === 'tanda' ? '\n§\n' : '\n\n'); }
    daftar(ai: string) {
        return BERKAS_INGAT.map((b) => { const r = this.baca(ai, b); const isi = this.gabung(r.entri, r.format); return { berkas: b, batas: this.batas(ai, b), terpakai: isi.length, entri: r.entri.map((teks, i) => ({ i, teks })) }; });
    }
    ada(ai: string, teks: string) { const k = teks.toLowerCase().replace(/\s+/g, ' ').trim(); return BERKAS_INGAT.some((b) => this.baca(ai, b).entri.some((e) => e.toLowerCase().replace(/\s+/g, ' ').includes(k.slice(0, 60)))); }
    ubah(ai: string, b: BerkasIngat, aksi: 'tambah' | 'ubah' | 'hapus', i?: number, teks?: string) {
        if (!BERKAS_INGAT.includes(b)) throw new Error('Berkas ingatan tidak dikenal.');
        if (!fs.existsSync(this.profil.profilDir(ai))) throw new Error('Profil Hermes AI ini tidak ditemukan di server.');
        const r = this.baca(ai, b);
        const bersih = String(teks || '').replace(/§/g, '').replace(/\s+/g, ' ').trim().slice(0, 600);
        if (aksi !== 'hapus') {
            if (!bersih) throw new Error('Isi ingatan kosong.');
            if (SENSITIF.test(bersih)) throw new Error('Ingatan tidak boleh berisi PIN, password, OTP, token, atau nomor kartu/rekening.');
        }
        if (aksi === 'tambah') r.entri.push(bersih);
        else {
            if (i == null || i < 0 || i >= r.entri.length) throw new Error('Entri ingatan tidak ditemukan.');
            if (aksi === 'hapus') r.entri.splice(i, 1); else r.entri[i] = bersih;
        }
        const isi = this.gabung(r.entri, r.format); const bts = this.batas(ai, b);
        if (aksi !== 'hapus' && isi.length > bts) throw new Error(`Ingatan ${b} penuh (${isi.length}/${bts} karakter). Hapus atau ringkas entri lama dulu.`);
        fs.mkdirSync(path.dirname(this.f(ai, b)), { recursive: true });
        fs.writeFileSync(`${this.f(ai, b)}.tmp`, isi); fs.renameSync(`${this.f(ai, b)}.tmp`, this.f(ai, b));
        return this.daftar(ai).find((x) => x.berkas === b)!;
    }
}

/* ───────────────────────── 2 · Ringkasan sesi ───────────────────────── */
export interface Sesi { id: string; thread: string; nama: string; ai: string; dari: number; sampai: number; n: number; judul: string; ringkas: string; poin: string[]; at: number }
class RingkasanSesi {
    private file: string; st: { sesi: Sesi[]; tanda: Record<string, number>; nudge: Record<string, number> };
    private sibuk = false;
    constructor(dataDir: string, private d: DepsPlus, private ingatan: Ingatan) {
        this.file = path.join(dataDir, 'ringkasan-sesi.json');
        this.st = bacaJson(this.file, { sesi: [] as Sesi[], tanda: {} as Record<string, number>, nudge: {} as Record<string, number> });
    }
    private simpan() { this.st.sesi = this.st.sesi.slice(-1500); tulisJson(this.file, this.st); }
    threads() { const p = this.d.percakapan; return ['grup', ...p.grupList().map((g) => g.id), ...this.d.roster().map((a) => a.id)]; }
    aiPerangkum(thread: string) { const r = this.d.roster(); if (r.some((a) => a.id === thread)) return thread; const g = this.d.percakapan.grupList().find((x) => x.id === thread); return (g && !g.anggota.includes('default') && g.anggota[0]) || (r.some((a) => a.id === 'default') ? 'default' : r[0]?.id); }
    /** Potongan pesan yang belum dirangkum. paksa = /ringkas (tidak menunggu sepi). */
    private bagian(thread: string, paksa: boolean): Pesan[] | null {
        let semua: Pesan[] = [], iSesi = -1, isi: Pesan[] = [];
        for (let k = 0; k < 50; k++) {
            const sejak = this.st.tanda[thread] || 0;
            semua = this.d.percakapan.baca(thread).filter((m) => m.at > sejak);
            iSesi = semua.findIndex((m) => m.sesi && m.teks === TANDA_SESI);
            isi = (iSesi >= 0 ? semua.slice(0, iSesi) : semua).filter((m) => m.dari !== 'sistem' && !(m.dari === 'owner' && /^\/[a-z]+\b/i.test(m.teks)) && (m.teks || m.lampiran?.length));
            if (iSesi >= 0 && isi.length < 4) { this.st.tanda[thread] = semua[iSesi].at; this.simpan(); continue; } // sesi pendek: lewati, lanjut ke sesi berikutnya
            break;
        }
        if (paksa) return isi.length >= 2 ? isi : null;
        const akhir = isi[isi.length - 1]; if (!akhir) return null;
        if (iSesi >= 0 && isi.length >= 4) return isi;
        return isi.length >= 6 && Date.now() - akhir.at > 2 * 3600_000 ? isi : null;
    }
    async detak() {
        if (this.sibuk) return; this.sibuk = true;
        try { for (const t of this.threads()) { const b = this.bagian(t, false); if (b) { await this.rangkum(t, b).catch((e) => console.warn('[Sesi] rangkum:', e?.message || e)); break; } } }
        finally { this.sibuk = false; }
    }
    async sekarang(thread: string): Promise<Sesi | null> { const b = this.bagian(thread, true); if (!b) return null; return this.rangkum(thread, b); }
    private async rangkum(thread: string, isi: Pesan[]): Promise<Sesi | null> {
        const ai = this.aiPerangkum(thread); if (!ai) return null;
        const owner = this.d.ownerName; const info = this.d.percakapan.infoThread(thread);
        const teks = isi.slice(-60).map((m) => `${m.dari === 'owner' ? owner : m.nama}: ${m.teks.replace(/\s+/g, ' ').slice(0, 600)}${m.lampiran?.length ? ` [lampiran: ${m.lampiran.map((l) => l.nama).join(', ')}]` : ''}`).join('\n');
        const prompt = [
            `Rangkum sesi chat "${info.nama}" antara ${owner} dan AI kantor berikut supaya bisa dicari & diingat nanti.`,
            '=== CHAT ===', teks, '=== AKHIR ===', '',
            'Jawab HANYA JSON:',
            `{"judul":"judul singkat topik (maks 8 kata)","ringkas":"2-4 kalimat: apa yang dibahas, diputuskan, dan dikerjakan","poin":["keputusan/fakta/angka penting, maks 5"],"ingat":["fakta TAHAN LAMA tentang ${owner} atau cara kerjanya yang layak diingat permanen (preferensi, aturan, konteks bisnis). Maks 3. Kosongkan kalau tidak ada. JANGAN memasukkan PIN, password, OTP, nomor rekening/kartu, atau data rahasia."]}`
        ].join('\n');
        const out = await this.d.percakapan.tugas(ai, `Merangkum sesi chat ${info.nama}`, prompt, `${isi.length} pesan`);
        const j = extractJson(out);
        if (!j?.judul && !j?.ringkas) throw new Error('jawaban ringkasan tidak terbaca');
        const s: Sesi = { id: `s${Date.now().toString(36)}`, thread, nama: info.nama, ai, dari: isi[0].at, sampai: isi[isi.length - 1].at, n: isi.length, judul: String(j.judul || '').slice(0, 100), ringkas: String(j.ringkas || '').slice(0, 900), poin: (Array.isArray(j.poin) ? j.poin : []).map((x: any) => String(x).slice(0, 240)).slice(0, 6), at: Date.now() };
        this.st.sesi.push(s); this.st.tanda[thread] = s.sampai; this.simpan();
        // Nudge ingatan: maks satu kartu per thread per hari, hanya fakta yang belum ada & tidak sensitif.
        const ingat = (Array.isArray(j.ingat) ? j.ingat : []).map((x: any) => String(x).replace(/\s+/g, ' ').trim().slice(0, 300)).filter((x: string) => x.length > 8 && !SENSITIF.test(x) && !this.ingatan.ada(ai, x)).slice(0, 3);
        if (ingat.length && Date.now() - (this.st.nudge[thread] || 0) > HARI_MS) {
            this.st.nudge[thread] = Date.now(); this.simpan();
            const nama = this.d.roster().find((a) => a.id === ai)?.nama || ai;
            this.d.percakapan.kartu(thread, { jenis: 'ingat', status: 'menunggu', data: { ai, nama, item: ingat.map((teks: string) => ({ teks, berkas: /\b(bapak|pak rico|suka|lebih suka|preferensi|selalu|jangan)\b/i.test(teks) ? 'USER.md' : 'MEMORY.md' })), sumber: s.judul } }, `${nama} mengusulkan ${ingat.length} hal untuk diingat`);
        }
        return s;
    }
    cari(q: string, maks = 20) {
        const k = kata(q); if (!k.length && q.trim().length < 3) return [];
        const sk = (s: Sesi) => { const h = `${s.judul} ${s.ringkas} ${s.poin.join(' ')}`.toLowerCase(); return k.length ? k.filter((w) => h.includes(w)).length : (h.includes(q.toLowerCase().trim()) ? 1 : 0); };
        return this.st.sesi.map((s) => ({ s, n: sk(s) })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n || b.s.sampai - a.s.sampai).slice(0, maks).map((x) => x.s);
    }
    /** Ringkasan sesi lama yang relevan dengan pesan sekarang (untuk prompt AI) — seperti "session search" Hermes. */
    untukPrompt(ai: string, thread: string, teks: string) {
        const k = kata(teks); if (k.length < 2) return '';
        const kand = this.st.sesi.filter((s) => s.thread === thread || s.ai === ai)
            .map((s) => { const h = `${s.judul} ${s.ringkas} ${s.poin.join(' ')}`.toLowerCase(); return { s, n: k.filter((w) => h.includes(w)).length }; })
            .filter((x) => x.n >= 2).sort((a, b) => b.n - a.n || b.s.sampai - a.s.sampai).slice(0, 2);
        if (!kand.length) return '';
        return `RINGKASAN SESI LAMA yang mungkin relevan (pakai bila membantu, jangan dibahas kalau tidak ditanya):\n${kand.map(({ s }) => `- [${tglWib(s.sampai)}] ${s.judul}: ${s.ringkas}${s.poin.length ? ` (${s.poin.join('; ')})` : ''}`).join('\n')}`;
    }
}

/* ───────────────────────── 3 · Kurasi skill: pemakaian, basi, arsip, usulan otomatis ───────────────────────── */
class KurasiSkill {
    private file: string; private arsipDir: string;
    st: { pakai: Record<string, Record<string, { n: number; akhir: number }>>; usulan: Record<string, number[]> };
    constructor(dataDir: string, private d: DepsPlus) {
        this.file = path.join(dataDir, 'skill-kurasi.json'); this.arsipDir = path.join(dataDir, 'skill-arsip');
        this.st = bacaJson(this.file, { pakai: {} as Record<string, Record<string, { n: number; akhir: number }>>, usulan: {} as Record<string, number[]> });
    }
    private simpan() { tulisJson(this.file, this.st); }
    catatPakai(x: SelesaiJalan) {
        if (!x.ok || !x.log.length) return;
        const jejak = ` ${x.log.join(' ').toLowerCase()} `;
        const nama = [...this.d.profil.skill(x.ai).map((s) => s.slug), ...this.d.profil.info(x.ai).skillBawaan].filter((n) => n.length >= 4);
        let ubah = false;
        for (const n of new Set(nama)) if (new RegExp(`[^a-z0-9-]${n.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[^a-z0-9-]`).test(jejak)) {
            const m = (this.st.pakai[x.ai] ||= {}); const r = (m[n] ||= { n: 0, akhir: 0 }); r.n++; r.akhir = Date.now(); ubah = true;
        }
        if (ubah) this.simpan();
    }
    status(ai: string) {
        const pakai = this.st.pakai[ai] || {};
        const bapak = this.d.profil.skill(ai).map((s) => { const p = pakai[s.slug]; const acuan = p?.akhir || s.ubah; return { slug: s.slug, nama: s.nama, n: p?.n || 0, akhir: p?.akhir || 0, basi: Date.now() - acuan > 30 * HARI_MS }; });
        const bawaan = Object.entries(pakai).filter(([slug]) => !bapak.some((b) => b.slug === slug)).map(([slug, p]) => ({ slug, n: p.n, akhir: p.akhir })).sort((a, b) => b.n - a.n).slice(0, 30);
        let arsip: Array<{ slug: string; nama: string; deskripsi: string; at: number }> = [];
        try { arsip = fs.readdirSync(path.join(this.arsipDir, ai)).map((slug) => { const f = path.join(this.arsipDir, ai, slug, 'SKILL.md'); const t = fs.readFileSync(f, 'utf8'); const g = (k: string) => (new RegExp(`^${k}:\\s*(.*)$`, 'm').exec(t)?.[1] || '').replace(/^["']|["']$/g, ''); return { slug, nama: g('name') || slug, deskripsi: g('description'), at: fs.statSync(f).mtimeMs }; }); } catch { /* */ }
        return { bapak, bawaan, arsip };
    }
    private dirBapak(ai: string) { return path.join(this.d.profil.profilDir(ai), 'skills', 'kantor-bapak'); }
    arsipkan(ai: string, slug: string) {
        if (!/^[\w-]+$/.test(slug)) throw new Error('Nama skill tidak valid.');
        const dari = path.join(this.dirBapak(ai), slug); if (!fs.existsSync(dari)) throw new Error('Skill tidak ditemukan.');
        const ke = path.join(this.arsipDir, ai, slug); fs.mkdirSync(path.dirname(ke), { recursive: true }); fs.rmSync(ke, { recursive: true, force: true });
        fs.cpSync(dari, ke, { recursive: true }); fs.rmSync(dari, { recursive: true, force: true });
    }
    pulihkan(ai: string, slug: string) {
        if (!/^[\w-]+$/.test(slug)) throw new Error('Nama skill tidak valid.');
        const dari = path.join(this.arsipDir, ai, slug); if (!fs.existsSync(dari)) throw new Error('Arsip skill tidak ditemukan.');
        const ke = path.join(this.dirBapak(ai), slug); fs.mkdirSync(path.dirname(ke), { recursive: true });
        fs.cpSync(dari, ke, { recursive: true }); fs.rmSync(dari, { recursive: true, force: true });
    }
    /** Setelah tugas berat di chat: AI menimbang apakah cara kerjanya layak jadi skill → kartu usulan (Bapak menyetujui). */
    pertimbangkan(x: SelesaiJalan) {
        if (!x.ok || /^(kerja-|insight-|trading-)/.test(x.thread)) return;
        if (!(x.detik >= 90 || x.log.length >= 6) || x.out.length < 150 || x.permintaan.trim().length < 15) return;
        const riw = (this.st.usulan[x.ai] || []).filter((t) => Date.now() - t < HARI_MS);
        if (riw.length >= 3 || (riw.length && Date.now() - riw[riw.length - 1] < 6 * 3600_000)) return;
        this.st.usulan[x.ai] = [...riw, Date.now()]; this.simpan();
        const punya = this.d.profil.skill(x.ai).map((s) => `${s.nama} (${s.deskripsi})`).join('; ') || '(belum ada)';
        const prompt = [
            `Kamu (${x.nama}) baru menyelesaikan permintaan ${this.d.ownerName} yang cukup berat (${x.detik} detik, ${x.log.length} langkah alat).`,
            `Permintaan: "${x.permintaan.slice(0, 800)}"`,
            x.log.length ? `Jejak langkah:\n${x.log.slice(0, 40).map((l) => `- ${l}`).join('\n')}` : '',
            `Hasil (potongan): ${x.out.slice(0, 1500)}`,
            `Skill buatan ${this.d.ownerName} yang sudah kamu punya: ${punya}`, '',
            'Apakah cara kerja ini LAYAK disimpan sebagai skill (resep langkah yang dipakai ulang untuk permintaan serupa)?',
            'Layak HANYA kalau: tugasnya kemungkinan berulang, ada urutan/sumber/aturan spesifik yang berguna, dan belum tercakup skill yang ada. Obrolan biasa / tugas sekali jalan = tidak layak.',
            'Jawab HANYA JSON: {"layak":true|false,"alasan":"1 kalimat","nama":"nama skill singkat","kapan":"kapan dipakai (1 kalimat)","langkah":"langkah bernomor + aturan + jebakan yang perlu dihindari (markdown, maks 25 baris)"}'
        ].filter(Boolean).join('\n');
        this.d.percakapan.tugas(x.ai, 'Menimbang usulan skill baru', prompt, x.permintaan.slice(0, 200)).then((out) => {
            const j = extractJson(out);
            if (j?.layak !== true || !j.nama || !j.langkah) return;
            const nama = String(j.nama).slice(0, 64), kapan = String(j.kapan || '').slice(0, 300), langkah = String(j.langkah).slice(0, 8000);
            if (this.d.profil.skill(x.ai).some((s) => s.nama.toLowerCase() === nama.toLowerCase())) return;
            this.d.percakapan.kartu(x.thread, { jenis: 'skill', status: 'menunggu', data: { ai: x.ai, nama: x.nama, skill: { nama, deskripsi: kapan, isi: langkah }, alasan: String(j.alasan || '').slice(0, 300) } }, `${x.nama} mengusulkan skill baru: ${nama}`);
        }).catch((e) => console.warn('[Skill] usulan:', e?.message || e));
    }
}

/* ───────────────────────── 4 · Jadwal bahasa biasa ───────────────────────── */
export interface Aturan { jenis: 'harian' | 'mingguan' | 'bulanan' | 'interval' | 'sekali'; jam?: string; hari?: number[]; tgl?: number; tiapJam?: number; pada?: number }
export interface Jadwal { id: string; ai: string; thread: string; tugas: string; kapan: string; aturan: Aturan; aktif: boolean; dibuat: number; berikut: number; terakhir?: number; hasil?: { at: number; ok: boolean; teks: string }; jalan?: boolean; n?: number }
const NAMA_BULAN: Record<string, number> = { jan: 0, januari: 0, feb: 1, februari: 1, mar: 2, maret: 2, apr: 3, april: 3, mei: 4, jun: 5, juni: 5, jul: 6, juli: 6, agu: 7, agt: 7, agustus: 7, sep: 8, september: 8, okt: 9, oktober: 9, nov: 10, november: 10, des: 11, desember: 11 };
/** "tiap Senin jam 07.00", "tiap 3 jam", "besok jam 9", "tanggal 1 tiap bulan", "dalam 30 menit" → aturan + sisa teks (tugas). */
export function bacaKapan(teks: string, kini = Date.now()): { aturan: Aturan; sisa: string } | null {
    const t = ` ${teks.toLowerCase().replace(/\s+/g, ' ')} `;
    const buang: RegExp[] = [];
    const pakai = (re: RegExp) => { buang.push(new RegExp(re.source, 'gi')); return re.exec(t); };
    let aturan: Aturan | null = null;
    const jam = jamDari(t);
    let m: RegExpExecArray | null;
    if ((m = pakai(/\b(?:tiap|setiap)\s+(\d{1,2})\s+jam\b/))) aturan = { jenis: 'interval', tiapJam: Math.max(1, Math.min(48, Number(m[1]))) };
    else if (pakai(/\b(?:tiap|setiap)\s+jam\b(?!\s*\d)|\bper\s*jam\b/)) aturan = { jenis: 'interval', tiapJam: 1 };
    else if ((m = pakai(/\b(?:dalam|setelah)\s+(\d{1,3})\s+(menit|jam)\b|\b(\d{1,3})\s+(menit|jam)\s+lagi\b/))) {
        const n = Number(m[1] || m[3]), u = m[2] || m[4];
        aturan = { jenis: 'sekali', pada: kini + n * (u === 'jam' ? 3600_000 : 60_000) };
    } else if ((m = pakai(/\b(?:tiap|setiap)\s+(?:tanggal|tgl)\s+(\d{1,2})\b|\b(?:tanggal|tgl)\s+(\d{1,2})\s+(?:tiap|setiap)\s+bulan\b/))) aturan = { jenis: 'bulanan', tgl: Math.min(31, Math.max(1, Number(m[1] || m[2]))) };
    else if (pakai(/\b(?:tiap|setiap)\s+awal\s+bulan\b/)) aturan = { jenis: 'bulanan', tgl: 1 };
    else if (pakai(/\b(?:tiap|setiap)\s+akhir\s+bulan\b/)) aturan = { jenis: 'bulanan', tgl: -1 };
    else if ((m = pakai(/\b(besok|lusa|hari ini|nanti)\b/))) {
        const w = wibParts(kini); const tambah = m[1] === 'besok' ? 1 : m[1] === 'lusa' ? 2 : 0;
        const [h, mi] = (jam || (m[1] === 'nanti' || m[1] === 'hari ini' ? '' : '08:00')).split(':').map(Number);
        const pada = jam || tambah ? dariWib(w.y, w.m, w.d + tambah, h || 0, mi || 0) : kini + 3600_000;
        aturan = { jenis: 'sekali', pada };
    } else if ((m = pakai(/\b(?:tanggal|tgl)\s+(\d{1,2})(?:\s+(jan\w*|feb\w*|mar\w*|apr\w*|mei|jun\w*|jul\w*|agu\w*|agt|sep\w*|okt\w*|nov\w*|des\w*))?\b/))) {
        const w = wibParts(kini); const bln = m[2] ? NAMA_BULAN[m[2]] ?? NAMA_BULAN[m[2].slice(0, 3)] ?? w.m : w.m;
        const [h, mi] = (jam || '08:00').split(':').map(Number);
        let pada = dariWib(w.y, bln, Number(m[1]), h, mi); if (pada < kini) pada = dariWib(m[2] ? w.y + 1 : w.y, m[2] ? bln : bln + 1, Number(m[1]), h, mi);
        aturan = { jenis: 'sekali', pada };
    } else {
        const hari = hariDari(t);
        if (hari) {
            aturan = hari.length === 7 ? { jenis: 'harian' } : { jenis: 'mingguan', hari };
            buang.push(/\b(?:tiap|setiap|semua)\s+hari\b|\bsetiap hari\b|\bharian\b|\bdaily\b|\bhari kerja\b|\bweekdays?\b|\bakhir pekan\b|\bweekend\b/gi);
            buang.push(/\b(?:tiap|setiap)?\s*(?:hari\s+)?(senin|selasa|rabu|kamis|jum'?at|sabtu|minggu|ahad)(\s*(?:-|–|—|sampai|sampe|s\.?d\.?|hingga|ke|,|dan|&)\s*(senin|selasa|rabu|kamis|jum'?at|sabtu|minggu|ahad))*\b/gi);
        } else if (jam) aturan = { jenis: 'harian' };
    }
    if (!aturan) return null;
    if (aturan.jenis !== 'interval' && aturan.jenis !== 'sekali') aturan.jam = jam || '08:00';
    buang.push(/\b(?:jam|pukul|pkl\.?)\s*\d{1,2}(?:[.:]\d{2})?\s*(?:pagi|siang|sore|malam|wib)?\b/gi);
    let sisa = ` ${teks} `; for (const re of buang) sisa = sisa.replace(re, ' ');
    sisa = sisa.replace(/\b(?:tiap|setiap)\b/gi, ' ').replace(/\s+/g, ' ').trim().replace(/^[\s,.:;–-]*(?:untuk|tolong|buat|lalu|dan|,)?\s*/i, '').replace(/[\s,;:–-]+$/, '').trim();
    return { aturan, sisa };
}
export function berikutnya(a: Aturan, dari: number): number {
    if (a.jenis === 'interval') return dari + (a.tiapJam || 1) * 3600_000;
    if (a.jenis === 'sekali') return a.pada || dari;
    const [h, mi] = (a.jam || '08:00').split(':').map(Number); const w = wibParts(dari);
    if (a.jenis === 'bulanan') {
        for (let k = 0; k < 14; k++) {
            const akhirBln = new Date(Date.UTC(w.y, w.m + k + 1, 0)).getUTCDate();
            const tgl = a.tgl === -1 ? akhirBln : Math.min(a.tgl || 1, akhirBln);
            const c = dariWib(w.y, w.m + k, tgl, h, mi); if (c > dari) return c;
        }
        return dari + 30 * HARI_MS;
    }
    for (let k = 0; k < 9; k++) { const c = dariWib(w.y, w.m, w.d + k, h, mi); const hari = new Date(c + 7 * 3600_000).getUTCDay(); if (c > dari && (a.jenis === 'harian' || (a.hari || []).includes(hari))) return c; }
    return dari + HARI_MS;
}
export function ringkasAturan(a: Aturan) {
    if (a.jenis === 'interval') return a.tiapJam === 1 ? 'tiap jam' : `tiap ${a.tiapJam} jam`;
    if (a.jenis === 'sekali') return `sekali, ${tglWib(a.pada || 0)}`;
    if (a.jenis === 'bulanan') return `${a.tgl === -1 ? 'tiap akhir bulan' : `tiap tanggal ${a.tgl}`}, ${a.jam}`;
    if (a.jenis === 'harian') return `tiap hari ${a.jam}`;
    return `tiap ${ringkasHari(a.hari || [])} ${a.jam}`;
}

/* ───────────────────────── 5 · Target jangka panjang ───────────────────────── */
export interface Target { id: string; ai: string; thread: string; judul: string; ukuran: string; tenggat?: string; laporHari: number; status: 'aktif' | 'tercapai' | 'batal'; dibuat: number; terakhirLapor?: number; persen?: number; log: Array<{ at: number; teks: string; persen?: number }>; jalan?: boolean }

/* ───────────────────────── 6 · Cadangan berkas (checkpoint) ───────────────────────── */
const EXT_CADANG = /\.(txt|md|csv|tsv|json|ya?ml|xml|html?|css|js|ts|py|sh|sql|ini|log|docx?|xlsx?|pptx?|odt|ods|odp|pdf|rtf|srt|vtt)$/i;
const BATAS_CADANG = 10 * 1024 * 1024;
interface UbahBerkas { rel: string; sebelum?: string; sesudah?: string; ukuran?: number }
export interface Cadangan { id: string; at: number; ai: string; nama: string; thread: string; file: UbahBerkas[]; pulih?: number; balikan?: string }
export class CadanganBerkas {
    private dir: string; private objDir: string; private fIndex: string; private fLog: string;
    private index: Record<string, { m: number; s: number; h: string }> = {};
    log: Cadangan[] = [];
    private rantai: Promise<unknown> = Promise.resolve();
    private aktif = 0;
    constructor(dataDir: string, private root: string) {
        this.dir = path.join(dataDir, 'cadangan-berkas'); this.objDir = path.join(this.dir, 'obj');
        fs.mkdirSync(this.objDir, { recursive: true });
        this.fIndex = path.join(this.dir, 'index.json'); this.fLog = path.join(this.dir, 'log.json');
        try { this.index = JSON.parse(fs.readFileSync(this.fIndex, 'utf8')); } catch { /* */ }
        try { this.log = JSON.parse(fs.readFileSync(this.fLog, 'utf8')); } catch { /* */ }
    }
    private antre<T>(f: () => Promise<T>): Promise<T> { const p = this.rantai.then(f, f); this.rantai = p.catch(() => undefined); return p; }
    private obj(h: string) { return path.join(this.objDir, h.slice(0, 2), h.slice(2)); }
    private async simpanObj(abs: string): Promise<string> {
        const buf = await fsp.readFile(abs); const h = crypto.createHash('sha1').update(buf).digest('hex');
        const o = this.obj(h); if (!fs.existsSync(o)) { await fsp.mkdir(path.dirname(o), { recursive: true }); await fsp.writeFile(o, buf); }
        return h;
    }
    private async pindai(): Promise<Record<string, { m: number; s: number; h: string }>> {
        const baru: Record<string, { m: number; s: number; h: string }> = {};
        const jalan = async (dir: string, rel: string, dalam: number) => {
            if (dalam > 12) return;
            let isi: fs.Dirent[] = []; try { isi = await fsp.readdir(dir, { withFileTypes: true }); } catch { return; }
            for (const e of isi) {
                if (e.name.startsWith('.') || e.isSymbolicLink()) continue;
                const r = rel ? `${rel}/${e.name}` : e.name;
                if (!rel && /^(pribadi|private)$/i.test(e.name)) continue; // vault pribadi tidak pernah dibaca
                const abs = path.join(dir, e.name);
                if (e.isDirectory()) { if (!/^(node_modules|__pycache__)$/.test(e.name)) await jalan(abs, r, dalam + 1); continue; }
                if (!e.isFile() || !EXT_CADANG.test(e.name)) continue;
                try {
                    const st = await fsp.stat(abs); if (st.size > BATAS_CADANG) continue;
                    const lama = this.index[r];
                    baru[r] = lama && lama.m === st.mtimeMs && lama.s === st.size ? lama : { m: st.mtimeMs, s: st.size, h: await this.simpanObj(abs) };
                } catch { /* file hilang saat dipindai */ }
            }
        };
        await jalan(this.root, '', 0);
        return baru;
    }
    private tulisIndex() { tulisJson(this.fIndex, this.index); }
    private tulisLog() { this.log = this.log.filter((c) => Date.now() - c.at < 30 * HARI_MS).slice(-400); tulisJson(this.fLog, this.log); }
    /** Sebelum AI bekerja: potret kondisi sekarang (perubahan Bapak sendiri ikut tercatat sebagai titik awal). */
    pra(): Promise<void> {
        this.aktif++;
        if (this.aktif > 1) return Promise.resolve();
        return this.antre(async () => { this.index = await this.pindai(); this.tulisIndex(); });
    }
    /** Potret awal saat kantor menyala (supaya pra() berikutnya cepat). */
    awal(): Promise<void> { return this.antre(async () => { this.index = await this.pindai(); this.tulisIndex(); }); }
    /** Sesudah AI bekerja: file yang berubah/baru/terhapus dicatat sebagai satu titik cadangan. */
    pasca(ai: string, nama: string, thread: string): Promise<Cadangan | null> {
        this.aktif = Math.max(0, this.aktif - 1);
        return this.antre(async () => {
            const baru = await this.pindai(); const ubah: UbahBerkas[] = [];
            for (const [r, v] of Object.entries(baru)) { const l = this.index[r]; if (!l) ubah.push({ rel: r, sesudah: v.h, ukuran: v.s }); else if (l.h !== v.h) ubah.push({ rel: r, sebelum: l.h, sesudah: v.h, ukuran: v.s }); }
            for (const [r, l] of Object.entries(this.index)) if (!baru[r]) ubah.push({ rel: r, sebelum: l.h });
            this.index = baru; this.tulisIndex();
            if (!ubah.length) return null;
            const c: Cadangan = { id: `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`, at: Date.now(), ai, nama, thread, file: ubah.slice(0, 200) };
            this.log.push(c); this.tulisLog(); return c;
        });
    }
    /** Kembalikan semua file di titik ini ke kondisi sebelum AI bekerja. Kondisi sekarang ikut dicadangkan (bisa dibatalkan). */
    pulihkan(id: string, oleh: string): Promise<Cadangan> {
        return this.antre(async () => {
            const c = this.log.find((x) => x.id === id); if (!c) throw new Error('Titik cadangan tidak ditemukan (mungkin sudah lewat 30 hari).');
            if (c.pulih) throw new Error('Titik ini sudah dikembalikan.');
            const balik: UbahBerkas[] = [];
            for (const f of c.file) {
                const abs = path.resolve(this.root, f.rel); if (!abs.startsWith(path.resolve(this.root) + path.sep)) continue;
                let kini: string | undefined; try { kini = await this.simpanObj(abs); } catch { /* sudah tidak ada */ }
                if (f.sebelum) {
                    const o = this.obj(f.sebelum); if (!fs.existsSync(o)) continue;
                    await fsp.mkdir(path.dirname(abs), { recursive: true }); await fsp.copyFile(o, abs);
                } else if (kini) {
                    // File baru buatan AI: dipindah ke cadangan (bukan dihapus permanen).
                    await fsp.rm(abs, { force: true });
                }
                balik.push({ rel: f.rel, sebelum: kini, sesudah: f.sebelum });
            }
            c.pulih = Date.now();
            const r: Cadangan = { id: `c${Date.now().toString(36)}b`, at: Date.now(), ai: 'owner', nama: oleh, thread: c.thread, file: balik, balikan: c.id };
            this.log.push(r); this.index = await this.pindai(); this.tulisIndex(); this.tulisLog();
            return r;
        });
    }
    /** Hapus objek yang tidak dirujuk lagi (seminggu sekali). */
    async bersihkan() {
        return this.antre(async () => {
            const pakai = new Set<string>([...Object.values(this.index).map((x) => x.h), ...this.log.flatMap((c) => c.file.flatMap((f) => [f.sebelum, f.sesudah].filter(Boolean) as string[]))]);
            for (const a of await fsp.readdir(this.objDir).catch(() => [] as string[])) for (const b of await fsp.readdir(path.join(this.objDir, a)).catch(() => [] as string[])) if (!pakai.has(a + b)) await fsp.rm(path.join(this.objDir, a, b), { force: true });
        });
    }
}

/* ───────────────────────── 7 · Suara → teks ───────────────────────── */
export async function suaraKeTeks(buf: Buffer, mime: string, kunci: (k: string) => string): Promise<{ teks: string; oleh: string }> {
    const galat: string[] = [];
    const groq = kunci('GROQ_API_KEY');
    if (groq) {
        try {
            const fd = new FormData(); const ext = /ogg/.test(mime) ? 'ogg' : /mp4|m4a|aac/.test(mime) ? 'm4a' : /mpeg|mp3/.test(mime) ? 'mp3' : /wav/.test(mime) ? 'wav' : 'webm';
            fd.append('file', new Blob([new Uint8Array(buf)], { type: mime || 'audio/webm' }), `suara.${ext}`);
            fd.append('model', 'whisper-large-v3-turbo'); fd.append('language', 'id'); fd.append('response_format', 'json');
            const r = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', { method: 'POST', headers: { Authorization: `Bearer ${groq}` }, body: fd, signal: AbortSignal.timeout(60_000) });
            const j: any = await r.json().catch(() => ({}));
            if (r.ok && typeof j.text === 'string') return { teks: j.text.trim(), oleh: 'Groq Whisper' };
            galat.push(`Groq: ${j?.error?.message || r.status}`);
        } catch (e: any) { galat.push(`Groq: ${e?.message || e}`); }
    }
    const gem = kunci('GEMINI_API_KEY');
    if (gem) {
        try {
            const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(gem)}`, {
                method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(90_000),
                body: JSON.stringify({ contents: [{ parts: [{ text: 'Tuliskan persis apa yang diucapkan di rekaman ini (Bahasa Indonesia, boleh campur Inggris). Hanya transkrip, tanpa komentar.' }, { inline_data: { mime_type: (mime || 'audio/webm').split(';')[0], data: buf.toString('base64') } }] }] })
            });
            const j: any = await r.json().catch(() => ({}));
            const t = j?.candidates?.[0]?.content?.parts?.map((p: any) => p.text || '').join('').trim();
            if (r.ok && t) return { teks: t, oleh: 'Gemini' };
            galat.push(`Gemini: ${j?.error?.message || r.status}`);
        } catch (e: any) { galat.push(`Gemini: ${e?.message || e}`); }
    }
    throw new Error(galat.length ? `Gagal mengubah suara ke teks (${galat.join(' · ').slice(0, 300)})` : 'Belum ada layanan suara ke teks. Isi GROQ_API_KEY (gratis) atau GEMINI_API_KEY di server, atau pakai Chrome yang bisa mendikte langsung.');
}

/* ───────────────────────── Pemasangan ───────────────────────── */
export const PERINTAH_SLASH: Array<{ k: string; arg?: string; ket: string }> = [
    { k: '/baru', ket: 'Mulai sesi baru (AI mulai dari awal)' },
    { k: '/ulang', ket: 'Buat ulang balasan terakhir' },
    { k: '/stop', ket: 'Hentikan AI yang sedang bekerja' },
    { k: '/ingat', arg: '<fakta>', ket: 'Simpan ke ingatan permanen AI ini' },
    { k: '/jadwal', arg: '<kapan> | <tugas>', ket: 'Jadwalkan tugas (tanpa isi = daftar jadwal)' },
    { k: '/target', arg: '<judul> | <ukuran> | <tenggat>', ket: 'Tetapkan target jangka panjang (tanpa isi = daftar)' },
    { k: '/ringkas', ket: 'Rangkum sesi ini sekarang' },
    { k: '/cari', arg: '<kata>', ket: 'Cari di semua chat & ringkasan sesi' },
    { k: '/model', arg: 'hermes | claude', ket: 'Ganti otak chat AI ini' },
    { k: '/biaya', ket: 'Perkiraan token hari ini' },
    { k: '/skill', ket: 'Daftar skill & seberapa sering dipakai' },
    { k: '/pulihkan', ket: 'Lihat file yang diubah AI & kembalikan' },
    { k: '/bantuan', ket: 'Daftar perintah' }
];

export function pasangHermesPlus(d: DepsPlus) {
    const { app, requireToken, percakapan: P, profil, ownerName } = d;
    const ingatan = new Ingatan(profil);
    const sesi = new RingkasanSesi(d.dataDir, d, ingatan);
    const kurasi = new KurasiSkill(d.dataDir, d);
    const cadangan = new CadanganBerkas(d.dataDir, d.berkasRoot);
    const fJadwal = path.join(d.dataDir, 'jadwal-ai.json'), fTarget = path.join(d.dataDir, 'target-ai.json');
    const st = { jadwal: bacaJson(fJadwal, { list: [] as Jadwal[] }).list, target: bacaJson(fTarget, { list: [] as Target[] }).list };
    for (const j of st.jadwal) j.jalan = false; for (const t of st.target) t.jalan = false;
    const simpanJ = () => tulisJson(fJadwal, { list: st.jadwal.map(({ jalan: _x, ...j }) => j) });
    const simpanT = () => tulisJson(fTarget, { list: st.target.map(({ jalan: _x, ...t }) => t) });
    const namaAi = (id: string) => d.roster().find((a) => a.id === id)?.nama || id;
    let panggil: Panggil | null = null;
    /** Alat pintas Panggil yang boleh diminta AI (sisanya lewat panggil_get). */
    const PINTAS = ['idx_quote', 'idx_profile', 'idx_financials', 'idx_peers', 'idx_ownership', 'idx_shareholders', 'idx_conglomerates', 'news_search', 'web_search', 'shopping_search', 'shopee_search'];
    const fmtRp = (n: number) => `Rp${Math.round(n).toLocaleString('id-ID')}`;
    /** AI minta data lewat Panggil → kartu konfirmasi (tarif dicek gratis dulu). Tidak ada yang dibayar sebelum Bapak menyetujui. */
    const mintaPanggil = (thread: string, ai: string, jenis0: string, q: string) => {
        if (!panggil?.ada()) { P.info(thread, `⚠️ ${namaAi(ai)} ingin memakai Panggil, tapi kunci Panggil belum diisi (Konten → X & Copywriting → Panggil).`); return; }
        const jenis = PINTAS.includes(jenis0.toLowerCase().replace(/^panggil_/, '')) ? jenis0.toLowerCase().replace(/^panggil_/, '') : 'get';
        const k = P.kartu(thread, { jenis: 'panggil', status: 'menunggu', data: { ai, nama: namaAi(ai), jenis, q: q.slice(0, 400), perkiraan: null, endpoint: '', batas: panggil.batasPanggil() } }, `${namaAi(ai)} minta izin memakai Panggil: ${q.slice(0, 80)}`);
        // Tarif hanya dicek untuk permintaan umum; alat pintas (IDX, berita, web) punya tarif sendiri — biaya pasti terlihat setelah jalan, tetap dibatasi.
        if (jenis === 'get') panggil.perkiraan(q).then((x) => P.ubahPesan(thread, k.id, (p) => { p.kartu!.data.perkiraan = x.idr; p.kartu!.data.endpoint = x.nama; })).catch(() => undefined);
    };
    const jalankanPanggil = async (thread: string, pid: string) => {
        const p = P.cariPesan(thread, pid); const dt = p?.kartu?.data; if (!p || !dt || !panggil) return;
        const label = `${namaAi(dt.ai)} (disetujui ${ownerName}): ${String(dt.q).slice(0, 80)}`;
        try {
            const r = dt.jenis === 'get' ? await panggil.get('ai-umum', { q: dt.q, label }) : await panggil.jalankan(`panggil_${dt.jenis}`, { q: dt.q }, label, panggil.batasPanggil());
            const isi = JSON.stringify(r.data ?? r.teks);
            const rel = `Dari AI/${namaAi(dt.ai)}/panggil/${new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 16).replace(/[:T]/g, '-')}-${dt.jenis}.json`;
            try { const abs = path.join(d.berkasRoot, rel); fs.mkdirSync(path.dirname(abs), { recursive: true }); fs.writeFileSync(abs, JSON.stringify(r.data ?? r.teks, null, 1)); } catch { /* */ }
            P.ubahPesan(thread, pid, (x) => { x.kartu!.status = 'selesai'; Object.assign(x.kartu!.data, { biaya: r.biaya, file: rel }); });
            void P.balas(thread, dt.ai, { instruksi: `Data dari Panggil untuk "${dt.q}" sudah diambil (disetujui ${ownerName}, biaya ${fmtRp(r.biaya)}). Data lengkap tersimpan di Berkas: ${rel}\nDATA:\n${isi.slice(0, 14000)}${isi.length > 14000 ? '\n… (terpotong, buka file di atas untuk sisanya)' : ''}\nLanjutkan jawaban permintaan ${ownerName} sebelumnya memakai data ini. Sebut sumbernya (Panggil) dan kutip angka persis.` });
        } catch (e: any) {
            P.ubahPesan(thread, pid, (x) => { x.kartu!.status = 'gagal'; x.kartu!.data.galat = String(e?.message || e).slice(0, 300); if (e?.perkiraan) x.kartu!.data.perkiraan = e.perkiraan; });
        }
    };
    const aiAda = (id: string) => d.roster().some((a) => a.id === id);
    /** AI pemilik thread (grup → Joni / anggota pertama). */
    const aiThread = (thread: string) => aiAda(thread) ? thread : sesi.aiPerangkum(thread) || 'default';
    const threadHasil = (thread: string, ai: string) => (aiAda(thread) ? thread : ai);

    /* ── Jadwal ── */
    const buatJadwal = (ai: string, thread: string, kapan: string, tugas?: string): Jadwal => {
        if (!aiAda(ai)) throw new Error('AI tidak ditemukan.');
        if (st.jadwal.filter((j) => j.aktif).length >= 40) throw new Error('Sudah ada 40 jadwal aktif. Hapus yang tidak perlu dulu.');
        const k = bacaKapan(kapan); if (!k) throw new Error(`Waktunya belum terbaca dari "${kapan.slice(0, 80)}". Contoh: "tiap Senin jam 07.00", "tiap hari jam 18.30", "tiap 3 jam", "besok jam 9", "tanggal 1 tiap bulan".`);
        const isi = String(tugas || k.sisa || '').trim().slice(0, 1500); if (isi.length < 4) throw new Error('Tugasnya apa? Contoh: /jadwal tiap Senin jam 07.00 | rangkum berita saham bank minggu lalu');
        const sama = st.jadwal.find((j) => j.aktif && j.ai === ai && j.tugas.toLowerCase() === isi.toLowerCase() && JSON.stringify(j.aturan) === JSON.stringify(k.aturan));
        if (sama) return sama; // jangan dobel kalau diminta dua kali
        const j: Jadwal = { id: `j${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`, ai, thread, tugas: isi, kapan: kapan.slice(0, 120), aturan: k.aturan, aktif: true, dibuat: Date.now(), berikut: berikutnya(k.aturan, Date.now()), n: 0 };
        st.jadwal.push(j); simpanJ(); return j;
    };
    const jalankanJadwal = (j: Jadwal, manual = false) => {
        if (j.jalan) return; j.jalan = true;
        P.jalankanTerjadwal(j.thread, j.ai, `⏰ Tugas terjadwal (${ringkasAturan(j.aturan)})${manual ? ' — dijalankan manual' : ''}`, j.tugas)
            .then((teks) => { j.hasil = { at: Date.now(), ok: true, teks: teks.slice(0, 400) }; })
            .catch((e) => { j.hasil = { at: Date.now(), ok: false, teks: String(e?.message || e).slice(0, 300) }; })
            .finally(() => { j.jalan = false; j.terakhir = Date.now(); j.n = (j.n || 0) + 1; if (!manual) { if (j.aturan.jenis === 'sekali') j.aktif = false; else j.berikut = berikutnya(j.aturan, Date.now()); } simpanJ(); });
    };
    /* ── Target ── */
    const buatTarget = (ai: string, thread: string, judul: string, ukuran = '', tenggat = '', laporHari = 3): Target => {
        if (!aiAda(ai)) throw new Error('AI tidak ditemukan.');
        const j = judul.trim().slice(0, 160); if (j.length < 4) throw new Error('Judul target terlalu pendek.');
        const tg = /^\d{4}-\d{2}-\d{2}$/.test(tenggat.trim()) ? tenggat.trim() : undefined;
        if (st.target.filter((t) => t.ai === ai && t.status === 'aktif').length >= 5) throw new Error(`${namaAi(ai)} sudah memegang 5 target aktif.`);
        const t: Target = { id: `t${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`, ai, thread, judul: j, ukuran: ukuran.trim().slice(0, 300), tenggat: tg, laporHari: Math.min(30, Math.max(1, Math.round(laporHari) || 3)), status: 'aktif', dibuat: Date.now(), log: [] };
        st.target.push(t); simpanT(); return t;
    };
    const laporTarget = (t: Target) => {
        if (t.jalan) return; t.jalan = true;
        const sisa = t.tenggat ? Math.ceil((Date.parse(`${t.tenggat}T23:59:00+07:00`) - Date.now()) / HARI_MS) : null;
        const perintah = [
            `TARGET JANGKA PANJANG yang kamu pegang: "${t.judul}".`,
            t.ukuran ? `Ukuran berhasil: ${t.ukuran}.` : '',
            t.tenggat ? `Tenggat: ${t.tenggat} (${sisa! >= 0 ? `sisa ${sisa} hari` : `lewat ${-sisa!} hari`}).` : 'Tanpa tenggat.',
            t.log.length ? `Laporan sebelumnya:\n${t.log.slice(-3).map((l) => `- [${tglWib(l.at)}] ${l.persen != null ? `${l.persen}% · ` : ''}${l.teks.slice(0, 400)}`).join('\n')}` : 'Ini laporan pertama.',
            '', 'Tulis laporan progres: 1) kondisi sekarang (cek data nyata dengan alat bila bisa; JANGAN mengarang angka — kalau belum bisa diukur, katakan), 2) hambatan, 3) 1–3 langkah berikutnya yang konkret (tandai "saya kerjakan" untuk yang bisa kamu kerjakan sendiri).',
            'Baris terakhir WAJIB persis: PROGRES: <angka 0-100>%'
        ].filter(Boolean).join('\n');
        P.jalankanTerjadwal(t.thread, t.ai, `🎯 Laporan target: ${t.judul}`, perintah)
            .then((teks) => {
                const p = /PROGRES:\s*(\d{1,3})\s*%/i.exec(teks); const persen = p ? Math.min(100, Number(p[1])) : undefined;
                t.log.push({ at: Date.now(), teks: teks.replace(/PROGRES:.*$/im, '').trim().slice(0, 1200), persen }); t.log = t.log.slice(-30);
                if (persen != null) t.persen = persen;
                if (persen != null && persen >= 100) P.kartu(t.thread, { jenis: 'target', status: 'menunggu', data: { id: t.id, ai: t.ai, nama: namaAi(t.ai), judul: t.judul, persen, tanya: 'tercapai' } }, `${namaAi(t.ai)} menilai target "${t.judul}" sudah tercapai`);
            })
            .catch(() => undefined)
            .finally(() => { t.jalan = false; t.terakhirLapor = Date.now(); simpanT(); });
    };

    /* ── Detak: jadwal tiap 30 dtk, target pagi, ringkasan sesi tiap 20 mnt, bersih cadangan mingguan ── */
    setInterval(() => {
        const kini = Date.now();
        for (const j of st.jadwal) {
            if (!j.aktif || j.jalan || j.berikut > kini) continue;
            // Terlewat lama (server mati) → jangan jalankan laporan basi, cukup jadwalkan ulang.
            if (j.aturan.jenis !== 'sekali' && kini - j.berikut > 3 * 3600_000) { j.berikut = berikutnya(j.aturan, kini); simpanJ(); continue; }
            jalankanJadwal(j);
        }
        const w = wibParts(kini);
        if (w.h >= 8 && w.h < 20) for (const t of st.target) if (t.status === 'aktif' && !t.jalan && kini - (t.terakhirLapor || t.dibuat) >= t.laporHari * HARI_MS - 3600_000) { laporTarget(t); break; }
    }, 30_000).unref();
    setInterval(() => { void sesi.detak(); }, 20 * 60_000).unref();
    setTimeout(() => { void sesi.detak(); }, 90_000).unref();
    setTimeout(() => { void poppler(); }, 30_000).unref(); // pasang pembaca PDF sekali bila belum ada
    setInterval(() => { void cadangan.bersihkan().catch(() => undefined); }, 7 * HARI_MS).unref();

    /* ── Kait ke percakapan ── */
    // Potret sebelum AI bekerja; paling lama ditunggu 4 detik supaya balasan tidak tertahan.
    P.sebelumJalan = async () => { await Promise.race([cadangan.pra().catch((e) => console.warn('[Cadangan] pra:', e?.message || e)), new Promise((r) => setTimeout(r, 4000))]); };
    setTimeout(() => { cadangan.awal().catch((e) => console.warn('[Cadangan] awal:', e?.message || e)); }, 60_000).unref();
    P.setelahJalan = (x) => {
        try { kurasi.catatPakai(x); } catch { /* */ }
        try { kurasi.pertimbangkan(x); } catch { /* */ }
        cadangan.pasca(x.ai, x.nama, x.thread).then((c) => {
            if (!c || /^(kerja-|insight-)/.test(x.thread)) return;
            P.kartu(x.thread, { jenis: 'berkas', status: 'menunggu', data: { id: c.id, ai: x.ai, nama: x.nama, file: c.file.slice(0, 20).map((f) => ({ rel: f.rel, jenis: !f.sebelum ? 'baru' : !f.sesudah ? 'dihapus' : 'diubah' })), total: c.file.length } }, `${x.nama} mengubah ${c.file.length} file di Berkas`);
        }).catch((e) => console.warn('[Cadangan] pasca:', e?.message || e));
    };
    P.blokTambahan = (ai, thread, teks) => {
        const t = st.target.filter((x) => x.ai === ai && x.status === 'aktif');
        const out = [
            t.length ? `TARGET AKTIF yang kamu pegang (dorong bila relevan, jangan dibahas kalau tidak nyambung):\n${t.map((x) => `- ${x.judul}${x.ukuran ? ` (ukuran: ${x.ukuran})` : ''}${x.persen != null ? ` · progres ${x.persen}%` : ''}${x.tenggat ? ` · tenggat ${x.tenggat}` : ''}`).join('\n')}` : '',
            sesi.untukPrompt(ai, thread, teks)
        ];
        if (panggil?.ada()) out.push(`Kalau kamu butuh data yang tidak kamu punya — saham IDX (harga, profil, laporan keuangan, peers, kepemilikan/pemegang saham, konglomerasi), berita, pencarian web, harga produk, atau data publik media sosial — minta lewat Panggil dengan menulis satu baris: [[panggil: <jenis> | <data yang dibutuhkan, spesifik>]]. Jenis: ${PINTAS.join(', ')}, atau get (lainnya). Kantor akan meminta izin & biaya ke ${ownerName} dulu; setelah disetujui datanya dikirim ke kamu. Jangan mengarang data sambil menunggu — bilang saja kamu sudah minta izin.`);
        const tl = teks.toLowerCase();
        if (/\b(tiap|setiap|jadwal\w*|rutin|nanti|besok|lusa|ingatkan|pengingat|reminder|pukul|jam \d)/.test(tl)) out.push(`Kalau ${ownerName} memintamu mengerjakan sesuatu secara RUTIN/TERJADWAL atau pada waktu tertentu, tulis satu baris persis: [[jadwal: <kapan, mis. tiap Senin jam 07.00 / besok jam 9 / tiap 3 jam> | <tugas lengkap yang harus dikerjakan saat itu>]] — kantor yang menjalankannya dan hasilnya masuk chat ini. Jangan membuat cron sendiri.`);
        if (/\b(target|goal|sasaran|capai|tercapai|kejar)\b/.test(tl)) out.push(`Kalau ${ownerName} menetapkan target jangka panjang untukmu, tulis satu baris: [[target: <judul> | <ukuran berhasil> | <tenggat YYYY-MM-DD atau kosong>]] — kamu akan diminta melapor progres berkala.`);
        if (/\b(ingat|catat|simpan|jangan lupa)\b/.test(tl)) out.push(`Kalau ada fakta penting yang perlu diingat permanen, tulis satu baris: [[ingat: <fakta singkat>]] (${ownerName} akan menyetujui; jangan PIN/password/nomor rekening).`);
        return out.filter(Boolean).join('\n');
    };
    P.olahPenanda = (thread, ai, out) => {
        if (!/\[\[\s*(jadwal|target|ingat|panggil)\s*:/i.test(out)) return null;
        const nanti: Array<() => void> = [];
        let nPanggil = 0;
        const teks = out.replace(/\[\[\s*(jadwal|target|ingat|panggil)\s*:\s*([^\]]+?)\s*\]\]/gi, (_m, jenis: string, isi: string) => {
            const bag = isi.split('|').map((x) => x.trim());
            nanti.push(() => { try {
                if (/panggil/i.test(jenis)) { if (nPanggil++ < 3) { const j = bag.length > 1 ? bag[0] : 'get'; mintaPanggil(thread, ai, j, (bag.length > 1 ? bag.slice(1).join(' | ') : bag[0]) || ''); } }
                else if (/jadwal/i.test(jenis)) {
                    const j = buatJadwal(ai, threadHasil(thread, ai), bag[0], bag.slice(1).join(' | ') || undefined);
                    P.kartu(thread, { jenis: 'jadwal', status: 'disetujui', data: { id: j.id, ai, nama: namaAi(ai), tugas: j.tugas, aturan: ringkasAturan(j.aturan), berikut: j.berikut } }, `Jadwal dibuat: ${j.tugas.slice(0, 80)}`);
                } else if (/target/i.test(jenis)) {
                    const t = buatTarget(ai, threadHasil(thread, ai), bag[0], bag[1] || '', bag[2] || '');
                    P.kartu(thread, { jenis: 'target', status: 'disetujui', data: { id: t.id, ai, nama: namaAi(ai), judul: t.judul, ukuran: t.ukuran, tenggat: t.tenggat, laporHari: t.laporHari } }, `Target baru untuk ${namaAi(ai)}: ${t.judul}`);
                } else if (!SENSITIF.test(isi) && !ingatan.ada(ai, isi)) {
                    P.kartu(thread, { jenis: 'ingat', status: 'menunggu', data: { ai, nama: namaAi(ai), item: [{ teks: isi.slice(0, 300), berkas: 'MEMORY.md' }] } }, `${namaAi(ai)} ingin mengingat sesuatu`);
                }
            } catch (e: any) { P.info(thread, `⚠️ ${String(e?.message || e).slice(0, 240)}`); } });
            return '';
        }).replace(/\n{3,}/g, '\n\n').trim();
        return { teks, lanjut: () => nanti.forEach((f) => f()) };
    };

    /* ── Perintah garis miring ── */
    P.slash = (thread, teks) => {
        const m = /^\/([a-z]+)\b\s*([\s\S]*)$/i.exec(teks.trim()); if (!m) return null;
        const cmd = m[1].toLowerCase(), arg = m[2].trim();
        if (!PERINTAH_SLASH.some((p) => p.k === `/${cmd}`) && !['help', 'new', 'retry', 'reset'].includes(cmd)) return null; // bukan perintah kantor (mis. skill Hermes /ig-…)
        const ai = aiThread(thread);
        return (async (): Promise<string | void> => {
            switch (cmd) {
                case 'bantuan': case 'help': return `Perintah:\n${PERINTAH_SLASH.map((p) => `${p.k}${p.arg ? ` ${p.arg}` : ''} — ${p.ket}`).join('\n')}`;
                case 'baru': case 'new': case 'reset': { const s = await sesi.sekarang(thread).catch(() => null); P.sesiBaru(thread); return s ? `Sesi sebelumnya dirangkum: "${s.judul}".` : undefined; }
                case 'stop': { const n = P.hentikan(thread); return n ? undefined : 'Tidak ada AI yang sedang bekerja.'; }
                case 'ulang': case 'retry': {
                    // Pesan "/ulang" sendiri tidak boleh jadi pesan terakhir yang diulang.
                    const list = P.baca(thread); const akhir = list[list.length - 1];
                    if (akhir?.dari === 'owner' && /^\/(ulang|retry)\b/i.test(akhir.teks)) { P.ubahPesan(thread, akhir.id, (p) => { p.dari = 'sistem'; p.nama = 'info'; p.teks = '↻ Membuat ulang balasan terakhir'; }); }
                    P.ulang(thread); return;
                }
                case 'ingat': {
                    if (!arg) return 'Tulis faktanya: /ingat Saya lebih suka laporan dalam bentuk poin.';
                    ingatan.ubah(ai, /\b(saya|aku|bapak|pak rico)\b/i.test(arg) ? 'USER.md' : 'MEMORY.md', 'tambah', undefined, arg);
                    return `🧠 Disimpan ke ingatan ${namaAi(ai)}.`;
                }
                case 'jadwal': {
                    if (!arg) { const l = st.jadwal.filter((j) => j.aktif && (j.ai === ai || j.thread === thread)); return l.length ? `Jadwal ${namaAi(ai)}:\n${l.map((j) => `⏰ ${ringkasAturan(j.aturan)} — ${j.tugas.slice(0, 100)} (berikutnya ${tglWib(j.berikut)})`).join('\n')}` : `Belum ada jadwal. Contoh: /jadwal tiap Senin jam 07.00 | rangkum saham bank`; }
                    const [kapan, ...tg] = arg.split('|');
                    const j = buatJadwal(ai, threadHasil(thread, ai), kapan.trim(), tg.join('|').trim() || undefined);
                    P.kartu(thread, { jenis: 'jadwal', status: 'disetujui', data: { id: j.id, ai, nama: namaAi(ai), tugas: j.tugas, aturan: ringkasAturan(j.aturan), berikut: j.berikut } }, `Jadwal dibuat: ${j.tugas.slice(0, 80)}`);
                    return;
                }
                case 'target': {
                    if (!arg) { const l = st.target.filter((t) => t.ai === ai && t.status === 'aktif'); return l.length ? `Target ${namaAi(ai)}:\n${l.map((t) => `🎯 ${t.judul}${t.persen != null ? ` · ${t.persen}%` : ''}${t.tenggat ? ` · tenggat ${t.tenggat}` : ''}`).join('\n')}` : 'Belum ada target. Contoh: /target Akun X tembus 1.000 follower | 1.000 follower | 2027-03-31'; }
                    const b = arg.split('|').map((x) => x.trim());
                    const t = buatTarget(ai, threadHasil(thread, ai), b[0], b[1] || '', b[2] || '');
                    P.kartu(thread, { jenis: 'target', status: 'disetujui', data: { id: t.id, ai, nama: namaAi(ai), judul: t.judul, ukuran: t.ukuran, tenggat: t.tenggat, laporHari: t.laporHari } }, `Target baru untuk ${namaAi(ai)}: ${t.judul}`);
                    return;
                }
                case 'ringkas': { const s = await sesi.sekarang(thread); return s ? `📝 **${s.judul}**\n${s.ringkas}${s.poin.length ? `\n${s.poin.map((p) => `• ${p}`).join('\n')}` : ''}` : 'Belum ada percakapan baru untuk dirangkum.'; }
                case 'cari': {
                    if (arg.length < 2) return 'Tulis kata yang dicari: /cari laporan omzet';
                    const s = sesi.cari(arg, 5), p = P.cariSemua(arg, 5);
                    return [s.length ? `Sesi:\n${s.map((x) => `📝 [${tglWib(x.sampai)}] ${x.nama} — ${x.judul}: ${x.ringkas.slice(0, 160)}`).join('\n')}` : '', p.length ? `Pesan:\n${p.map((x) => `💬 [${tglWib(x.at)}] ${x.nama} · ${x.dari}: ${x.teks.slice(0, 140)}`).join('\n')}` : ''].filter(Boolean).join('\n\n') || 'Tidak ada yang cocok.';
                }
                case 'model': {
                    if (!aiAda(thread)) return 'Ganti otak hanya di chat pribadi AI.';
                    const o = /claude/i.test(arg) ? 'claude' : /hermes/i.test(arg) ? 'hermes' : null;
                    if (!o) return `Otak ${namaAi(ai)} sekarang: ${profil.atur(ai).otak}. Pakai /model hermes atau /model claude.`;
                    profil.simpan(ai, { otak: o }); return `Otak chat ${namaAi(ai)}: ${o === 'claude' ? 'Claude' : 'Hermes'}.`;
                }
                case 'biaya': {
                    const awal = (() => { const w = wibParts(Date.now()); return dariWib(w.y, w.m, w.d, 0, 0); })();
                    const per = new Map<string, { tok: number; usd: number; n: number }>();
                    for (const t of sesi.threads()) for (const p of P.baca(t)) if (p.at >= awal && p.tok) { const r = per.get(p.dari) || { tok: 0, usd: 0, n: 0 }; r.tok += p.tok; r.usd += p.usd || 0; r.n++; per.set(p.dari, r); }
                    if (!per.size) return 'Belum ada balasan AI hari ini yang tercatat.';
                    const tot = [...per.values()].reduce((a, b) => ({ tok: a.tok + b.tok, usd: a.usd + b.usd, n: a.n + b.n }), { tok: 0, usd: 0, n: 0 });
                    return `Perkiraan pemakaian chat hari ini (token ≈ panjang teks ÷ 3,8; tugas otomatis tidak dihitung):\n${[...per.entries()].sort((a, b) => b[1].tok - a[1].tok).map(([id, r]) => `• ${namaAi(id)}: ${r.n} balasan · ~${(r.tok / 1000).toLocaleString('id-ID', { maximumFractionDigits: 1 })}rb token${r.usd ? ` · $${r.usd.toFixed(3)}` : ''}`).join('\n')}\nTotal ~${(tot.tok / 1000).toLocaleString('id-ID', { maximumFractionDigits: 1 })}rb token${tot.usd ? ` · $${tot.usd.toFixed(3)} (Claude)` : ''}.`;
                }
                case 'skill': {
                    const s = kurasi.status(ai);
                    return [`Skill buatan ${ownerName} di ${namaAi(ai)}: ${s.bapak.length ? '' : 'belum ada.'}`, ...s.bapak.map((x) => `• ${x.nama} — dipakai ${x.n}×${x.akhir ? `, terakhir ${tglWib(x.akhir)}` : ''}${x.basi ? ' · BASI (30+ hari tak dipakai)' : ''}`), s.bawaan.length ? `Skill bawaan yang terpakai: ${s.bawaan.slice(0, 8).map((x) => `${x.slug} (${x.n}×)`).join(', ')}` : ''].filter(Boolean).join('\n');
                }
                case 'pulihkan': {
                    const l = cadangan.log.filter((c) => !c.pulih && !c.balikan).slice(-5).reverse();
                    if (!l.length) return 'Belum ada file yang diubah AI dalam 30 hari terakhir.';
                    for (const c of l.slice(0, 3)) P.kartu(thread, { jenis: 'berkas', status: 'menunggu', data: { id: c.id, ai: c.ai, nama: c.nama, file: c.file.slice(0, 20).map((f) => ({ rel: f.rel, jenis: !f.sebelum ? 'baru' : !f.sesudah ? 'dihapus' : 'diubah' })), total: c.file.length, at: c.at } }, `${c.nama} mengubah ${c.file.length} file (${tglWib(c.at)})`);
                    return;
                }
            }
        })();
    };

    /* ── Rute ── */
    const salah = (res: any, e: any, kode = 400) => res.status(kode).json({ ok: false, error: String(e?.message || e) });
    const cekAi = (req: any, res: any) => { const id = String(req.params.id || req.body?.ai || ''); if (!aiAda(id)) { res.status(404).json({ ok: false, error: 'AI tidak ditemukan.' }); return null; } return id; };
    app.get('/api/kantor/chat-perintah', requireToken, (_req, res) => { res.json({ ok: true, perintah: PERINTAH_SLASH }); });
    app.post('/api/kantor/chat/:id/ulang', requireToken, (req, res) => { try { P.ulang(String(req.params.id)); res.json({ ok: true }); } catch (e) { salah(res, e); } });
    app.post('/api/kantor/chat/:id/edit', requireToken, (req, res) => { try { P.editKirim(String(req.params.id), String(req.body?.id || ''), String(req.body?.teks || '')); res.json({ ok: true }); } catch (e) { salah(res, e); } });
    app.post('/api/kantor/chat/:id/ringkas', requireToken, async (req, res) => { try { res.json({ ok: true, sesi: await sesi.sekarang(String(req.params.id)) }); } catch (e) { salah(res, e); } });
    app.get('/api/kantor/sesi', requireToken, (req, res) => { const q = String(req.query.q || '').slice(0, 100); res.json({ ok: true, sesi: q ? sesi.cari(q, 30) : sesi.st.sesi.slice(-30).reverse() }); });
    // Kartu: setujui / tolak usulan (skill, ingatan), kembalikan berkas, tandai target.
    app.post('/api/kantor/chat/:id/kartu/:pid', requireToken, async (req, res) => {
        const thread = String(req.params.id), pid = String(req.params.pid), aksi = String(req.body?.aksi || '');
        try {
            const p = P.cariPesan(thread, pid); if (!p?.kartu) throw new Error('Kartu tidak ditemukan.');
            const k = p.kartu; const tutup = (status: NonNullable<typeof k.status>, extra: any = {}) => P.ubahPesan(thread, pid, (x) => { x.kartu!.status = status; Object.assign(x.kartu!.data, extra); });
            if (k.jenis === 'skill') {
                if (k.status !== 'menunggu') throw new Error('Usulan ini sudah diputuskan.');
                if (aksi === 'tolak') tutup('ditolak');
                else { const sk = { ...k.data.skill, ...(req.body?.skill || {}) }; const s = profil.simpanSkill(k.data.ai, { nama: String(sk.nama || ''), deskripsi: String(sk.deskripsi || ''), isi: String(sk.isi || '') }); tutup('disetujui', { slug: s.slug }); }
            } else if (k.jenis === 'ingat') {
                if (k.status !== 'menunggu') throw new Error('Usulan ini sudah diputuskan.');
                if (aksi === 'tolak') tutup('ditolak');
                else {
                    const pilih: number[] = Array.isArray(req.body?.pilih) ? req.body.pilih.map(Number) : k.data.item.map((_: any, i: number) => i);
                    const hasil: string[] = [];
                    for (const i of pilih) { const it = k.data.item[i]; if (!it) continue; try { ingatan.ubah(k.data.ai, it.berkas, 'tambah', undefined, String(req.body?.teks?.[i] ?? it.teks)); hasil.push(it.teks); } catch (e: any) { throw new Error(`${e?.message || e}`); } }
                    tutup('disetujui', { disimpan: hasil.length });
                }
            } else if (k.jenis === 'berkas') {
                if (aksi !== 'pulihkan') throw new Error('Aksi tidak dikenal.');
                const r = await cadangan.pulihkan(k.data.id, ownerName); tutup('dipulihkan', { balikan: r.id });
                P.info(thread, `↩ ${r.file.length} file dikembalikan ke kondisi sebelum ${k.data.nama} bekerja. Kondisi sebelumnya tetap dicadangkan.`);
            } else if (k.jenis === 'target') {
                const t = st.target.find((x) => x.id === k.data.id); if (!t) throw new Error('Target tidak ditemukan.');
                if (aksi === 'tercapai') { t.status = 'tercapai'; t.persen = 100; simpanT(); tutup('selesai', { hasil: 'tercapai' }); }
                else if (aksi === 'batal') { t.status = 'batal'; simpanT(); tutup('selesai', { hasil: 'batal' }); }
                else if (aksi === 'lanjut') tutup('selesai', { hasil: 'lanjut' });
                else throw new Error('Aksi tidak dikenal.');
            } else if (k.jenis === 'panggil') {
                if (k.status !== 'menunggu') throw new Error('Permintaan ini sudah diputuskan.');
                if (aksi === 'tolak') { tutup('ditolak'); P.info(thread, `${ownerName} menolak pemakaian Panggil — ${k.data.nama} lanjut tanpa data itu.`); }
                else if (aksi === 'setujui') { tutup('proses'); void jalankanPanggil(thread, pid); }
                else throw new Error('Aksi tidak dikenal.');
            } else if (k.jenis === 'jadwal') {
                const j = st.jadwal.find((x) => x.id === k.data.id); if (!j) throw new Error('Jadwal tidak ditemukan.');
                if (aksi === 'batal') { j.aktif = false; simpanJ(); tutup('ditolak'); }
                else if (aksi === 'jalankan') jalankanJadwal(j, true);
                else throw new Error('Aksi tidak dikenal.');
            } else throw new Error('Kartu ini tidak punya aksi.');
            res.json({ ok: true, pesan: P.cariPesan(thread, pid) });
        } catch (e) { salah(res, e); }
    });
    // Ingatan
    app.get('/api/kantor/ai/:id/ingatan', requireToken, (req, res) => { const id = cekAi(req, res); if (id) res.json({ ok: true, berkas: ingatan.daftar(id) }); });
    app.post('/api/kantor/ai/:id/ingatan', requireToken, (req, res) => {
        const id = cekAi(req, res); if (!id) return;
        try { res.json({ ok: true, berkas: ingatan.ubah(id, String(req.body?.berkas || 'MEMORY.md') as BerkasIngat, String(req.body?.aksi || 'tambah') as any, req.body?.i != null ? Number(req.body.i) : undefined, String(req.body?.teks || '')) }); } catch (e) { salah(res, e); }
    });
    // Kurasi skill
    app.get('/api/kantor/ai/:id/skill-kurasi', requireToken, (req, res) => { const id = cekAi(req, res); if (id) res.json({ ok: true, ...kurasi.status(id) }); });
    app.post('/api/kantor/ai/:id/skill/:slug/arsip', requireToken, (req, res) => { const id = cekAi(req, res); if (!id) return; try { kurasi.arsipkan(id, String(req.params.slug)); res.json({ ok: true }); } catch (e) { salah(res, e); } });
    app.post('/api/kantor/ai/:id/skill/:slug/pulihkan', requireToken, (req, res) => { const id = cekAi(req, res); if (!id) return; try { kurasi.pulihkan(id, String(req.params.slug)); res.json({ ok: true }); } catch (e) { salah(res, e); } });
    // Jadwal & target
    const tampilJ = (j: Jadwal) => ({ ...j, nama: namaAi(j.ai), ringkas: ringkasAturan(j.aturan) });
    app.get('/api/kantor/otomatis', requireToken, (req, res) => {
        const ai = String(req.query.ai || '');
        res.json({ ok: true, jadwal: st.jadwal.filter((j) => !ai || j.ai === ai).sort((a, b) => Number(b.aktif) - Number(a.aktif) || a.berikut - b.berikut).map(tampilJ), target: st.target.filter((t) => !ai || t.ai === ai).sort((a, b) => Number(b.status === 'aktif') - Number(a.status === 'aktif') || b.dibuat - a.dibuat).map((t) => ({ ...t, nama: namaAi(t.ai) })) });
    });
    app.post('/api/kantor/jadwal/uji', requireToken, (req, res) => { const k = bacaKapan(String(req.body?.kapan || '')); res.json({ ok: true, hasil: k ? { ringkas: ringkasAturan(k.aturan), berikut: berikutnya(k.aturan, Date.now()), sisa: k.sisa } : null }); });
    app.post('/api/kantor/jadwal', requireToken, (req, res) => { const id = cekAi(req, res); if (!id) return; try { res.json({ ok: true, jadwal: tampilJ(buatJadwal(id, id, String(req.body?.kapan || ''), String(req.body?.tugas || '') || undefined)) }); } catch (e) { salah(res, e); } });
    app.post('/api/kantor/jadwal/:jid', requireToken, (req, res) => {
        const j = st.jadwal.find((x) => x.id === String(req.params.jid)); if (!j) { salah(res, 'Jadwal tidak ditemukan.', 404); return; }
        const aksi = String(req.body?.aksi || '');
        if (aksi === 'jeda') j.aktif = false;
        else if (aksi === 'lanjut') { j.aktif = true; j.berikut = berikutnya(j.aturan, Date.now()); }
        else if (aksi === 'hapus') st.jadwal = st.jadwal.filter((x) => x !== j);
        else if (aksi === 'jalankan') jalankanJadwal(j, true);
        else { salah(res, 'Aksi tidak dikenal.'); return; }
        simpanJ(); res.json({ ok: true });
    });
    app.post('/api/kantor/target', requireToken, (req, res) => { const id = cekAi(req, res); if (!id) return; try { res.json({ ok: true, target: buatTarget(id, id, String(req.body?.judul || ''), String(req.body?.ukuran || ''), String(req.body?.tenggat || ''), Number(req.body?.laporHari) || 3) }); } catch (e) { salah(res, e); } });
    app.post('/api/kantor/target/:tid', requireToken, (req, res) => {
        const t = st.target.find((x) => x.id === String(req.params.tid)); if (!t) { salah(res, 'Target tidak ditemukan.', 404); return; }
        const aksi = String(req.body?.aksi || '');
        if (aksi === 'lapor') laporTarget(t);
        else if (aksi === 'tercapai') { t.status = 'tercapai'; t.persen = 100; }
        else if (aksi === 'batal') t.status = 'batal';
        else if (aksi === 'aktif') t.status = 'aktif';
        else if (aksi === 'hapus') st.target = st.target.filter((x) => x !== t);
        else { salah(res, 'Aksi tidak dikenal.'); return; }
        simpanT(); res.json({ ok: true });
    });
    // Cadangan berkas
    app.get('/api/kantor/cadangan-berkas', requireToken, (_req, res) => { res.json({ ok: true, log: cadangan.log.slice(-60).reverse().map((c) => ({ ...c, file: c.file.slice(0, 30).map((f) => ({ rel: f.rel, jenis: !f.sebelum ? 'baru' : !f.sesudah ? 'dihapus' : 'diubah' })), total: c.file.length })) }); });
    app.post('/api/kantor/cadangan-berkas/:cid/pulihkan', requireToken, async (req, res) => { try { const r = await cadangan.pulihkan(String(req.params.cid), ownerName); res.json({ ok: true, file: r.file.length }); } catch (e) { salah(res, e); } });
    // Suara → teks
    app.post('/api/kantor/suara/teks', requireToken, express.raw({ type: () => true, limit: '15mb' }), async (req, res) => {
        try {
            const buf = req.body as Buffer; if (!Buffer.isBuffer(buf) || buf.length < 500) throw new Error('Rekaman kosong atau terlalu pendek.');
            const r = d.router(); res.json({ ok: true, ...(await suaraKeTeks(buf, String(req.query.mime || req.headers['content-type'] || 'audio/webm'), (k) => r?.kunci(k) || process.env[k] || '')) });
        } catch (e) { salah(res, e); }
    });
    return { ingatan, sesi, kurasi, cadangan, st, aturPanggil: (p: Panggil) => { panggil = p; } };
}
