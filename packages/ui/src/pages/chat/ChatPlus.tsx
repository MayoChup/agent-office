import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { apiGet, apiPost, serverBase, tokenLogin } from '../../kantor/connection';
import { Ikon } from '../../components/Ikon';
import { konfirmasi } from '../../components/Konfirmasi';

/* Fitur ala Hermes di chat: kartu interaktif, perintah /, dikte suara, dengar balasan, ingatan, jadwal & target, cadangan berkas. */

const waktu = (at: number) => new Date(at).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' });
const galat = (e: any) => String(e?.message || e);

/* ── Perintah garis miring ── */
export interface Perintah { k: string; arg?: string; ket: string }
let cachePerintah: Perintah[] | null = null;
export function SaranPerintah({ teks, pilih }: { teks: string; pilih: (k: string) => void }) {
    const [daftar, setDaftar] = useState<Perintah[]>(cachePerintah || []);
    useEffect(() => { if (!cachePerintah) apiGet<{ perintah: Perintah[] }>('/api/kantor/chat-perintah').then((d) => { cachePerintah = d.perintah; setDaftar(d.perintah); }).catch(() => undefined); }, []);
    if (!/^\/[a-z]*$/i.test(teks)) return null;
    const cocok = daftar.filter((p) => p.k.startsWith(teks.toLowerCase()));
    if (!cocok.length) return null;
    return (
        <div className="hp-slash" role="listbox" aria-label="Perintah">
            {cocok.map((p) => <button key={p.k} type="button" role="option" aria-selected={false} onMouseDown={(e) => { e.preventDefault(); pilih(p.arg ? `${p.k} ` : p.k); }}><span className="hp-s-k"><b>{p.k}</b>{p.arg && <span className="mono">{p.arg}</span>}</span><small>{p.ket}</small></button>)}
        </div>
    );
}

/* ── Dengar balasan (suara browser, bahasa Indonesia) ── */
const polosSuara = (s: string) => s.replace(/```[\s\S]*?```/g, ' (kode) ').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/[#*_`>|]/g, ' ').replace(/https?:\/\/\S+/g, ' tautan ').replace(/\s+/g, ' ').trim();
let bicaraId = '';
export function bisaDengar() { return typeof window !== 'undefined' && 'speechSynthesis' in window; }
export function dengar(id: string, teks: string, selesai?: () => void) {
    const ss = window.speechSynthesis; ss.cancel();
    if (bicaraId === id) { bicaraId = ''; selesai?.(); return false; }
    bicaraId = id;
    const kal = polosSuara(teks).match(/[^.!?\n]+[.!?]?/g) || [polosSuara(teks)];
    const suara = ss.getVoices().find((v) => /^id(-|_)/i.test(v.lang)) || ss.getVoices().find((v) => /indones/i.test(v.name));
    kal.forEach((k, i) => {
        const u = new SpeechSynthesisUtterance(k.trim()); u.lang = 'id-ID'; if (suara) u.voice = suara; u.rate = 1.05;
        if (i === kal.length - 1) u.onend = () => { if (bicaraId === id) bicaraId = ''; selesai?.(); };
        ss.speak(u);
    });
    return true;
}
export function TombolDengar({ id, teks }: { id: string; teks: string }) {
    const [on, setOn] = useState(false);
    if (!bisaDengar() || !teks) return null;
    return <button type="button" className="wa-salin" onClick={() => setOn(dengar(id, teks, () => setOn(false)))} aria-label={on ? 'Hentikan suara' : 'Dengarkan balasan'} title={on ? 'Hentikan' : 'Dengarkan'}>{on ? '■ Stop' : '🔊'}</button>;
}

/* ── Dikte suara: Chrome/Android/iPhone pakai pengenal suara bawaan; selain itu rekam lalu diubah di server ── */
export function TombolMic({ onTeks, nonaktif }: { onTeks: (t: string, akhir: boolean) => void; nonaktif?: boolean }) {
    const [st, setSt] = useState<'diam' | 'dengar' | 'rekam' | 'proses'>('diam');
    const [msg, setMsg] = useState('');
    const rec = useRef<any>(null); const media = useRef<MediaRecorder | null>(null); const potong = useRef<Blob[]>([]);
    const SR: any = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    const kabar = (m: string) => { setMsg(m); setTimeout(() => setMsg(''), 5000); };
    const mulai = async () => {
        if (st !== 'diam') { if (rec.current) rec.current.stop(); if (media.current?.state === 'recording') media.current.stop(); return; }
        if (SR) {
            const r = new SR(); rec.current = r; r.lang = 'id-ID'; r.interimResults = true; r.continuous = true;
            let akhir = '';
            r.onresult = (e: any) => { let sementara = ''; for (let i = e.resultIndex; i < e.results.length; i++) { const t = e.results[i][0].transcript; if (e.results[i].isFinal) akhir += t; else sementara += t; } onTeks((akhir + sementara).trim(), false); };
            r.onerror = (e: any) => { if (e.error === 'not-allowed') kabar('Izin mikrofon ditolak di browser.'); else if (e.error !== 'no-speech' && e.error !== 'aborted') kabar(`Dikte berhenti: ${e.error}`); };
            r.onend = () => { setSt('diam'); rec.current = null; if (akhir.trim()) onTeks(akhir.trim(), true); };
            try { r.start(); setSt('dengar'); } catch (e) { kabar(galat(e)); }
            return;
        }
        try {
            const s = await navigator.mediaDevices.getUserMedia({ audio: true });
            const m = new MediaRecorder(s); media.current = m; potong.current = [];
            m.ondataavailable = (e) => e.data.size && potong.current.push(e.data);
            m.onstop = async () => {
                s.getTracks().forEach((t) => t.stop()); setSt('proses');
                try {
                    const blob = new Blob(potong.current, { type: m.mimeType || 'audio/webm' });
                    const r = await fetch(`${serverBase()}/api/kantor/suara/teks?mime=${encodeURIComponent(blob.type)}`, { method: 'POST', headers: { Authorization: `Bearer ${tokenLogin()}`, 'Content-Type': 'application/octet-stream' }, body: blob });
                    const j = await r.json(); if (!r.ok || !j.ok) throw new Error(j.error || `HTTP ${r.status}`);
                    onTeks(String(j.teks || ''), true);
                } catch (e) { kabar(galat(e)); }
                setSt('diam');
            };
            m.start(); setSt('rekam');
        } catch { kabar('Mikrofon tidak bisa dipakai di perangkat/browser ini.'); }
    };
    return (
        <span className="hp-mic-wrap">
            <button type="button" className={`wa-klip hp-mic ${st !== 'diam' ? 'on' : ''}`} onClick={() => void mulai()} disabled={nonaktif || st === 'proses'} aria-label={st === 'diam' ? 'Bicara (dikte suara)' : 'Selesai bicara'} title={st === 'diam' ? 'Bicara — suara diubah jadi teks' : st === 'proses' ? 'Mengubah suara ke teks…' : 'Ketuk untuk selesai'}>{st === 'proses' ? '…' : st === 'diam' ? '🎙' : '●'}</button>
            {msg && <span className="wa-notif-msg" role="status" onClick={() => setMsg('')}>{msg}</span>}
        </span>
    );
}

/* ── Kartu interaktif di chat ── */
export interface KartuP { jenis: 'skill' | 'ingat' | 'jadwal' | 'target' | 'delegasi' | 'berkas' | 'panggil' | 'info'; status?: string; data: any }
export function KartuChat({ thread, id, k, teks, at, muat }: { thread: string; id: string; k: KartuP; teks: string; at: number; muat: () => void }) {
    const [sibuk, setSibuk] = useState(false); const [err, setErr] = useState('');
    const [buka, setBuka] = useState(false);
    const [pilih, setPilih] = useState<boolean[]>(() => (k.data?.item || []).map(() => true));
    const [skill, setSkill] = useState<any>(k.data?.skill || null);
    const aksi = async (a: string, extra: any = {}) => { setSibuk(true); setErr(''); try { await apiPost(`/api/kantor/chat/${encodeURIComponent(thread)}/kartu/${id}`, { aksi: a, ...extra }); muat(); } catch (e) { setErr(galat(e)); } setSibuk(false); };
    const menunggu = k.status === 'menunggu';
    const d = k.data || {};
    let isi: React.ReactNode = null;
    if (k.jenis === 'skill') isi = <>
        <div className="hp-k-judul"><Ikon e="🧩" /> <b>{d.nama} mengusulkan skill baru</b></div>
        <p className="hp-k-teks"><b>{skill?.nama}</b> — {skill?.deskripsi}</p>
        {d.alasan && <p className="hp-k-kecil">{d.alasan}</p>}
        <button type="button" className="hp-k-lipat" onClick={() => setBuka(!buka)} aria-expanded={buka}>{buka ? '▾ Sembunyikan langkah' : '▸ Lihat & ubah langkah'}</button>
        {buka && (menunggu
            ? <div className="hc-form"><input className="input" value={skill.nama} onChange={(e) => setSkill({ ...skill, nama: e.target.value })} aria-label="Nama skill" /><input className="input" value={skill.deskripsi} onChange={(e) => setSkill({ ...skill, deskripsi: e.target.value })} aria-label="Kapan dipakai" /><textarea className="input hc-ta" rows={8} value={skill.isi} onChange={(e) => setSkill({ ...skill, isi: e.target.value })} aria-label="Langkah" /></div>
            : <pre className="hp-k-pre">{skill?.isi}</pre>)}
        {menunggu ? <div className="hp-k-aksi"><button className="btn small" disabled={sibuk} onClick={() => void aksi('tolak')}>Tolak</button><button className="btn small primary" disabled={sibuk} onClick={() => void aksi('setujui', { skill })}>Simpan skill</button></div>
            : <div className="hp-k-st">{k.status === 'disetujui' ? '✓ Disimpan sebagai skill' : 'Ditolak'}</div>}
    </>;
    else if (k.jenis === 'ingat') isi = <>
        <div className="hp-k-judul"><Ikon e="🧠" /> <b>{d.nama} ingin mengingat{d.sumber ? ` (dari sesi "${d.sumber}")` : ''}</b></div>
        <ul className="hp-k-list">{(d.item || []).map((it: any, i: number) => <li key={i}>{menunggu ? <label><input type="checkbox" checked={pilih[i]} onChange={() => setPilih(pilih.map((x, j) => (j === i ? !x : x)))} /> {it.teks}</label> : it.teks}<small>{it.berkas === 'USER.md' ? 'tentang Bapak' : 'catatan kerja'}</small></li>)}</ul>
        {menunggu ? <div className="hp-k-aksi"><button className="btn small" disabled={sibuk} onClick={() => void aksi('tolak')}>Abaikan</button><button className="btn small primary" disabled={sibuk || !pilih.some(Boolean)} onClick={() => void aksi('setujui', { pilih: pilih.map((x, i) => (x ? i : -1)).filter((i) => i >= 0) })}>Ingat yang dicentang</button></div>
            : <div className="hp-k-st">{k.status === 'disetujui' ? `✓ ${d.disimpan ?? ''} disimpan ke ingatan` : 'Diabaikan'}</div>}
    </>;
    else if (k.jenis === 'jadwal') isi = <>
        <div className="hp-k-judul"><Ikon e="⏰" /> <b>Jadwal untuk {d.nama}: {d.aturan}</b></div>
        <p className="hp-k-teks">{d.tugas}</p>
        {k.status === 'disetujui' ? <div className="hp-k-aksi"><small>Pertama jalan {waktu(d.berikut)}</small><button className="btn small" disabled={sibuk} onClick={() => void aksi('batal')}>Batalkan</button><button className="btn small" disabled={sibuk} onClick={() => void aksi('jalankan')}>Jalankan sekarang</button></div> : <div className="hp-k-st">Dibatalkan</div>}
    </>;
    else if (k.jenis === 'target') isi = d.tanya === 'tercapai' ? <>
        <div className="hp-k-judul"><Ikon e="🎯" /> <b>{d.nama} menilai target sudah tercapai</b></div>
        <p className="hp-k-teks">{d.judul}</p>
        {menunggu ? <div className="hp-k-aksi"><button className="btn small" disabled={sibuk} onClick={() => void aksi('lanjut')}>Belum, lanjutkan</button><button className="btn small primary" disabled={sibuk} onClick={() => void aksi('tercapai')}>Tandai tercapai</button></div> : <div className="hp-k-st">{d.hasil === 'tercapai' ? '✓ Target tercapai' : 'Dilanjutkan'}</div>}
    </> : <>
        <div className="hp-k-judul"><Ikon e="🎯" /> <b>Target baru untuk {d.nama}</b></div>
        <p className="hp-k-teks">{d.judul}{d.ukuran ? ` — ukuran: ${d.ukuran}` : ''}{d.tenggat ? ` · tenggat ${d.tenggat}` : ''}</p>
        <small className="hp-k-kecil">{d.nama} melapor progres tiap {d.laporHari} hari di chat pribadinya.</small>
    </>;
    else if (k.jenis === 'delegasi') isi = <>
        <div className="hp-k-judul"><Ikon e="🔀" /> <b>{d.oleh} membagi tugas</b></div>
        <ol className="hp-deleg">{(d.tugas || []).map((t: any, i: number) => <li key={i} className={t.status}><span className={`hp-dot ${t.status}`} aria-hidden /><div><b>{t.nama}</b> <small>{t.status === 'antre' ? 'antre' : t.status === 'proses' ? 'sedang bekerja…' : t.status === 'selesai' ? `selesai${t.mulai && t.selesai ? ` · ${Math.round((t.selesai - t.mulai) / 1000)} dtk` : ''}` : t.batal ? 'dibatalkan' : 'gagal'}</small><p>{t.instruksi}</p></div></li>)}</ol>
    </>;
    else if (k.jenis === 'berkas') isi = <>
        <div className="hp-k-judul"><Ikon e="🗂" /> <b>{d.nama} mengubah {d.total} file di Berkas</b></div>
        <ul className="hp-k-list hp-mono">{(d.file || []).slice(0, buka ? 20 : 4).map((f: any) => <li key={f.rel}><span className={`hp-tag ${f.jenis}`}>{f.jenis}</span> {f.rel}</li>)}</ul>
        {(d.file || []).length > 4 && <button type="button" className="hp-k-lipat" onClick={() => setBuka(!buka)}>{buka ? '▾ Ringkas' : `▸ ${d.total - 4} file lagi`}</button>}
        {menunggu ? <div className="hp-k-aksi"><small>Versi sebelumnya dicadangkan 30 hari.</small><button className="btn small" disabled={sibuk} onClick={async () => { if (await konfirmasi(`Kembalikan ${d.total} file ke kondisi sebelum ${d.nama} bekerja? Kondisi sekarang tetap dicadangkan.`)) void aksi('pulihkan'); }}>↩ Kembalikan</button></div> : <div className="hp-k-st">↩ Sudah dikembalikan</div>}
    </>;
    else if (k.jenis === 'panggil') {
        const rp = (n: number) => `Rp${Math.round(n).toLocaleString('id-ID')}`;
        const JENIS: Record<string, string> = { idx_quote: 'Harga saham IDX', idx_profile: 'Profil emiten IDX', idx_financials: 'Laporan keuangan IDX', idx_peers: 'Pembanding emiten IDX', idx_ownership: 'Kepemilikan saham IDX', idx_shareholders: 'Pemegang saham IDX', idx_conglomerates: 'Konglomerasi IDX', news_search: 'Cari berita', web_search: 'Cari web', shopping_search: 'Cari harga produk', shopee_search: 'Cari di Shopee', get: 'Data lain' };
        isi = <>
            <div className="hp-k-judul"><Ikon e="🔌" /> <b>{d.nama} minta izin memakai Panggil</b></div>
            <p className="hp-k-teks"><span className="hp-tag">{JENIS[d.jenis] || d.jenis}</span> {d.q}</p>
            <small className="hp-k-kecil">{d.perkiraan != null ? `Perkiraan biaya ${rp(d.perkiraan)}` : 'Biaya pasti diketahui saat dijalankan'}{` · maksimal ${rp(d.batas || 0)} (batas per panggilan)`}{d.endpoint ? ` · ${d.endpoint}` : ''}</small>
            {menunggu ? <div className="hp-k-aksi"><button className="btn small" disabled={sibuk} onClick={() => void aksi('tolak')}>Tolak</button><button className="btn small primary" disabled={sibuk} onClick={() => void aksi('setujui')}>Setujui & ambil data</button></div>
                : k.status === 'proses' ? <div className="hp-k-st">Mengambil data…</div>
                : k.status === 'selesai' ? <div className="hp-k-st">✓ Selesai · {rp(d.biaya || 0)} · tersimpan di {d.file}</div>
                : k.status === 'gagal' ? <div className="hp-k-st hp-gagal">Gagal: {d.galat}</div>
                : <div className="hp-k-st">Ditolak</div>}
        </>;
    }
    else isi = <p className="hp-k-teks">{teks}</p>;
    return (
        <div className={`hp-kartu ${k.jenis} ${k.status || ''}`} role="group" aria-label={teks}>
            {isi}
            {err && <div className="error">{err}</div>}
            <span className="hp-k-jam">{new Date(at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' })}</span>
        </div>
    );
}

/* ── "Ingat ini" dari sebuah pesan ── */
export function IngatDialog({ ai, nama, teks, tutup }: { ai: string; nama: string; teks: string; tutup: () => void }) {
    const [isi, setIsi] = useState(teks.replace(/\s+/g, ' ').trim().slice(0, 500));
    const [berkas, setBerkas] = useState<'MEMORY.md' | 'USER.md'>('MEMORY.md');
    const [err, setErr] = useState(''); const [ok, setOk] = useState(false);
    const simpan = async () => { setErr(''); try { await apiPost(`/api/kantor/ai/${encodeURIComponent(ai)}/ingatan`, { berkas, aksi: 'tambah', teks: isi }); setOk(true); setTimeout(tutup, 900); } catch (e) { setErr(galat(e)); } };
    return createPortal(
        <div className="ks-latar" onClick={(e) => e.target === e.currentTarget && tutup()} role="dialog" aria-modal="true" aria-label="Ingat ini">
            <div className="hc-panel" style={{ width: 'min(520px, 96vw)' }}>
                <div className="hc-panel-k"><div><h3>Ingat ini</h3><small>Disimpan permanen di ingatan {nama}. Ringkas jadi satu fakta.</small></div><button className="ks-tutup" onClick={tutup} aria-label="Tutup"><Ikon n="x" /></button></div>
                <textarea className="input hc-ta" rows={5} maxLength={600} value={isi} onChange={(e) => setIsi(e.target.value)} autoFocus />
                <div className="sm-sub-tab">{([['MEMORY.md', 'Catatan kerja'], ['USER.md', 'Tentang Bapak']] as const).map(([b, l]) => <button key={b} className={berkas === b ? 'on' : ''} onClick={() => setBerkas(b)}>{l}</button>)}</div>
                {err && <div className="error">{err}</div>}
                <div className="hc-aksi"><small>{isi.length}/600 · bukan untuk PIN/password/nomor rekening</small><button className="btn primary" disabled={!isi.trim() || ok} onClick={() => void simpan()}>{ok ? 'Tersimpan ✓' : 'Simpan'}</button></div>
            </div>
        </div>,
        document.body
    );
}

/* ── Editor ingatan (tab profil) ── */
interface BerkasI { berkas: 'MEMORY.md' | 'USER.md'; batas: number; terpakai: number; entri: Array<{ i: number; teks: string }> }
export function IngatanEditor({ ai, nama }: { ai: string; nama: string }) {
    const [d, setD] = useState<BerkasI[] | null>(null); const [err, setErr] = useState('');
    const [edit, setEdit] = useState<{ berkas: string; i?: number; teks: string } | null>(null);
    const muat = () => apiGet<{ berkas: BerkasI[] }>(`/api/kantor/ai/${encodeURIComponent(ai)}/ingatan`).then((x) => setD(x.berkas)).catch((e) => setErr(galat(e)));
    useEffect(() => { void muat(); }, [ai]); // eslint-disable-line react-hooks/exhaustive-deps
    const kirim = async (x: any) => { setErr(''); try { await apiPost(`/api/kantor/ai/${encodeURIComponent(ai)}/ingatan`, x); setEdit(null); await muat(); } catch (e) { setErr(galat(e)); } };
    return (
        <div className="hc-isi">
            <p className="sb-note">Ingatan permanen {nama} (dibaca Hermes di setiap percakapan). Bapak bisa menambah, membetulkan, atau menghapus.</p>
            {err && <div className="error">{err}</div>}
            {d?.map((b) => (
                <div key={b.berkas} className="hp-ingat">
                    <div className="hp-ingat-k"><b>{b.berkas === 'USER.md' ? 'Tentang Bapak' : 'Catatan kerja'}</b><small className="mono">{b.berkas} · {b.terpakai.toLocaleString('id-ID')}/{b.batas.toLocaleString('id-ID')} karakter</small>
                        <span className="hp-meter" aria-hidden><i style={{ width: `${Math.min(100, (b.terpakai / b.batas) * 100)}%` }} className={b.terpakai > b.batas * 0.9 ? 'penuh' : ''} /></span></div>
                    {b.entri.map((e) => edit && edit.berkas === b.berkas && edit.i === e.i
                        ? <div key={e.i} className="hp-ingat-ed"><textarea className="input hc-ta" rows={3} value={edit.teks} onChange={(x) => setEdit({ ...edit, teks: x.target.value })} /><div className="hc-aksi"><button className="btn small" onClick={() => setEdit(null)}>Batal</button><button className="btn small primary" onClick={() => void kirim({ berkas: b.berkas, aksi: 'ubah', i: e.i, teks: edit.teks })}>Simpan</button></div></div>
                        : <div key={e.i} className="hp-ingat-i"><p>{e.teks}</p><button className="btn small" onClick={() => setEdit({ berkas: b.berkas, i: e.i, teks: e.teks })}>Ubah</button><button className="btn small" onClick={async () => { if (await konfirmasi('Hapus ingatan ini?')) void kirim({ berkas: b.berkas, aksi: 'hapus', i: e.i }); }}>Hapus</button></div>)}
                    {!b.entri.length && <p className="sb-note">Kosong.</p>}
                    {edit && edit.berkas === b.berkas && edit.i == null
                        ? <div className="hp-ingat-ed"><textarea className="input hc-ta" rows={3} autoFocus value={edit.teks} onChange={(x) => setEdit({ ...edit, teks: x.target.value })} placeholder="Satu fakta singkat" /><div className="hc-aksi"><button className="btn small" onClick={() => setEdit(null)}>Batal</button><button className="btn small primary" onClick={() => void kirim({ berkas: b.berkas, aksi: 'tambah', teks: edit.teks })}>Tambah</button></div></div>
                        : <button className="btn small" onClick={() => setEdit({ berkas: b.berkas, teks: '' })}>＋ Tambah</button>}
                </div>
            ))}
        </div>
    );
}

/* ── Kurasi skill (di tab Skill profil) ── */
export function SkillKurasi({ ai, versi, berubah }: { ai: string; versi: number; berubah: () => void }) {
    const [d, setD] = useState<{ bapak: Array<{ slug: string; nama: string; n: number; akhir: number; basi: boolean }>; bawaan: Array<{ slug: string; n: number; akhir: number }>; arsip: Array<{ slug: string; nama: string; deskripsi: string; at: number }> } | null>(null);
    const [err, setErr] = useState('');
    const muat = () => apiGet<any>(`/api/kantor/ai/${encodeURIComponent(ai)}/skill-kurasi`).then(setD).catch((e) => setErr(galat(e)));
    useEffect(() => { void muat(); }, [ai, versi]); // eslint-disable-line react-hooks/exhaustive-deps
    const aksi = async (slug: string, a: 'arsip' | 'pulihkan') => { try { await apiPost(`/api/kantor/ai/${encodeURIComponent(ai)}/skill/${slug}/${a}`, {}); await muat(); berubah(); } catch (e) { setErr(galat(e)); } };
    if (!d) return null;
    return (
        <div className="hp-kurasi">
            {err && <div className="error">{err}</div>}
            {d.bapak.length > 0 && <><b className="hc-sub">Pemakaian skill buatan Bapak</b>
                {d.bapak.map((s) => <div key={s.slug} className="hp-kurasi-i"><span>{s.nama}</span><small>{s.n ? `${s.n}× · terakhir ${waktu(s.akhir)}` : 'belum terdeteksi dipakai'}</small>{s.basi && <span className="hp-tag basi" title="Tidak dipakai 30 hari">basi</span>}<button className="btn small" onClick={() => void aksi(s.slug, 'arsip')} title="Pindahkan ke arsip (tidak dimuat Hermes, bisa dikembalikan)">Arsipkan</button></div>)}</>}
            {d.bawaan.length > 0 && <><b className="hc-sub">Skill bawaan yang paling sering dipakai</b><div className="hc-chips">{d.bawaan.slice(0, 12).map((s) => <span key={s.slug}>{s.slug} · {s.n}×</span>)}</div></>}
            {d.arsip.length > 0 && <><b className="hc-sub">Arsip</b>{d.arsip.map((s) => <div key={s.slug} className="hp-kurasi-i"><span>{s.nama}</span><small>{s.deskripsi}</small><button className="btn small" onClick={() => void aksi(s.slug, 'pulihkan')}>Kembalikan</button></div>)}</>}
            <p className="sb-note">Setelah tugas berat (lebih dari 1,5 menit atau banyak langkah alat), AI menimbang sendiri apakah caranya layak jadi skill, lalu mengusulkannya di chat. Bapak yang menyetujui.</p>
        </div>
    );
}

/* ── Jadwal & target (per AI atau semua) ── */
interface JadwalP { id: string; ai: string; nama: string; tugas: string; kapan: string; ringkas: string; aktif: boolean; berikut: number; terakhir?: number; hasil?: { at: number; ok: boolean; teks: string }; n?: number }
interface TargetP { id: string; ai: string; nama: string; judul: string; ukuran: string; tenggat?: string; laporHari: number; status: string; persen?: number; terakhirLapor?: number; log: Array<{ at: number; teks: string; persen?: number }> }
export function OtomatisIsi({ ai, roster }: { ai?: string; roster?: Array<{ id: string; nama: string }> }) {
    const [d, setD] = useState<{ jadwal: JadwalP[]; target: TargetP[] } | null>(null); const [err, setErr] = useState(''); const [ok, setOk] = useState('');
    const [fj, setFj] = useState({ ai: ai || 'default', kapan: '', tugas: '' });
    const [ft, setFt] = useState({ ai: ai || 'default', judul: '', ukuran: '', tenggat: '', laporHari: 3 });
    const [uji, setUji] = useState<{ ringkas: string; berikut: number } | null>(null);
    const [buka, setBuka] = useState<'' | 'jadwal' | 'target'>('');
    const [logT, setLogT] = useState('');
    const muat = () => apiGet<{ jadwal: JadwalP[]; target: TargetP[] }>(`/api/kantor/otomatis${ai ? `?ai=${encodeURIComponent(ai)}` : ''}`).then(setD).catch((e) => setErr(galat(e)));
    useEffect(() => { void muat(); const t = setInterval(muat, 15_000); return () => clearInterval(t); }, [ai]); // eslint-disable-line react-hooks/exhaustive-deps
    useEffect(() => { if (fj.kapan.trim().length < 3) { setUji(null); return; } const t = setTimeout(() => apiPost<{ hasil: any }>('/api/kantor/jadwal/uji', { kapan: fj.kapan }).then((r) => setUji(r.hasil)).catch(() => setUji(null)), 350); return () => clearTimeout(t); }, [fj.kapan]);
    const kabar = (m: string) => { setOk(m); setTimeout(() => setOk(''), 2500); };
    const kirim = async (url: string, body: any, m: string) => { setErr(''); try { await apiPost(url, body); kabar(m); await muat(); return true; } catch (e) { setErr(galat(e)); return false; } };
    const pilihAi = (v: string, set: (x: string) => void) => !ai && roster?.length ? <select className="input" value={v} onChange={(e) => set(e.target.value)} aria-label="AI">{roster.map((r) => <option key={r.id} value={r.id}>{r.nama}</option>)}</select> : null;
    return (
        <div className="hc-isi">
            {err && <div className="error">{err}</div>}
            {ok && <div className="hz-bukti"><span>{ok}</span></div>}
            <div className="hp-sek-k"><b>Jadwal</b><button className="btn small" onClick={() => setBuka(buka === 'jadwal' ? '' : 'jadwal')}>＋ Jadwal baru</button></div>
            {buka === 'jadwal' && <div className="hc-form hp-form">
                {pilihAi(fj.ai, (x) => setFj({ ...fj, ai: x }))}
                <label>Kapan<input className="input" value={fj.kapan} onChange={(e) => setFj({ ...fj, kapan: e.target.value })} placeholder="tiap Senin jam 07.00 · tiap hari jam 18.30 · tiap 3 jam · besok jam 9" /></label>
                <small className={uji ? 'hp-uji ok' : 'hp-uji'}>{uji ? `✓ ${uji.ringkas} — pertama ${waktu(uji.berikut)}` : fj.kapan.trim().length >= 3 ? 'Waktunya belum terbaca' : ' '}</small>
                <label>Tugas<textarea className="input hc-ta" rows={3} value={fj.tugas} onChange={(e) => setFj({ ...fj, tugas: e.target.value })} placeholder="Rangkum berita saham bank minggu lalu + 3 hal yang perlu diwaspadai" /></label>
                <div className="hc-aksi"><button className="btn" onClick={() => setBuka('')}>Batal</button><button className="btn primary" disabled={!uji || fj.tugas.trim().length < 4} onClick={async () => { if (await kirim('/api/kantor/jadwal', fj, 'Jadwal dibuat.')) { setFj({ ...fj, kapan: '', tugas: '' }); setBuka(''); } }}>Simpan jadwal</button></div>
            </div>}
            {d?.jadwal.map((j) => (
                <div key={j.id} className={`hp-oto ${j.aktif ? '' : 'mati'}`}>
                    <div className="hp-oto-k"><span className="hp-tag">{j.ringkas}</span>{!ai && <b>{j.nama}</b>}<small>{j.aktif ? `berikutnya ${waktu(j.berikut)}` : 'dijeda / selesai'}{j.n ? ` · jalan ${j.n}×` : ''}</small></div>
                    <p>{j.tugas}</p>
                    {j.hasil && <small className={j.hasil.ok ? 'hp-hasil' : 'hp-hasil gagal'}>{j.hasil.ok ? 'Terakhir' : 'Gagal'} {waktu(j.hasil.at)}: {j.hasil.teks.slice(0, 140)}</small>}
                    <div className="hp-oto-a">
                        <button className="btn small" onClick={() => void kirim(`/api/kantor/jadwal/${j.id}`, { aksi: 'jalankan' }, 'Dijalankan — hasilnya masuk chat.')}>Jalankan sekarang</button>
                        <button className="btn small" onClick={() => void kirim(`/api/kantor/jadwal/${j.id}`, { aksi: j.aktif ? 'jeda' : 'lanjut' }, j.aktif ? 'Dijeda.' : 'Dilanjutkan.')}>{j.aktif ? 'Jeda' : 'Lanjutkan'}</button>
                        <button className="btn small" onClick={async () => { if (await konfirmasi('Hapus jadwal ini?')) void kirim(`/api/kantor/jadwal/${j.id}`, { aksi: 'hapus' }, 'Dihapus.'); }}>Hapus</button>
                    </div>
                </div>
            ))}
            {d && !d.jadwal.length && <p className="sb-note">Belum ada jadwal. Bisa juga lewat chat: “tiap Senin jam 7 rangkum saham bank ya” atau /jadwal.</p>}

            <div className="hp-sek-k"><b>Target jangka panjang</b><button className="btn small" onClick={() => setBuka(buka === 'target' ? '' : 'target')}>＋ Target baru</button></div>
            {buka === 'target' && <div className="hc-form hp-form">
                {pilihAi(ft.ai, (x) => setFt({ ...ft, ai: x }))}
                <label>Target<input className="input" value={ft.judul} onChange={(e) => setFt({ ...ft, judul: e.target.value })} placeholder="Akun X tembus 1.000 follower" /></label>
                <label>Ukuran berhasil<input className="input" value={ft.ukuran} onChange={(e) => setFt({ ...ft, ukuran: e.target.value })} placeholder="Jumlah follower ≥ 1.000" /></label>
                <div className="hp-dua"><label>Tenggat<input className="input" type="date" value={ft.tenggat} onChange={(e) => setFt({ ...ft, tenggat: e.target.value })} /></label>
                    <label>Lapor tiap (hari)<input className="input" type="number" min={1} max={30} value={ft.laporHari} onChange={(e) => setFt({ ...ft, laporHari: Number(e.target.value) || 3 })} /></label></div>
                <div className="hc-aksi"><button className="btn" onClick={() => setBuka('')}>Batal</button><button className="btn primary" disabled={ft.judul.trim().length < 4} onClick={async () => { if (await kirim('/api/kantor/target', ft, 'Target dibuat.')) { setFt({ ...ft, judul: '', ukuran: '', tenggat: '' }); setBuka(''); } }}>Simpan target</button></div>
            </div>}
            {d?.target.map((t) => (
                <div key={t.id} className={`hp-oto ${t.status !== 'aktif' ? 'mati' : ''}`}>
                    <div className="hp-oto-k"><span className={`hp-tag ${t.status}`}>{t.status}</span>{!ai && <b>{t.nama}</b>}<small>{t.tenggat ? `tenggat ${t.tenggat} · ` : ''}lapor tiap {t.laporHari} hari{t.terakhirLapor ? ` · terakhir ${waktu(t.terakhirLapor)}` : ''}</small></div>
                    <p><b>{t.judul}</b>{t.ukuran ? ` — ${t.ukuran}` : ''}</p>
                    <div className="hp-progres" role="progressbar" aria-valuenow={t.persen ?? 0} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${t.persen ?? 0}%` }} /><span>{t.persen != null ? `${t.persen}%` : 'belum ada laporan'}</span></div>
                    {t.log.length > 0 && <button type="button" className="hp-k-lipat" onClick={() => setLogT(logT === t.id ? '' : t.id)}>{logT === t.id ? '▾' : '▸'} {t.log.length} laporan</button>}
                    {logT === t.id && <ol className="hp-log">{[...t.log].reverse().map((l, i) => <li key={i}><small>{waktu(l.at)}{l.persen != null ? ` · ${l.persen}%` : ''}</small><p>{l.teks}</p></li>)}</ol>}
                    <div className="hp-oto-a">
                        {t.status === 'aktif' && <button className="btn small" onClick={() => void kirim(`/api/kantor/target/${t.id}`, { aksi: 'lapor' }, 'Diminta melapor — hasilnya masuk chat.')}>Lapor sekarang</button>}
                        {t.status === 'aktif' ? <button className="btn small" onClick={() => void kirim(`/api/kantor/target/${t.id}`, { aksi: 'tercapai' }, 'Ditandai tercapai.')}>Tercapai</button> : <button className="btn small" onClick={() => void kirim(`/api/kantor/target/${t.id}`, { aksi: 'aktif' }, 'Diaktifkan lagi.')}>Aktifkan lagi</button>}
                        <button className="btn small" onClick={async () => { if (await konfirmasi('Hapus target ini beserta laporannya?')) void kirim(`/api/kantor/target/${t.id}`, { aksi: 'hapus' }, 'Dihapus.'); }}>Hapus</button>
                    </div>
                </div>
            ))}
            {d && !d.target.length && <p className="sb-note">Belum ada target. Target dipegang AI terus-menerus: tiap beberapa hari ia mengecek progres dan mengusulkan langkah berikutnya.</p>}
        </div>
    );
}
export function OtomatisPanel({ roster, ai, nama, tutup }: { roster?: Array<{ id: string; nama: string }>; ai?: string; nama?: string; tutup: () => void }) {
    return createPortal(
        <div className="ks-latar" onClick={(e) => e.target === e.currentTarget && tutup()} role="dialog" aria-modal="true" aria-label="Jadwal & target">
            <div className="hc-panel">
                <div className="hc-panel-k"><div><h3>{ai ? `Jadwal & target ${nama || ai}` : 'Jadwal & target semua AI'}</h3><small>Dijalankan kantor; hasilnya masuk chat pribadi {ai ? nama : 'AI masing-masing'}</small></div><button className="ks-tutup" onClick={tutup} aria-label="Tutup"><Ikon n="x" /></button></div>
                <OtomatisIsi ai={ai} roster={roster} />
            </div>
        </div>,
        document.body
    );
}

/* ── Riwayat perubahan berkas oleh AI (di panel Pustaka) ── */
export function RiwayatBerkas() {
    const [d, setD] = useState<Array<{ id: string; at: number; nama: string; ai: string; file: Array<{ rel: string; jenis: string }>; total: number; pulih?: number; balikan?: string }> | null>(null);
    const [err, setErr] = useState('');
    const muat = () => apiGet<{ log: any[] }>('/api/kantor/cadangan-berkas').then((x) => setD(x.log)).catch((e) => setErr(galat(e)));
    useEffect(() => { void muat(); }, []);
    const pulihkan = async (id: string, nama: string, n: number) => { if (!(await konfirmasi(`Kembalikan ${n} file ke kondisi sebelum ${nama} bekerja?`))) return; try { await apiPost(`/api/kantor/cadangan-berkas/${id}/pulihkan`, {}); await muat(); } catch (e) { setErr(galat(e)); } };
    return (
        <div className="hc-pustaka">
            {err && <div className="error">{err}</div>}
            {d?.length === 0 && <p className="sb-note">Belum ada file yang diubah AI. Setiap kali AI mengubah, membuat, atau menghapus dokumen di Berkas, versi sebelumnya dicadangkan 30 hari di sini.</p>}
            {d?.map((c) => (
                <div key={c.id} className="hc-file">
                    <span className="hc-file-ico"><Ikon e={c.balikan ? '↩' : '🗂'} /></span>
                    <div><b>{c.balikan ? `${c.nama} mengembalikan ${c.total} file` : `${c.nama} mengubah ${c.total} file`}</b><small>{waktu(c.at)}{c.pulih ? ' · sudah dikembalikan' : ''}</small>
                        <p className="hp-mono">{c.file.slice(0, 5).map((f) => `${f.jenis === 'baru' ? '+' : f.jenis === 'dihapus' ? '−' : '~'} ${f.rel}`).join('\n')}{c.total > 5 ? `\n… ${c.total - 5} lagi` : ''}</p></div>
                    {!c.pulih && !c.balikan && <button className="btn small" onClick={() => void pulihkan(c.id, c.nama, c.total)}>↩ Kembalikan</button>}
                </div>
            ))}
        </div>
    );
}
