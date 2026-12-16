/**
 * Radar X & Copywriting (data X lewat Panggil):
 *  1. Post viral audiens Indonesia per niche — dipindai 3× sehari, diurutkan menurut kecepatan engagement, dikirim ke Pak Rico
 *     lengkap dengan link + draf hook quote/balasan. Pak Rico yang memposting sendiri (tidak ada posting otomatis).
 *  2. Akun yang followernya tumbuh cepat — jumlah follower dicatat tiap hari; pertumbuhan baru dihitung setelah ada ≥ 2 catatan.
 *  3. Bank gaya tulisan — AI menyimpan POLA gaya (hook, struktur, nada, panjang, CTA), bukan menyalin kalimat.
 *  4. Copywriting — ide artikel (berita, saham, sinyal, tips, challenge) + penulis post/thread/artikel/quote dengan gaya pilihan.
 *     Angka hanya dari data yang diberikan; sinyal selalu berlabel "bukan saran beli/jual".
 */
import fs from 'fs';
import path from 'path';
import { Panggil, isiMasukan } from './panggil';

export interface PostX { id: string; url: string; teks: string; user: string; nama: string; followers: number | null; like: number; rt: number; reply: number; quote: number; view: number | null; at: number; lang: string; skor: number; hook?: string[] }
export interface Niche { id: string; nama: string; query: string; aktif: boolean }
export interface AkunX { user: string; nama: string; niche: string; bio: string; catat: Array<{ t: number; f: number }>; tambah: number; muncul: number }
export interface GayaTulisan { id: string; nama: string; sumber: string[]; niche: string; at: number; ringkas: string; hook: string[]; struktur: string; nada: string; panjang: string; emoji: string; cta: string; pola: string[]; hindari: string[] }
export interface Draf { id: string; at: number; jenis: string; topik: string; gaya: string; hooks: string[]; isi: string; catatan: string; sumber?: string }
interface St { niche: Niche[]; scan: Record<string, { at: number; post: PostX[]; galat?: string }>; akun: Record<string, AkunX>; gaya: GayaTulisan[]; draf: Draf[]; slot: Record<string, string>; challenge: { modalAwal: number; target: number; mulai: string; catatan: Array<{ tgl: string; saldo: number; ket: string }> } }

export const NICHE_AWAL: Niche[] = [
    { id: 'saham', nama: 'Saham & trading', query: '(saham OR IHSG OR "beli saham" OR trading) lang:id', aktif: true },
    { id: 'kripto', nama: 'Kripto', query: '(bitcoin OR kripto OR crypto OR altcoin) lang:id', aktif: true },
    { id: 'ekonomi', nama: 'Ekonomi & bisnis', query: '(ekonomi OR rupiah OR "suku bunga" OR bisnis OR inflasi) lang:id', aktif: true },
    { id: 'berita', nama: 'Berita', query: '(breaking OR terkini OR "baru saja" OR resmi) lang:id', aktif: true },
    { id: 'keuangan', nama: 'Keuangan pribadi', query: '(gaji OR investasi OR "dana darurat" OR nabung OR "passive income") lang:id', aktif: true }
];
const n = (v: any): number => { const x = typeof v === 'string' ? Number(v.replace(/[^\d.]/g, '')) : Number(v); return Number.isFinite(x) ? x : 0; };
const pertama = (...v: any[]) => v.find((x) => x != null && x !== '');
const waktu = (v: any): number => { if (v == null) return 0; if (typeof v === 'number') return v < 1e12 ? v * 1000 : v; const t = Date.parse(String(v)); return Number.isFinite(t) ? t : 0; };

/** Ubah objek post dari penyedia mana pun ke bentuk seragam. */
export function normPost(o: any): PostX | null {
    if (!o || typeof o !== 'object') return null;
    const lg = o.legacy || o.tweet?.legacy || {};
    const teks = pertama(o.full_text, o.fullText, o.text, o.content, o.tweet_text, o.tweetText, lg.full_text, o.note_tweet?.text);
    if (typeof teks !== 'string' || teks.length < 5) return null;
    const u = o.user || o.author || o.user_info || o.core?.user_results?.result?.legacy || o.core?.user_results?.result?.core || o.tweet?.core?.user_results?.result?.legacy || {};
    const pm = o.public_metrics || o.metrics || {};
    const user = String(pertama(u.screen_name, u.username, u.userName, u.handle, o.username, o.screen_name, o.author_username, o.authorUsername, o.user_screen_name) || '').replace(/^@/, '');
    const id = String(pertama(o.id_str, o.rest_id, o.tweet_id, o.tweetId, lg.id_str, typeof o.id === 'string' || typeof o.id === 'number' ? o.id : null) || '');
    const url = String(pertama(o.url, o.tweet_url, o.tweetUrl, o.twitterUrl, o.link, user && id ? `https://x.com/${user}/status/${id}` : '') || '');
    if (!id && !url) return null;
    const like = n(pertama(o.favorite_count, o.like_count, o.likes, o.likeCount, o.favoriteCount, lg.favorite_count, pm.like_count));
    const rt = n(pertama(o.retweet_count, o.retweets, o.retweetCount, lg.retweet_count, pm.retweet_count));
    const reply = n(pertama(o.reply_count, o.replies, o.replyCount, lg.reply_count, pm.reply_count));
    const quote = n(pertama(o.quote_count, o.quotes, o.quoteCount, lg.quote_count, pm.quote_count));
    const viewRaw = pertama(o.views?.count, o.view_count, o.viewCount, o.views, o.impression_count, pm.impression_count);
    const fol = pertama(u.followers_count, u.followersCount, u.followers, u.public_metrics?.followers_count, o.author_followers);
    return {
        id: id || url, url: url.startsWith('http') ? url : `https://x.com/${user}/status/${id}`, teks: teks.replace(/\s+/g, ' ').trim().slice(0, 1200), user, nama: String(pertama(u.name, u.displayName, o.author_name, user) || user),
        followers: fol != null ? n(fol) : null, like, rt, reply, quote, view: viewRaw != null && typeof viewRaw !== 'object' ? n(viewRaw) : null,
        at: waktu(pertama(o.created_at, o.createdAt, o.date, o.timestamp, o.tweet_created_at, lg.created_at)), lang: String(pertama(o.lang, o.language, lg.lang) || ''), skor: 0
    };
}
/** Kumpulkan semua post dari jawaban (struktur bertingkat apa pun). */
export function kumpulPost(o: any): PostX[] {
    const out = new Map<string, PostX>();
    const jalan = (x: any, d: number) => {
        if (!x || typeof x !== 'object' || d > 9) return;
        if (Array.isArray(x)) { for (const y of x) jalan(y, d + 1); return; }
        const p = normPost(x); if (p && !out.has(p.id)) { out.set(p.id, p); return; }
        for (const v of Object.values(x)) if (v && typeof v === 'object') jalan(v, d + 1);
    };
    jalan(o, 0); return Array.from(out.values());
}
/** Profil akun dari jawaban penyedia mana pun. */
export function normProfil(o: any): { user: string; nama: string; followers: number; bio: string } | null {
    let hasil: any = null;
    const jalan = (x: any, d: number) => {
        if (hasil || !x || typeof x !== 'object' || d > 7) return;
        const f = pertama(x.followers_count, x.followersCount, x.followers, x.public_metrics?.followers_count, x.legacy?.followers_count);
        const u = pertama(x.screen_name, x.username, x.userName, x.handle, x.legacy?.screen_name);
        if (f != null && typeof f !== 'object' && u) { hasil = { user: String(u).replace(/^@/, ''), nama: String(pertama(x.name, x.legacy?.name, u)), followers: n(f), bio: String(pertama(x.description, x.bio, x.legacy?.description) || '').slice(0, 300) }; return; }
        for (const v of Object.values(x)) if (v && typeof v === 'object') jalan(v, d + 1);
    };
    jalan(o, 0); return hasil;
}
/** Kecepatan engagement: interaksi berbobot per jam (dipangkatkan 0,8 supaya post lama tidak terlalu dihukum). */
export function skorViral(p: PostX, kini = Date.now()) {
    const jam = p.at ? Math.max(0.5, (kini - p.at) / 3600_000) : 12;
    return Math.round(((p.like + 2 * p.rt + 2 * p.quote + p.reply) / Math.pow(jam, 0.8)) * 10) / 10;
}
const ambilJson = (s: string): any => { const m = s.match(/```(?:json)?\s*([\s\S]*?)```/) || s.match(/([[{][\s\S]*[\]}])/); try { return JSON.parse(m ? m[1] : s); } catch { return null; } };
const idBaru = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const wib = (ms = Date.now()) => new Date(ms + 7 * 3600_000);

export interface DepsRadar { panggil: Panggil; ai: (peran: 'riset' | 'penulis', judul: string, prompt: string) => Promise<string>; kabari: (teks: string) => void; konteksIde: () => string; owner: string }

export class RadarX {
    private file: string; st: St; jalan = '';
    constructor(dataDir: string, private d: DepsRadar) {
        this.file = path.join(dataDir, 'radar-x.json');
        this.st = { niche: NICHE_AWAL, scan: {}, akun: {}, gaya: [], draf: [], slot: {}, challenge: { modalAwal: 1_000_000, target: 100_000_000, mulai: '', catatan: [] } };
        try { this.st = { ...this.st, ...JSON.parse(fs.readFileSync(this.file, 'utf8')) }; } catch { /* baru */ }
    }
    private simpan() { try { const t = `${this.file}.tmp`; fs.writeFileSync(t, JSON.stringify(this.st)); fs.renameSync(t, this.file); } catch { /* */ } }
    data() { return { niche: this.st.niche, scan: this.st.scan, akun: this.peringkatAkun(), gaya: this.st.gaya, draf: this.st.draf.slice(0, 60), challenge: this.st.challenge, jalan: this.jalan }; }
    aturNiche(list: Niche[]) {
        this.st.niche = list.slice(0, 10).map((x) => ({ id: String(x.id || idBaru()).replace(/[^\w-]/g, '').slice(0, 24) || idBaru(), nama: String(x.nama || '').slice(0, 40), query: String(x.query || '').slice(0, 300), aktif: x.aktif !== false })).filter((x) => x.nama && x.query);
        this.simpan();
    }
    aturChallenge(c: Partial<St['challenge']>) {
        const ch = this.st.challenge;
        if (c.modalAwal != null) ch.modalAwal = Math.max(0, Math.round(Number(c.modalAwal) || 0));
        if (c.target != null) ch.target = Math.max(0, Math.round(Number(c.target) || 0));
        if (c.mulai != null) ch.mulai = String(c.mulai).slice(0, 10);
        if (Array.isArray(c.catatan)) ch.catatan = c.catatan.slice(-200).map((x) => ({ tgl: String(x.tgl).slice(0, 10), saldo: Math.round(Number(x.saldo) || 0), ket: String(x.ket || '').slice(0, 300) }));
        this.simpan(); return ch;
    }

    /* ── 1. Post viral ── */
    async pindaiNiche(nc: Niche): Promise<PostX[]> {
        const p = this.d.panggil;
        let data: any;
        try {
            const r = await p.rute('x-cari', 'search X (Twitter) posts by keyword query, top or latest tweets with engagement metrics', /search|cari|tweet|post/i);
            data = (await p.get('x-cari', { q: `Cari post X (Twitter) populer dengan kata kunci: ${nc.query}`, id: r.id, input: isiMasukan(r.skema, { query: nc.query, limit: 40 }), label: `Radar X: ${nc.nama}` })).data;
        } catch (e: any) {
            if (/menemukan endpoint|tidak dikenal|unknown|schema|input/i.test(String(e?.message))) { p.lupakanRute('x-cari'); data = (await p.get('x-cari', { q: `Cari 40 post X (Twitter) paling populer 24 jam terakhir, bahasa Indonesia, kata kunci: ${nc.query}`, label: `Radar X: ${nc.nama}` })).data; }
            else throw e;
        }
        const kini = Date.now();
        const post = kumpulPost(data).filter((x) => (!x.lang || /^(in|id|und|qme|qht)$/i.test(x.lang)) && (!x.at || kini - x.at < 72 * 3600_000));
        for (const x of post) x.skor = skorViral(x, kini);
        post.sort((a, b) => b.skor - a.skor);
        // calon akun untuk dilacak pertumbuhannya
        for (const x of post.slice(0, 15)) if (x.user && x.followers != null && x.followers >= 1000 && x.followers <= 3_000_000) {
            const a = this.st.akun[x.user] ||= { user: x.user, nama: x.nama, niche: nc.id, bio: '', catat: [], tambah: Date.now(), muncul: 0 };
            a.muncul++; a.nama = x.nama || a.nama;
            if (!a.catat.length || Date.now() - a.catat[a.catat.length - 1].t > 20 * 3600_000) a.catat.push({ t: Date.now(), f: x.followers });
        }
        return post.slice(0, 12);
    }
    async pindaiSemua(sebab: string) {
        if (this.jalan) throw new Error('Radar X sedang berjalan.');
        if (!this.d.panggil.ada()) throw new Error('Kunci Panggil belum diisi.');
        const ringkas: string[] = [];
        try {
            for (const nc of this.st.niche.filter((x) => x.aktif)) {
                this.jalan = `Memindai ${nc.nama}…`;
                try { const post = await this.pindaiNiche(nc); this.st.scan[nc.id] = { at: Date.now(), post }; if (post[0]) ringkas.push(`*${nc.nama}*\n${post.slice(0, 3).map((x, i) => `${i + 1}. @${x.user} · ❤️${x.like.toLocaleString('id-ID')} 🔁${x.rt.toLocaleString('id-ID')} · ${x.teks.slice(0, 80)}…\n${x.url}`).join('\n')}`); }
                catch (e: any) { this.st.scan[nc.id] = { at: Date.now(), post: this.st.scan[nc.id]?.post || [], galat: String(e?.message || e).slice(0, 240) }; if (/batas belanja/i.test(String(e?.message))) break; }
                this.simpan();
            }
            this.jalan = 'Menyiapkan draf hook…';
            await this.buatHook().catch((e) => console.warn('[Radar X] hook:', e?.message || e));
            if (ringkas.length) this.d.kabari(`🔥 Radar X (${sebab}) — post viral audiens Indonesia:\n\n${ringkas.join('\n\n')}\n\nDraf hook quote/balasan ada di Konten → X & Copywriting.`);
        } finally { this.jalan = ''; this.simpan(); }
    }
    /** 3 draf hook quote/balasan untuk post teratas tiap niche (satu panggilan AI untuk semua). */
    async buatHook() {
        const target = this.st.niche.flatMap((nc) => (this.st.scan[nc.id]?.post || []).slice(0, 4).map((p) => ({ nc, p }))).filter((x) => !x.p.hook?.length).slice(0, 16);
        if (!target.length) return;
        const raw = await this.d.ai('penulis', 'Draf hook quote untuk post viral X', [
            `Kamu copywriter akun X (Twitter) berbahasa Indonesia milik ${this.d.owner}: akun artikel & sinyal pasar (saham, kripto, ekonomi).`,
            'Untuk tiap post viral di bawah, tulis 3 hook singkat (maks 200 karakter) untuk QUOTE atau BALASAN yang menambah nilai: sudut pandang data, pelajaran, atau pertanyaan tajam. Jangan clickbait palsu, jangan angka karangan, jangan menyerang orang.',
            'Jawab HANYA JSON: [{"id":"<id post>","hook":["...","...","..."]}]',
            ...target.map(({ nc, p }) => `- id ${p.id} [${nc.nama}] @${p.user}: "${p.teks.slice(0, 400)}" (❤️${p.like} 🔁${p.rt} 💬${p.reply})`)
        ].join('\n'));
        const j = ambilJson(raw); if (!Array.isArray(j)) return;
        for (const x of j) for (const { p } of target) if (String(x?.id) === p.id && Array.isArray(x.hook)) p.hook = x.hook.slice(0, 3).map((h: any) => String(h).slice(0, 280));
        this.simpan();
    }

    /* ── 2. Akun bertumbuh ── */
    peringkatAkun() {
        return Object.values(this.st.akun).map((a) => {
            const c = a.catat; const akhir = c[c.length - 1];
            const awal = c.find((x) => akhir && akhir.t - x.t >= 6 * 86400_000) || c[0];
            const hari = akhir && awal ? (akhir.t - awal.t) / 86400_000 : 0;
            const tumbuh = hari >= 0.8 && awal.f > 0 ? ((akhir.f - awal.f) / awal.f / hari) * 100 : null;
            return { user: a.user, nama: a.nama, niche: a.niche, bio: a.bio, followers: akhir?.f ?? null, tumbuhPctHari: tumbuh != null ? +tumbuh.toFixed(2) : null, tambahHari: hari >= 0.8 && akhir && awal ? Math.round((akhir.f - awal.f) / hari) : null, catatan: c.length, muncul: a.muncul, punyaGaya: this.st.gaya.some((g) => g.sumber.includes(a.user)) };
        }).sort((a, b) => (b.tumbuhPctHari ?? -1e9) - (a.tumbuhPctHari ?? -1e9) || (b.muncul - a.muncul));
    }
    tambahAkun(user: string, niche: string) {
        const u = user.trim().replace(/^@/, '').replace(/^https?:\/\/(x|twitter)\.com\//i, '').split(/[/?]/)[0];
        if (!/^\w{1,15}$/.test(u)) throw new Error('Nama akun X tidak valid.');
        this.st.akun[u] ||= { user: u, nama: u, niche, bio: '', catat: [], tambah: Date.now(), muncul: 0 }; this.simpan(); return u;
    }
    hapusAkun(user: string) { delete this.st.akun[user]; this.simpan(); }
    /** Catat follower hari ini untuk ±30 akun (yang paling sering muncul di radar + yang ditambah manual). */
    async catatFollower(maks = 30) {
        const p = this.d.panggil; const list = Object.values(this.st.akun).filter((a) => !a.catat.length || Date.now() - a.catat[a.catat.length - 1].t > 20 * 3600_000).sort((a, b) => b.muncul - a.muncul).slice(0, maks);
        let n = 0;
        for (const a of list) {
            try {
                const r = await p.rute('x-profil', 'get X (Twitter) user profile by username with followers count', /profile|profil|user/i);
                const pr = normProfil((await p.get('x-profil', { q: `Profil akun X @${a.user} (jumlah follower)`, id: r.id, input: isiMasukan(r.skema, { username: a.user }), label: `Profil @${a.user}` })).data);
                if (pr) { a.catat.push({ t: Date.now(), f: pr.followers }); a.nama = pr.nama || a.nama; a.bio = pr.bio || a.bio; a.catat = a.catat.slice(-60); n++; }
            } catch (e: any) { if (/batas belanja/i.test(String(e?.message))) break; }
            this.simpan();
        }
        return n;
    }

    /* ── 3. Bank gaya tulisan ── */
    async pelajariGaya(user: string, nicheId?: string) {
        const p = this.d.panggil;
        const r = await p.rute('x-post-akun', 'get recent posts / tweets of an X (Twitter) user by username', /user|timeline|posts|tweets/i);
        const post = kumpulPost((await p.get('x-post-akun', { q: `Ambil 40 post terbaru akun X @${user}`, id: r.id, input: isiMasukan(r.skema, { username: user, limit: 40 }), label: `Post @${user}` })).data).filter((x) => x.user.toLowerCase() === user.toLowerCase() || !x.user);
        if (post.length < 5) throw new Error(`Post @${user} yang terbaca baru ${post.length} — terlalu sedikit untuk dipelajari.`);
        post.sort((a, b) => (b.like + b.rt * 2) - (a.like + a.rt * 2));
        const raw = await this.d.ai('riset', `Mempelajari gaya tulisan @${user}`, [
            `Analisa GAYA tulisan akun X @${user} dari ${post.length} post di bawah (diurutkan dari yang paling ramai). Tujuannya meniru POLA gayanya untuk tulisan orisinal ${this.d.owner} — bukan menyalin kalimatnya.`,
            'Jawab HANYA JSON: {"ringkas":"2 kalimat inti gayanya","hook":["5 POLA hook yang ia pakai, ditulis sebagai template, mis. \'[Angka] hal yang ... tentang [topik]\'"],"struktur":"susunan post/thread/artikelnya","nada":"...","panjang":"...","emoji":"pemakaian emoji & format (baris, poin, huruf kapital)","cta":"cara ia menutup/ajakan","pola":["5 pola kalimat/kebiasaan khas sebagai template"],"hindari":["3 hal yang tidak ia lakukan"]}',
            'Jangan menyalin kalimat utuh dari post; tulis polanya saja.',
            ...post.slice(0, 30).map((x, i) => `${i + 1}. (❤️${x.like} 🔁${x.rt}) ${x.teks.slice(0, 500)}`)
        ].join('\n'));
        const j = ambilJson(raw); if (!j || typeof j !== 'object' || Array.isArray(j)) throw new Error('AI tidak menghasilkan ringkasan gaya yang terbaca. Coba lagi.');
        const arr = (v: any, m: number) => (Array.isArray(v) ? v : []).map((x: any) => String(x).slice(0, 240)).slice(0, m);
        const g: GayaTulisan = { id: idBaru(), nama: `Gaya @${user}`, sumber: [user], niche: nicheId || this.st.akun[user]?.niche || '', at: Date.now(), ringkas: String(j.ringkas || '').slice(0, 400), hook: arr(j.hook, 6), struktur: String(j.struktur || '').slice(0, 400), nada: String(j.nada || '').slice(0, 200), panjang: String(j.panjang || '').slice(0, 200), emoji: String(j.emoji || '').slice(0, 200), cta: String(j.cta || '').slice(0, 200), pola: arr(j.pola, 6), hindari: arr(j.hindari, 4) };
        this.st.gaya = [g, ...this.st.gaya.filter((x) => !(x.sumber.length === 1 && x.sumber[0] === user))].slice(0, 50); this.simpan();
        return g;
    }
    hapusGaya(id: string) { this.st.gaya = this.st.gaya.filter((g) => g.id !== id); this.simpan(); }
    ubahGaya(id: string, x: Partial<GayaTulisan>) { const g = this.st.gaya.find((y) => y.id === id); if (!g) throw new Error('Gaya tidak ditemukan.'); if (x.nama) g.nama = String(x.nama).slice(0, 60); this.simpan(); return g; }
    private teksGaya(id?: string) {
        const g = this.st.gaya.find((x) => x.id === id); if (!g) return 'Gaya: lugas, ringkas, berbobot data, bahasa Indonesia santai-profesional.';
        return [`GAYA yang dipakai (${g.nama}): ${g.ringkas}`, `Pola hook: ${g.hook.join(' | ')}`, `Struktur: ${g.struktur}`, `Nada: ${g.nada}. Panjang: ${g.panjang}. Format/emoji: ${g.emoji}. Penutup: ${g.cta}`, `Pola khas: ${g.pola.join(' | ')}`, `Hindari: ${g.hindari.join(' | ')}`].join('\n');
    }

    /* ── 4. Copywriting ── */
    async ide(fokus = '') {
        const viral = this.st.niche.flatMap((nc) => (this.st.scan[nc.id]?.post || []).slice(0, 3).map((p) => `[${nc.nama}] @${p.user}: ${p.teks.slice(0, 200)} (❤️${p.like})`)).slice(0, 15);
        const raw = await this.d.ai('penulis', 'Ide artikel & post X', [
            `Kamu kepala konten akun X ${this.d.owner}: artikel & sinyal pasar (saham AS & IDX, kripto, ekonomi), plus challenge mengubah Rp${this.st.challenge.modalAwal.toLocaleString('id-ID')} jadi Rp${this.st.challenge.target.toLocaleString('id-ID')}. Akun ini nanti berbayar (subscription), jadi butuh ide yang membuat orang mau follow & berlangganan.`,
            `Beri 10 ide konten${fokus ? ` dengan fokus: ${fokus}` : ''}: campuran bahas berita, analisa saham, sinyal, tips & trik, edukasi, dan update challenge.`,
            'Jawab HANYA JSON: [{"judul":"...","jenis":"berita|saham|sinyal|tips|edukasi|challenge","format":"post|thread|artikel","hook":"kalimat pembuka","alasan":"kenapa sekarang menarik","sumber":"data mana yang dipakai"}]',
            'Pakai hanya fakta dari DATA di bawah; jangan mengarang angka atau berita.',
            '', '=== DATA ===', this.d.konteksIde(), viral.length ? `Post viral terbaru:\n${viral.join('\n')}` : '', '=== AKHIR DATA ==='
        ].join('\n'));
        const j = ambilJson(raw);
        if (!Array.isArray(j)) throw new Error('AI tidak menghasilkan daftar ide yang terbaca. Coba lagi.');
        return j.slice(0, 12).map((x: any) => ({ judul: String(x.judul || '').slice(0, 160), jenis: String(x.jenis || ''), format: String(x.format || 'post'), hook: String(x.hook || '').slice(0, 280), alasan: String(x.alasan || '').slice(0, 240), sumber: String(x.sumber || '').slice(0, 160) }));
    }
    async tulis(x: { jenis: 'post' | 'thread' | 'artikel' | 'quote' | 'challenge'; topik: string; gaya?: string; quoteUrl?: string; catatan?: string }) {
        const q = x.quoteUrl ? Object.values(this.st.scan).flatMap((s) => s.post).find((p) => p.url === x.quoteUrl || p.id === x.quoteUrl) : null;
        const ch = this.st.challenge;
        const aturan: Record<string, string> = {
            post: 'Satu post X, maksimal 280 karakter.',
            thread: 'Thread X 5–9 post; tiap post maksimal 280 karakter; post pertama = hook terkuat; beri nomor 1/, 2/, dst.',
            artikel: 'Artikel X (long-form) 600–1200 kata: judul, pembuka yang menahan pembaca, subjudul, poin yang bisa dipindai, penutup + ajakan follow/subscribe.',
            quote: 'Quote post (maks 280 karakter) yang menambah sudut pandang pada post yang dikutip — bukan mengulang isinya.',
            challenge: 'Update challenge (post atau thread pendek): saldo terkini vs target, apa yang dilakukan, pelajaran, rencana berikutnya. Jujur termasuk saat rugi.'
        };
        const raw = await this.d.ai('penulis', `Copywriting X: ${x.jenis}`, [
            `Kamu copywriter akun X ${this.d.owner} (bahasa Indonesia).`, aturan[x.jenis] || aturan.post, this.teksGaya(x.gaya),
            `Topik: ${x.topik}`, x.catatan ? `Catatan ${this.d.owner}: ${x.catatan}` : '',
            q ? `Post yang dikutip (@${q.user}): "${q.teks}"` : '',
            x.jenis === 'challenge' ? `DATA CHALLENGE (satu-satunya sumber angka): modal awal Rp${ch.modalAwal.toLocaleString('id-ID')}, target Rp${ch.target.toLocaleString('id-ID')}, mulai ${ch.mulai || '-'}; catatan: ${ch.catatan.slice(-12).map((c) => `${c.tgl}: saldo Rp${c.saldo.toLocaleString('id-ID')}${c.ket ? ` (${c.ket})` : ''}`).join('; ') || 'belum ada'}` : '',
            '', '=== DATA PASAR (boleh dipakai, jangan mengarang angka lain) ===', this.d.konteksIde().slice(0, 6000), '=== AKHIR DATA ===',
            'Aturan: jangan mengarang angka, kutipan, atau berita; kalau membahas sinyal/saham tambahkan baris "Bukan saran beli/jual." ; tanpa tagar berlebihan.',
            'Jawab HANYA JSON: {"hooks":["5 variasi kalimat pembuka berbeda gaya"],"isi":"tulisan lengkap (untuk thread pisahkan tiap post dengan baris kosong)","catatan":"1 kalimat saran waktu posting / visual pendukung"}'
        ].filter(Boolean).join('\n'));
        const j = ambilJson(raw); if (!j || typeof j !== 'object' || !j.isi) throw new Error('AI tidak menghasilkan tulisan yang terbaca. Coba lagi.');
        const d: Draf = { id: idBaru(), at: Date.now(), jenis: x.jenis, topik: x.topik.slice(0, 200), gaya: this.st.gaya.find((g) => g.id === x.gaya)?.nama || 'Bawaan', hooks: (Array.isArray(j.hooks) ? j.hooks : []).map((h: any) => String(h).slice(0, 300)).slice(0, 6), isi: String(j.isi).slice(0, 15_000), catatan: String(j.catatan || '').slice(0, 300), sumber: q?.url };
        this.st.draf = [d, ...this.st.draf].slice(0, 200); this.simpan(); return d;
    }
    ubahDraf(id: string, isi: string) { const d = this.st.draf.find((x) => x.id === id); if (!d) throw new Error('Draf tidak ditemukan.'); d.isi = isi.slice(0, 15_000); this.simpan(); return d; }
    hapusDraf(id: string) { this.st.draf = this.st.draf.filter((x) => x.id !== id); this.simpan(); }

    /** Jadwal: pindai 07.00, 12.00, 19.00 WIB; catat follower sekali sehari sesudah pindai pagi. */
    async detak() {
        if (!this.d.panggil.ada() || this.jalan) return;
        const w = wib(); const jam = w.getUTCHours(), hari = w.toISOString().slice(0, 10);
        const slot = jam >= 19 ? 'malam' : jam >= 12 ? 'siang' : jam >= 7 ? 'pagi' : '';
        if (slot && this.st.slot[slot] !== hari) {
            this.st.slot[slot] = hari; this.simpan();
            await this.pindaiSemua(`otomatis ${slot}`).catch((e) => console.warn('[Radar X]', e?.message || e));
            if (slot === 'pagi') await this.catatFollower().catch((e) => console.warn('[Radar X] follower:', e?.message || e));
        }
    }
}
