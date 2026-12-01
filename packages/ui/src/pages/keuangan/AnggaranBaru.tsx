import React, { useEffect, useRef, useState } from 'react';
import { apiPost } from '../../kantor/connection';
import { Ikon } from '../../components/Ikon';
import { konfirmasi } from '../../components/Konfirmasi';
import { useKembali } from '../../kantor/kembali';
import { Tx, rp, warnaDari, periode, dalam, keluar, sum, hariIni, tglPendek, ikonKat, tebakIkon } from './util';

export interface RencanaBaris { kategori: string; nominal: number; jenis: 'kebutuhan' | 'keinginan' | 'tabungan'; alasan?: string }
export interface Rencana { gaji: number; baris: RencanaBaris[]; ringkas: string; disetujui?: string; sumber?: 'ai' | 'rumus' }
export interface Anggaran {
    mulai: number; batas: Record<string, number>; akun: string[]; kategori: string[]; kategoriBawaan?: string[];
    saldo?: Record<string, { nilai: number; tanggal: string; sumber: string }>; namaSendiri?: string[];
    kategoriSendiri?: string[]; kategoriSembunyi?: string[]; ikonKat?: Record<string, string>; rencana?: Rencana | null; riwayatRencana?: Rencana[];
    kataKunci?: Record<string, string[]>; jenisPos?: Record<string, RencanaBaris['jenis']>; tujuanTabung?: Record<string, string>;
}
type Simpan = (x: Partial<Anggaran>) => Promise<void>;

const PILIH_IKON = ['house', 'utensils', 'fuel', 'car', 'smartphone', 'zap', 'shopping-cart', 'receipt', 'pill', 'gamepad-2', 'heart', 'piggy-bank', 'trending-up', 'shield', 'landmark', 'graduation-cap', 'plane', 'gift', 'package', 'bookmark'];
const JENIS = { kebutuhan: 'Kebutuhan', keinginan: 'Keinginan', tabungan: 'Tabungan' } as const;
const WARNA_JENIS = { kebutuhan: 'var(--accent)', keinginan: '#f59e0b', tabungan: '#22c55e' } as const;
const angkaDari = (t: string) => Number(String(t).replace(/\D/g, '')) || 0;
const tebakJenis = (k: string): RencanaBaris['jenis'] => (/invest|tabung|darurat|dana|saham|emas|reksa/i.test(k) ? 'tabungan' : /hiburan|nongkrong|hobi|jajan|liburan|langganan|belanja online/i.test(k) ? 'keinginan' : 'kebutuhan');
/** Rencana untuk disesuaikan: rencana yang disetujui, atau (kalau anggaran dibuat manual) disusun dari batas yang ada. */
function rencanaAktif(ang: Anggaran): Rencana | null {
    if (ang.rencana?.baris?.length) return ang.rencana;
    const baris = Object.entries(ang.batas).filter(([, v]) => v > 0).map(([k, v]) => ({ kategori: k, nominal: v, jenis: tebakJenis(k) }));
    if (!baris.length) return null;
    return { gaji: baris.reduce((a, b) => a + b.nominal, 0), baris, ringkas: '' };
}
/** Saran penyesuaian: kategori yang bulan lalu jauh lewat / jauh di bawah batasnya. */
function saranBulanIni(ang: Anggaran, semua: Tx[]) {
    const lalu = periode(ang.mulai, -1);
    const out: Array<{ k: string; b: number; u: number; teks: string }> = [];
    for (const [k, b] of Object.entries(ang.batas)) {
        if (!b || tebakJenis(k) === 'tabungan') continue;
        const u = sum(semua.filter((t) => dalam(t, lalu) && keluar(t) && t.kat === k));
        if (u > b * 1.1 && u - b >= 50_000) out.push({ k, b, u, teks: `${k} lewat ${rp(u - b)} (${Math.round((u / b) * 100)}%)` });
        else if (u < b * 0.5 && b - u >= 100_000) out.push({ k, b, u, teks: `${k} cuma terpakai ${Math.round((u / b) * 100)}% (sisa ${rp(b - u)})` });
    }
    return { lalu, item: out.sort((a, b) => Math.abs(b.u - b.b) - Math.abs(a.u - a.b)).slice(0, 3) };
}

/** Rata-rata pengeluaran per kategori di 3 periode terakhir yang sudah selesai. */
export function riwayatKategori(tx: Tx[], mulai: number): Record<string, number> {
    const out: Record<string, number> = {};
    for (let g = -1; g >= -3; g--) { const p = periode(mulai, g); for (const t of tx) if (dalam(t, p) && keluar(t)) out[t.kat] = (out[t.kat] || 0) + t.n / 3; }
    return out;
}

/* ── Kategori & anggaran (satu daftar) ─────────────────────── */
export function AnggaranView({ tx, semua, p, ang, simpan, lihat, NamaSendiri, konsulAwal, onKonsulTutup }: { konsulAwal?: boolean; onKonsulTutup?: () => void; tx: Tx[]; semua: Tx[]; p: ReturnType<typeof periode>; ang: Anggaran | null; simpan: Simpan; lihat: (f: any) => void; NamaSendiri: React.ComponentType<{ ang: any; simpan: (x: any) => Promise<void> }> }) {
    const [edit, setEdit] = useState(false);
    const [draft, setDraft] = useState<Record<string, string>>({});
    const [mulai, setMulai] = useState(1);
    const [baru, setBaru] = useState<{ nama: string; ikon: string; batas: string } | null>(null);
    const [konsul, setKonsulS] = useState(!!konsulAwal);
    const [sesuaikan, setSesuaikan] = useState<{ pesan?: string } | null>(null);
    const [versi, setVersi] = useState(false);
    const [abaikan, setAbaikanS] = useState(() => { try { return localStorage.getItem('kantor:ang-saran-abaikan') || ''; } catch { return ''; } });
    useEffect(() => { if (konsulAwal) setKonsulS(true); }, [konsulAwal]);
    const setKonsul = (v: boolean) => { setKonsulS(v); if (!v) onKonsulTutup?.(); };
    const [msg, setMsg] = useState('');
    useEffect(() => { if (ang) { setDraft(Object.fromEntries(Object.entries(ang.batas).map(([k, v]) => [k, String(v)]))); setMulai(ang.mulai); } }, [ang, edit]);
    if (!ang) return <div className="fin-empty">Memuat…</div>;
    const pakai = (k: string) => sum(tx.filter((t) => keluar(t) && t.kat === k));
    const total = Object.values(ang.batas).reduce((a, b) => a + b, 0);
    const terpakai = Object.keys(ang.batas).reduce((a, k) => a + pakai(k), 0);
    const sisaHari = Math.max(1, Math.round((Date.parse(p.end) - Date.parse(hariIni())) / 86400_000) + 1);
    const pct = total ? Math.min(100, Math.round((terpakai / total) * 100)) : 0;
    const sendiri = new Set(ang.kategoriSendiri || []);
    // Urutan tetap: yang punya batas (paling genting dulu), lalu yang terpakai tanpa batas, lalu sisanya.
    const daftar = ang.kategori.filter((k) => k !== 'Pendapatan').map((k) => { const b = ang.batas[k] || 0, u = pakai(k); return { k, b, u, pc: b ? Math.round((u / b) * 100) : -1 }; })
        .sort((a, b) => (b.b ? 1 : 0) - (a.b ? 1 : 0) || b.pc - a.pc || b.u - a.u || a.k.localeCompare(b.k));
    const tanpaBatas = daftar.filter((x) => !x.b && x.u > 0).reduce((a, x) => a + x.u, 0);
    const aktif = rencanaAktif(ang);
    const saran = saranBulanIni(ang, semua);
    const hariKe = Math.round((Date.parse(hariIni()) - Date.parse(p.start)) / 86400_000);
    const tampilSaran = !!aktif && saran.item.length > 0 && hariKe <= 10 && abaikan !== p.start && !edit;
    const kembalikan = async (r: Rencana) => {
        if (!(await konfirmasi(`Kembalikan anggaran ke versi ${r.disetujui ? tglPendek(r.disetujui.slice(0, 10)) : 'sebelumnya'}? Batas tiap kategori ikut diganti. Versi sekarang tetap tersimpan di riwayat.`, { ok: 'Kembalikan' }))) return;
        const batas: Record<string, number> = {}; for (const b of r.baris) batas[b.kategori] = (batas[b.kategori] || 0) + b.nominal;
        await simpan({ batas, rencana: { ...r, disetujui: new Date().toISOString() } }); setVersi(false);
    };

    const tambahKategori = async () => {
        if (!baru) return; const nama = baru.nama.replace(/\s+/g, ' ').trim();
        if (!nama) return setMsg('Nama kategori masih kosong.');
        if (ang.kategori.some((k) => k.toLowerCase() === nama.toLowerCase())) return setMsg(`Kategori "${nama}" sudah ada.`);
        await simpan({ kategoriSendiri: [...(ang.kategoriSendiri || []), nama], ikonKat: { ...(ang.ikonKat || {}), [nama]: baru.ikon }, batas: { ...ang.batas, ...(angkaDari(baru.batas) ? { [nama]: angkaDari(baru.batas) } : {}) } });
        setBaru(null); setMsg(`Kategori "${nama}" ditambahkan. Mulai sekarang bisa dipilih saat mencatat transaksi.`);
    };
    const buang = async (k: string) => {
        const n = semua.filter((t) => t.kat === k).length;
        const ok = await konfirmasi(sendiri.has(k)
            ? `Hapus kategori "${k}"?${n ? ` ${n} transaksi lama tetap tercatat dengan nama ini; transaksi baru tidak bisa memilihnya lagi.` : ''}`
            : `Sembunyikan kategori bawaan "${k}" dari pilihan?${n ? ` ${n} transaksi lama tidak berubah.` : ''}`, { ok: sendiri.has(k) ? 'Hapus' : 'Sembunyikan', bahaya: true });
        if (!ok) return;
        const batas = { ...ang.batas }; delete batas[k];
        await simpan(sendiri.has(k) ? { kategoriSendiri: (ang.kategoriSendiri || []).filter((x) => x !== k), batas } : { kategoriSembunyi: [...(ang.kategoriSembunyi || []), k], batas });
    };

    return (
        <div className="k-grid2 ang">
            <section className="k-card k-span2 k-budget-head">
                <div className="k-card-h"><h3>Sisa anggaran</h3><small>{p.label}</small></div>
                <b className="k-big mono">{rp(total - terpakai)}</b>
                <div className="k-meter big"><i style={{ width: `${pct}%`, background: pct > 90 ? 'var(--down)' : pct > 70 ? 'var(--warn, #d97706)' : 'var(--accent)' }} /></div>
                <div className="k-row-sb"><small>Terpakai {rp(terpakai)} ({pct}%)</small><small>dari {rp(total)}</small></div>
                {total > 0 && <div className="k-tip">Sisa {sisaHari} hari. Bisa belanja <b className="mono">{rp(Math.max(0, (total - terpakai) / sisaHari))}</b> per hari sampai {tglPendek(p.end)}.{tanpaBatas > 0 ? ` Ada ${rp(tanpaBatas)} pengeluaran di kategori tanpa batas.` : ''}</div>}
                <div className="ang-aksi">
                    {aktif ? <button className="btn primary" onClick={() => setSesuaikan({})}><Ikon n="wand-sparkles" /> Sesuaikan dengan AI</button> : <button className="btn primary" onClick={() => setKonsul(true)}><Ikon n="wand-sparkles" /> Susun dengan AI</button>}
                    <button className={`btn ${edit ? 'on' : ''}`} onClick={() => { setEdit(!edit); setBaru(null); setMsg(''); }}><Ikon n={edit ? 'circle-check' : 'pencil'} /> {edit ? 'Selesai' : 'Atur'}</button>
                </div>
            </section>

            {tampilSaran && (
                <section className="k-card k-span2 ang-saran">
                    <div className="k-card-h"><h3><Ikon n="lightbulb" /> Penyesuaian untuk bulan ini?</h3><small>dari realisasi {saran.lalu.label}</small></div>
                    <ul>{saran.item.map((x) => <li key={x.k}>{x.teks}</li>)}</ul>
                    <div className="ang-saran-a">
                        <button className="btn" onClick={() => { setAbaikanS(p.start); try { localStorage.setItem('kantor:ang-saran-abaikan', p.start); } catch { /* */ } }}>Abaikan</button>
                        <button className="btn primary" onClick={() => setSesuaikan({ pesan: `Bulan lalu ${saran.item.map((x) => x.teks).join(', ')}. Sesuaikan anggarannya supaya lebih realistis, total tetap sama.` })}><Ikon n="wand-sparkles" /> Sesuaikan dengan AI</button>
                    </div>
                </section>
            )}

            {ang.rencana?.disetujui && !edit && (
                <section className="k-card k-span2 ang-rencana">
                    <div className="k-card-h"><h3>Rencana yang Bapak setujui</h3><small>{tglPendek(ang.rencana.disetujui.slice(0, 10))}</small></div>
                    <StackJenis baris={ang.rencana.baris} gaji={ang.rencana.gaji} />
                    <p className="k-muted">{ang.rencana.ringkas}</p>
                    <div className="ang-rencana-a">
                        <button className="btn" onClick={() => setSesuaikan({})}><Ikon n="wand-sparkles" /> Sesuaikan</button>
                        {!!ang.riwayatRencana?.length && <button className={`btn ${versi ? 'on' : ''}`} onClick={() => setVersi(!versi)}><Ikon n="history" /> Riwayat versi ({ang.riwayatRencana.length})</button>}
                    </div>
                    {versi && (
                        <div className="ang-versi">
                            {ang.riwayatRencana!.map((r, i) => (
                                <div key={i} className="ang-versi-r">
                                    <span><b>{r.disetujui ? tglPendek(r.disetujui.slice(0, 10)) : 'Versi lama'}</b><small>{r.baris.length} pos · {r.baris.filter((b) => b.jenis === 'tabungan').map((b) => `${b.kategori} ${rp(b.nominal)}`).join(', ') || 'tanpa pos tabungan'}</small></span>
                                    <button className="btn" onClick={() => void kembalikan(r)}>Kembalikan</button>
                                </div>
                            ))}
                        </div>
                    )}
                </section>
            )}

            <section className="k-card k-span2">
                <div className="k-card-h"><h3>Kategori &amp; anggaran</h3><small>{edit ? 'isi batas · kosongkan = tanpa batas' : 'ketuk untuk lihat transaksi'}</small></div>
                {edit && <label className="k-field ang-mulai"><span>Periode mulai tiap tanggal (tanggal gajian)</span><input className="input" type="number" min={1} max={28} value={mulai} onChange={(e) => setMulai(Number(e.target.value))} /></label>}
                <div className="ang-list">
                    {daftar.map((x) => (
                        <div key={x.k} className={`ang-row ${edit ? 'edit' : ''}`}>
                            <button className="ang-main" disabled={edit} onClick={() => lihat({ kat: x.k, jenis: 'Keluar' })}>
                                <span className="ku-ico" style={{ '--c': warnaDari(x.k, 0) } as React.CSSProperties}><Ikon n={ikonKat(x.k)} /></span>
                                <span className="ang-txt">
                                    <span className="k-row-sb"><b>{x.k}{sendiri.has(x.k) && <em> · buatan sendiri</em>}</b>{!edit && <span className={`mono ${x.pc > 100 ? 'down' : ''}`}>{x.b ? `${x.pc}%` : ''}</span>}</span>
                                    {!edit && (x.b ? <>
                                        <span className="k-meter"><i style={{ width: `${Math.min(100, x.pc)}%`, background: x.pc > 100 ? 'var(--down)' : x.pc > 80 ? 'var(--warn, #d97706)' : warnaDari(x.k, 0) }} /></span>
                                        <small>{rp(x.u)} dari {rp(x.b)}{x.pc > 100 ? ` · lebih ${rp(x.u - x.b)}` : ` · sisa ${rp(x.b - x.u)}`}</small>
                                    </> : <small>tanpa batas{x.u ? ` · terpakai ${rp(x.u)}` : ''}</small>)}
                                </span>
                            </button>
                            {edit && <>
                                <input className="input mono" inputMode="numeric" placeholder="tanpa batas" aria-label={`Batas ${x.k}`} value={draft[x.k] ? Number(draft[x.k]).toLocaleString('id-ID') : ''} onChange={(e) => setDraft({ ...draft, [x.k]: e.target.value.replace(/\D/g, '') })} />
                                {x.k !== 'Lainnya' ? <button className="ang-buang" onClick={() => void buang(x.k)} aria-label={`Hapus ${x.k}`} title={sendiri.has(x.k) ? 'Hapus' : 'Sembunyikan'}><Ikon n={sendiri.has(x.k) ? 'trash' : 'circle-x'} /></button> : <span className="ang-buang" />}
                            </>}
                        </div>
                    ))}
                </div>
                {baru ? (
                    <div className="ang-baru">
                        <div className="ang-baru-r">
                            <input className="input" autoFocus placeholder="Nama kategori, mis. Kos" value={baru.nama} onChange={(e) => setBaru({ ...baru, nama: e.target.value, ikon: baru.ikon === tebakIkon(baru.nama) ? tebakIkon(e.target.value) : baru.ikon })} />
                            <input className="input mono" inputMode="numeric" placeholder="Batas (opsional)" value={baru.batas ? Number(baru.batas).toLocaleString('id-ID') : ''} onChange={(e) => setBaru({ ...baru, batas: e.target.value.replace(/\D/g, '') })} />
                        </div>
                        <div className="ang-ikon" role="radiogroup" aria-label="Ikon">{PILIH_IKON.map((n) => <button key={n} role="radio" aria-checked={baru.ikon === n} className={baru.ikon === n ? 'on' : ''} onClick={() => setBaru({ ...baru, ikon: n })}><Ikon n={n} /></button>)}</div>
                        <div className="ang-baru-a"><button className="btn" onClick={() => setBaru(null)}>Batal</button><button className="btn primary" onClick={() => void tambahKategori()}>Tambah</button></div>
                    </div>
                ) : <button className="ang-tambah" onClick={() => { setBaru({ nama: '', ikon: 'bookmark', batas: '' }); setMsg(''); }}><Ikon n="plus" /> Tambah kategori</button>}
                {msg && <small className="k-muted ang-msg">{msg}</small>}
                {edit && <button className="btn primary ang-simpan" onClick={async () => { await simpan({ mulai, batas: Object.fromEntries(Object.entries(draft).map(([k, v]) => [k, Number(v)])) }); setEdit(false); setMsg('Anggaran tersimpan.'); }}>Simpan batas</button>}
            </section>
            <NamaSendiri ang={ang} simpan={simpan as any} />
            {konsul && <KonsultanAnggaran ang={ang} riwayat={riwayatKategori(semua, ang.mulai)} onTutup={() => setKonsul(false)} simpan={simpan} />}
            {sesuaikan && aktif && <KonsultanAnggaran ang={ang} awal={aktif} pesanAwal={sesuaikan.pesan} riwayat={riwayatKategori(semua, ang.mulai)} onTutup={() => setSesuaikan(null)} simpan={simpan} />}
        </div>
    );
}

function StackJenis({ baris, gaji }: { baris: RencanaBaris[]; gaji: number }) {
    const j = (['kebutuhan', 'keinginan', 'tabungan'] as const).map((k) => ({ k, v: baris.filter((b) => b.jenis === k).reduce((a, b) => a + b.nominal, 0) }));
    return (
        <div className="ang-stack">
            <div className="ang-stack-bar">{j.map((x) => <i key={x.k} style={{ flex: Math.max(0.0001, x.v), background: WARNA_JENIS[x.k] }} />)}</div>
            <div className="ang-stack-l">{j.map((x) => <span key={x.k}><i style={{ background: WARNA_JENIS[x.k] }} />{JENIS[x.k]} <b className="mono">{Math.round((x.v / Math.max(1, gaji)) * 100)}%</b></span>)}</div>
        </div>
    );
}

/* ── Konsultan anggaran (AI) ───────────────────────────────── */
const TANYA: Array<{ k: 'gaji' | 'tetap' | 'cicilan' | 'targetTabung' | 'danaDarurat'; q: string; ph: string; boleh?: boolean }> = [
    { k: 'gaji', q: 'Berapa gaji bersih Bapak per bulan?', ph: 'mis. 8,5jt' },
    { k: 'tetap', q: 'Biaya tetap apa saja tiap bulan? Pisahkan dengan koma.', ph: 'mis. kos 1,7jt, laundry 160rb, bensin 400rb, kuota 100rb' },
    { k: 'cicilan', q: 'Ada cicilan per bulan? Tulis 0 kalau tidak ada.', ph: 'mis. 0' },
    { k: 'targetTabung', q: 'Mau menabung atau investasi berapa per bulan? Kosongkan kalau mau saya sarankan.', ph: 'mis. 1,7jt', boleh: true },
    { k: 'danaDarurat', q: 'Dana darurat yang sudah terkumpul berapa? Kosongkan kalau belum ada.', ph: 'mis. 5jt', boleh: true },
];

function KonsultanAnggaran({ ang, riwayat, onTutup, simpan, awal, pesanAwal }: { ang: Anggaran; riwayat: Record<string, number>; onTutup: () => void; simpan: Simpan; awal?: Rencana | null; pesanAwal?: string }) {
    useKembali(true, onTutup);
    const [jawab, setJawab] = useState<Record<string, string>>({});
    const [langkah, setLangkah] = useState(awal ? TANYA.length : 0);
    const [teks, setTeks] = useState('');
    const [rencana, setRencana] = useState<Rencana | null>(awal ? { ...awal, baris: awal.baris.map((b) => ({ ...b })), disetujui: undefined } : null);
    const [obrolan, setObrolan] = useState<Array<{ dari: 'saya' | 'ai'; teks: string; saran?: RencanaBaris[]; dipakai?: boolean }>>([]);
    const [mundur, setMundur] = useState<Rencana[]>([]);
    const [sebelum, setSebelum] = useState<Record<string, number> | null>(null);
    const [pesan, setPesan] = useState(pesanAwal || '');
    const [busy, setBusy] = useState(false);
    const [galat, setGalat] = useState('');
    const [tetapBaca, setTetapBaca] = useState<Array<{ nama: string; nominal: number }>>([]);
    /** Ganti draf + simpan versi lama untuk "Batalkan revisi" + tandai angka yang berubah. */
    const terapkan = (baris: RencanaBaris[]) => {
        if (!rencana) return;
        setMundur((m) => [...m, rencana].slice(-20));
        setSebelum(Object.fromEntries(rencana.baris.map((b) => [b.kategori.toLowerCase(), b.nominal])));
        setRencana({ ...rencana, baris });
    };
    const batalRevisi = () => { const m = [...mundur]; const r = m.pop(); if (!r) return; setMundur(m); setRencana(r); setSebelum(null); };
    const konsul = async (isi?: string) => {
        const q = (isi ?? pesan).trim(); if (!q || !rencana || busy) return;
        setPesan(''); setGalat('');
        const riwayatObrolan = obrolan.map((o) => ({ dari: o.dari, teks: o.teks }));
        setObrolan((o) => [...o, { dari: 'saya', teks: q }]); setBusy(true);
        try {
            const r = await apiPost<{ jenis: 'ubah' | 'jawab'; jawab: string; baris?: RencanaBaris[]; saran?: RencanaBaris[] }>('/api/kantor/keuangan/rencana/konsul', { gaji: rencana.gaji, baris: rencana.baris, pesan: q, riwayat, percakapan: riwayatObrolan });
            if (r.jenis === 'ubah' && r.baris) terapkan(r.baris);
            setObrolan((o) => [...o, { dari: 'ai', teks: r.jawab, saran: r.jenis === 'jawab' ? r.saran : undefined }]);
        } catch (e: any) { setGalat(String(e.message || e)); }
        setBusy(false);
    };
    const bawah = useRef<HTMLDivElement>(null);
    useEffect(() => { bawah.current?.scrollIntoView({ block: 'end' }); }, [langkah, rencana, busy, obrolan.length]);
    const adaRiwayat = Object.keys(riwayat).length > 0;

    const kirim = async () => {
        const q = TANYA[langkah]; const t = teks.trim();
        if (!t && !q.boleh) return;
        setGalat('');
        if (q.k === 'tetap' && t) { try { const r = await apiPost<{ tetap: Array<{ nama: string; nominal: number }> }>('/api/kantor/keuangan/baca-biaya', { teks: t }); setTetapBaca(r.tetap); if (!r.tetap.length) return setGalat('Belum terbaca. Tulis nama lalu nominal, mis. "kos 1,7jt, bensin 400rb".'); } catch { /* */ } }
        const j = { ...jawab, [q.k]: t }; setJawab(j); setTeks('');
        if (langkah < TANYA.length - 1) { setLangkah(langkah + 1); return; }
        setLangkah(TANYA.length); await susun(j);
    };
    const susun = async (j: Record<string, string>) => {
        setBusy(true); setGalat('');
        try { const r = await apiPost<{ rencana: Rencana }>('/api/kantor/keuangan/rencana', { gaji: j.gaji, tetapTeks: j.tetap, cicilan: j.cicilan || '0', targetTabung: j.targetTabung, danaDarurat: j.danaDarurat, riwayat }); setRencana(r.rencana); }
        catch (e: any) { setGalat(String(e.message || e)); }
        setBusy(false);
    };
    const total = rencana ? rencana.baris.reduce((a, b) => a + b.nominal, 0) : 0;
    const setuju = async () => {
        if (!rencana) return;
        if (Object.keys(ang.batas).length && !(await konfirmasi(awal ? 'Simpan perubahan anggaran? Versi sebelumnya tetap tersimpan di riwayat dan bisa dikembalikan.' : 'Batas anggaran yang sekarang diganti dengan rencana ini?', { ok: awal ? 'Simpan perubahan' : 'Ganti & simpan' }))) return;
        const baru = rencana.baris.map((b) => b.kategori).filter((k) => !ang.kategori.some((x) => x.toLowerCase() === k.toLowerCase()));
        const nama = (k: string) => ang.kategori.find((x) => x.toLowerCase() === k.toLowerCase()) || k;
        const batas: Record<string, number> = {}; for (const b of rencana.baris) if (b.nominal > 0) batas[nama(b.kategori)] = (batas[nama(b.kategori)] || 0) + b.nominal;
        await simpan({
            kategoriSendiri: [...(ang.kategoriSendiri || []), ...baru], kategoriSembunyi: (ang.kategoriSembunyi || []).filter((k) => !rencana.baris.some((b) => b.kategori.toLowerCase() === k.toLowerCase())),
            ikonKat: { ...(ang.ikonKat || {}), ...Object.fromEntries(baru.map((k) => [k, tebakIkon(k)])) }, batas,
            rencana: { ...rencana, baris: rencana.baris.filter((b) => b.nominal > 0).map((b) => ({ ...b, kategori: nama(b.kategori) })), ringkas: awal && obrolan.length ? (obrolan.filter((o) => o.dari === 'ai').pop()?.teks || rencana.ringkas).slice(0, 300) : rencana.ringkas, disetujui: new Date().toISOString() },
        });
        onTutup();
    };

    return (
        <div className="k-sheet" onClick={onTutup}>
            <div className="k-sheet-in ka" onClick={(e) => e.stopPropagation()}>
                <div className="k-sheet-h"><b>{awal ? 'Sesuaikan anggaran' : 'Susun anggaran dengan AI'}</b><button onClick={onTutup} aria-label="Tutup"><Ikon n="circle-x" /></button></div>
                <div className="ka-isi">
                    {awal ? <div className="wa-bubble them"><div className="wa-text">Ini anggaran yang sedang berjalan, Pak. Tulis perubahan yang Bapak mau (mis. "investasi jadi 2jt, hiburan kurangin") atau tanya apa saja soal anggaran ini. Angka juga bisa diketik langsung. Tidak ada yang tersimpan sampai Bapak menekan Simpan.</div></div>
                    : <div className="wa-bubble them"><div className="wa-text">Halo Pak, saya bantu susun anggaran bulanan. Saya tanya 5 hal singkat{adaRiwayat ? ', lalu saya cocokkan dengan pengeluaran Bapak 3 bulan terakhir' : ''}. Hasilnya bisa Bapak ubah dulu sebelum disetujui — lewat ketikan atau langsung di angkanya.</div></div>}
                    {!awal && TANYA.slice(0, Math.min(langkah + 1, TANYA.length)).map((q, i) => (
                        <React.Fragment key={q.k}>
                            <div className="wa-bubble them"><div className="wa-text">{q.q}</div></div>
                            {i < langkah && <div className="wa-bubble me"><div className="wa-text">{jawab[q.k] || 'Lewati'}</div></div>}
                            {i < langkah && q.k === 'tetap' && tetapBaca.length > 0 && <div className="ka-chip">{tetapBaca.map((t) => <span key={t.nama}>{t.nama} <b className="mono">{rp(t.nominal)}</b></span>)}</div>}
                        </React.Fragment>
                    ))}
                    {busy && <div className="wa-bubble them typing"><span className="dots"><i /><i /><i /></span></div>}
                    {rencana && (
                        <div className="ka-rencana">
                            {!awal && rencana.ringkas && <div className="wa-bubble them"><div className="wa-text">{rencana.ringkas}</div></div>}
                            <StackJenis baris={rencana.baris} gaji={rencana.gaji} />
                            <div className="ka-tabel">
                                {rencana.baris.map((b, i) => { const lama = sebelum ? sebelum[b.kategori.toLowerCase()] : undefined; const ubah = sebelum != null && lama !== b.nominal; return (
                                    <div key={i} className={`ka-baris ${ubah ? 'ubah' : ''}`}>
                                        <span className="ku-ico" style={{ '--c': WARNA_JENIS[b.jenis] } as React.CSSProperties}><Ikon n={ikonKat(b.kategori)} /></span>
                                        <span className="ka-nama"><input aria-label="Nama kategori" value={b.kategori} onChange={(e) => setRencana({ ...rencana, baris: rencana.baris.map((x, j) => (j === i ? { ...x, kategori: e.target.value } : x)) })} /><small>{ubah ? <b className="ka-beda">{lama == null ? 'pos baru' : `sebelumnya ${rp(lama)}`}</b> : null}{ubah ? ' · ' : ''}{JENIS[b.jenis]}{b.alasan ? ` · ${b.alasan}` : ''}</small></span>
                                        <input className="mono ka-n" inputMode="numeric" aria-label={`Nominal ${b.kategori}`} value={b.nominal.toLocaleString('id-ID')} onChange={(e) => setRencana({ ...rencana, baris: rencana.baris.map((x, j) => (j === i ? { ...x, nominal: angkaDari(e.target.value) } : x)) })} />
                                        <small className="mono ka-p">{Math.round((b.nominal / Math.max(1, rencana.gaji)) * 100)}%</small>
                                    </div>
                                ); })}
                            </div>
                            <div className={`ka-total ${total !== rencana.gaji ? 'beda' : ''}`}><span>Total</span><b className="mono">{rp(total)}</b><small>{total === rencana.gaji ? 'pas dengan gaji' : total > rencana.gaji ? `lebih ${rp(total - rencana.gaji)} dari gaji` : `sisa ${rp(rencana.gaji - total)} belum dialokasikan`}</small></div>
                        </div>
                    )}
                    {rencana && obrolan.map((o, i) => (
                        <div key={i} className={`wa-bubble ${o.dari === 'saya' ? 'me' : 'them'}`}><div className="wa-text">{o.teks}
                            {o.saran && !o.dipakai && <div className="ka-saran-a"><button className="btn primary" onClick={() => { terapkan(o.saran!); setObrolan((x) => x.map((y, j) => (j === i ? { ...y, dipakai: true } : y))); }}>Terapkan saran ini</button></div>}
                            {o.dipakai && <small className="ka-dipakai">Saran sudah diterapkan ke tabel.</small>}
                        </div></div>
                    ))}
                    {rencana && busy && <div className="wa-bubble them typing"><span className="dots"><i /><i /><i /></span></div>}
                    {galat && <div className="error">{galat}</div>}
                    <div ref={bawah} />
                </div>
                <div className="ka-kaki">
                    {langkah < TANYA.length ? (
                        <form className="ka-input" onSubmit={(e) => { e.preventDefault(); void kirim(); }}>
                            <input className="input" autoFocus value={teks} onChange={(e) => setTeks(e.target.value)} placeholder={TANYA[langkah].ph} aria-label={TANYA[langkah].q} />
                            <button className="btn primary" type="submit">{TANYA[langkah].boleh && !teks.trim() ? 'Lewati' : 'Kirim'}</button>
                        </form>
                    ) : (
                        <>
                            {rencana && !obrolan.length && !pesan && (
                                <div className="ka-cepat">{['Realistis nggak anggaran ini?', 'Dana darurat idealnya berapa?', 'Naikin tabungan 10%, ambil dari keinginan'].map((c) => <button key={c} disabled={busy} onClick={() => void konsul(c)}>{c}</button>)}</div>
                            )}
                            {rencana && (
                                <form className="ka-input" onSubmit={(e) => { e.preventDefault(); void konsul(); }}>
                                    <input className="input" value={pesan} onChange={(e) => setPesan(e.target.value)} placeholder="Ketik perubahan atau pertanyaan…" aria-label="Ketik perubahan atau pertanyaan" disabled={busy} />
                                    <button className="btn primary" type="submit" disabled={busy || !pesan.trim()} aria-label="Kirim"><Ikon n="send" /></button>
                                </form>
                            )}
                            <div className="ka-tombol">
                                {mundur.length > 0 ? <button className="btn" disabled={busy} onClick={batalRevisi}><Ikon n="rotate-ccw" /> Batalkan revisi</button>
                                    : !awal ? <button className="btn" disabled={busy} onClick={() => { setJawab({}); setLangkah(0); setRencana(null); setTetapBaca([]); setObrolan([]); setMundur([]); setSebelum(null); }}>Ulangi</button> : <button className="btn" onClick={onTutup}>Tutup</button>}
                                <button className="btn primary" disabled={busy || !rencana} onClick={() => void setuju()}>{awal ? 'Simpan perubahan' : 'Setujui & buat anggaran'}</button>
                            </div>
                        </>
                    )}
                </div>
            </div>
        </div>
    );
}
