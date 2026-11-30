/**
 * Rute CRM (halaman CRM Pak Rico): nasabah, chat WhatsApp + usulan AI, pipeline, proses produk, jadwal, kunjungan,
 * peta relasi, produk, event, brankas. Kirim WA hanya saat Pak Rico menekan Kirim (atau balasan otomatis yang ia nyalakan per nasabah).
 */
import { hariRayaPada, daftarHariRaya } from './hariRaya';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import type { Express, RequestHandler, Request, Response } from 'express';
import { CrmStore, jarakKm, menitTempuh, segmenDari, type Nasabah, type Janji } from './crm';
import { Brankas } from './crmBrankas';
import { analisisChat, usulSlot, statusKontak, ringkasChat, ucapanMomen, bahanObrolan, type Analisis, type Momen } from './crmAi';
import { NAMA_HARI_RAYA } from './crm';
import { daftarChat, ambilChat, antreKirim, batalKirim, hasilKirim, antreanKirim } from './crmWa';

export interface DepsCrm { app: Express; requireToken: RequestHandler; dataDir: string; tanya: (prompt: string) => Promise<string>; kabari: (t: string) => Promise<any>; waStatus: () => boolean; kalender?: { adaYangSama(mulai: string, judul: string): Promise<boolean>; tambah(a: { judul: string; mulai: string; menit?: number; tempat?: string; catatan?: string }): Promise<{ link: string }> }; akunCrm?: () => string }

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
    /** Info pribadi dari chat langsung dicatat (bisa dibatalkan satu ketuk). Janji, keluhan, proses & hari raya tetap lewat persetujuan.
        Momen hidup (wisuda, sakit, duka…) → draf ucapan siap kirim. */
    const catatOto = (n: Nasabah, jenis: string, ringkas: string, ubah: (n: Nasabah) => string[] | null, peluangId?: () => string | undefined) => {
        const snap = JSON.parse(JSON.stringify(n));
        const kolom = ubah(n); if (!kolom || !kolom.length) return;
        const sebelum = Object.fromEntries(kolom.map((k) => [k, snap[k] === undefined ? null : snap[k]]));
        n.diubah = Date.now();
        crm.data.otoLog!.push({ id: `o${Date.now().toString(36)}${crypto.randomBytes(2).toString('hex')}`, nasabahId: n.id, at: Date.now(), jenis, ringkas, sebelum, peluangId: peluangId?.() });
        crm.data.otoLog = crm.data.otoLog!.slice(-400);
        crm.simpan();
    };
    const tglUltah = (v: any) => { const t = String(v || '').trim(); if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t; if (/^\d{2}-\d{2}$/.test(t)) return `2000-${t}`; return null; }; // tahun tak diketahui → 2000 (kabisat, aman untuk 29 Feb)
    const tangkapKeUsulan = (n: Nasabah, hasil: Analisis) => {
        for (const t of hasil.tangkap) {
            const dt = t.data || {};
            if (t.jenis === 'momen') { const ucapan = String(dt.ucapan || '').trim(); if (ucapan) crm.tambahUsulan({ nasabahId: n.id, jenis: 'ucapan', isi: { teks: ucapan, untuk: `momen:${String(dt.peristiwa || t.ringkas).slice(0, 60)}`, judul: 'Momen' }, ringkas: `${t.ringkas} — draf ucapan siap`, dari: 'chat' }); continue; }
            if (t.jenis === 'hobi' && dt.hobi) { const h = String(dt.hobi).slice(0, 60); catatOto(n, 'hobi', t.ringkas, (x) => (x.hobi.some((y) => y.toLowerCase() === h.toLowerCase()) ? null : (x.hobi.push(h), ['hobi']))); continue; }
            if (t.jenis === 'kesukaan' && dt.kesukaan) { const k = String(dt.kesukaan).slice(0, 80); catatOto(n, 'kesukaan', t.ringkas, (x) => ((x.kesukaan || '').toLowerCase().includes(k.toLowerCase()) ? null : (x.kesukaan = [x.kesukaan, k].filter(Boolean).join(', ').slice(0, 300), ['kesukaan']))); continue; }
            if (t.jenis === 'usaha' && dt.usaha) { const u = String(dt.usaha).slice(0, 80); catatOto(n, 'usaha', t.ringkas, (x) => { if ((x.bidangUsaha || '').toLowerCase() === u.toLowerCase()) return null; x.bidangUsaha = u; const k = ['bidangUsaha']; if (x.kategori === 'individu') { x.kategori = 'pebisnis'; x.segmen = segmenDari(x); k.push('kategori', 'segmen'); } return k; }); continue; }
            if (t.jenis === 'ultah') { const tg = tglUltah(dt.tgl); if (tg && !n.ultah) catatOto(n, 'ultah', t.ringkas, (x) => { x.ultah = tg; return ['ultah']; }); continue; }
            if (t.jenis === 'keluarga' && dt.nama) {
                catatOto(n, 'keluarga', t.ringkas, (x) => {
                    const nama = String(dt.nama).slice(0, 60), k = x.keluarga.find((y) => y.nama.toLowerCase() === nama.toLowerCase()), tg = tglUltah(dt.ultah);
                    if (k) { const baru = { hubungan: dt.hubungan ? String(dt.hubungan).slice(0, 30) : k.hubungan, catatan: dt.catatan ? String(dt.catatan).slice(0, 120) : k.catatan, ultah: tg || k.ultah }; if (baru.hubungan === k.hubungan && baru.catatan === k.catatan && baru.ultah === k.ultah) return null; Object.assign(k, baru); }
                    else x.keluarga.push({ nama, hubungan: String(dt.hubungan || 'keluarga').slice(0, 30), catatan: dt.catatan ? String(dt.catatan).slice(0, 120) : undefined, ultah: tg || undefined });
                    return ['keluarga'];
                });
                continue;
            }
            if (t.jenis === 'minat' && dt.minat) {
                const m = String(dt.minat).slice(0, 60);
                const prod = crm.data.produk.find((p) => p.nama.toLowerCase().includes(m.toLowerCase()) || m.toLowerCase().includes(p.nama.toLowerCase().replace(/livin'?\s*/i, '').trim()));
                let pid: string | undefined;
                catatOto(n, 'minat', t.ringkas, (x) => {
                    const k: string[] = [];
                    if (!(x.minat || []).some((y) => y.toLowerCase() === m.toLowerCase())) { x.minat = [...(x.minat || []), m]; k.push('minat'); }
                    if (prod && !x.produk.includes(prod.nama) && !crm.data.peluang.some((p) => p.nasabahId === x.id && p.produk === prod.nama && p.tahap !== 'batal' && p.tahap !== 'closing')) {
                        pid = crm.simpanPeluang({ nasabahId: x.id, produk: prod.nama, tahap: 'prospek', catatan: `Dari chat: ${t.ringkas}`.slice(0, 200) }).id; k.push('_peluang');
                    }
                    return k.length ? k.filter((y) => y !== '_peluang').concat(k.includes('minat') ? [] : ['minat']) : null;
                }, () => pid);
                continue;
            }
            if (t.jenis === 'catatan') { catatOto(n, 'catatan', t.ringkas, (x) => { x.catatan = `${x.catatan ? `${x.catatan}\n` : ''}${hariWib()}: ${t.ringkas}`.slice(-3000); return ['catatan']; }); continue; }
            if (t.jenis === 'hariraya' && dt.hari && NAMA_HARI_RAYA[dt.hari] && (n.hariRaya || []).includes(dt.hari)) continue;
            crm.tambahUsulan({ nasabahId: n.id, jenis: t.jenis as any, isi: dt, ringkas: t.ringkas, dari: 'chat' });
        }
    };
    /** Catat ucapan di riwayat & buat draf (usulan) atau kirim otomatis (jeda 10 menit). */
    const siapkanUcapan = async (n: Nasabah, m: Momen, ringkas: string, bolehOtomatis: boolean, judulKartu?: string) => {
        const tahun = new Date(Date.now() + 7 * 3600_000).getUTCFullYear();
        let teks = ''; try { teks = await ucapanMomen(crm, n, m, d.tanya); } catch { /* template */ }
        if (!teks) teks = m.jenis === 'ultah' ? (m.hubungan ? `${n.panggilan || n.nama}, selamat ulang tahun untuk ${m.untuk} ya. Semoga sehat dan bahagia selalu 🎂🙏` : `Selamat ulang tahun ${n.panggilan || n.nama} 🎉 Semoga sehat selalu dan lancar semua urusannya 🙏`) : m.jenis === 'hariraya' ? `Selamat ${m.nama} ${n.panggilan || n.nama}, semoga sehat & bahagia bersama keluarga 🙏` : `Terima kasih ${n.panggilan || n.nama} 🙏`;
        const otomatis = bolehOtomatis && !!n.ultahOtomatis && !!n.jid;
        n.riwayatUcapan = [...(n.riwayatUcapan || []), { tahun, untuk: `${m.jenis}:${m.untuk}`, teks, at: Date.now(), cara: (otomatis ? 'otomatis' : 'draf') as 'otomatis' | 'draf' }].slice(-40);
        crm.simpan();
        if (otomatis) {
            const idKirim = antreKirim(dataDir, n.jid!, teks, { otomatis: true, tundaMs: 10 * 60_000 });
            otoTunggu.push({ idKirim, nasabahId: n.id, teks, at: Date.now() });
            await d.kabari(`💌 ${ringkas} — ucapan ke ${n.nama} terkirim 10 menit lagi:\n"${teks}"\nBatalkan di CRM → Chat → Persetujuan.`);
        } else crm.tambahUsulan({ nasabahId: n.id, jenis: 'ucapan', isi: { teks, untuk: `${m.jenis}:${m.untuk}`, judul: judulKartu || '' }, ringkas: `${ringkas} — draf ucapan siap`, dari: m.jenis });
    };

    const ringkasNasabah = (n: Nasabah) => ({ ...n, kontak: statusKontak(crm, n), brankas: brankas.samaran(n.id) });

    app.get('/api/kantor/crm', rt, (_req, res) => jawab(res, () => {
        const x = crm.data;
        return {
            nasabah: x.nasabah.map(ringkasNasabah), peluang: x.peluang, proses: x.proses.map((p) => ({ ...p, status: crm.statusProses(p) })),
            kunjungan: x.kunjungan.slice(-300), janji: x.janji.filter((j) => j.mulai >= new Date(Date.now() - 45 * 86400_000).toISOString().slice(0, 10)),
            produk: x.produk, event: x.event, usulan: x.usulan, otoLog: (x.otoLog || []).filter((o) => !o.batal && Date.now() - o.at < 14 * 86400_000).slice(-150), jarak: x.jarak, hariRaya: daftarHariRaya(new Date(Date.now() + 7 * 3600_000).getUTCFullYear()), gaya: { catatan: x.gaya.catatan, jumlahContoh: x.gaya.contoh.length },
            waTersambung: d.waStatus(), pinBrankas: brankas.sudahPin(),
        };
    }));
    app.post('/api/kantor/crm/nasabah', rt, (req, res) => jawab(res, () => ({ nasabah: ringkasNasabah(crm.simpanNasabah(req.body || {})) })));
    app.post('/api/kantor/crm/nasabah/:id/hapus', rt, (req, res) => jawab(res, () => { crm.hapusNasabah(String(req.params.id)); brankas.hapus(String(req.params.id)); }));
    app.post('/api/kantor/crm/peluang', rt, (req, res) => jawab(res, () => ({ peluang: crm.simpanPeluang(req.body || {}) })));
    app.post('/api/kantor/crm/peluang/:id/hapus', rt, (req, res) => jawab(res, () => { crm.data.peluang = crm.data.peluang.filter((p) => p.id !== req.params.id); crm.simpan(); }));
    app.post('/api/kantor/crm/proses', rt, (req, res) => jawab(res, () => ({ proses: crm.mulaiProses(String(req.body?.nasabahId), String(req.body?.produk), req.body?.catatan) })));
    app.post('/api/kantor/crm/proses/:id', rt, (req, res) => jawab(res, () => ({ proses: crm.ubahProses(String(req.params.id), req.body || {}) })));
    app.post('/api/kantor/crm/kunjungan', rt, (req, res) => jawab(res, () => {
        const k = crm.tambahKunjungan(req.body || {});
        const n = crm.nasabah(k.nasabahId);
        if (n?.jid) void siapkanUcapan(n, { jenis: 'terimakasih', untuk: k.id, konteks: [k.hasil, k.catatan].filter(Boolean).join('. ').slice(0, 300) }, 'Terima kasih atas kunjungan hari ini (kirim sore/malam)', false).catch(() => undefined);
        return { kunjungan: k };
    }));
    /** Janji baru di CRM (manual atau disetujui dari chat) ikut masuk Google Calendar. */
    const keKalender = (j: Janji) => {
        if (!d.kalender || j.kalender || j.status !== 'rencana') return;
        const n = j.nasabahId ? crm.nasabah(j.nasabahId) : null;
        void (async () => {
            try {
                if (await d.kalender!.adaYangSama(j.mulai, j.judul)) { j.kalender = 'ada'; crm.simpan(); return; }
                const e = await d.kalender!.tambah({ judul: j.judul, mulai: j.mulai, menit: j.menit, tempat: j.tempat, catatan: `[dari CRM]${n ? ` dengan ${n.nama}` : ''}` });
                j.kalender = e.link || 'ada'; crm.simpan();
            } catch (e: any) { console.warn('[CRM] kalender:', e?.message || e); }
        })();
    };
    app.post('/api/kantor/crm/janji', rt, (req, res) => jawab(res, () => { const j = crm.simpanJanji(req.body || {}); if (!req.body?.id) keKalender(j); return { janji: j }; }));
    /** Batalkan satu catatan otomatis dari chat (kembalikan isi profil sebelumnya; hapus peluang yang ikut dibuat). */
    app.post('/api/kantor/crm/oto/:id/batal', rt, (req, res) => jawab(res, () => {
        const o = (crm.data.otoLog || []).find((x) => x.id === String(req.params.id)); if (!o || o.batal) throw new Error('Catatan tidak ditemukan atau sudah dibatalkan.');
        const n = crm.nasabah(o.nasabahId);
        if (n) { for (const [k, v] of Object.entries(o.sebelum)) (n as any)[k] = v === null ? undefined : v; if (!Array.isArray(n.hobi)) n.hobi = []; if (!Array.isArray(n.keluarga)) n.keluarga = []; n.diubah = Date.now(); }
        if (o.peluangId) crm.data.peluang = crm.data.peluang.filter((p) => p.id !== o.peluangId);
        o.batal = true; crm.simpan();
    }));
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
                else if (u.jenis === 'janji' && dt.mulai) { const j = crm.simpanJanji({ nasabahId: n.id, judul: dt.judul, mulai: dt.mulai, menit: dt.menit, tempat: dt.tempat, dariChat: true }); keKalender(j); hasil = j; }
                else if (u.jenis === 'ucapan') {
                    const teks = String(dt.teks || '').trim(); if (!teks || !n.jid) throw new Error(n.jid ? 'Ucapan kosong.' : 'Nomor WA nasabah belum ada.');
                    hasil = { idKirim: antreKirim(dataDir, n.jid, teks) }; crm.catatGaya(teks, u.isi?.teks);
                    const r = [...(n.riwayatUcapan || [])].reverse().find((x) => x.untuk === dt.untuk); if (r) { r.teks = teks; r.cara = 'draf'; }
                }
                else if (u.jenis === 'hariraya' && dt.hari && NAMA_HARI_RAYA[dt.hari]) n.hariRaya = [...new Set([...(n.hariRaya || []), String(dt.hari)])];
                else if (u.jenis === 'selesai') { /* pengingat hasil kunjungan: cukup ditutup */ }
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
        waTersambung: d.waStatus(), menunggu: antreanKirim(dataDir).map((k) => ({ id: k.id, jid: k.jid, teks: k.teks, otomatis: k.otomatis, tunggu: k.tunggu, gambar: k.gambar ? 1 : undefined })),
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
        tangkapKeUsulan(n, hasil);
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
    /** Kartu ucapan bergambar dari alat samping chat — terkirim hanya karena Pak Rico menekan "Kirim ke chat ini". */
    app.post('/api/kantor/crm/chat/:jid/kirim-gambar', rt, (req, res) => jawab(res, () => {
        const jid = String(req.params.jid), teks = String(req.body?.teks || '').trim();
        const m = /^data:image\/(jpeg|png);base64,(.+)$/.exec(String(req.body?.data || ''));
        if (!m) throw new Error('Gambar kartu tidak dikenali.');
        const buf = Buffer.from(m[2], 'base64'); if (buf.length > 2_000_000) throw new Error('Gambar terlalu besar.');
        if (/\b(pin|otp|password|kata sandi)\b.*\d{4,}/i.test(teks)) throw new Error('Keterangan berisi PIN/OTP/sandi — tidak dikirim.');
        const id = antreKirim(dataDir, jid, teks, { gambar: buf });
        const n = crm.olehJid(jid);
        if (n) {
            crm.sentuhChat(n.id, Date.now());
            // Draf ucapan yang dijadikan kartu dianggap sudah terkirim (tidak muncul lagi di Persetujuan).
            const uid = req.body?.usul ? String(req.body.usul) : '';
            const u = uid ? crm.data.usulan.find((x) => x.id === uid && x.nasabahId === n.id) : undefined;
            const r = u ? [...(n.riwayatUcapan || [])].reverse().find((x) => x.untuk === u.isi?.untuk) : undefined;
            if (u) crm.data.usulan = crm.data.usulan.filter((x) => x.id !== uid);
            if (r) { r.teks = teks || r.teks; r.cara = 'kartu'; }
            else n.riwayatUcapan = [...(n.riwayatUcapan || []), { tahun: Number(hariWib().slice(0, 4)), untuk: `kartu:${hariWib()}`, teks: teks || 'Kartu ucapan', at: Date.now(), cara: 'kartu' as const }].slice(-40);
            crm.simpan();
        }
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
        const ultah: Array<{ id: string; nama: string; siapa: string; tgl: string; oto: boolean }> = [];
        for (const n of x.nasabah) {
            if (n.ultah && dalam7.includes(mmdd(n.ultah))) ultah.push({ id: n.id, nama: n.nama, siapa: n.nama, tgl: mmdd(n.ultah), oto: !!n.ultahOtomatis && !!n.jid });
            for (const k of n.keluarga) if (k.ultah && dalam7.includes(mmdd(k.ultah))) ultah.push({ id: n.id, nama: n.nama, siapa: `${k.nama} (${k.hubungan})`, tgl: mmdd(k.ultah), oto: !!n.ultahOtomatis && !!n.ultahKeluarga && !!n.jid });
        }
        const belumDibalas = daftarChat(dataDir).filter((c) => c.belumDibalas && Date.now() - c.terakhir.waktu < 3 * 86400_000).map((c) => ({ ...c, n: crm.olehJid(c.jid) })).filter((c) => c.n).slice(0, 15)
            .map((c) => ({ jid: c.jid, nama: c.n!.nama, teks: c.terakhir.teks.slice(0, 120), waktu: c.terakhir.waktu }));
        const peluang = x.peluang.filter((p) => !['closing', 'batal'].includes(p.tahap));
        const ucapan = x.usulan.filter((u) => u.jenis === 'ucapan').map((u) => ({ ...u, nama: crm.nasabah(u.nasabahId)?.nama }));
        return { janji, proses, sapa, ultah: ultah.sort((a, b) => dalam7.indexOf(a.tgl) - dalam7.indexOf(b.tgl)), ucapan, belumDibalas, usulan: x.usulan.length, peluangAktif: peluang.length, otomatis: otoTunggu.filter((o) => Date.now() - o.at < 86400_000) };
    }));

    /* ── Momen personal (07.30 WIB): ulang tahun (+keluarga), hari raya, ulang tahun jadi nasabah / pernikahan / usaha,
          dan cek kepuasan H+3 setelah proses selesai. Otomatis (jeda 10 menit, bisa dibatalkan) bila dinyalakan, selain itu draf. ── */
    let cekMomenJalan = false;
    async function cekMomen() {
        if (cekMomenJalan) return; cekMomenJalan = true;
        try {
            const w = new Date(Date.now() + 7 * 3600_000), menit = w.getUTCHours() * 60 + w.getUTCMinutes();
            if (menit < 7 * 60 + 30 || menit > 20 * 60) return;
            const tgl = w.toISOString().slice(0, 10), mmdd = tgl.slice(5), tahun = w.getUTCFullYear();
            const sudah = (n: Nasabah, kunci: string) => (n.riwayatUcapan || []).some((r) => r.tahun === tahun && r.untuk === kunci);
            const tahunKe = (t?: string) => (t ? tahun - Number(t.slice(0, 4)) : 0);
            const rayaHariIni = hariRayaPada(tgl);
            for (const n of crm.data.nasabah) {
                const sapa = n.panggilan || n.nama;
                if (n.ultah && n.ultah.slice(5) === mmdd && !sudah(n, `ultah:${n.nama}`)) await siapkanUcapan(n, { jenis: 'ultah', untuk: n.nama }, `Ulang tahun ${sapa}`, true, 'Selamat Ulang Tahun');
                for (const k of n.keluarga) if (k.ultah && k.ultah.slice(5) === mmdd && !sudah(n, `ultah:${k.nama}`)) await siapkanUcapan(n, { jenis: 'ultah', untuk: k.nama, hubungan: k.hubungan }, `Ulang tahun ${k.nama} (${k.hubungan} ${sapa})`, !!n.ultahKeluarga, 'Selamat Ulang Tahun');
                for (const h of rayaHariIni) if ((n.hariRaya || []).includes(h) && !sudah(n, `hariraya:${h}`)) await siapkanUcapan(n, { jenis: 'hariraya', untuk: h, nama: NAMA_HARI_RAYA[h] }, `${NAMA_HARI_RAYA[h]}`, true, `Selamat ${NAMA_HARI_RAYA[h]}`);
                if (n.sejakNasabah && n.sejakNasabah.slice(5) === mmdd && tahunKe(n.sejakNasabah) >= 1 && !sudah(n, `nasabah:${n.id}`)) await siapkanUcapan(n, { jenis: 'nasabah', untuk: n.id, tahunKe: tahunKe(n.sejakNasabah) }, `${tahunKe(n.sejakNasabah)} tahun jadi nasabah`, true, 'Terima Kasih');
                if (n.tglNikah && n.tglNikah.slice(5) === mmdd && !sudah(n, `nikah:${n.id}`)) await siapkanUcapan(n, { jenis: 'nikah', untuk: n.id, tahunKe: tahunKe(n.tglNikah) }, 'Ulang tahun pernikahan', true, 'Happy Anniversary');
                if (n.tglUsaha && n.tglUsaha.slice(5) === mmdd && tahunKe(n.tglUsaha) >= 1 && !sudah(n, `usaha:${n.id}`)) await siapkanUcapan(n, { jenis: 'usaha', untuk: n.id, tahunKe: tahunKe(n.tglUsaha), nama: n.kantor }, `Ulang tahun usaha ${n.kantor || ''}`.trim(), true, 'Selamat Ulang Tahun Usaha');
            }
            // Cek kepuasan: 3 hari setelah proses selesai (selalu draf).
            for (const p of crm.data.proses) {
                if (!p.selesai || p.cekKepuasan || Date.now() - p.selesai < 3 * 86400_000) continue;
                p.cekKepuasan = true; crm.simpan();
                const n = crm.nasabah(p.nasabahId); if (n) await siapkanUcapan(n, { jenis: 'kepuasan', untuk: p.id, nama: p.produk }, `Cek kepuasan ${p.produk}`, false);
            }
        } catch (e: any) { console.warn('[CRM] momen:', e?.message || e); } finally { cekMomenJalan = false; }
    }
    setInterval(() => void cekMomen(), 5 * 60_000).unref();
    setTimeout(() => void cekMomen(), 60_000).unref();

    /* ── Bahan obrolan dari berita kantor (Knowledge Reels), 1× per hari per nasabah ── */
    app.get('/api/kantor/crm/bahan/:id', rt, (req, res) => jawabA(res, async () => {
        const n = crm.nasabah(String(req.params.id)); if (!n) throw new Error('Nasabah tidak ditemukan.');
        const tgl = hariWib(), lama = crm.data.bahan[n.id];
        if (lama && lama.tgl === tgl && req.query.paksa !== '1') return { bahan: lama.isi, tgl };
        let berita: string[] = [];
        try { const kr = JSON.parse(fs.readFileSync(path.join(dataDir, 'knowledge-reels.json'), 'utf8')); berita = (kr.post || []).filter((p: any) => Date.now() - p.dibuat < 4 * 86400_000).slice(-80).map((p: any) => `${p.judul}${p.sub ? ` — ${p.sub}` : ''}`); } catch { /* belum ada */ }
        if (!berita.length) return { bahan: [], tgl, kosong: 'Belum ada berita terbaru dari Knowledge Reels.' };
        const isi = await bahanObrolan(crm, n, berita, d.tanya);
        crm.data.bahan[n.id] = { tgl, isi }; crm.simpan();
        return { bahan: isi, tgl };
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
            tangkapKeUsulan(n, hasil);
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
                let n = crm.olehJid(c.jid);
                // Nomor khusus nasabah: setiap chat otomatis jadi profil nasabah (tanpa menautkan manual).
                if (!n && d.akunCrm?.() === 'nasabah' && c.jid.endsWith('@s.whatsapp.net')) {
                    const nomor = c.jid.split('@')[0];
                    const pertama = ambilChat(dataDir, c.jid, 400)[0];
                    n = crm.simpanNasabah({ nama: c.nama && !/^\d+$/.test(c.nama) ? c.nama : `0${nomor.replace(/^62/, '')}`, jid: c.jid, wa: nomor, kategori: 'individu', sejakNasabah: hariWib(pertama?.waktu || Date.now()) });
                    crm.data.otoLog!.push({ id: `o${Date.now().toString(36)}${crypto.randomBytes(2).toString('hex')}`, nasabahId: n.id, at: Date.now(), jenis: 'baru', ringkas: 'Profil dibuat otomatis dari chat pertama', sebelum: {} }); crm.simpan();
                }
                if (!n) continue;
                crm.sentuhChat(n.id, c.terakhir.waktu);
                // Share-loc dari nasabah → lokasi profil (kalau belum ada).
                if (!c.terakhir.dariSaya && n.lat == null) { const m = /^\[lokasi (-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)\]/.exec(c.terakhir.teks); if (m) catatOto(n, 'lokasi', 'Lokasi dari share-loc WhatsApp', (x) => { x.lat = +(+m[1]).toFixed(6); x.lng = +(+m[2]).toFixed(6); return ['lat', 'lng']; }); }
                if (c.terakhir.dariSaya && !c.terakhir.otomatis && !c.terakhir.kantor && Date.now() - c.terakhir.waktu < 10 * 60_000) crm.catatGaya(c.terakhir.teks);
                if (!c.terakhir.dariSaya && Date.now() - c.terakhir.waktu < 30 * 60_000) {
                    clearTimeout(tunda.get(c.jid));
                    tunda.set(c.jid, setTimeout(() => void prosesBaru(c.jid, n), 75_000)); // tunggu nasabah selesai mengetik
                }
            }
            if (ubah) fs.writeFileSync(fileJejak, JSON.stringify(jejak));
        } catch (e: any) { console.warn('[CRM] penjaga chat:', e?.message || e); }
    }, 20_000).unref();

    /* ── Rutin 10 menit: foto profil WA, ringkasan chat, janji yang sudah lewat ── */
    const dirFotoWa = path.join(dataDir, 'crm', 'foto-wa');
    let rutinJalan = false;
    async function rutin() {
        if (rutinJalan) return; rutinJalan = true;
        try {
            // Foto profil WhatsApp untuk nasabah yang belum punya foto.
            for (const n of crm.data.nasabah) {
                if (n.foto || !n.jid) continue;
                const nomor = n.jid.split('@')[0], f = path.join(dirFotoWa, `${nomor}.jpg`);
                if (!fs.existsSync(f)) continue;
                fs.mkdirSync(dirFoto, { recursive: true });
                const id = `wa${nomor.replace(/\D/g, '')}.jpg`; fs.copyFileSync(f, path.join(dirFoto, id)); n.foto = id; crm.simpan();
            }
            // Ringkasan chat diperbarui sendiri bila ada ≥ 10 pesan baru (atau belum pernah, minimal 6 pesan). Maks 3 per putaran.
            let jatah = 3;
            for (const n of crm.data.nasabah) {
                if (!jatah || !n.jid) continue;
                const chat = ambilChat(dataDir, n.jid, 300); if (chat.length < 6) continue;
                const idx = n.ringkasan ? chat.findIndex((m) => m.id === n.ringkasan!.sampai) : -1;
                const baru = idx < 0 ? chat.length : chat.length - 1 - idx;
                if (baru < (n.ringkasan ? 10 : 6) || Date.now() - chat[chat.length - 1].waktu < 15 * 60_000) continue; // tunggu percakapan tenang
                jatah--;
                try { const teks = await ringkasChat(n, chat, d.tanya); if (teks) { n.ringkasan = { teks, at: Date.now(), sampai: chat[chat.length - 1].id }; crm.simpan(); } } catch (e: any) { console.warn('[CRM] ringkas otomatis:', e?.message || e); }
            }
            // Janji yang sudah lewat 1 jam → selesai + tercatat sebagai kunjungan; pengingat isi hasil (boleh dilewati).
            for (const j of crm.data.janji) {
                if (j.status !== 'rencana') continue;
                const mulai = Date.parse(`${j.mulai}:00+07:00`); if (!Number.isFinite(mulai) || Date.now() < mulai + (j.menit + 60) * 60_000) continue;
                j.status = 'selesai'; j.otoSelesai = true;
                const n = j.nasabahId ? crm.nasabah(j.nasabahId) : null;
                const sudahDicatat = n && crm.data.kunjungan.some((k) => k.nasabahId === n.id && Math.abs(k.at - mulai) < 12 * 3600_000);
                if (n && !sudahDicatat) {
                    const k = crm.tambahKunjungan({ nasabahId: n.id, at: mulai, hasil: j.judul, catatan: j.tempat ? `Janji di ${j.tempat}` : undefined });
                    crm.tambahUsulan({ nasabahId: n.id, jenis: 'selesai', isi: { kunjunganId: k.id, janjiId: j.id }, ringkas: `${j.judul} (${j.mulai.slice(11)}) sudah ditandai selesai. Isi hasilnya di Kunjungan kalau perlu.`, dari: 'jadwal' });
                    if (n.jid) void siapkanUcapan(n, { jenis: 'terimakasih', untuk: k.id, konteks: j.judul }, `Terima kasih atas waktunya (${j.judul})`, false).catch(() => undefined);
                }
                crm.simpan();
            }
        } catch (e: any) { console.warn('[CRM] rutin:', e?.message || e); }
        finally { rutinJalan = false; }
    }
    setInterval(() => void rutin(), 10 * 60_000).unref();
    setTimeout(() => void rutin(), 90_000).unref();

    return crm;
}
