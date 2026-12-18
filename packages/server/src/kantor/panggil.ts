/**
 * Sambungan ke Panggil (panggil.net): satu kunci & saldo Rupiah untuk ribuan API (X/Twitter, gambar AI, dll).
 * Dipanggil lewat server MCP resmi mereka (https://panggil.net/mcp, JSON-RPC) memakai alat yang terdokumentasi:
 * panggil_route (cari endpoint + skema), panggil_get (minta data), panggil_execute (jalankan kutipan), panggil_result (ambil hasil tertunda).
 *
 * Pengaman uang:
 *  - Kunci disimpan terpisah (data/rahasia/panggil.json, izin 600), TIDAK ditaruh di .env Hermes → AI tidak bisa memakainya sendiri.
 *  - Batas per panggilan (maxChargeIdr) + batas belanja harian (Rupiah). Lewat batas → panggilan ditolak sebelum dikirim.
 *  - Semua panggilan dicatat (alat, biaya, berhasil/gagal) + jawaban mentah terakhir untuk diagnosa.
 */
import fs from 'fs';
import path from 'path';

const MCP = (process.env.PANGGIL_MCP_URL || 'https://panggil.net/mcp').replace(/\/+$/, '');
const BASE = (process.env.PANGGIL_BASE_URL || 'https://panggil.net').replace(/\/+$/, '');
const hariWib = () => new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);

export interface CatatanPanggil { at: number; alat: string; ket: string; biaya: number; ok: boolean; galat?: string }
interface St { batasHari: number; maksPanggil: number; hari: string; terpakai: number; bulan: string; terpakaiBulan: number; log: CatatanPanggil[]; rute: Record<string, { id: string; skema: any; nama: string; at: number }>; mentah: Record<string, any> }
export interface HasilPanggil { data: any; biaya: number; teks: string }

export class Panggil {
    private fileSt: string; private fileKunci: string; st: St;
    private sesi = ''; private seq = 1;
    constructor(dataDir: string) {
        this.fileSt = path.join(dataDir, 'panggil.json');
        const d = path.join(dataDir, 'rahasia'); fs.mkdirSync(d, { recursive: true, mode: 0o700 });
        this.fileKunci = path.join(d, 'panggil.json');
        this.st = { batasHari: 10_000, maksPanggil: 2_000, hari: '', terpakai: 0, bulan: '', terpakaiBulan: 0, log: [], rute: {}, mentah: {} };
        try { this.st = { ...this.st, ...JSON.parse(fs.readFileSync(this.fileSt, 'utf8')) }; } catch { /* baru */ }
    }
    private simpan() { try { fs.writeFileSync(this.fileSt, JSON.stringify({ ...this.st, log: this.st.log.slice(-200) })); } catch { /* */ } }
    private kunci(): string { try { return String(JSON.parse(fs.readFileSync(this.fileKunci, 'utf8')).kunci || ''); } catch { return process.env.PANGGIL_KEY || ''; } }
    ada() { return !!this.kunci(); }
    setKunci(v: string) {
        const k = v.trim().replace(/^['"]|['"]$/g, '').replace(/^Bearer\s+/i, '');
        if (!/^pg_[A-Za-z0-9_-]{12,300}$/.test(k)) throw new Error('Bentuk kunci Panggil tidak cocok (biasanya diawali pg_live_). Salin ulang dari halaman Kunci API Panggil.');
        fs.writeFileSync(this.fileKunci, JSON.stringify({ kunci: k, at: Date.now() }), { mode: 0o600 }); try { fs.chmodSync(this.fileKunci, 0o600); } catch { /* */ }
        this.sesi = '';
    }
    hapusKunci() { try { fs.unlinkSync(this.fileKunci); } catch { /* */ } this.sesi = ''; }
    aturBatas(x: { batasHari?: number; maksPanggil?: number }) {
        if (x.batasHari != null) { if (!(x.batasHari >= 0 && x.batasHari <= 1_000_000)) throw new Error('Batas harian antara Rp0 dan Rp1.000.000.'); this.st.batasHari = Math.round(x.batasHari); }
        if (x.maksPanggil != null) { if (!(x.maksPanggil >= 10 && x.maksPanggil <= 100_000)) throw new Error('Batas per panggilan antara Rp10 dan Rp100.000.'); this.st.maksPanggil = Math.round(x.maksPanggil); }
        this.simpan();
    }
    private gulir() { const h = hariWib(); if (this.st.hari !== h) { this.st.hari = h; this.st.terpakai = 0; } const b = h.slice(0, 7); if (this.st.bulan !== b) { this.st.bulan = b; this.st.terpakaiBulan = 0; } }
    sisaHari() { this.gulir(); return Math.max(0, this.st.batasHari - this.st.terpakai); }
    private catat(x: Omit<CatatanPanggil, 'at'>) { this.gulir(); this.st.terpakai += x.biaya; this.st.terpakaiBulan += x.biaya; this.st.log.push({ at: Date.now(), ...x }); this.simpan(); }
    status() { this.gulir(); return { ada: this.ada(), batasHari: this.st.batasHari, maksPanggil: this.st.maksPanggil, terpakaiHari: Math.round(this.st.terpakai), terpakaiBulan: Math.round(this.st.terpakaiBulan), log: this.st.log.slice(-40).reverse(), rute: Object.fromEntries(Object.entries(this.st.rute).map(([k, v]) => [k, { id: v.id, nama: v.nama, at: v.at }])) }; }
    mentah() { return this.st.mentah; }

    /** Saldo (REST gratis). */
    async saldo(): Promise<{ idr: number | null; raw: any }> {
        const k = this.kunci(); if (!k) throw new Error('Kunci Panggil belum diisi.');
        const r = await fetch(`${BASE}/v1/balance`, { headers: { Authorization: `Bearer ${k}`, Accept: 'application/json' }, signal: AbortSignal.timeout(20_000) });
        const t = await r.text(); let j: any = {}; try { j = JSON.parse(t); } catch { j = { raw: t.slice(0, 300) }; }
        if (!r.ok) throw new Error(`Panggil menolak (HTTP ${r.status}): ${String(j.error?.message || j.error || j.message || '').slice(0, 160)}`);
        const idr = cariAngka(j, /(available|saldo|balance).*idr|^(available|balance|saldo)$/i);
        return { idr, raw: j };
    }

    /* ── MCP JSON-RPC lewat HTTP ── */
    private async rpc(method: string, params: any, notif = false): Promise<any> {
        const k = this.kunci(); if (!k) throw new Error('Kunci Panggil belum diisi.');
        const body: any = { jsonrpc: '2.0', method, params }; if (!notif) body.id = this.seq++;
        const h: Record<string, string> = { Authorization: `Bearer ${k}`, 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', 'MCP-Protocol-Version': '2025-06-18' };
        if (this.sesi) h['Mcp-Session-Id'] = this.sesi;
        const r = await fetch(MCP, { method: 'POST', headers: h, body: JSON.stringify(body), signal: AbortSignal.timeout(120_000) });
        const sid = r.headers.get('mcp-session-id'); if (sid) this.sesi = sid;
        if (notif) return null;
        const t = await r.text();
        if (r.status === 404 && this.sesi) { this.sesi = ''; throw new Error('SESI_HABIS'); }
        if (!r.ok) throw new Error(`Panggil MCP HTTP ${r.status}: ${t.replace(/\s+/g, ' ').slice(0, 200)}`);
        let j: any = null;
        if ((r.headers.get('content-type') || '').includes('text/event-stream')) {
            for (const blok of t.split(/\n\n/)) { const d = blok.split('\n').filter((l) => l.startsWith('data:')).map((l) => l.slice(5).trim()).join(''); if (!d) continue; try { const x = JSON.parse(d); if (x.id === body.id) j = x; } catch { /* */ } }
        } else { try { j = JSON.parse(t); } catch { throw new Error(`Jawaban Panggil tidak terbaca: ${t.slice(0, 160)}`); } }
        if (!j) throw new Error('Jawaban Panggil kosong.');
        if (j.error) throw new Error(`Panggil: ${String(j.error.message || j.error.code || 'galat').slice(0, 200)}`);
        return j.result;
    }
    private async mulai() {
        if (this.sesi) return;
        await this.rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'kantor-virtual', version: '1.0' } });
        await this.rpc('notifications/initialized', {}, true).catch(() => undefined);
    }
    /** Panggil satu alat MCP Panggil; hasil = isi JSON (structuredContent atau teks JSON) + teks mentah. */
    async alat(nama: string, args: any): Promise<{ data: any; teks: string }> {
        for (let coba = 0; coba < 2; coba++) {
            try {
                await this.mulai();
                const r = await this.rpc('tools/call', { name: nama, arguments: args });
                const teks = (r?.content || []).filter((c: any) => c.type === 'text').map((c: any) => c.text).join('\n');
                let data = r?.structuredContent ?? null;
                if (data == null) { try { data = JSON.parse(teks); } catch { const m = teks.match(/[[{][\s\S]*[\]}]/); try { data = m ? JSON.parse(m[0]) : null; } catch { data = null; } } }
                if (r?.isError) { const g: any = new Error(`Panggil (${nama}): ${String(data?.message || teks).replace(/\s+/g, ' ').slice(0, 240) || 'galat'}`); g.data = data; throw g; }
                return { data, teks };
            } catch (e: any) { if (String(e?.message) === 'SESI_HABIS' && coba === 0) continue; throw e; }
        }
        throw new Error('Sesi Panggil gagal dibuka.');
    }
    async daftarAlat() { await this.mulai(); return (await this.rpc('tools/list', {}))?.tools || []; }

    /**
     * Cari endpoint untuk sebuah kebutuhan (sekali, lalu diingat 7 hari): mis. kebutuhan 'x-cari' → q "search X Twitter posts by keyword".
     * Mengembalikan id endpoint + skema masukan.
     */
    async rute(kebutuhan: string, q: string, cocok?: RegExp): Promise<{ id: string; skema: any; nama: string }> {
        const c = this.st.rute[kebutuhan]; if (c && Date.now() - c.at < 7 * 86400_000) return c;
        const r = await this.alat('panggil_route', { q });
        this.st.mentah[`rute:${kebutuhan}`] = r.data ?? r.teks.slice(0, 4000);
        const calon = kumpulkanCalon(r.data);
        const pilih = (cocok ? calon.find((x) => cocok.test(`${x.id} ${x.nama}`)) : null) || calon[0];
        if (!pilih) throw new Error(`Panggil tidak menemukan endpoint untuk "${q}".`);
        this.st.rute[kebutuhan] = { ...pilih, at: Date.now() }; this.simpan();
        return pilih;
    }
    /** Cek tarif tanpa membayar (panggil_route gratis): nama endpoint teratas + perkiraan Rupiah bila tercantum. */
    async perkiraan(q: string): Promise<{ nama: string; idr: number | null }> {
        const r = await this.alat('panggil_route', { q });
        const c = kumpulkanCalon(r.data)[0];
        return { nama: c?.nama || c?.id || '', idr: cariAngka(r.data, /(price|harga|tarif|idr|cost|charge)/i) };
    }
    batasPanggil() { this.gulir(); return Math.min(this.st.maksPanggil, this.sisaHari()); }
    lupakanRute(kebutuhan: string) { delete this.st.rute[kebutuhan]; this.simpan(); }

    /**
     * Jalankan satu alat Panggil (mis. panggil_idx_financials) dengan batas biaya: kutipan ≤ batas langsung dieksekusi,
     * hasil tertunda ditunggu. Kutipan di atas batas → galat dengan .perkiraan (Rupiah) supaya bisa dimintakan persetujuan.
     */
    async jalankan(nama: string, args: any, label: string, batas: number): Promise<HasilPanggil> {
        this.gulir();
        const maks = Math.min(batas, this.st.maksPanggil, this.sisaHari());
        if (maks <= 0 && batas > 0) throw new Error(`Batas belanja Panggil hari ini (Rp${this.st.batasHari.toLocaleString('id-ID')}) sudah habis.`);
        let biaya = 0;
        const lebih = (kutip: number) => { const g: any = new Error(`Perkiraan biaya Rp${kutip.toLocaleString('id-ID')} melebihi batas otomatis Rp${maks.toLocaleString('id-ID')}.`); g.perkiraan = kutip; return g; };
        try {
            let r: { data: any; teks: string };
            try { r = await this.alat(nama, { ...args, maxChargeIdr: maks }); }
            catch (e: any) { const d = e?.data || {}; if (/budget_exceeded/i.test(String(d.state || d.error || ''))) throw lebih(rupiah(d.minTotalIdr ?? d.maxTotalIdr ?? d.minimumHoldIdr) || maks + 1); throw e; }
            for (let langkah = 0; langkah < 15; langkah++) {
                const d = r.data || {}; const st = String(d.status || d.state || '').toLowerCase();
                biaya = Math.max(biaya, rupiah(d.chargedIdr ?? d.charged_idr) || 0);
                if (st === 'budget_exceeded') throw lebih(rupiah(d.minTotalIdr ?? d.maxTotalIdr) || maks + 1);
                if (d.quoteId && (st === 'awaiting_confirmation' || st === 'quoted' || st === 'quote' || !st)) {
                    const kutip = rupiah(d.quotedIdr ?? d.maxTotalIdr ?? d.maxChargeIdr ?? d.quote?.totalIdr ?? d.estimatedIdr ?? d.minTotalIdr) || 0;
                    if (kutip > maks) throw lebih(kutip);
                    r = await this.alat('panggil_execute', { quoteId: d.quoteId }); continue;
                }
                if ((st === 'pending' || st === 'running') && d.idempotencyKey) { await new Promise((ok) => setTimeout(ok, 4000)); r = await this.alat('panggil_result', { idempotencyKey: d.idempotencyKey, detail: 'full' }); continue; }
                if (st === 'needs_details' || st === 'choose_option') throw new Error(`Panggil butuh keterangan tambahan: ${String(d.question || d.message || JSON.stringify(d.missing || d.options || '')).slice(0, 240)}`);
                if (d.approval && d.approval !== 'none' && (d.approvalUrl || d.approval === 'form') && !['settled', 'completed', 'succeeded', 'success', 'ok', 'done'].includes(st)) throw new Error('Panggil meminta persetujuan manual di situsnya untuk permintaan ini.');
                break;
            }
            this.catat({ alat: nama.replace(/^panggil_/, ''), ket: label, biaya, ok: true });
            return { data: r.data, biaya, teks: r.teks };
        } catch (e: any) {
            if (!e?.perkiraan) this.catat({ alat: nama.replace(/^panggil_/, ''), ket: label, biaya, ok: false, galat: String(e?.message || e).slice(0, 240) });
            throw e;
        }
    }
    /** Minta data berbayar dengan batas biaya; kutipan yang perlu konfirmasi dijalankan otomatis bila di bawah batas; hasil tertunda ditunggu. */
    async get(kebutuhan: string, x: { q: string; id?: string; input?: any; label: string; batas?: number }): Promise<HasilPanggil> {
        this.gulir();
        const maks = Math.min(this.st.maksPanggil, this.sisaHari(), x.batas ?? Infinity);
        if (maks < 1) throw new Error(`Batas belanja Panggil hari ini (Rp${this.st.batasHari.toLocaleString('id-ID')}) sudah habis. Naikkan di pengaturan Panggil kalau perlu.`);
        let biaya = 0;
        try {
            let r = await this.alat('panggil_get', { q: x.q, ...(x.id ? { id: x.id } : {}), ...(x.input ? { input: x.input } : {}), maxChargeIdr: maks, billing: 'paid' });
            this.st.mentah[kebutuhan] = r.data ?? r.teks.slice(0, 6000);
            for (let langkah = 0; langkah < 12; langkah++) {
                const d = r.data || {}; const st = String(d.status || d.state || '').toLowerCase();
                biaya = Math.max(biaya, rupiah(d.chargedIdr ?? d.charged_idr) || 0);
                if (st === 'awaiting_confirmation' || d.quoteId) {
                    const kutip = rupiah(d.quotedIdr ?? d.maxTotalIdr ?? d.maxChargeIdr ?? d.quote?.totalIdr ?? d.estimatedIdr ?? d.minTotalIdr) || 0;
                    if (kutip > maks) throw new Error(`Perkiraan biaya Rp${kutip.toLocaleString('id-ID')} melebihi batas Rp${maks.toLocaleString('id-ID')}.`);
                    if (!d.quoteId) break;
                    r = await this.alat('panggil_execute', { quoteId: d.quoteId }); this.st.mentah[kebutuhan] = r.data ?? r.teks.slice(0, 6000); continue;
                }
                if (st === 'pending' && d.idempotencyKey) { await new Promise((ok) => setTimeout(ok, 4000)); r = await this.alat('panggil_result', { idempotencyKey: d.idempotencyKey, detail: 'full' }); this.st.mentah[kebutuhan] = r.data ?? r.teks.slice(0, 6000); continue; }
                if (st === 'needs_details') throw new Error(`Panggil butuh data tambahan: ${JSON.stringify(d.missing || d.fields || d.message || d).slice(0, 200)}`);
                if (d.approval && d.approval !== 'none' && (d.approvalUrl || d.approval === 'form') && !['settled', 'completed', 'succeeded', 'success', 'ok', 'done'].includes(st)) throw new Error('Panggil meminta persetujuan manual di situsnya untuk permintaan ini. Buka panggil.net untuk menyetujui, atau naikkan batas per panggilan.');
                break;
            }
            this.catat({ alat: kebutuhan, ket: x.label, biaya, ok: true });
            return { data: r.data, biaya, teks: r.teks };
        } catch (e: any) {
            this.catat({ alat: kebutuhan, ket: x.label, biaya, ok: false, galat: String(e?.message || e).slice(0, 240) });
            throw e;
        }
    }
}

/** Gambar AI (Nano Banana 2.1 lewat Panggil): satu panggilan per gambar. Gambar acuan dikirim sebagai data URL bila endpoint menerimanya. */
export async function gambarPanggil(p: Panggil, o: { prompt: string; n: number; rasio?: string; acuan?: Array<{ mime: string; data: Buffer }>; untuk: string }): Promise<Array<{ data: Buffer; mime: string }>> {
    const pakaiAcuan = !!o.acuan?.length;
    const kebutuhan = pakaiAcuan ? 'gambar-edit' : 'gambar';
    const r = await p.rute(kebutuhan, pakaiAcuan ? 'Nano Banana 2.1 edit: image editing and composition with reference images and a text prompt' : 'Nano Banana 2.1 text-to-image generation from a text prompt', /nano.?banana/i);
    const kol = kolomSkema(r.skema);
    const out: Array<{ data: Buffer; mime: string }> = [];
    for (let i = 0; i < Math.max(1, Math.min(4, o.n)); i++) {
        const input: Record<string, any> = isiMasukan(r.skema, { prompt: o.prompt.slice(0, 4000), rasio: o.rasio || '1:1' });
        if (pakaiAcuan) { const k = kol.find((c) => /^(image|images|image_?urls?|input_?images?|reference_?images?|image_?input)$/i.test(c)) || 'image_urls'; const urls = o.acuan!.slice(0, 6).map((g) => `data:${g.mime};base64,${g.data.toString('base64')}`); input[k] = /s$|urls|input$/i.test(k) ? urls : urls[0]; }
        const h = await p.get(kebutuhan, { q: `${pakaiAcuan ? 'Edit/komposisi gambar dengan Nano Banana 2.1' : 'Buat gambar dengan Nano Banana 2.1'}: ${o.prompt.slice(0, 300)}`, id: r.id, input, label: `Gambar AI: ${o.untuk.slice(0, 60)}` });
        for (const g of await ambilGambar(h.data)) out.push(g);
        if (!out.length) throw new Error('Panggil tidak mengembalikan gambar (lihat Diagnosa di Konten → X & Copywriting → Panggil).');
    }
    return out.slice(0, o.n);
}
/** Cari gambar di jawaban: data URL, base64 (b64_json/base64/image), atau URL gambar (diunduh). */
async function ambilGambar(o: any): Promise<Array<{ data: Buffer; mime: string }>> {
    const hasil: Array<{ data: Buffer; mime: string }> = []; const url: string[] = [];
    const jalan = (x: any, k: string, d: number) => {
        if (d > 8 || x == null) return;
        if (typeof x === 'string') {
            const m = /^data:(image\/[a-z+]+);base64,(.+)$/i.exec(x); if (m) { hasil.push({ mime: m[1], data: Buffer.from(m[2], 'base64') }); return; }
            if (/^https?:\/\/\S+/i.test(x) && (/\.(png|jpe?g|webp)(\?|$)/i.test(x) || /image|url/i.test(k))) { url.push(x); return; }
            if (/^(b64_?json|base64|image_?base64|b64)$/i.test(k) && x.length > 200) hasil.push({ mime: 'image/png', data: Buffer.from(x, 'base64') });
            return;
        }
        if (Array.isArray(x)) { x.forEach((y) => jalan(y, k, d + 1)); return; }
        if (typeof x === 'object') for (const [kk, v] of Object.entries(x)) jalan(v, kk, d + 1);
    };
    jalan(o, '', 0);
    for (const u of [...new Set(url)].slice(0, 4)) {
        try { const r = await fetch(u, { signal: AbortSignal.timeout(60_000) }); if (r.ok && /image/.test(r.headers.get('content-type') || 'image')) hasil.push({ mime: r.headers.get('content-type') || 'image/png', data: Buffer.from(await r.arrayBuffer()) }); } catch { /* lewati */ }
    }
    return hasil.filter((g) => g.data.length > 500);
}

/* ── Pembantu membaca jawaban yang bentuknya berbeda-beda antar penyedia ── */
export function cariAngka(o: any, kunci: RegExp, depth = 0): number | null {
    if (!o || typeof o !== 'object' || depth > 5) return null;
    for (const [k, v] of Object.entries(o)) { if (kunci.test(k) && typeof v === 'number') return v; if (kunci.test(k) && typeof v === 'string' && /^\d+(\.\d+)?$/.test(v)) return Number(v); }
    for (const v of Object.values(o)) { const x = cariAngka(v, kunci, depth + 1); if (x != null) return x; }
    return null;
}
function kumpulkanCalon(o: any): Array<{ id: string; skema: any; nama: string }> {
    const out: Array<{ id: string; skema: any; nama: string }> = [];
    const jalan = (x: any, d: number) => {
        if (!x || typeof x !== 'object' || d > 6) return;
        if (Array.isArray(x)) { x.forEach((y) => jalan(y, d + 1)); return; }
        const id = x.id || x.endpointId || x.endpoint_id || x.op || x.path;
        if (typeof id === 'string' && (x.schema || x.inputSchema || x.input || x.params || x.parameters || x.name || x.title)) out.push({ id, skema: x.inputSchema || x.schema || x.input || x.params || x.parameters || null, nama: String(x.name || x.title || x.label || id) });
        for (const v of Object.values(x)) if (typeof v === 'object') jalan(v, d + 1);
    };
    jalan(o, 0);
    const lihat = new Set<string>(); return out.filter((x) => (lihat.has(x.id) ? false : (lihat.add(x.id), true)));
}
/** Nama kolom masukan dari skema (JSON Schema properties atau daftar field). */
export function kolomSkema(skema: any): string[] {
    if (!skema) return [];
    if (skema.properties) return Object.keys(skema.properties);
    if (Array.isArray(skema)) return skema.map((f: any) => f?.name || f?.key).filter(Boolean);
    if (typeof skema === 'object') return Object.keys(skema);
    return [];
}
/** Isi masukan endpoint dari nilai umum (query/limit/username) sesuai nama kolom skemanya. */
export function isiMasukan(skema: any, nilai: { query?: string; limit?: number; username?: string; url?: string; prompt?: string; rasio?: string }) {
    const kol = kolomSkema(skema); const out: Record<string, any> = {};
    const pasang = (pola: RegExp, v: any) => { if (v == null) return; const k = kol.find((c) => pola.test(c)); if (k && out[k] == null) out[k] = v; };
    pasang(/^(query|q|keyword|keywords|search|searchterms?|search_query|term|text)$/i, nilai.query);
    pasang(/^(limit|count|max_?results|maxitems|num|size|page_?size)$/i, nilai.limit);
    pasang(/^(username|user_?name|handle|screen_?name|user|account|userid|user_?id)$/i, nilai.username);
    pasang(/^(url|tweet_?url|post_?url|link)$/i, nilai.url);
    pasang(/^(prompt|text_?prompt|description)$/i, nilai.prompt);
    pasang(/^(aspect_?ratio|ratio|size)$/i, nilai.rasio);
    if (!kol.length) { if (nilai.query) out.query = nilai.query; if (nilai.limit) out.limit = nilai.limit; if (nilai.username) out.username = nilai.username; if (nilai.prompt) out.prompt = nilai.prompt; }
    return out;
}

/** "Rp55,27" / "Rp1.234,5" / 55.27 → angka Rupiah. */
export function rupiah(v: any): number {
    if (typeof v === 'number') return v;
    if (typeof v !== 'string') return 0;
    const t = v.replace(/[^0-9.,-]/g, '');
    const n = Number(t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : /^\d{1,3}(\.\d{3})+$/.test(t) ? t.replace(/\./g, '') : t);
    return Number.isFinite(n) ? n : 0;
}
