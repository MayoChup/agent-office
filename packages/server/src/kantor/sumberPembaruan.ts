/**
 * Sumber pembaruan otomatis (GitHub). Untuk repo PRIVATE, VPS butuh token baca-saja milik Pak Rico.
 * Token & nama repo hanya ditulis ke folder aplikasi ($DIR/.gh-token mode 600, $DIR/.repo) SETELAH "Cek akses" berhasil:
 * rilis kantor-latest + paketnya terbukti bisa dibaca. Token tidak pernah dikirim balik ke layar atau ditulis ke log.
 */
import fs from 'fs';
import path from 'path';

const REPO_BAWAAN = 'MayoChup/office-ai-system-rico';
const ASET = 'kantor-virtual-linux-x64.tar.gz';
export class SumberPembaruan {
    readonly dir: string;
    constructor(private kabari: (t: string) => void) {
        this.dir = path.dirname(process.argv[1] || process.cwd());
        // Pengingat token sebelum kedaluwarsa (sekali sehari, 14 hari terakhir).
        setInterval(() => this.ingatkan(), 6 * 3600_000).unref();
        setTimeout(() => this.ingatkan(), 120_000).unref();
    }
    private f(n: string) { return path.join(this.dir, n); }
    private baca(n: string) { try { return fs.readFileSync(this.f(n), 'utf8').trim(); } catch { return ''; } }
    status() {
        const exp = this.baca('.gh-token-exp'); const t = exp ? Date.parse(exp.replace(/ UTC$/, 'Z').replace(' ', 'T')) : NaN;
        return { repo: this.baca('.repo') || REPO_BAWAAN, private: !!this.baca('.gh-token'), kedaluwarsa: Number.isFinite(t) ? t : null, gagal: this.baca('.gh-gagal') || null, versi: this.baca('.deployed') || null };
    }
    private ingatkan() {
        const s = this.status(); if (!s.private || !s.kedaluwarsa) return;
        const sisa = Math.ceil((s.kedaluwarsa - Date.now()) / 86400_000);
        const hari = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
        if (sisa <= 14 && this.baca('.gh-ingat') !== hari) {
            fs.writeFileSync(this.f('.gh-ingat'), hari);
            this.kabari(sisa > 0 ? `🔑 Token GitHub untuk pembaruan otomatis habis dalam ${sisa} hari. Buat token baru (baca-saja) lalu simpan di Tugas → Model AI → Sumber pembaruan, supaya kantor tetap bisa diperbarui.` : '🔑 Token GitHub untuk pembaruan otomatis sudah kedaluwarsa — kantor tidak bisa diperbarui sampai token baru disimpan di Tugas → Model AI → Sumber pembaruan.');
        }
    }
    /** Uji akses repo (+token). simpan=true → tulis berkas hanya kalau uji berhasil. */
    async cek(repo: string, token: string, simpan: boolean) {
        if (!/^[\w.-]{1,100}\/[\w.-]{1,100}$/.test(repo)) throw new Error('Nama repo harus berbentuk pemilik/nama, mis. MayoChup/kantor-rico.');
        if (token && !/^(github_pat_|ghp_)[A-Za-z0-9_]{20,300}$/.test(token)) throw new Error('Token tidak dikenali. Gunakan fine-grained token (diawali github_pat_).');
        const tk = token || this.baca('.gh-token');
        const h: Record<string, string> = { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'kantor-virtual' };
        if (tk) h.Authorization = `Bearer ${tk}`;
        const r = await fetch(`https://api.github.com/repos/${repo}/releases/tags/kantor-latest`, { headers: h, signal: AbortSignal.timeout(20_000) });
        if (r.status === 404) throw new Error(tk ? 'Repo atau rilis "kantor-latest" tidak ditemukan dengan token ini. Pastikan tokennya untuk repo itu (Contents: Read-only) dan build pertama di repo baru sudah selesai.' : 'Repo tidak ditemukan atau private (perlu token).');
        if (r.status === 401) throw new Error('Token ditolak GitHub (salah atau sudah kedaluwarsa).');
        if (r.status === 403) throw new Error('GitHub menolak (403): token belum punya izin Contents: Read-only untuk repo ini, atau batas permintaan GitHub sedang habis — coba lagi beberapa menit.');
        if (!r.ok) throw new Error(`GitHub menjawab ${r.status}.`);
        const j: any = await r.json();
        const a = (j.assets || []).find((x: any) => x.name === ASET);
        if (!a) throw new Error('Rilis ditemukan, tapi paket kantor belum ada. Tunggu build pertama di repo itu selesai.');
        // Pastikan paketnya benar-benar bisa diunduh dengan token ini (bukan cuma daftarnya).
        const d = await fetch(`https://api.github.com/repos/${repo}/releases/assets/${a.id}`, { headers: { ...h, Accept: 'application/octet-stream', Range: 'bytes=0-1023' }, redirect: 'follow', signal: AbortSignal.timeout(30_000) });
        if (!d.ok && d.status !== 206) throw new Error(`Daftar rilis terbaca, tapi paket tidak bisa diunduh (${d.status}).`);
        await d.arrayBuffer().catch(() => undefined);
        const exp = r.headers.get('github-authentication-token-expiration') || '';
        if (simpan) {
            if (token) { fs.writeFileSync(this.f('.gh-token'), token, { mode: 0o600 }); fs.chmodSync(this.f('.gh-token'), 0o600); }
            fs.writeFileSync(this.f('.repo'), repo);
            fs.writeFileSync(this.f('.gh-token-exp'), exp);
            try { fs.rmSync(this.f('.gh-gagal'), { force: true }); } catch { /* */ }
        }
        return { ok: true, versi: String(j.target_commitish || '').slice(0, 7), dibuat: j.published_at || j.created_at, kedaluwarsa: exp || null };
    }
    /** Kembali ke repo publik bawaan (hapus token & nama repo). */
    kembali() { for (const n of ['.gh-token', '.repo', '.gh-token-exp', '.gh-gagal']) try { fs.rmSync(this.f(n), { force: true }); } catch { /* */ } }
}
