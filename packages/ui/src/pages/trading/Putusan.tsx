import React from 'react';
import { useAcara, hariLagi } from './Acara';
import { FAKTOR, kelas, skorBar, usd, rrTeks, harapanTeks, type Proyeksi, type Target } from './types';
import { Info } from './InfoI';

type Fk = 'fundamental' | 'teknikal' | 'berita' | 'whales';
interface Skor { skor: number; label: string }
const NAMA_GAYA: Record<number, string> = { 1: 'Scalping ±1 hari', 5: 'Swing pendek ±5 hari', 20: 'Swing ±20 hari', 60: 'Posisi ±60 hari' };
const kalimat = (l: string) => l.charAt(0).toUpperCase() + l.slice(1).toLowerCase();
const naik = (l?: string) => !!l && /^beli/i.test(l), turun = (l?: string) => !!l && /^jual/i.test(l);
const FRASA: Record<Fk, [string, string]> = {
    fundamental: ['fundamental kuat dibanding industrinya', 'fundamental lemah dibanding industrinya'],
    teknikal: ['grafik & momentum sedang naik', 'grafik & momentum sedang turun'],
    berita: ['berita 7 hari terakhir bernada positif', 'berita 7 hari terakhir bernada negatif'],
    whales: ['ada tanda uang besar masuk', 'ada tanda uang besar keluar'],
};
const INFO = 'Putusan = langkah sesudah skor. Dasarnya skor gabungan 4 faktor (label Beli kuat … Jual kuat), lalu dicek "rem" yang bisa menahan keputusan masuk:\n• laporan laba ≤ 3 hari lagi (harga bisa melompat ke dua arah)\n• RSI ≥ 75 (sudah terlalu panas)\n• peluang target ★ < 35% atau harapan negatif\n• stop terlalu jauh (> 15%)\n\nLayak masuk = skor Beli & tidak ada rem. Tunggu dulu = skor Tahan, atau skor Beli tapi ada rem. Hindari = skor Jual.\n\nPrediksi statistik, bukan saran beli/jual.';

/** Kartu Putusan: satu kesimpulan (Layak masuk / Tunggu dulu / Hindari), alasan, yang bertentangan, dan rencana. */
export function Putusan({ s, harga, horizon, skor, rsi, proyeksi, onPegang, dipegang }: {
    s: string; harga: number; horizon: number; skor: Partial<Record<'semua' | Fk, Skor | null>>; rsi: number | null | undefined; proyeksi: Proyeksi | null | undefined; onPegang: () => void; dipegang: boolean;
}) {
    const acara = useAcara();
    const all = skor.semua;
    if (!all) return null;
    const best: Target | undefined = proyeksi?.target.find((t) => t.nama === proyeksi.terbaik);
    const laba = acara.data?.laba?.[s]; const nLaba = laba ? hariLagi(laba.tgl) : null;

    // Rem: hal yang menahan "masuk" walau skornya Beli.
    const rem: string[] = [];
    if (nLaba != null && nLaba >= 0 && nLaba <= 3) rem.push(`laporan laba ${nLaba === 0 ? 'hari ini' : nLaba === 1 ? 'besok' : `${nLaba} hari lagi`} — harga bisa melompat ke dua arah`);
    if (rsi != null && rsi >= 75) rem.push(`RSI ${Math.round(rsi)}: sudah terlalu panas, rawan istirahat dulu`);
    if (best && (best.peluang < 35 || (best.harapan != null && best.harapan < 0))) rem.push(best.harapan != null && best.harapan < 0 ? `harapan rata-rata negatif (${harapanTeks(best.harapan)})` : `peluang kena target ★ hanya ${best.peluang}%`);
    if (proyeksi && proyeksi.stop.pct <= -15) rem.push(`stop terlalu jauh (${proyeksi.stop.pct.toFixed(1).replace('.', ',')}%) — risiko per lembar besar`);

    const putus: 'masuk' | 'tunggu' | 'hindari' = turun(all.label) ? 'hindari' : naik(all.label) ? (rem.length ? 'tunggu' : 'masuk') : 'tunggu';
    const fk = FAKTOR.filter((x) => x.k !== 'semua').map((x) => ({ k: x.k as Fk, label: x.label, s: skor[x.k as Fk] })).filter((x) => x.s);
    const searah = fk.filter((x) => (putus === 'hindari' ? turun(x.s!.label) : naik(x.s!.label))).sort((a, b) => (putus === 'hindari' ? a.s!.skor - b.s!.skor : b.s!.skor - a.s!.skor));
    const lawan = fk.filter((x) => (putus === 'hindari' ? naik(x.s!.label) : turun(x.s!.label)));
    const alasan = searah.slice(0, 3).map((x) => `${kalimat(FRASA[x.k][putus === 'hindari' ? 1 : 0])} (${x.label} ${x.s!.label.toLowerCase()})`);
    if (!alasan.length && putus === 'tunggu' && !naik(all.label)) alasan.push('faktor-faktornya belum kompak ke satu arah — skor gabungan masih Tahan');
    const tentang = [...lawan.map((x) => `${x.label}: ${x.s!.label.toLowerCase()} — ${FRASA[x.k][putus === 'hindari' ? 0 : 1]}`), ...(putus !== 'hindari' ? rem : [])];

    const J = { masuk: ['✅', 'Layak masuk', 'Skor mendukung dan tidak ada rem yang aktif.'], tunggu: ['⏸', 'Tunggu dulu', naik(all.label) ? 'Skor sebenarnya mendukung, tapi ada rem — lebih aman menunggu.' : 'Belum ada arah yang cukup jelas.'], hindari: ['⛔', 'Hindari', 'Skor menunjukkan tekanan turun.'] }[putus];
    return (
        <section className={`sb-card pt pt-${putus}`}>
            <div className="pt-atas">
                <div className="pt-vonis">
                    <small>Putusan · {NAMA_GAYA[horizon] || `±${horizon} hari`} <Info judul="Putusan" teks={INFO} /></small>
                    <b><span aria-hidden>{J[0]}</span> {J[1]}</b>
                    <span>{J[2]}</span>
                </div>
                <div className="pt-dari">
                    <small>dari skor</small>
                    <span className={`lb ${kelas(all.label)}`}>{kalimat(all.label)} · {skorBar(all.skor)}/100</span>
                    <small>{rem.length ? `rem: ${rem.length}` : 'rem: tidak ada'}</small>
                </div>
            </div>
            <div className="pt-isi">
                {alasan.length > 0 && <div className="pt-blok"><h4>Alasan terkuat</h4><ul>{alasan.map((a, i) => <li key={i} className="baik">{a}</li>)}</ul></div>}
                {tentang.length > 0 && <div className="pt-blok"><h4>Yang bertentangan</h4><ul>{tentang.map((a, i) => <li key={i} className="awas">{a}</li>)}</ul>{putus === 'tunggu' && naik(all.label) && <small>Rem di atas lebih berat dari skor karena bisa membuat harga bergerak tajam melawan posisi dalam waktu singkat.</small>}</div>}
            </div>
            {proyeksi && best && (
                <div className="pt-rencana">
                    <div><small>Masuk sekitar</small><b className="mono">{usd(harga)}</b></div>
                    <div><small>Stop</small><b className="mono down">{usd(proyeksi.stop.harga)}</b></div>
                    <div><small>Target ★ {best.nama}</small><b className="mono up">{usd(best.harga)}</b></div>
                    <div><small>Peluang</small><b className="mono">{best.peluang}%</b></div>
                    <div><small>R:R</small><b className="mono">{rrTeks(best.rr) || '—'}</b></div>
                    {!dipegang && <button className={`btn ${putus === 'masuk' ? 'primary' : ''}`} onClick={onPegang}>Pegang posisi · hitung lembar</button>}
                </div>
            )}
        </section>
    );
}
