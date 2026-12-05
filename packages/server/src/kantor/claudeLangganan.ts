/**
 * Otak berat dari langganan Claude Pak Rico (jatah "pemakaian otomatis": kredit bulanan senilai biaya langganan, tarif API).
 * - Memanggil Claude Code RESMI (`claude -p`) yang Pak Rico login sendiri di VPS. Kantor tidak pernah membaca/menyimpan token login.
 * - Dipakai tugas berat & kerja tim konten (riset, ide, cek fakta, naskah). Chat & tugas rutin lain tetap FreeLLM/Hermes.
 * - Hanya-baca: --permission-mode dontAsk + alat Read/Grep/Glob/WebSearch/WebFetch, di folder kerja kosong (data/claude-kerja),
 *   jadi tidak bisa mengubah berkas kantor atau menjalankan perintah.
 * - Jatah (langganan Claude Pro dibatasi per jendela 5 jam & per minggu, dipakai bersama Pak Rico):
 *   mode Hemat / Normal / Maksimal = batas jumlah tugas kantor per 5 jam & per minggu. Maksimal = sampai Claude sendiri bilang limit.
 *   Kena limit dari Claude → jeda sampai jam reset (atau 1 jam), tugas pindah ke otak berikutnya.
 */
import fs from 'fs';
import os from 'os';
import path from 'path';
import { spawn } from 'child_process';

export type ModeClaude = 'hemat' | 'normal' | 'maksimal';
const BATAS: Record<ModeClaude, { jam5: number; minggu: number }> = { hemat: { jam5: 6, minggu: 50 }, normal: { jam5: 15, minggu: 140 }, maksimal: { jam5: 1e9, minggu: 1e9 } };
interface Catatan {
    bulan: string; usdBulan: number; hari: string; usdHari: number; n: number; gagal: number; beruntun?: number; galat: string; galatAt: number; butuhLoginAt: number; terakhirAt: number;
    mode?: ModeClaude; jejak?: number[]; limitSampai?: number
}
const wib = () => new Date(Date.now() + 7 * 3600_000);
const bulanIni = () => wib().toISOString().slice(0, 7);
const hariIni = () => wib().toISOString().slice(0, 10);

export class ClaudeLangganan {
    private file: string; private kerja: string;
    private c: Catatan;
    constructor(private dataDir: string, private hermesHome: string, private env: Record<string, string | undefined> = process.env) {
        this.file = path.join(dataDir, 'claude-langganan.json');
        this.kerja = path.join(dataDir, 'claude-kerja');
        try { this.c = JSON.parse(fs.readFileSync(this.file, 'utf8')); } catch { this.c = { bulan: bulanIni(), usdBulan: 0, hari: hariIni(), usdHari: 0, n: 0, gagal: 0, galat: '', galatAt: 0, butuhLoginAt: 0, terakhirAt: 0 }; }
    }
    private simpan() { try { fs.writeFileSync(this.file, JSON.stringify(this.c)); } catch { /* */ } }
    private gulir() {
        if (this.c.bulan !== bulanIni()) { this.c.bulan = bulanIni(); this.c.usdBulan = 0; this.c.n = 0; this.c.gagal = 0; }
        if (this.c.hari !== hariIni()) { this.c.hari = hariIni(); this.c.usdHari = 0; }
    }
    bin(): string | null {
        const kandidat = [this.env.CLAUDE_BIN, path.join(os.homedir(), '.local', 'bin', 'claude'), path.join(os.homedir(), '.claude', 'local', 'claude'), '/usr/local/bin/claude', '/usr/bin/claude'];
        for (const k of kandidat) if (k && fs.existsSync(k)) return k;
        return null;
    }
    /** Kredit bulanan (dikurangi $1 cadangan supaya tidak menyentuh "extra usage"). */
    private bulanan() { return Math.max(1, (Number(this.env.KANTOR_CLAUDE_BULANAN) || 20) - 1); }
    /** Jatah hari ini = sisa kredit bulan ini dibagi sisa hari (termasuk hari ini). Hemat hari ini = lebih longgar besok. */
    jatahHari() {
        this.gulir();
        const w = wib(); const akhir = new Date(Date.UTC(w.getUTCFullYear(), w.getUTCMonth() + 1, 0)).getUTCDate();
        const sisaHari = akhir - w.getUTCDate() + 1;
        const sisaBulan = Math.max(0, this.bulanan() - this.c.usdBulan + this.c.usdHari);
        return +(sisaBulan / sisaHari).toFixed(3);
    }
    /** Boleh dipakai sekarang? (terpasang, tidak sedang menunggu login, masih ada jatah hari ini) */
    boleh(): boolean {
        if (this.env.KANTOR_CLAUDE_MATI === '1' || !this.bin()) return false;
        if (this.c.butuhLoginAt && Date.now() - this.c.butuhLoginAt < 6 * 3600_000) return false;
        if (this.c.galatAt && Date.now() - this.c.galatAt < 30 * 60_000 && (this.c.beruntun || 0) >= 3) return false;
        if (this.c.limitSampai && Date.now() < this.c.limitSampai) return false;
        const b = BATAS[this.mode()], j = this.jejak();
        return j.filter((t) => t > Date.now() - 5 * 3600_000).length < b.jam5 && j.length < b.minggu;
    }
    mode(): ModeClaude { return this.c.mode && BATAS[this.c.mode] ? this.c.mode : 'normal'; }
    aturMode(m: ModeClaude) { if (!BATAS[m]) throw new Error('Mode tidak dikenal.'); this.c.mode = m; if (m === 'maksimal') this.c.limitSampai = 0; this.simpan(); }
    /** Waktu tugas-tugas kantor 7 hari terakhir (untuk menghitung jatah per 5 jam & per minggu). */
    private jejak() { const j = (this.c.jejak || []).filter((t) => t > Date.now() - 7 * 86400_000); this.c.jejak = j; return j; }
    status() {
        this.gulir();
        const bin = this.bin();
        const login = this.c.butuhLoginAt && Date.now() - this.c.butuhLoginAt < 6 * 3600_000;
        return {
            terpasang: !!bin, perluLogin: !!login, aktif: this.boleh(),
            bulan: this.c.bulan, terpakaiBulan: +this.c.usdBulan.toFixed(3), kreditBulan: this.bulanan() + 1,
            terpakaiHari: +this.c.usdHari.toFixed(3), jatahHari: this.jatahHari(), tugasBulan: this.c.n, gagalBulan: this.c.gagal,
            mode: this.mode(), tugas5Jam: this.jejak().filter((t) => t > Date.now() - 5 * 3600_000).length, batas5Jam: BATAS[this.mode()].jam5 >= 1e9 ? null : BATAS[this.mode()].jam5,
            tugasMinggu: this.jejak().length, batasMinggu: BATAS[this.mode()].minggu >= 1e9 ? null : BATAS[this.mode()].minggu, limitSampai: this.c.limitSampai && this.c.limitSampai > Date.now() ? this.c.limitSampai : 0,
            galat: this.c.galat, galatAt: this.c.galatAt, terakhirAt: this.c.terakhirAt
        };
    }
    /** Persona AI dari Hermes (SOUL.md + ingatan) supaya Claude menjawab sebagai anggota tim yang sama. */
    private persona(aiId: string) {
        const dir = aiId === 'default' ? this.hermesHome : path.join(this.hermesHome, 'profiles', aiId);
        const baca = (f: string, n: number) => { try { return fs.readFileSync(path.join(dir, f), 'utf8').slice(0, n); } catch { return ''; } };
        return [baca('SOUL.md', 12_000), baca(path.join('memories', 'USER.md'), 4000), baca(path.join('memories', 'MEMORY.md'), 8000)].filter(Boolean).join('\n\n---\n\n');
    }
    /** Jalankan satu tugas berat. Melempar galat kalau gagal (pemanggil pindah ke OpenRouter). */
    async jalankan(aiId: string, prompt: string): Promise<{ teks: string; usd: number }> {
        const bin = this.bin(); if (!bin) throw new Error('Claude Code belum terpasang di VPS.');
        fs.mkdirSync(this.kerja, { recursive: true });
        // Pengaman satu tugas (nilai setara tarif API, bukan tagihan — langganan Pro tidak ditagih per pakai): cegah satu tugas berputar terlalu lama.
        const batas = Math.max(0.5, Number(this.env.KANTOR_CLAUDE_PER_TUGAS) || 3);
        const sistem = [
            this.persona(aiId),
            'Kamu sedang dijalankan oleh aplikasi Kantor Virtual sebagai "otak berat" untuk satu tugas sulit. Kamu hanya bisa membaca & mencari di web; tidak bisa menjalankan perintah atau mengubah berkas.',
            'Kalau tugas butuh aksi (mengirim berkas, mengubah jadwal, mencatat transaksi), jelaskan hasil analisismu lalu tulis langkah yang perlu dijalankan; anggota tim akan mengerjakannya.'
        ].filter(Boolean).join('\n\n');
        const args = ['-p', 'Kerjakan tugas yang diberikan lewat masukan (stdin) di bawah ini. Jawab langsung hasilnya.', '--output-format', 'json', '--permission-mode', 'dontAsk', '--allowedTools', 'Read,Grep,Glob,WebSearch,WebFetch',
            '--max-budget-usd', batas.toFixed(2), '--append-system-prompt', sistem,
            // Abaikan semua server MCP dari pengaturan Claude di VPS (tidak dibutuhkan kantor; bisa gagal login OAuth & memperlambat).
            '--strict-mcp-config'];
        if (this.env.KANTOR_CLAUDE_MODEL) args.push('--model', this.env.KANTOR_CLAUDE_MODEL);
        const keluar = await new Promise<{ code: number | null; out: string; err: string }>((ok) => {
            const p = spawn(bin, args, { cwd: this.kerja, env: { PATH: process.env.PATH || '', HOME: os.homedir(), LANG: 'C.UTF-8' }, stdio: ['pipe', 'pipe', 'pipe'] });
            let out = '', err = '';
            const t = setTimeout(() => p.kill('SIGINT'), 10 * 60_000);
            p.stdout.on('data', (d) => (out += d)); p.stderr.on('data', (d) => (err += d));
            p.on('close', (code) => { clearTimeout(t); ok({ code, out, err }); });
            p.on('error', (e) => { clearTimeout(t); ok({ code: -1, out, err: String(e?.message || e) }); });
            p.stdin.end(prompt.slice(0, 900_000));
        });
        let j: any = null; try { j = JSON.parse(keluar.out.trim().split('\n').filter(Boolean).pop() || ''); } catch { /* bukan JSON */ }
        const usd = Number(j?.total_cost_usd) || 0;
        this.gulir();
        this.c.usdBulan += usd; this.c.usdHari += usd; this.c.terakhirAt = Date.now();
        const teks = String(j?.result ?? '').trim();
        const galat = j?.is_error || keluar.code !== 0 || !teks;
        if (galat) {
            // Baris peringatan (mis. [mcp-sdk] …) bukan penyebab — ambil baris galat yang sebenarnya.
            const err = keluar.err.split('\n').filter((l) => l.trim() && !/^\s*\[(mcp|mcp-sdk|warn|debug)/i.test(l) && !/SEP-\d+/.test(l)).join(' ');
            const pesan = (teks || err || keluar.out || `berhenti tanpa jawaban (kode ${keluar.code})`).replace(/\s+/g, ' ').slice(0, 300);
            if (/login|log in|authenticat|api key|credential|unauthori|401|oauth/i.test(pesan)) this.c.butuhLoginAt = Date.now();
            if (/usage limit|limit reached|rate limit|too many|429|resets?\b|batas/i.test(pesan)) {
                // Kena limit langganan → istirahat sampai jam reset (kalau tertulis sebagai epoch), selain itu 1 jam.
                const ep = Number((pesan.match(/\|(\d{10})\b/) || [])[1]) * 1000;
                this.c.limitSampai = ep > Date.now() && ep < Date.now() + 8 * 86400_000 ? ep : Date.now() + 3600_000;
            }
            this.c.gagal++; this.c.beruntun = (this.c.beruntun || 0) + 1; this.c.galat = pesan; this.c.galatAt = Date.now(); this.simpan();
            throw new Error(`Claude (langganan): ${pesan}`);
        }
        this.c.n++; this.c.butuhLoginAt = 0; this.c.beruntun = 0; this.c.limitSampai = 0; this.c.jejak = [...this.jejak(), Date.now()]; this.simpan();
        return { teks, usd };
    }
}
