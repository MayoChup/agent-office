import React, { useState } from 'react';
import { useApi } from '../../kantor/api';
import { apiGet, apiPost } from '../../kantor/connection';
import { Ikon } from '../../components/Ikon';
import { konfirmasi } from '../../components/Konfirmasi';

/** Konten → X & Copywriting: radar post viral, akun bertumbuh, bank gaya tulisan, penulis, challenge, pengaturan Panggil. */
interface PostX { id: string; url: string; teks: string; user: string; nama: string; followers: number | null; like: number; rt: number; reply: number; quote: number; view: number | null; at: number; skor: number; hook?: string[] }
interface Niche { id: string; nama: string; query: string; aktif: boolean }
interface Akun { user: string; nama: string; niche: string; bio: string; followers: number | null; tumbuhPctHari: number | null; tambahHari: number | null; catatan: number; muncul: number; punyaGaya: boolean }
interface Gaya { id: string; nama: string; sumber: string[]; niche: string; at: number; ringkas: string; hook: string[]; struktur: string; nada: string; panjang: string; emoji: string; cta: string; pola: string[]; hindari: string[] }
interface Draf { id: string; at: number; jenis: string; topik: string; gaya: string; hooks: string[]; isi: string; catatan: string; sumber?: string }
interface Ide { judul: string; jenis: string; format: string; hook: string; alasan: string; sumber: string }
interface Data {
    niche: Niche[]; scan: Record<string, { at: number; post: PostX[]; galat?: string }>; akun: Akun[]; gaya: Gaya[]; draf: Draf[]; jalan: string;
    challenge: { modalAwal: number; target: number; mulai: string; catatan: Array<{ tgl: string; saldo: number; ket: string }> };
    panggil: { ada: boolean; batasHari: number; maksPanggil: number; terpakaiHari: number; terpakaiBulan: number; log: Array<{ at: number; alat: string; ket: string; biaya: number; ok: boolean; galat?: string }>; rute: Record<string, { id: string; nama: string }> };
}
type Sub = 'radar' | 'akun' | 'gaya' | 'tulis' | 'challenge' | 'panggil';
const rp = (n: number) => `Rp${Math.round(n).toLocaleString('id-ID')}`;
const ang = (n: number | null | undefined) => (n == null ? '–' : n >= 1e6 ? `${(n / 1e6).toFixed(1)} jt` : n >= 1e3 ? `${(n / 1e3).toFixed(1)} rb` : String(n));
const lalu = (t: number) => { if (!t) return ''; const m = Math.round((Date.now() - t) / 60000); return m < 60 ? `${m} mnt lalu` : m < 1440 ? `${Math.round(m / 60)} jam lalu` : `${Math.round(m / 1440)} hari lalu`; };
const salin = (t: string, kabar: (m: string) => void) => { navigator.clipboard?.writeText(t).then(() => kabar('Tersalin.')).catch(() => kabar('Gagal menyalin.')); };
const bukaX = (teks: string, url?: string) => window.open(`https://x.com/intent/post?text=${encodeURIComponent(teks.slice(0, 280))}${url ? `&url=${encodeURIComponent(url)}` : ''}`, '_blank', 'noopener');

export function TabXCopy({ kabar }: { kabar: (m: string) => void }) {
    const d = useApi<Data>('/api/kantor/x', 30_000);
    const [sub, setSub] = useState<Sub>(() => { try { return (localStorage.getItem('kantor:x-sub') as Sub) || 'radar'; } catch { return 'radar'; } });
    const pilih = (s: Sub) => { setSub(s); try { localStorage.setItem('kantor:x-sub', s); } catch { /* */ } };
    const x = d.data;
    const [tulisAwal, setTulisAwal] = useState<{ jenis: string; topik: string; quoteUrl?: string } | null>(null);
    const keTulis = (v: { jenis: string; topik: string; quoteUrl?: string }) => { setTulisAwal(v); pilih('tulis'); };
    const TAB: Array<[Sub, string]> = [['radar', '🔥 Post viral'], ['akun', '📈 Akun bertumbuh'], ['gaya', '🧬 Bank gaya'], ['tulis', '✍️ Tulis'], ['challenge', '🎯 Challenge'], ['panggil', '🔌 Panggil']];
    return (
        <div className="xc">
            <div className="sm-sub-tab xc-tab" role="tablist">{TAB.map(([k, l]) => <button key={k} role="tab" aria-selected={sub === k} className={sub === k ? 'on' : ''} onClick={() => pilih(k)}>{l}</button>)}</div>
            {x && !x.panggil.ada && sub !== 'panggil' && sub !== 'tulis' && sub !== 'challenge' && <div className="hz-bukti warn"><span>Radar X butuh kunci <b>Panggil</b> (panggil.net). <button className="kn-link" onClick={() => pilih('panggil')}>Isi kunci</button></span></div>}
            {x?.jalan && <div className="hz-bukti"><Ikon e="⏳" /> <span>{x.jalan}</span></div>}
            {!x && <div className="fin-empty">{d.error || 'Memuat…'}</div>}
            {x && sub === 'radar' && <Radar x={x} kabar={kabar} muat={() => d.reload()} keTulis={keTulis} />}
            {x && sub === 'akun' && <AkunTumbuh x={x} kabar={kabar} muat={() => d.reload()} />}
            {x && sub === 'gaya' && <BankGaya x={x} kabar={kabar} muat={() => d.reload()} />}
            {x && sub === 'tulis' && <Tulis x={x} kabar={kabar} muat={() => d.reload()} awal={tulisAwal} />}
            {x && sub === 'challenge' && <Challenge x={x} kabar={kabar} muat={() => d.reload()} keTulis={keTulis} />}
            {x && sub === 'panggil' && <AturPanggil x={x} kabar={kabar} muat={() => d.reload()} />}
        </div>
    );
}

function Radar({ x, kabar, muat, keTulis }: { x: Data; kabar: (m: string) => void; muat: () => void; keTulis: (v: any) => void }) {
    const [niche, setNiche] = useState(x.niche[0]?.id || '');
    const scan = x.scan[niche];
    const pindai = async () => { try { await apiPost('/api/kantor/x/pindai', {}); kabar('Radar dimulai — tiap niche ±10–30 detik.'); setTimeout(muat, 3000); } catch (e: any) { kabar(String(e.message || e)); } };
    return (
        <section className="sb-card xc-sec">
            <div className="xc-k">
                <div><h3>Post viral audiens Indonesia</h3><p className="sb-note">Dipindai otomatis 07.00, 12.00, 19.00 WIB. Diurutkan menurut kecepatan engagement (like + repost + quote per jam). Bapak yang quote/balas sendiri.</p></div>
                <button className="btn primary" disabled={!x.panggil.ada || !!x.jalan} onClick={() => void pindai()}><Ikon n="refresh-cw" /> Pindai sekarang</button>
            </div>
            <div className="sm-sub-tab">{x.niche.filter((n) => n.aktif).map((n) => <button key={n.id} className={niche === n.id ? 'on' : ''} onClick={() => setNiche(n.id)}>{n.nama}{x.scan[n.id]?.post?.length ? ` · ${x.scan[n.id].post.length}` : ''}</button>)}</div>
            {scan?.galat && <div className="error">{scan.galat}</div>}
            {!scan?.post?.length && <p className="sb-note">Belum ada hasil untuk niche ini{scan ? ` (dipindai ${lalu(scan.at)})` : ''}.</p>}
            {scan?.post?.length ? <small className="sb-note">Dipindai {lalu(scan.at)}</small> : null}
            <div className="xc-post">
                {scan?.post.map((p, i) => (
                    <article key={p.id} className="xc-p">
                        <header><span className="kn-no mono">{i + 1}</span><b>{p.nama}</b><span className="xc-u">@{p.user}{p.followers != null ? ` · ${ang(p.followers)} follower` : ''}</span><span className="xc-skor mono" title="Interaksi berbobot per jam">⚡ {ang(p.skor)}/jam</span></header>
                        <p>{p.teks}</p>
                        <div className="xc-met mono"><span>❤️ {ang(p.like)}</span><span>🔁 {ang(p.rt)}</span><span>💬 {ang(p.reply)}</span><span>❝ {ang(p.quote)}</span>{p.view != null && <span>👁 {ang(p.view)}</span>}<span>{lalu(p.at)}</span></div>
                        {p.hook?.length ? <div className="xc-hook"><small>Draf hook quote/balasan</small>{p.hook.map((h, k) => <div key={k}><span>{h}</span><button className="btn small" onClick={() => salin(h, kabar)}>Salin</button><button className="btn small" onClick={() => bukaX(h, p.url)} title="Buka jendela posting X berisi teks ini + link post (Bapak yang menekan Post)">Quote di X</button></div>)}</div> : null}
                        <footer><a className="btn small" href={p.url} target="_blank" rel="noopener noreferrer">Buka post</a><button className="btn small" onClick={() => salin(p.url, kabar)}>Salin link</button><button className="btn small" onClick={() => keTulis({ jenis: 'quote', topik: `Quote post @${p.user}`, quoteUrl: p.url })}>Tulis quote dengan gaya…</button></footer>
                    </article>
                ))}
            </div>
            <AturNiche x={x} kabar={kabar} muat={muat} />
        </section>
    );
}

function AturNiche({ x, kabar, muat }: { x: Data; kabar: (m: string) => void; muat: () => void }) {
    const [buka, setBuka] = useState(false); const [list, setList] = useState<Niche[]>(x.niche);
    const simpan = async () => { try { await apiPost('/api/kantor/x/niche', { niche: list }); kabar('Niche disimpan.'); setBuka(false); muat(); } catch (e: any) { kabar(String(e.message || e)); } };
    if (!buka) return <button className="kn-link" onClick={() => { setList(x.niche); setBuka(true); }}>Atur niche & kata kunci pencarian</button>;
    return (
        <div className="xc-niche">
            {list.map((n, i) => (
                <div key={i} className="xc-niche-b">
                    <input type="checkbox" checked={n.aktif} onChange={(e) => setList(list.map((y, k) => (k === i ? { ...y, aktif: e.target.checked } : y)))} aria-label="Aktif" />
                    <input className="input" value={n.nama} onChange={(e) => setList(list.map((y, k) => (k === i ? { ...y, nama: e.target.value } : y)))} placeholder="Nama niche" />
                    <input className="input mono" value={n.query} onChange={(e) => setList(list.map((y, k) => (k === i ? { ...y, query: e.target.value } : y)))} placeholder="(kata OR kata) lang:id" />
                    <button className="btn small" onClick={() => setList(list.filter((_, k) => k !== i))}>×</button>
                </div>
            ))}
            <div className="hc-aksi"><button className="btn small" onClick={() => setList([...list, { id: '', nama: '', query: '', aktif: true }])}>＋ Niche</button><button className="btn" onClick={() => setBuka(false)}>Batal</button><button className="btn primary" onClick={() => void simpan()}>Simpan</button></div>
            <small className="sb-note">Kata kunci memakai operator pencarian X: OR, "frasa", lang:id (bahasa Indonesia), min_faves:100 (minimal 100 like).</small>
        </div>
    );
}

function AkunTumbuh({ x, kabar, muat }: { x: Data; kabar: (m: string) => void; muat: () => void }) {
    const [user, setUser] = useState(''); const [jalan, setJalan] = useState('');
    const niche = (id: string) => x.niche.find((n) => n.id === id)?.nama || id || '–';
    const tambah = async () => { try { await apiPost('/api/kantor/x/akun', { user, niche: '' }); setUser(''); muat(); } catch (e: any) { kabar(String(e.message || e)); } };
    const pelajari = async (u: string, nc: string) => { setJalan(u); try { await apiPost('/api/kantor/x/gaya/pelajari', { user: u, niche: nc }); kabar(`Gaya @${u} tersimpan di Bank gaya.`); muat(); } catch (e: any) { kabar(String(e.message || e)); } setJalan(''); };
    const catat = async () => { try { await apiPost('/api/kantor/x/follower', {}); kabar('Mencatat follower di latar belakang…'); } catch (e: any) { kabar(String(e.message || e)); } };
    return (
        <section className="sb-card xc-sec">
            <div className="xc-k"><div><h3>Akun yang followernya tumbuh cepat</h3><p className="sb-note">Kandidat diambil dari penulis post viral + akun yang Bapak tambahkan. Follower dicatat sekali sehari; pertumbuhan muncul setelah ada 2 catatan (±1 hari), paling akurat setelah 7 hari.</p></div>
                <button className="btn" disabled={!x.panggil.ada} onClick={() => void catat()}>Catat follower sekarang</button></div>
            <div className="xc-baris"><input className="input" placeholder="@akun atau link profil X" value={user} onChange={(e) => setUser(e.target.value)} /><button className="btn" disabled={!user.trim()} onClick={() => void tambah()}>＋ Lacak</button></div>
            <div className="vd-tabel-wrap"><table className="kn-tabel">
                <thead><tr><th>Akun</th><th>Niche</th><th className="r">Follower</th><th className="r">Tumbuh/hari</th><th className="r">Catatan</th><th></th></tr></thead>
                <tbody>{x.akun.slice(0, 80).map((a) => (
                    <tr key={a.user}><td><a href={`https://x.com/${a.user}`} target="_blank" rel="noopener noreferrer"><b>@{a.user}</b></a><br /><small className="sb-note">{a.nama}</small></td><td>{niche(a.niche)}</td>
                        <td className="r mono">{ang(a.followers)}</td><td className={`r mono ${(a.tumbuhPctHari ?? 0) > 0 ? 'up' : ''}`}>{a.tumbuhPctHari != null ? `${a.tumbuhPctHari > 0 ? '+' : ''}${a.tumbuhPctHari}% (${a.tambahHari! > 0 ? '+' : ''}${ang(a.tambahHari)})` : 'menunggu data'}</td><td className="r mono">{a.catatan}</td>
                        <td className="r"><button className="btn small" disabled={!x.panggil.ada || !!jalan} onClick={() => void pelajari(a.user, a.niche)}>{jalan === a.user ? 'Mempelajari…' : a.punyaGaya ? 'Pelajari ulang gaya' : 'Pelajari gaya'}</button>
                            <button className="btn small" onClick={async () => { if (await konfirmasi(`Berhenti melacak @${a.user}?`)) { await apiPost(`/api/kantor/x/akun/${a.user}/hapus`, {}).catch(() => undefined); muat(); } }}>×</button></td></tr>
                ))}{!x.akun.length && <tr><td colSpan={6} className="sb-note">Belum ada akun. Jalankan Radar atau tambahkan akun manual.</td></tr>}</tbody>
            </table></div>
        </section>
    );
}

function BankGaya({ x, kabar, muat }: { x: Data; kabar: (m: string) => void; muat: () => void }) {
    const [user, setUser] = useState(''); const [jalan, setJalan] = useState(false);
    const pelajari = async () => { setJalan(true); try { await apiPost('/api/kantor/x/gaya/pelajari', { user: user.replace(/^@/, '') }); setUser(''); kabar('Gaya tersimpan.'); muat(); } catch (e: any) { kabar(String(e.message || e)); } setJalan(false); };
    return (
        <section className="sb-card xc-sec">
            <div className="xc-k"><div><h3>Bank gaya tulisan</h3><p className="sb-note">Yang disimpan POLA gayanya (hook, struktur, nada, panjang, format, penutup), bukan kalimat aslinya — tulisan Bapak tetap orisinal.</p></div></div>
            <div className="xc-baris"><input className="input" placeholder="@akun yang mau dipelajari" value={user} onChange={(e) => setUser(e.target.value)} /><button className="btn primary" disabled={!user.trim() || jalan || !x.panggil.ada} onClick={() => void pelajari()}>{jalan ? 'Mempelajari… (±1 menit)' : 'Pelajari gaya'}</button></div>
            <div className="xc-gaya">
                {x.gaya.map((g) => (
                    <details key={g.id} className="hc-det">
                        <summary><b>{g.nama}</b> <small>{g.ringkas.slice(0, 120)}</small></summary>
                        <dl>
                            <dt>Pola hook</dt><dd><ul>{g.hook.map((h, i) => <li key={i}>{h}</li>)}</ul></dd>
                            <dt>Struktur</dt><dd>{g.struktur}</dd><dt>Nada</dt><dd>{g.nada}</dd><dt>Panjang</dt><dd>{g.panjang}</dd><dt>Format & emoji</dt><dd>{g.emoji}</dd><dt>Penutup</dt><dd>{g.cta}</dd>
                            <dt>Pola khas</dt><dd><ul>{g.pola.map((h, i) => <li key={i}>{h}</li>)}</ul></dd><dt>Hindari</dt><dd>{g.hindari.join(' · ')}</dd>
                        </dl>
                        <button className="btn small" onClick={async () => { if (await konfirmasi(`Hapus ${g.nama}?`)) { await apiPost(`/api/kantor/x/gaya/${g.id}/hapus`, {}).catch(() => undefined); muat(); } }}>Hapus gaya</button>
                    </details>
                ))}
                {!x.gaya.length && <p className="sb-note">Belum ada gaya. Pelajari dari akun yang sedang tumbuh di tab Akun bertumbuh.</p>}
            </div>
        </section>
    );
}

const JENIS: Array<[string, string]> = [['post', 'Post'], ['thread', 'Thread'], ['artikel', 'Artikel X'], ['quote', 'Quote post'], ['challenge', 'Update challenge']];
function Tulis({ x, kabar, muat, awal }: { x: Data; kabar: (m: string) => void; muat: () => void; awal: { jenis: string; topik: string; quoteUrl?: string } | null }) {
    const [jenis, setJenis] = useState(awal?.jenis || 'post'); const [topik, setTopik] = useState(awal?.topik || ''); const [quoteUrl, setQuoteUrl] = useState(awal?.quoteUrl || '');
    const [gaya, setGaya] = useState(''); const [catatan, setCatatan] = useState('');
    const [ide, setIde] = useState<Ide[] | null>(null); const [fokus, setFokus] = useState(''); const [jalan, setJalan] = useState('');
    const [buka, setBuka] = useState<string | null>(null);
    const mintaIde = async () => { setJalan('ide'); try { setIde((await apiPost<{ ide: Ide[] }>('/api/kantor/x/ide', { fokus })).ide); } catch (e: any) { kabar(String(e.message || e)); } setJalan(''); };
    const tulis = async () => { setJalan('tulis'); try { const r = await apiPost<{ draf: Draf }>('/api/kantor/x/tulis', { jenis, topik, gaya: gaya || undefined, quoteUrl: jenis === 'quote' ? quoteUrl : undefined, catatan }); setBuka(r.draf.id); muat(); } catch (e: any) { kabar(String(e.message || e)); } setJalan(''); };
    return (
        <section className="sb-card xc-sec">
            <div className="xc-k"><div><h3>Copywriting X</h3><p className="sb-note">Tulisan memakai gaya dari Bank gaya + data pasar kantor (sinyal Kronos New, screener, post viral). Angka tidak dikarang; tulisan soal sinyal diberi "Bukan saran beli/jual".</p></div></div>
            <div className="xc-ide">
                <div className="xc-baris"><input className="input" placeholder="Fokus ide (opsional): mis. saham bank, bitcoin, tips pemula" value={fokus} onChange={(e) => setFokus(e.target.value)} /><button className="btn" disabled={jalan === 'ide'} onClick={() => void mintaIde()}>{jalan === 'ide' ? 'Mencari ide…' : '💡 Beri ide'}</button></div>
                {ide && <div className="xc-ide-l">{ide.map((i, k) => <button key={k} className="xc-ide-i" onClick={() => { setTopik(`${i.judul}${i.hook ? ` — hook: ${i.hook}` : ''}`); setJenis(i.format === 'artikel' ? 'artikel' : i.format === 'thread' ? 'thread' : 'post'); }}><span className="kn-tag">{i.jenis} · {i.format}</span><b>{i.judul}</b><small>{i.alasan}</small></button>)}</div>}
            </div>
            <div className="xc-form">
                <div className="sm-sub-tab">{JENIS.map(([k, l]) => <button key={k} className={jenis === k ? 'on' : ''} onClick={() => setJenis(k)}>{l}</button>)}</div>
                {jenis === 'quote' && <input className="input" placeholder="Link post X yang mau di-quote (dari tab Post viral)" value={quoteUrl} onChange={(e) => setQuoteUrl(e.target.value)} />}
                <textarea className="input hc-ta" rows={3} placeholder={jenis === 'challenge' ? 'Opsional: apa yang terjadi minggu ini' : 'Topik / ide tulisan'} value={topik} onChange={(e) => setTopik(e.target.value)} />
                <div className="xc-baris">
                    <select className="input" value={gaya} onChange={(e) => setGaya(e.target.value)}><option value="">Gaya bawaan (lugas, berbobot data)</option>{x.gaya.map((g) => <option key={g.id} value={g.id}>{g.nama}</option>)}</select>
                    <input className="input" placeholder="Catatan tambahan (opsional)" value={catatan} onChange={(e) => setCatatan(e.target.value)} />
                    <button className="btn primary" disabled={jalan === 'tulis' || (!topik.trim() && jenis !== 'challenge')} onClick={() => void tulis()}>{jalan === 'tulis' ? 'Menulis…' : '✍️ Tulis'}</button>
                </div>
            </div>
            <h4 className="xc-sub">Draf ({x.draf.length})</h4>
            <div className="xc-draf">{x.draf.map((dr) => <KartuDraf key={dr.id} dr={dr} buka={buka === dr.id} setBuka={(v) => setBuka(v ? dr.id : null)} kabar={kabar} muat={muat} />)}{!x.draf.length && <p className="sb-note">Belum ada draf.</p>}</div>
        </section>
    );
}
function KartuDraf({ dr, buka, setBuka, kabar, muat }: { dr: Draf; buka: boolean; setBuka: (v: boolean) => void; kabar: (m: string) => void; muat: () => void }) {
    const [isi, setIsi] = useState(dr.isi);
    const simpan = async () => { try { await apiPost(`/api/kantor/x/draf/${dr.id}`, { isi }); kabar('Draf disimpan.'); muat(); } catch (e: any) { kabar(String(e.message || e)); } };
    const bagian = isi.split(/\n\s*\n/).filter(Boolean);
    return (
        <article className={`xc-d ${buka ? 'buka' : ''}`}>
            <button className="xc-d-k" onClick={() => setBuka(!buka)}><span className="kn-tag">{dr.jenis}</span><b>{dr.topik}</b><small>{dr.gaya} · {lalu(dr.at)}</small></button>
            {buka && <div className="xc-d-isi">
                {dr.hooks.length > 0 && <div className="xc-hook"><small>Variasi hook</small>{dr.hooks.map((h, k) => <div key={k}><span>{h}</span><button className="btn small" onClick={() => salin(h, kabar)}>Salin</button></div>)}</div>}
                <textarea className="input hc-ta" rows={Math.min(24, Math.max(6, isi.split('\n').length + 2))} value={isi} onChange={(e) => setIsi(e.target.value)} />
                {dr.jenis !== 'artikel' && <small className="sb-note">{bagian.map((b, i) => `${i + 1}: ${b.length}/280`).join(' · ')}</small>}
                {dr.catatan && <small className="sb-note">💡 {dr.catatan}</small>}
                <div className="hc-aksi">
                    <button className="btn small" onClick={async () => { if (await konfirmasi('Hapus draf ini?')) { await apiPost(`/api/kantor/x/draf/${dr.id}/hapus`, {}).catch(() => undefined); muat(); } }}>Hapus</button>
                    {isi !== dr.isi && <button className="btn small" onClick={() => void simpan()}>Simpan perubahan</button>}
                    <button className="btn small" onClick={() => salin(isi, kabar)}>Salin semua</button>
                    {dr.jenis !== 'artikel' && <button className="btn small primary" onClick={() => bukaX(bagian[0] || isi, dr.sumber)} title="Buka jendela posting X; Bapak yang menekan Post">Buka di X</button>}
                </div>
            </div>}
        </article>
    );
}

function Challenge({ x, kabar, muat, keTulis }: { x: Data; kabar: (m: string) => void; muat: () => void; keTulis: (v: any) => void }) {
    const c = x.challenge;
    const [modal, setModal] = useState(String(c.modalAwal)); const [target, setTarget] = useState(String(c.target)); const [mulai, setMulai] = useState(c.mulai);
    const [tgl, setTgl] = useState(new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10)); const [saldo, setSaldo] = useState(''); const [ket, setKet] = useState('');
    const kirim = async (body: any, m: string) => { try { await apiPost('/api/kantor/x/challenge', body); kabar(m); muat(); } catch (e: any) { kabar(String(e.message || e)); } };
    const akhir = c.catatan[c.catatan.length - 1];
    const kali = akhir && c.modalAwal ? akhir.saldo / c.modalAwal : null;
    return (
        <section className="sb-card xc-sec">
            <div className="xc-k"><div><h3>Challenge {rp(c.modalAwal)} → {rp(c.target)}</h3><p className="sb-note">Angka di tulisan challenge HANYA diambil dari catatan di sini (saldo asli Bapak). Catat juga saat rugi — kejujuran itu yang membuat orang percaya.</p></div></div>
            <div className="kn-stat">
                <div><small>Saldo terakhir</small><b>{akhir ? rp(akhir.saldo) : '–'}</b><span>{akhir?.tgl || 'belum ada catatan'}</span></div>
                <div><small>Kelipatan modal</small><b className={kali != null && kali >= 1 ? 'up' : 'down'}>{kali != null ? `${kali.toFixed(2)}×` : '–'}</b><span>target {c.modalAwal ? (c.target / c.modalAwal).toFixed(0) : '–'}×</span></div>
                <div><small>Progres ke target</small><b>{akhir && c.target ? `${((akhir.saldo / c.target) * 100).toFixed(2)}%` : '–'}</b><span>mulai {c.mulai || '–'}</span></div>
            </div>
            <div className="xc-baris"><label>Modal awal<input className="input" inputMode="numeric" value={modal} onChange={(e) => setModal(e.target.value)} /></label><label>Target<input className="input" inputMode="numeric" value={target} onChange={(e) => setTarget(e.target.value)} /></label><label>Mulai<input className="input" type="date" value={mulai} onChange={(e) => setMulai(e.target.value)} /></label><button className="btn" onClick={() => void kirim({ modalAwal: Number(modal.replace(/\D/g, '')), target: Number(target.replace(/\D/g, '')), mulai }, 'Pengaturan challenge disimpan.')}>Simpan</button></div>
            <h4 className="xc-sub">Catat saldo</h4>
            <div className="xc-baris"><input className="input" type="date" value={tgl} onChange={(e) => setTgl(e.target.value)} /><input className="input" inputMode="numeric" placeholder="Saldo (Rp)" value={saldo} onChange={(e) => setSaldo(e.target.value)} /><input className="input" placeholder="Keterangan (beli/jual apa, pelajaran)" value={ket} onChange={(e) => setKet(e.target.value)} />
                <button className="btn primary" disabled={!saldo.trim()} onClick={() => { void kirim({ catatan: [...c.catatan, { tgl, saldo: Number(saldo.replace(/\D/g, '')), ket }] }, 'Saldo dicatat.'); setSaldo(''); setKet(''); }}>Catat</button></div>
            <div className="vd-tabel-wrap"><table className="kn-tabel"><thead><tr><th>Tanggal</th><th className="r">Saldo</th><th>Keterangan</th><th></th></tr></thead><tbody>
                {[...c.catatan].reverse().map((r, i) => <tr key={`${r.tgl}-${i}`}><td>{r.tgl}</td><td className="r mono">{rp(r.saldo)}</td><td>{r.ket}</td><td className="r"><button className="btn small" onClick={async () => { if (await konfirmasi(`Hapus catatan ${r.tgl}?`)) void kirim({ catatan: c.catatan.filter((y) => y !== r) }, 'Catatan dihapus.'); }}>×</button></td></tr>)}
            </tbody></table></div>
            <button className="btn primary" disabled={!c.catatan.length} onClick={() => keTulis({ jenis: 'challenge', topik: '' })}>✍️ Tulis update challenge</button>
        </section>
    );
}

/** Tarikan data trading mingguan (IDX80 gratis + kalender earnings AS) dengan batas biaya per tarikan. */
function DataTrading({ kabar }: { kabar: (m: string) => void }) {
    const d = useApi<{ aktif: boolean; batasRun: number; berjalan: boolean; berikut: number; idx: number; us: boolean; terakhir?: { at: number; ok: number; gagal: number; biaya: number; catatan: string } }>('/api/kantor/x/trading', 15_000);
    const [batas, setBatas] = useState('');
    if (!d.data) return null;
    const t = d.data; const w = (ms: number) => new Date(ms).toLocaleString('id-ID', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' });
    const kirim = async (url: string, body: any, m: string) => { try { await apiPost(url, body); kabar(m); d.reload(); } catch (e: any) { kabar(String(e.message || e)); } };
    return (<>
        <h4 className="xc-sub">Data trading mingguan</h4>
        <p className="sb-note">Tiap Minggu 08.00 WIB kantor menarik keuangan & kepemilikan lokal/asing IDX80 (gratis, Oyenza Trade) dan kalender laporan keuangan saham AS (endpoint murah). Hasilnya disimpan untuk Dito & AI lain di Berkas → Dari AI/Dito/Data Panggil. Endpoint gratis tidak memotong batas.</p>
        <div className="kn-stat">
            <div><small>Tarikan berikutnya</small><b>{t.aktif ? w(t.berikut) : 'dimatikan'}</b><span>{t.berjalan ? 'sedang menarik…' : `batas ${rp(t.batasRun)} per tarikan`}</span></div>
            <div><small>Tarikan terakhir</small><b>{t.terakhir ? `${t.terakhir.ok} berhasil` : '–'}</b><span>{t.terakhir ? `${w(t.terakhir.at)} · biaya ${rp(t.terakhir.biaya)}${t.terakhir.gagal ? ` · ${t.terakhir.gagal} gagal` : ''}` : 'belum pernah'}</span></div>
            <div><small>Tersimpan</small><b>{t.idx} emiten IDX</b><span>{t.us ? 'kalender earnings AS ada' : 'kalender AS belum ada'}</span></div>
        </div>
        {t.terakhir?.catatan && <div className="fin-alert">{t.terakhir.catatan}</div>}
        <div className="xc-baris"><label>Batas per tarikan (Rp)<input className="input" inputMode="numeric" placeholder={String(t.batasRun)} value={batas} onChange={(e) => setBatas(e.target.value)} /></label>
            <button className="btn" disabled={!batas.trim()} onClick={() => { void kirim('/api/kantor/x/trading', { batasRun: Number(batas.replace(/\D/g, '')) }, 'Batas tarikan disimpan.'); setBatas(''); }}>Simpan</button>
            <button className="btn" onClick={() => void kirim('/api/kantor/x/trading', { aktif: !t.aktif }, t.aktif ? 'Tarikan mingguan dimatikan.' : 'Tarikan mingguan dinyalakan.')}>{t.aktif ? 'Matikan' : 'Nyalakan'}</button>
            <button className="btn primary" disabled={t.berjalan} onClick={() => void kirim('/api/kantor/x/trading/tarik', {}, 'Mulai menarik — sekitar 3 menit, hasilnya dikabari.')}>{t.berjalan ? 'Menarik…' : 'Tarik sekarang'}</button></div>
    </>);
}

function AturPanggil({ x, kabar, muat }: { x: Data; kabar: (m: string) => void; muat: () => void }) {
    const p = x.panggil;
    const [kunci, setKunci] = useState(''); const [batas, setBatas] = useState(String(p.batasHari)); const [maks, setMaks] = useState(String(p.maksPanggil));
    const [saldo, setSaldo] = useState<string>(''); const [diag, setDiag] = useState<any>(null);
    const simpanKunci = async () => { try { await apiPost('/api/kantor/x/kunci', { kunci }); setKunci(''); kabar('Kunci Panggil tersimpan di server.'); muat(); } catch (e: any) { kabar(String(e.message || e)); } };
    const cekSaldo = async () => { setSaldo('Mengecek…'); try { const r = await apiGet<{ saldo: number | null }>('/api/kantor/x/saldo'); setSaldo(r.saldo != null ? rp(r.saldo) : 'terbaca, tapi angka tidak dikenali'); } catch (e: any) { setSaldo(String(e.message || e)); } };
    return (
        <section className="sb-card xc-sec">
            <div className="xc-k"><div><h3>Sambungan Panggil (panggil.net)</h3><p className="sb-note">Satu kunci & saldo Rupiah untuk data X dan gambar AI. Kunci disimpan di server kantor (tidak di Hermes), jadi AI tidak bisa memakai saldo sendiri. Top up dilakukan di situs Panggil.</p></div></div>
            {!p.ada ? <>
                <ol className="sb-note xc-langkah"><li>Buka panggil.net → masuk → <b>Kunci API</b> → buat kunci.</li><li>Salin kuncinya (diawali <span className="mono">pg_live_</span>) dan tempel di bawah. Jangan kirim kunci lewat chat.</li><li>Isi saldo di panggil.net.</li></ol>
                <div className="xc-baris"><input className="input mono" type="password" autoComplete="off" placeholder="pg_live_…" value={kunci} onChange={(e) => setKunci(e.target.value)} /><button className="btn primary" disabled={!kunci.trim()} onClick={() => void simpanKunci()}>Simpan kunci</button></div>
            </> : <div className="xc-baris"><span className="hc-st selesai">tersambung</span><button className="btn small" onClick={() => void cekSaldo()}>Cek saldo</button>{saldo && <b>{saldo}</b>}<button className="btn small" onClick={async () => { if (await konfirmasi('Hapus kunci Panggil dari server? Radar X & gambar AI berhenti sampai kunci diisi lagi.')) { await apiPost('/api/kantor/x/kunci/hapus', {}).catch(() => undefined); muat(); } }}>Hapus kunci</button></div>}
            <div className="kn-stat">
                <div><small>Terpakai hari ini</small><b>{rp(p.terpakaiHari)}</b><span>batas {rp(p.batasHari)}</span></div>
                <div><small>Terpakai bulan ini</small><b>{rp(p.terpakaiBulan)}</b><span>tercatat dari jawaban Panggil</span></div>
                <div><small>Batas per panggilan</small><b>{rp(p.maksPanggil)}</b><span>panggilan lebih mahal ditolak</span></div>
            </div>
            <div className="xc-baris"><label>Batas harian (Rp)<input className="input" inputMode="numeric" value={batas} onChange={(e) => setBatas(e.target.value)} /></label><label>Batas per panggilan (Rp)<input className="input" inputMode="numeric" value={maks} onChange={(e) => setMaks(e.target.value)} /></label>
                <button className="btn" onClick={async () => { try { await apiPost('/api/kantor/x/batas', { batasHari: Number(batas.replace(/\D/g, '')), maksPanggil: Number(maks.replace(/\D/g, '')) }); kabar('Batas disimpan.'); muat(); } catch (e: any) { kabar(String(e.message || e)); } }}>Simpan batas</button></div>
            {p.ada && <DataTrading kabar={kabar} />}
            <h4 className="xc-sub">Riwayat panggilan</h4>
            <div className="vd-tabel-wrap"><table className="kn-tabel"><thead><tr><th>Waktu</th><th>Keperluan</th><th className="r">Biaya</th><th>Hasil</th></tr></thead><tbody>
                {p.log.map((l, i) => <tr key={i}><td>{new Date(l.at).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' })}</td><td>{l.ket}</td><td className="r mono">{rp(l.biaya)}</td><td className={l.ok ? 'up' : 'down'}>{l.ok ? 'berhasil' : (l.galat || 'gagal')}</td></tr>)}
                {!p.log.length && <tr><td colSpan={4} className="sb-note">Belum ada panggilan.</td></tr>}
            </tbody></table></div>
            {p.ada && <details className="hc-det"><summary>Diagnosa teknis (endpoint terpilih & jawaban mentah)</summary>
                <p className="sb-note">Endpoint: {Object.entries(p.rute).map(([k, v]) => `${k} → ${v.id}`).join(' · ') || 'belum ada'}</p>
                <button className="btn small" onClick={() => apiGet('/api/kantor/x/diagnosa').then(setDiag).catch((e) => setDiag({ galat: String(e.message || e) }))}>Muat diagnosa</button>
                {diag && <pre className="hc-soul">{JSON.stringify(diag, null, 2).slice(0, 20000)}</pre>}
            </details>}
        </section>
    );
}
