/**
 * Rute CRM (halaman CRM Pak Rico): nasabah, chat WhatsApp + usulan AI, pipeline, proses produk, jadwal, kunjungan,
 * peta relasi, produk, event, brankas. Kirim WA hanya saat Pak Rico menekan Kirim (atau balasan otomatis yang ia nyalakan per nasabah).
 */
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import type { Express, RequestHandler, Request, Response } from 'express';
import { CrmStore, jarakKm, menitTempuh, type Nasabah } from './crm';
import { Brankas } from './crmBrankas';
import { analisisChat, usulSlot, statusKontak, ringkasChat, type Analisis } from './crmAi';
import { daftarChat, ambilChat, antreKirim, batalKirim, hasilKirim, antreanKirim } from './crmWa';

export interface DepsCrm { app: Express; requireToken: RequestHandler; dataDir: string; tanya: (prompt: string) => Promise<string>; kabari: (t: string) => Promise<any>; waStatus: () => boolean }

const hariWib = (t = Date.now()) => new Date(t + 7 * 3600_000).toISOString().slice(0, 10);
const jawab = (res: Response, f: () => any) => { try { res.json({ ok: true, ...(f() || {}) }); } catch (e: any) { res.status(400).json({ ok: false, error: String(e?.message || e) }); } };
const jawabA = async (res: Response, f: () => Promise<any>) => { try { res.json({ ok: true, ...((await f()) || {}) }); } catch (e: any) { res.status(400).json({ ok: false, error: String(e?.message || e) }); } };

export function pasangCrm(d: DepsCrm) {
    const { app, requireToken: rt, dataDir } = d;
    const crm = new CrmStore(dataDir);
    const brankas = new Brankas(dataDir);
    const dirFoto = path.join(dataDir, 'crm', 'foto');
    const fileAnalisis = path.join(dataDir, 'crm', 'analisis.json');
    let analisis: Record<string, { at: number; untuk: string; hasil: Analisis }> = {};
    try { analisis = JSON.parse(fs.readFileSync(fileAnalisis, 'utf8')); } catch { /* */ }
    const simpanAnalisis = () => { try { fs.writeFileSync(fileAnalisis, JSON.stringify(analisis)); } catch { /* */ } };
    const otoTunggu: Array<{ idKirim: string; nasabahId: string; teks: string; at: number }> = [];

    const ringkasNasabah = (n: Nasabah) => ({ ...n, kontak: statusKontak(crm, n), brankas: brankas.samaran(n.id) });

    app.get('/api/kantor/crm', rt, (_req, res) => jawab(res, () => {
        const x = crm.data;
        return {
            nasabah: x.nasabah.map(ringkasNasabah), peluang: x.peluang, proses: x.proses.map((p) => ({ ...p, status: crm.statusProses(p) })),
            kunjungan: x.kunjungan.slice(-300), janji: x.janji.filter((j) => j.mulai >= new Date(Date.now() - 45 * 86400_000).toISOString().slice(0, 10)),
            produk: x.produk, event: x.event, usulan: x.usulan, jarak: x.jarak, gaya: { catatan: x.gaya.catatan, jumlahContoh: x.gaya.contoh.length },
            waTersambung: d.waStatus(), pinBrankas: brankas.sudahPin(),
        };
    }));
    app.post('/api/kantor/crm/nasabah', rt, (req, res) => jawab(res, () => ({ nasabah: ringkasNasabah(crm.simpanNasabah(req.body || {})) })));
    app.post('/api/kantor/crm/nasabah/:id/hapus', rt, (req, res) => jawab(res, () => { crm.hapusNasabah(String(req.params.id)); brankas.hapus(String(req.params.id)); }));
    app.post('/api/kantor/crm/peluang', rt, (req, res) => jawab(res, () => ({ peluang: crm.simpanPeluang(req.body || {}) })));
    app.post('/api/kantor/crm/peluang/:id/hapus', rt, (req, res) => jawab(res, () => { crm.data.peluang = crm.data.peluang.filter((p) => p.id !== req.params.id); crm.simpan(); }));
    app.post('/api/kantor/crm/proses', rt, (req, res) => jawab(res, () => ({ proses: crm.mulaiProses(String(req.body?.nasabahId), String(req.body?.produk), req.body?.catatan) })));
    app.post('/api/kantor/crm/proses/:id', rt, (req, res) => jawab(res, () => ({ proses: crm.ubahProses(String(req.params.id), req.body || {}) })));
    app.post('/api/kantor/crm/kunjungan', rt, (req, res) => jawab(res, () => ({ kunjungan: crm.tambahKunjungan(req.body || {}) })));
    app.post('/api/kantor/crm/janji', rt, (req, res) => jawab(res, () => ({ janji: crm.simpanJanji(req.body || {}) })));
    app.post('/api/kantor/crm/janji/:id/hapus', rt, (req, res) => jawab(res, () => { crm.data.janji = crm.data.janji.filter((j) => j.id !== req.params.id); crm.simpan(); }));
    app.get('/api/kantor/crm/usul-slot/:id', rt, (req, res) => jawab(res, () => { const n = crm.nasabah(String(req.params.id)); if (!n) throw new Error('Nasabah tidak ditemukan.'); return { slot: usulSlot(crm, n, { menit: Number(req.query.menit) || 60 }) }; }));
    app.post('/api/kantor/crm/produk', rt, (req, res) => jawab(res, () => ({ produk: crm.simpanProduk(req.body || {}) })));
    app.post('/api/kantor/crm/produk/:id/hapus', rt, (req, res) => jawab(res, () => { crm.data.produk = crm.data.produk.filter((p) => p.id !== req.params.id); crm.simpan(); }));
    app.post('/api/kantor/crm/event', rt, (req, res) => jawab(res, () => ({ event: crm.simpanEvent(req.body || {}) })));
    app.post('/api/kantor/crm/event/:id/hapus', rt, (req, res) => jawab(res, () => { crm.data.event = crm.data.event.filter((e) => e.id !== req.params.id); crm.simpan(); }));
    app.post('/api/kantor/crm/pengaturan', rt, (req, res) => jawab(res, () => {
        const b = req.body || {};
        if (b.jarak) for (const k of ['prioritas', 'aktif', 'prospek'] as const) if (Number(b.jarak[k]) >= 1) crm.data.jarak[k] = Math.round(Number(b.jarak[k]));
        if (b.gayaCatatan !== undefined) crm.data.gaya.catatan = String(b.gayaCatatan).slice(0, 1500);
        crm.simpan();
    }));

    /* Usulan dari chat/AI → Pak Rico terima atau abaikan. */
    app.post('/api/kantor/crm/usulan/:id', rt, (req, res) => jawab(res, () => {
        const u = crm.data.usulan.find((x) => x.id === req.params.id); if (!u) throw new Error('Usulan sudah tidak ada.');
        crm.data.usulan = crm.data.usulan.filter((x) => x.id !== u.id);
        let hasil: any = null;
        if (req.body?.terima) {
            const n = crm.nasabah(u.nasabahId);
            if (n) {
                const dt = { ...(u.isi || {}), ...(req.body?.data || {}) };
                if (u.jenis === 'hobi' && dt.hobi && !n.hobi.includes(dt.hobi)) n.hobi.push(String(dt.hobi).slice(0, 60));
                else if (u.jenis === 'minat' && dt.minat) n.minat = [...new Set([...(n.minat || []), String(dt.minat).slice(0, 60)])];
                else if (u.jenis === 'keluarga' && dt.nama) { const k = n.keluarga.find((x) => x.nama.toLowerCase() === String(dt.nama).toLowerCase()); if (k) Object.assign(k, { hubungan: dt.hubungan || k.hubungan, catatan: dt.catatan || k.catatan }); else n.keluarga.push({ nama: String(dt.nama).slice(0, 60), hubungan: String(dt.hubungan || 'keluarga').slice(0, 30), catatan: dt.catatan ? String(dt.catatan).slice(0, 120) : undefined }); }
                else if (u.jenis === 'janji' && dt.mulai) hasil = crm.simpanJanji({ nasabahId: n.id, judul: dt.judul, mulai: dt.mulai, menit: dt.menit, tempat: dt.tempat, dariChat: true });
                else n.catatan = `${n.catatan ? `${n.catatan}\n` : ''}${hariWib()}: ${u.ringkas}`.slice(-3000);
                n.diubah = Date.now();
            }
        }
        crm.simpan();
        return { hasil };
    }));

    /* ── Chat WhatsApp ── */
    app.get('/api/kantor/crm/chat', rt, (_req, res) => jawab(res, () => ({
        chat: daftarChat(dataDir).slice(0, 300).map((c) => { const n = crm.olehJid(c.jid); return { ...c, nasabahId: n?.id || null, namaNasabah: n?.nama || null, foto: n?.foto || null, segmen: n?.segmen || null }; }),
        waTersambung: d.waStatus(), menunggu: antreanKirim(dataDir).map((k) => ({ id: k.id, jid: k.jid, teks: k.teks, otomatis: k.otomatis, tunggu: k.tunggu })),
    })));
    app.get('/api/kantor/crm/chat/:jid', rt, (req, res) => jawab(res, () => {
        const jid = String(req.params.jid); const n = crm.olehJid(jid);
        return { pesan: ambilChat(dataDir, jid, 120), nasabah: n ? ringkasNasabah(n) : null, analisis: n ? analisis[n.id] || null : null, usulan: n ? crm.data.usulan.filter((u) => u.nasabahId === n.id) : [] };
    }));
    app.post('/api/kantor/crm/chat/:jid/analisis', rt, (req, res) => jawabA(res, async () => {
        const jid = String(req.params.jid); const n = crm.olehJid(jid);
        if (!n) throw new Error('Tautkan chat ini ke nasabah dulu supaya AI punya konteksnya.');
        const hasil = await analisisChat(crm, n, ambilChat(dataDir, jid, 40), d.tanya, req.body?.niat ? String(req.body.niat).slice(0, 500) : undefined);
        const last = ambilChat(dataDir, jid, 1)[0];
        analisis[n.id] = { at: Date.now(), untuk: last?.id || '', hasil }; simpanAnalisis();
        for (const t of hasil.tangkap) crm.tambahUsulan({ nasabahId: n.id, jenis: t.jenis as any, isi: t.data || {}, ringkas: t.ringkas, dari: 'chat' });
        return { analisis: analisis[n.id], usulan: crm.data.usulan.filter((u) => u.nasabahId === n.id) };
    }));
    app.post('/api/kantor/crm/chat/:jid/ringkas', rt, (req, res) => jawabA(res, async () => {
        const jid = String(req.params.jid); const n = crm.olehJid(jid);
        if (!n) throw new Error('Tautkan chat ini ke nasabah dulu.');
        const chat = ambilChat(dataDir, jid, 300);
        if (!chat.length) throw new Error('Belum ada percakapan untuk diringkas.');
        const teks = await ringkasChat(n, chat, d.tanya);
        if (!teks) throw new Error('AI belum bisa meringkas, coba lagi.');
        n.ringkasan = { teks, at: Date.now(), sampai: chat[chat.length - 1].id }; crm.simpan();
        return { ringkasan: n.ringkasan };
    }));
    app.post('/api/kantor/crm/chat/:jid/kirim', rt, (req, res) => jawab(res, () => {
        const jid = String(req.params.jid), teks = String(req.body?.teks || '').trim();
        if (/\b(pin|otp|password|kata sandi)\b.*\d{4,}/i.test(teks)) throw new Error('Pesan berisi PIN/OTP/sandi — tidak dikirim.');
        const id = antreKirim(dataDir, jid, teks);
        crm.catatGaya(teks, req.body?.usul ? String(req.body.usul) : undefined);
        const n = crm.olehJid(jid); if (n) crm.sentuhChat(n.id, Date.now());
        return { id };
    }));
    app.get('/api/kantor/crm/kirim/:id', rt, (req, res) => jawab(res, () => ({ hasil: hasilKirim(dataDir, String(req.params.id)) })));
    app.post('/api/kantor/crm/kirim/:id/batal', rt, (req, res) => jawab(res, () => ({ batal: batalKirim(dataDir, String(req.params.id)) })));
    app.post('/api/kantor/crm/tautkan', rt, (req, res) => jawab(res, () => {
        const jid = String(req.body?.jid || ''); if (!/@(s\.whatsapp\.net|lid)$/.test(jid)) throw new Error('Chat tidak valid.');
        let n = req.body?.nasabahId ? crm.nasabah(String(req.body.nasabahId)) : null;
        if (!n) n = crm.simpanNasabah({ nama: req.body?.nama || jid.split('@')[0], jid, wa: jid.endsWith('@s.whatsapp.net') ? jid.split('@')[0] : undefined, segmen: 'prospek' });
        else { for (const o of crm.data.nasabah) if (o.jid === jid && o.id !== n.id) o.jid = undefined; n.jid = jid; crm.simpan(); }
        const last = ambilChat(dataDir, jid, 1)[0]; if (last) crm.sentuhChat(n.id, last.waktu);
        return { nasabah: ringkasNasabah(n) };
    }));

    /* ── Foto (dikecilkan di HP sebelum dikirim) ── */
    app.post('/api/kantor/crm/foto', rt, (req, res) => jawab(res, () => {
        const m = /^data:image\/(jpeg|png|webp);base64,(.+)$/.exec(String(req.body?.data || ''));
        if (!m) throw new Error('Format foto tidak dikenali.');
        const buf = Buffer.from(m[2], 'base64'); if (buf.length > 2_500_000) throw new Error('Foto terlalu besar.');
        fs.mkdirSync(dirFoto, { recursive: true });
        const id = `${Date.now().toString(36)}${crypto.randomBytes(4).toString('hex')}.${m[1] === 'jpeg' ? 'jpg' : m[1]}`;
        fs.writeFileSync(path.join(dirFoto, id), buf);
        return { id };
    }));
    app.get('/api/kantor/crm/foto/:id', rt, (req, res) => {
        const id = String(req.params.id); if (!/^[a-z0-9]+\.(jpg|png|webp)$/.test(id)) { res.status(404).end(); return; }
        const f = path.join(dirFoto, id); if (!fs.existsSync(f)) { res.status(404).end(); return; }
        res.setHeader('Cache-Control', 'private, max-age=86400'); res.sendFile(f);
    });

    /* ── Brankas ── */
    app.post('/api/kantor/crm/brankas/pin', rt, (req, res) => jawab(res, () => { brankas.buatPin(String(req.body?.pin || ''), req.body?.pinLama ? String(req.body.pinLama) : undefined); }));
    app.post('/api/kantor/crm/brankas/:id/simpan', rt, (req, res) => jawab(res, () => ({ samaran: brankas.simpan(String(req.params.id), String(req.body?.pin || ''), { ktp: req.body?.ktp, norek: Array.isArray(req.body?.norek) ? req.body.norek : [], setuju: !!req.body?.setuju }) })));
    app.post('/api/kantor/crm/brankas/:id/buka', rt, (req, res) => jawab(res, () => ({ isi: brankas.buka(String(req.params.id), String(req.body?.pin || '')) })));

    /* ── Hari ini ── */
    app.get('/api/kantor/crm/hari-ini', rt, (_req, res) => jawab(res, () => {
        const x = crm.data, tgl = hariWib();
        const janji = x.janji.filter((j) => j.status === 'rencana' && j.mulai.startsWith(tgl)).sort((a, b) => a.mulai.localeCompare(b.mulai))
            .map((j, i, arr) => ({ ...j, nama: j.nasabahId ? crm.nasabah(j.nasabahId)?.nama : undefined, tempuh: i > 0 ? menitTempuh(jarakKm(arr[i - 1], j)) : null }));
        const proses = x.proses.filter((p) => !p.selesai).map((p) => ({ ...p, status: crm.statusProses(p), nama: crm.nasabah(p.nasabahId)?.nama })).filter((p) => p.status.lewat).sort((a, b) => (b.status.hari - b.status.batas) - (a.status.hari - a.status.batas));
        const urutSeg = { prioritas: 0, aktif: 1, prospek: 2 };
        const sapa = x.nasabah.map((n) => ({ n, k: statusKontak(crm, n) })).filter((o) => o.k.chat === 'merah').sort((a, b) => urutSeg[a.n.segmen] - urutSeg[b.n.segmen] || (b.k.hChat ?? 999) - (a.k.hChat ?? 999)).slice(0, 25)
            .map((o) => ({ id: o.n.id, nama: o.n.nama, segmen: o.n.segmen, hChat: o.k.hChat, batas: o.k.batas, foto: o.n.foto }));
        const mmdd = (t: string) => t.slice(-5);
        const dalam7 = Array.from({ length: 8 }, (_, i) => hariWib(Date.now() + i * 86400_000).slice(5));
        const ultah: Array<{ id: string; nama: string; siapa: string; tgl: string }> = [];
        for (const n of x.nasabah) {
            if (n.ultah && dalam7.includes(mmdd(n.ultah))) ultah.push({ id: n.id, nama: n.nama, siapa: n.nama, tgl: mmdd(n.ultah) });
            for (const k of n.keluarga) if (k.ultah && dalam7.includes(mmdd(k.ultah))) ultah.push({ id: n.id, nama: n.nama, siapa: `${k.nama} (${k.hubungan})`, tgl: mmdd(k.ultah) });
        }
        const belumDibalas = daftarChat(dataDir).filter((c) => c.belumDibalas && Date.now() - c.terakhir.waktu < 3 * 86400_000).map((c) => ({ ...c, n: crm.olehJid(c.jid) })).filter((c) => c.n).slice(0, 15)
            .map((c) => ({ jid: c.jid, nama: c.n!.nama, teks: c.terakhir.teks.slice(0, 120), waktu: c.terakhir.waktu }));
        const peluang = x.peluang.filter((p) => !['closing', 'batal'].includes(p.tahap));
        return { janji, proses, sapa, ultah, belumDibalas, usulan: x.usulan.length, peluangAktif: peluang.length, otomatis: otoTunggu.filter((o) => Date.now() - o.at < 86400_000) };
    }));

    /* ── Penjaga chat: tautan otomatis, waktu kontak, contoh gaya, analisis & balasan otomatis ── */
    const fileJejak = path.join(dataDir, 'crm', 'wa-jejak.json');
    let jejak: Record<string, string> = {}; try { jejak = JSON.parse(fs.readFileSync(fileJejak, 'utf8')); } catch { /* */ }
    const tunda = new Map<string, NodeJS.Timeout>();
    const jamKerja = () => { const w = new Date(Date.now() + 7 * 3600_000); const h = w.getUTCHours(), dow = w.getUTCDay(); return dow !== 0 && h >= 8 && h < (dow === 6 ? 14 : 19); };
    async function prosesBaru(jid: string, n: Nasabah) {
        tunda.delete(jid);
        const chat = ambilChat(dataDir, jid, 40); const last = chat[chat.length - 1];
        if (!last || last.dariSaya) return;
        try {
            const hasil = await analisisChat(crm, n, chat, d.tanya);
            analisis[n.id] = { at: Date.now(), untuk: last.id, hasil }; simpanAnalisis();
            for (const t of hasil.tangkap) crm.tambahUsulan({ nasabahId: n.id, jenis: t.jenis as any, isi: t.data || {}, ringkas: t.ringkas, dari: 'chat' });
            // Balasan otomatis: hanya kalau Pak Rico menyalakan untuk nasabah ini, pesan ringan, jam kerja. Jeda 90 detik (bisa dibatalkan).
            if (n.otomatis && hasil.ringan && hasil.otomatis && jamKerja()) {
                const terbaru = ambilChat(dataDir, jid, 1)[0];
                if (terbaru?.id !== last.id) return; // ada pesan baru / Pak Rico sudah membalas
                const idKirim = antreKirim(dataDir, jid, hasil.otomatis, { otomatis: true, tundaMs: 90_000 });
                otoTunggu.push({ idKirim, nasabahId: n.id, teks: hasil.otomatis, at: Date.now() }); otoTunggu.splice(0, Math.max(0, otoTunggu.length - 100));
                await d.kabari(`🤖 Balasan otomatis ke ${n.nama} terkirim 90 detik lagi:\n"${hasil.otomatis}"\nBatalkan di CRM → Chat kalau tidak sesuai.`);
            }
        } catch (e: any) { console.warn('[CRM] analisis:', e?.message || e); }
    }
    setInterval(() => {
        try {
            let ubah = false;
            for (const c of daftarChat(dataDir).slice(0, 200)) {
                if (jejak[c.jid] === c.terakhir.id) continue;
                jejak[c.jid] = c.terakhir.id; ubah = true;
                const n = crm.olehJid(c.jid); if (!n) continue;
                crm.sentuhChat(n.id, c.terakhir.waktu);
                if (c.terakhir.dariSaya && !c.terakhir.otomatis && !c.terakhir.kantor && Date.now() - c.terakhir.waktu < 10 * 60_000) crm.catatGaya(c.terakhir.teks);
                if (!c.terakhir.dariSaya && Date.now() - c.terakhir.waktu < 30 * 60_000) {
                    clearTimeout(tunda.get(c.jid));
                    tunda.set(c.jid, setTimeout(() => void prosesBaru(c.jid, n), 75_000)); // tunggu nasabah selesai mengetik
                }
            }
            if (ubah) fs.writeFileSync(fileJejak, JSON.stringify(jejak));
        } catch (e: any) { console.warn('[CRM] penjaga chat:', e?.message || e); }
    }, 20_000).unref();

    return crm;
}
