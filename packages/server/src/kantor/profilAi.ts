/**
 * Profil AI yang bisa diatur Pak Rico dari aplikasi (halaman profil di chat):
 *  - Instruksi khusus: selalu ditempel di awal tiap prompt AI itu (chat & tugas). Disimpan di kantor, bukan di SOUL.md,
 *    supaya tidak bentrok dengan aturan sistem yang dipasang otomatis di SOUL.md.
 *  - Skill buatan Bapak: ditulis sebagai skill Hermes asli (SKILL.md) di folder profil: skills/kantor-bapak/<nama>/SKILL.md.
 *    Hermes memuatnya di setiap jalan berikutnya.
 *  - Otak chat: 'hermes' (bawaan profil, pakai alat & skill) atau 'claude' (langganan Claude Pak Rico, bila tersedia).
 * Hanya membaca: SOUL.md, daftar skill bawaan, berkas ingatan (memories/*.md).
 */
import fs from 'fs';
import path from 'path';

export interface AturProfil { instruksi: string; otak: 'hermes' | 'claude'; ubah: number }
export interface SkillBapak { slug: string; nama: string; deskripsi: string; isi: string; ubah: number }
const slugDari = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_]+/g, '-').replace(/-+/g, '-').slice(0, 48);

export class ProfilAi {
    private dir: string;
    constructor(dataDir: string, private hermesHome: string) { this.dir = path.join(dataDir, 'profil-ai'); fs.mkdirSync(this.dir, { recursive: true }); }
    private f(id: string) { return path.join(this.dir, `${id.replace(/[^\w-]/g, '_')}.json`); }
    profilDir(id: string) { return id === 'default' ? this.hermesHome : path.join(this.hermesHome, 'profiles', id); }
    atur(id: string): AturProfil { try { return { instruksi: '', otak: 'hermes', ubah: 0, ...JSON.parse(fs.readFileSync(this.f(id), 'utf8')) }; } catch { return { instruksi: '', otak: 'hermes', ubah: 0 }; } }
    simpan(id: string, x: Partial<AturProfil>) {
        const a = { ...this.atur(id), ...x, ubah: Date.now() };
        a.instruksi = String(a.instruksi || '').slice(0, 4000);
        if (a.otak !== 'claude') a.otak = 'hermes';
        fs.writeFileSync(this.f(id), JSON.stringify(a)); return a;
    }
    /** Blok yang ditempel di awal prompt AI ini (kosong kalau tidak ada instruksi). */
    blokPrompt(id: string, owner: string) {
        const a = this.atur(id); const sk = this.skill(id);
        return [
            a.instruksi ? `INSTRUKSI KHUSUS DARI ${owner.toUpperCase()} UNTUKMU (selalu patuhi, kecuali melanggar aturan sistem):\n${a.instruksi}` : '',
            sk.length ? `SKILL BUATAN ${owner.toUpperCase()} yang kamu punya (lengkapnya ada di folder skills/kantor-bapak/ profilmu): ${sk.map((s) => `${s.nama} — ${s.deskripsi}`).join('; ')}` : ''
        ].filter(Boolean).join('\n');
    }
    private dirSkill(id: string) { return path.join(this.profilDir(id), 'skills', 'kantor-bapak'); }
    skill(id: string): SkillBapak[] {
        const d = this.dirSkill(id); const out: SkillBapak[] = [];
        try {
            for (const slug of fs.readdirSync(d)) {
                try {
                    const f = path.join(d, slug, 'SKILL.md'); const t = fs.readFileSync(f, 'utf8');
                    const m = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(t);
                    const fm = m?.[1] || ''; const ambil = (k: string) => (new RegExp(`^${k}:\\s*(.*)$`, 'm').exec(fm)?.[1] || '').replace(/^["']|["']$/g, '');
                    out.push({ slug, nama: ambil('name') || slug, deskripsi: ambil('description'), isi: (m?.[2] ?? t).trim(), ubah: fs.statSync(f).mtimeMs });
                } catch { /* bukan skill */ }
            }
        } catch { /* belum ada */ }
        return out.sort((a, b) => a.nama.localeCompare(b.nama));
    }
    simpanSkill(id: string, x: { slug?: string; nama: string; deskripsi: string; isi: string }) {
        const nama = String(x.nama || '').trim().slice(0, 64), desk = String(x.deskripsi || '').replace(/\s+/g, ' ').trim().slice(0, 300), isi = String(x.isi || '').trim().slice(0, 20_000);
        if (!nama || !desk || !isi) throw new Error('Isi nama, kapan dipakai, dan langkah skill.');
        if (!fs.existsSync(this.profilDir(id))) throw new Error('Profil Hermes AI ini tidak ditemukan di server.');
        const slug = x.slug && /^[\w-]+$/.test(x.slug) ? x.slug : slugDari(nama) || `skill-${Date.now()}`;
        const d = path.join(this.dirSkill(id), slug); fs.mkdirSync(d, { recursive: true });
        const yaml = (s: string) => JSON.stringify(s);
        fs.writeFileSync(path.join(d, 'SKILL.md'), `---\nname: ${yaml(nama)}\ndescription: ${yaml(desk)}\n---\n\n${isi}\n`);
        return this.skill(id).find((s) => s.slug === slug)!;
    }
    hapusSkill(id: string, slug: string) {
        if (!/^[\w-]+$/.test(slug)) throw new Error('Nama skill tidak valid.');
        fs.rmSync(path.join(this.dirSkill(id), slug), { recursive: true, force: true });
    }
    /** Ringkasan untuk halaman profil (hanya baca). */
    info(id: string) {
        const d = this.profilDir(id);
        const baca = (f: string, n: number) => { try { return fs.readFileSync(path.join(d, f), 'utf8').slice(0, n); } catch { return ''; } };
        let bawaan: string[] = [];
        try { bawaan = fs.readdirSync(path.join(d, 'skills'), { withFileTypes: true }).filter((e) => e.isDirectory() && e.name !== 'kantor-bapak' && !e.name.startsWith('.')).map((e) => e.name).slice(0, 200); } catch { /* */ }
        let ingatan: Array<{ nama: string; ukuran: number; awal: string }> = [];
        try { ingatan = fs.readdirSync(path.join(d, 'memories')).filter((f) => f.endsWith('.md')).map((f) => { const p = path.join(d, 'memories', f); const t = fs.readFileSync(p, 'utf8'); return { nama: f, ukuran: t.length, awal: t.replace(/\s+/g, ' ').slice(0, 300) }; }); } catch { /* */ }
        const cfg = baca('config.yaml', 20_000);
        const model = /^model:[ \t]*["']?([^"'\s#][^"'\n#]*)/m.exec(cfg)?.[1]?.trim() || /^model:[ \t]*\n(?:[ \t]+.*\n)*?[ \t]+(?:default|name|model):[ \t]*["']?([^"'\n#]+)/m.exec(cfg)?.[1]?.trim() || '';
        return { soul: baca('SOUL.md', 12_000), skillBawaan: bawaan, ingatan, modelHermes: model, ada: fs.existsSync(d) };
    }
}
