import React, { useEffect, useState } from 'react';
import { useApi } from '../../kantor/api';
import { apiBlob, apiPost } from '../../kantor/connection';
import { useInterval } from '../../kantor/aktif';
import { Ikon } from '../../components/Ikon';
import { konfirmasi } from '../../components/Konfirmasi';

/**
 * Bank pola & ide: radar niche Instagram (lewat Agen Studio di komputer Bapak) → video viral dibedah jadi pola → rekomendasi ide.
 * Metode: niche-radar (anuragn091, MIT) & viral-outliers — metode Ava Yuergens (@personalbrandlaunch) (w-avw, MIT).
 */
export interface Pola {
    id: string; kode: string; akun: string; link: string; views: number; follower: number; kali: number; rasio: number; kelas: 'viral' | 'naik'; tgl: string; durasi: number;
    nama: string; struktur: string; hookVerbal: string; hookTulisan: string; hookVisual: string; format: string; rumus: string; langkah: string[]; kenapa: string; tidakBolehDiubah: string;
    cocok: 'wajah' | 'animasi' | 'keduanya'; bisaDibuat: boolean; alasanTolak?: string; topik: string; transkrip: Array<{ dari: number; teks: string }>; terpotong: boolean | null;
    caption: string; captionRumus: string; frame: { tugas: string; n: number } | null; status: 'aktif' | 'ditolak'; dipakai: number; at: number
}
export interface Ide { id: string; judul: string; alasan: string; polaId?: string; acuan: string[]; format: string; gaya: 'wajah' | 'animasi'; topik: string; at: number; dipakai?: boolean }
interface Komputer { id: string; nama: string; online: boolean; sibuk: boolean; ig: string; versi: string }
interface Tugas { id: string; jenis: string; status: string; persen: number; langkah: string; galat?: string; dibuat: number; selesai?: number }
export interface DataRiset { radar: { at: number; kataKunci: string[]; kreator: any[]; reels: any[]; jumlahPostingan: number } | null; pola: Pola[]; ide: Ide[]; otomatis: boolean; komputer: Komputer[]; tugas: Tugas[] }

const rb = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(1).replace('.0', '')} jt` : n >= 1e3 ? `${Math.round(n / 1e3)} rb` : String(n));
const tglId = (t: number) => new Date(t).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
export const useRiset = (akun: string) => useApi<DataRiset>(`/api/kantor/riset?akun=${encodeURIComponent(akun)}`, 60_000);

export function TabBankPola({ akun, kabar, hari, jadikanFolder }: { akun: string; kabar: (m: string) => void; hari: string; jadikanFolder: (ide: Ide, tgl: string) => Promise<void> }) {
    const d = useRiset(akun);
    const x = d.data;
    const jalan = !!x?.tugas.some((t) => ['antre', 'jalan'].includes(t.status));
    useInterval(() => d.reload(), jalan ? 4000 : null);
    const [lihat, setLihat] = useState<'aktif' | 'ditolak'>('aktif');
    const [kirim, setKirim] = useState('');
    const aksi = (nama: string, p: Promise<any>, ok?: string) => { setKirim(nama); p.then(() => { if (ok) kabar(ok); d.reload(); }).catch((e) => kabar(String(e.message || e))).finally(() => setKirim('')); };
    if (!x) return null;
    const pcIg = x.komputer.filter((w) => w.ig), pcOn = x.komputer.filter((w) => w.online);
    const tugasKini = x.tugas.find((t) => ['antre', 'jalan'].includes(t.status));
    const gagal = x.tugas.find((t) => t.status === 'gagal' && Date.now() - (t.selesai || t.dibuat) < 6 * 3600_000);
    const viral = (x.radar?.reels || []).filter((r: any) => r.kelas === 'viral').length;
    const pola = x.pola.filter((p) => p.status === lihat);
    return (
        <section className="bp">
            <div className="sb-card bp-radar">
                <div className="bp-radar-h">
                    <div><h3><Ikon e="🔎" /> Radar niche Instagram</h3>
                        <small className="sb-note">{x.radar ? `Terakhir ${tglId(x.radar.at)} · ${x.radar.kreator.length} kreator · ${viral} video viral · ${x.radar.kataKunci.length} kata kunci${x.otomatis ? ' · diulang otomatis tiap minggu' : ''}` : 'Mencari kreator & video yang benar-benar viral di niche Bapak, lalu membedahnya jadi pola.'}</small></div>
                    {pcIg.length > 0 && <button className="btn primary" disabled={!!kirim || jalan} onClick={() => aksi('radar', apiPost('/api/kantor/riset/radar', { akun }), 'Radar dijalankan di komputer Bapak (±10–20 menit). Hasilnya masuk ke sini.')}>{jalan && tugasKini?.jenis === 'radar' ? 'Radar berjalan…' : 'Jalankan radar'}</button>}
                </div>
                {tugasKini && <div className="bp-prog"><div className="sv-prog"><div style={{ width: `${Math.max(3, tugasKini.persen)}%` }} /></div><small>{tugasKini.status === 'antre' ? 'Menunggu komputer menyala…' : tugasKini.langkah}</small></div>}
                {gagal && !tugasKini && <div className="fin-alert">{gagal.jenis === 'ig-masuk' ? 'Sambung akun riset' : 'Radar'} gagal: {gagal.galat}</div>}
                {pcIg.length === 0 && <div className="bp-langkah">
                    <b>Sambungkan akun IG riset (sekali saja)</b>
                    <ol>
                        <li>{x.komputer.length ? <>Agen Studio sudah ada di {x.komputer.map((w) => w.nama).join(', ')}.</> : <>Pasang Agen Studio di laptop: Studio video → Lainnya → Tambah komputer.</>}</li>
                        <li>Tekan <i>Sambungkan akun riset</i>: jendela Instagram terbuka di laptop. Login dengan akun IG kedua (bukan akun utama) — Bapak sendiri yang mengetik passwordnya.</li>
                        <li>Selesai. Login itu tetap di laptop, hanya dipakai untuk MEMBACA (tidak pernah like, follow, atau komentar).</li>
                    </ol>
                    <button className="btn primary" disabled={!pcOn.length || !!kirim || jalan} onClick={() => aksi('masuk', apiPost('/api/kantor/riset/akun-riset', { pekerja: pcOn[0]?.id }), `Jendela Instagram dibuka di ${pcOn[0]?.nama}. Silakan login di sana.`)}>{tugasKini?.jenis === 'ig-masuk' ? 'Menunggu login di laptop…' : 'Sambungkan akun riset'}</button>
                    {!pcOn.length && <small className="sb-note">Nyalakan laptop yang terpasang Agen Studio dulu.</small>}
                </div>}
                {pcIg.length > 0 && <small className="sb-note">Akun riset: {pcIg.map((w) => `@${w.ig} di ${w.nama}${w.online ? '' : ' (mati)'}`).join(', ')}</small>}
            </div>

            <div className="bp-blok">
                <div className="bp-blok-h"><h3><Ikon e="💡" /> Ide untuk Bapak</h3>
                    {(x.pola.length > 0 || x.radar) && <button className="btn small" disabled={!!kirim} onClick={() => aksi('ide', apiPost('/api/kantor/riset/ide', { akun }), 'Ide baru disusun dari radar & Bank pola.')}>{kirim === 'ide' ? 'Menyusun…' : 'Ide baru'}</button>}</div>
                {!x.ide.filter((i) => !i.dipakai).length ? <p className="sb-note">{x.radar ? 'Belum ada ide. Tekan "Ide baru".' : 'Ide muncul setelah radar pertama selesai. Bapak juga tetap bisa mengetik ide sendiri di Planner.'}</p> :
                    <ul className="bp-ide">{x.ide.filter((i) => !i.dipakai).map((i) => <KartuIde key={i.id} i={i} pola={x.pola.find((p) => p.id === i.polaId)} hari={hari} jadikan={(tgl) => jadikanFolder(i, tgl).then(() => d.reload())} buang={() => aksi('buang', apiPost(`/api/kantor/riset/ide/${i.id}/hapus`, { akun }))} />)}</ul>}
            </div>

            <div className="bp-blok">
                <div className="bp-blok-h"><h3><Ikon e="🧬" /> Bank pola</h3>
                    <div className="sm-sub-tab" role="tablist">{([['aktif', `Dipakai (${x.pola.filter((p) => p.status === 'aktif').length})`], ['ditolak', `Ditolak (${x.pola.filter((p) => p.status === 'ditolak').length})`]] as const).map(([v, l]) => <button key={v} role="tab" aria-selected={lihat === v} className={lihat === v ? 'on' : ''} onClick={() => setLihat(v)}>{l}</button>)}</div></div>
                <small className="sb-note">Hanya video yang lolos saringan: ≥700 rb views dan ≥5× jumlah follower (akun besar: ≥5× rata-rata videonya sendiri). Tiap video ditonton per frame & suaranya ditranskrip — bukan dari caption.</small>
                {!pola.length ? <p className="sb-note">{lihat === 'aktif' ? 'Belum ada pola. Jalankan radar.' : 'Tidak ada pola yang ditolak.'}</p> :
                    <div className="bp-grid">{pola.map((p) => <KartuPola key={p.id} p={p} aksi={(a) => aksi(a, apiPost(`/api/kantor/riset/pola/${p.id}`, { akun, aksi: a }))} />)}</div>}
            </div>
            <small className="sb-note bp-kredit">Metode riset: niche-radar (anuragn091) & viral-outliers (w-avw), berdasarkan metode outlier Ava Yuergens (@personalbrandlaunch). Video kreator tidak disimpan — hanya frame kecil & transkrip untuk analisa.</small>
        </section>
    );
}

function KartuIde({ i, pola, hari, jadikan, buang }: { i: Ide; pola?: Pola; hari: string; jadikan: (tgl: string) => Promise<any>; buang: () => void }) {
    const [tgl, setTgl] = useState(hari);
    const [kirim, setKirim] = useState(false);
    return (
        <li className="bp-ide-i">
            <div className="bp-ide-isi"><b>{i.judul}</b><small>{i.alasan}</small>
                <span className="bp-chip">{i.gaya === 'wajah' ? '🎥 Wajah' : '✨ Animasi'}{pola ? ` · Pola: ${pola.nama}` : ''}{i.acuan.length ? ` · acuan: ${i.acuan.map((k) => k).join(', ')}` : ''}</span></div>
            <div className="bp-ide-aksi">
                <input type="date" value={tgl} min={hari} aria-label="Tanggal upload" onChange={(e) => setTgl(e.target.value)} />
                <button className="btn small primary" disabled={kirim} onClick={() => { setKirim(true); jadikan(tgl).finally(() => setKirim(false)); }}>{kirim ? 'Membuat…' : 'Jadikan folder'}</button>
                <button className="btn small" onClick={buang}>Buang</button>
            </div>
        </li>
    );
}

function Frame({ tugas, kode, i }: { tugas: string; kode: string; i: number }) {
    const [src, setSrc] = useState('');
    useEffect(() => { let batal = false; let u = ''; apiBlob(`/api/kantor/riset/frame/${tugas}/${kode}-${i}.jpg`).then((b) => { u = URL.createObjectURL(b); if (!batal) setSrc(u); }).catch(() => undefined); return () => { batal = true; if (u) URL.revokeObjectURL(u); }; }, [tugas, kode, i]);
    return src ? <img src={src} alt={`frame ${i + 1}`} loading="lazy" /> : <span className="bp-frame-kosong" />;
}

function KartuPola({ p, aksi }: { p: Pola; aksi: (a: 'tolak' | 'aktifkan' | 'hapus') => void }) {
    const [buka, setBuka] = useState(false);
    return (
        <article className={`bp-pola ${p.status}`}>
            {p.frame && <div className="bp-frame">{Array.from({ length: Math.min(6, p.frame.n) }, (_, i) => <Frame key={i} tugas={p.frame!.tugas} kode={p.kode} i={i} />)}</div>}
            <div className="bp-pola-isi">
                <div className="bp-pola-h"><b>{p.nama}</b><span className={`bp-kelas ${p.kelas}`}>{p.kelas === 'viral' ? 'Viral' : 'Naik'}</span></div>
                <small className="bp-angka">{rb(p.views)} views · {p.rasio}× follower · {p.kali}× rata-rata · <a href={p.link} target="_blank" rel="noreferrer">@{p.akun}</a></small>
                <small className="bp-chip">{p.struktur}{p.hookVisual ? ` · hook visual: ${p.hookVisual}` : ''} · cocok {p.cocok === 'keduanya' ? 'wajah & animasi' : p.cocok}</small>
                {(p.hookVerbal || p.hookTulisan) && <p className="bp-hook">“{p.hookVerbal || p.hookTulisan}”</p>}
                <p className="bp-rumus">{p.rumus}</p>
                {p.status === 'ditolak' && p.alasanTolak && <small className="sb-note">Ditolak: {p.alasanTolak}</small>}
                {buka && <div className="bp-detail">
                    {p.langkah.length > 0 && <><small>Langkah</small><ol>{p.langkah.map((l, i) => <li key={i}>{l}</li>)}</ol></>}
                    {p.kenapa && <><small>Kenapa berhasil</small><p>{p.kenapa}</p></>}
                    {p.tidakBolehDiubah && <><small>Tidak boleh diubah</small><p>{p.tidakBolehDiubah}</p></>}
                    {p.captionRumus && <><small>Caption-nya</small><p>{p.captionRumus}</p></>}
                    <small>Transkrip{p.terpotong ? ' (awal mungkin terpotong — cek frame)' : ''}</small>
                    <pre className="bp-tr">{p.transkrip.length ? p.transkrip.map((t) => `[${t.dari.toFixed(1).padStart(5)}s] ${t.teks}`).join('\n') : 'Tidak ada ucapan — isi video ada di teks layar.'}</pre>
                </div>}
                <div className="sm-aksi kecil">
                    <button className="btn small" onClick={() => setBuka(!buka)}>{buka ? 'Tutup' : 'Detail'}</button>
                    {p.status === 'aktif' ? <button className="btn small" onClick={() => aksi('tolak')}>Jangan pakai</button> : <button className="btn small" onClick={() => aksi('aktifkan')}>Pakai lagi</button>}
                    <button className="btn small sv-hapus" onClick={async () => { if (await konfirmasi('Hapus pola ini dari Bank pola?')) aksi('hapus'); }}>Hapus</button>
                </div>
            </div>
        </article>
    );
}
