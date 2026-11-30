import React from 'react';
import { useApi } from '../../kantor/api';
import { vixKini, jendelaLaba } from '../../kantor/pasarKini';
import { useAcara, hariLagi } from './Acara';
import { FAKTOR, usd, type Proyeksi, type Target } from './types';
import { Info } from './InfoI';

type Fk = 'fundamental' | 'teknikal' | 'berita' | 'whales';
interface Skor { skor: number; label: string }
const NAMA_GAYA: Record<number, string> = { 1: 'Scalping ±1 hari', 5: 'Swing pendek ±5 hari', 20: 'Swing ±20 hari', 60: 'Posisi ±60 hari' };
import { naikL as naik, turunL as turun } from '../../kantor/label';
const INFO = 'Putusan = langkah sesudah skor: Layak masuk, Tunggu dulu, atau Hindari.\n\nLayak masuk = skor gabungan Kuat/Sangat kuat dan tidak ada rem. Tunggu dulu = skor Netral, atau Kuat tapi ada rem. Hindari = skor Lemah/Sangat lemah.\n\nRem (yang menahan masuk walau skornya Kuat):\n• laporan laba ≤ 3 hari lagi (harga bisa melompat ke dua arah)\n• RSI ≥ 75 (sudah terlalu panas)\n• harapan rata-rata semua target negatif (secara historis tidak menguntungkan)\n• fundamental Lemah/Sangat lemah untuk gaya Swing (±20 hari) ke atas — bisnis yang lemah kurang cocok dipegang lama. Untuk gaya lebih pendek tetap boleh masuk, ditandai "jangka pendek"\n\nStop yang jauh bukan rem — cukup kecilkan jumlah lembar (kalkulator Pegang posisi menghitungnya). Target di rencana = target realistis: peluang ≥ 35% dengan harapan terbaik.\n\nPola pantul (saham jatuh tapi bisnisnya sehat): skor teknikal Jual tidak dipakai menolak. Pantau / Zona beli → Tunggu dulu, Mulai berbalik → Layak masuk (kalau tidak ada rem).\n\nPrediksi statistik, bukan saran beli/jual.';
const FRASA2: Record<Fk, [string, string]> = {
    fundamental: ['bisnisnya kuat dibanding industrinya', 'bisnisnya lemah dibanding industrinya'],
    teknikal: ['grafik & momentum sedang naik', 'grafik & momentum sedang turun'],
    berita: ['berita 7 hari terakhir positif', 'berita 7 hari terakhir negatif'],
    whales: ['uang besar sedang masuk', 'uang besar masih keluar'],
};
const tglPendek = (t: string) => { const d = new Date(t + 'T12:00:00'); return Number.isNaN(+d) ? t : d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' }); };
const besar = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);
const pct1 = (x: number) => x.toFixed(1).replace('.', ',');

/** Target realistis: peluang ≥ 35% & harapan positif, harapan terbesar. Kalau tidak ada, target ★. */
export function targetRealistis(p: Proyeksi | null | undefined): Target | undefined {
    if (!p) return undefined;
    const ok = p.target.filter((t) => t.peluang >= 35 && (t.harapan ?? 0) > 0).sort((a, b) => (b.harapan ?? 0) - (a.harapan ?? 0));
    return ok[0] || p.target.find((t) => t.nama === p.terbaik);
}

/** Hitungan Putusan (dipakai kartu Putusan & Kartu sinyal supaya isinya selalu sama). */
export interface HasilSusun { putus: 'masuk' | 'tunggu' | 'hindari'; J: [string, string]; kapan: string; alasan: string[]; menahan: string[]; tgt: Target | undefined; catatan: string[]; modePantul: boolean; gaya: string }
export function susunPutusan({ horizon, skor, rsi, proyeksi, pantul, laba, tren, vix, makro, volX, breakout, cmf, obv, short }: {
    horizon: number; skor: Partial<Record<'semua' | Fk, Skor | null>>; rsi: number | null | undefined; proyeksi: Proyeksi | null | undefined;
    pantul?: { tahap: 'pantau' | 'zona' | 'balik'; jenis?: 'koreksi' | 'diskon'; dariPuncak: number; alasan: string[] } | null;
    laba?: { tgl: string } | null; tren?: { status: 'kuat' | 'campur' | 'lemah' } | null;
    vix?: number | null; makro?: Array<{ jenis: string; tgl: string; judul: string }> | null; volX?: number | null; breakout?: boolean; cmf?: number | null; obv?: number | null; short?: { persen: number | null; hariTutup: number | null } | null;
}): HasilSusun | null {
    const all = skor.semua;
    if (!all) return null;
    const bintang: Target | undefined = proyeksi?.target.find((t) => t.nama === proyeksi.terbaik);
    const tgt = targetRealistis(proyeksi);
    const nLaba = laba ? hariLagi(laba.tgl) : null;

    // Laporan laba di dalam masa pegang → harga bisa melompat (gap) melewati stop. Ditahan sampai laporannya keluar.
    const remLaba = nLaba != null && nLaba >= 0 && nLaba <= jendelaLaba(horizon);
    const remRsi = rsi != null && rsi >= 75;
    const remHarapan = !!bintang && bintang.harapan != null && bintang.harapan < 0;
    const modePantul = !!pantul && !turun(skor.fundamental?.label);
    const rem: string[] = [];
    if (remLaba) rem.push(`Laporan laba ${nLaba === 0 ? 'hari ini' : nLaba === 1 ? 'besok' : `${nLaba} hari lagi`} — masih di dalam masa pegang`);
    if (remRsi && !modePantul) rem.push(`Sudah terlalu panas (RSI ${Math.round(rsi!)})`);
    if (remHarapan) rem.push('Secara historis target belum menguntungkan');
    // Dari uji mundur 4 tahun (118 saham): kedua aturan ini terbukti memperbaiki hasil rata-rata.
    const remDistribusi = !modePantul && cmf != null && obv != null && cmf < -0.05 && obv < 0;
    if (remDistribusi) rem.push('Uang besar sedang keluar (CMF negatif & OBV menurun)');
    const remPantulPanjang = modePantul && pantul!.jenis === 'koreksi' && horizon >= 10;
    if (remPantulPanjang) rem.push('Pola pantul koreksi hanya unggul untuk pegang ±1 minggu');
    const fundLemah = !modePantul && turun(skor.fundamental?.label);
    const remFund = fundLemah && horizon >= 20;
    if (remFund) rem.push('Bisnisnya lemah — kurang cocok dipegang lama');

    const putus: 'masuk' | 'tunggu' | 'hindari' = modePantul
        ? (pantul!.tahap === 'balik' && !rem.length ? 'masuk' : 'tunggu')
        : turun(all.label) ? 'hindari' : naik(all.label) ? (rem.length ? 'tunggu' : 'masuk') : 'tunggu';

    const fk = FAKTOR.filter((x) => x.k !== 'semua').map((x) => ({ k: x.k as Fk, s: skor[x.k as Fk] })).filter((x) => x.s);
    const arahH = putus === 'hindari';
    let alasan: string[]; let menahan: string[];
    if (modePantul) {
        const TAHAP = { pantau: 'harga masih turun', zona: 'harga sudah di area murah', balik: 'mulai berbalik naik' } as const;
        alasan = [`Pola pantul: ${TAHAP[pantul!.tahap]}`];
        if (naik(skor.fundamental?.label)) alasan.push(besar(FRASA2.fundamental[0]));
        menahan = [...rem, ...fk.filter((x) => x.k !== 'teknikal' && x.k !== 'fundamental' && turun(x.s!.label)).map((x) => besar(FRASA2[x.k][1]))];
    } else {
        alasan = fk.filter((x) => (arahH ? turun(x.s!.label) : naik(x.s!.label))).sort((a, b) => (arahH ? a.s!.skor - b.s!.skor : b.s!.skor - a.s!.skor)).map((x) => besar(FRASA2[x.k][arahH ? 1 : 0]));
        menahan = [...(arahH ? [] : rem), ...fk.filter((x) => (arahH ? naik(x.s!.label) : turun(x.s!.label))).map((x) => besar(FRASA2[x.k][arahH ? 0 : 1]))];
    }
    const pendek = putus === 'masuk' && fundLemah;
    if (pendek) menahan = ['Bisnisnya lemah — hanya untuk trading pendek, jangan dipegang lama', ...menahan.filter((m) => m !== besar(FRASA2.fundamental[1]))];
    if (remFund) menahan = menahan.filter((m) => m !== besar(FRASA2.fundamental[1]));
    // Tren laporan tahunan (5 th): menambah alasan/catatan, tidak mengubah putusan (supaya sama dengan daftar & alert).
    if (tren?.status === 'kuat' && putus !== 'hindari') alasan = ['Pendapatan & laba tumbuh konsisten bertahun-tahun', ...alasan];
    if (tren?.status === 'lemah' && horizon >= 20 && putus !== 'hindari') menahan = [...menahan, 'Pendapatan/laba kurang konsisten beberapa tahun terakhir'];
    // Potensi short squeeze: banyak yang short + butuh waktu lama untuk menutup, sementara teknikal naik.
    if (putus !== 'hindari' && short?.persen != null && short.persen >= 5 && (short.hariTutup ?? 0) >= 3 && naik(skor.teknikal?.label)) alasan = [...alasan.slice(0, 2), `Potensi short squeeze (short ${pct1(short.persen)}% float, ${pct1(short.hariTutup!)} hari untuk menutup)`];
    alasan = alasan.slice(0, 3); menahan = menahan.slice(0, 3);

    // Kapan masuk: satu kalimat langkah berikutnya.
    const kapan = putus === 'masuk' ? (modePantul ? 'Pola pantul sudah berbalik naik dan tidak ada rem.' : pendek ? 'Momentum jangka pendek mendukung, tapi bisnisnya lemah. Keluar sesuai rencana, jangan dipegang lama.' : 'Skor mendukung dan tidak ada rem.')
        : putus === 'hindari' ? 'Skor menunjukkan tekanan turun. Lihat lagi kalau skornya kembali ke Tahan atau Beli.'
        : remLaba ? `Masuk sesudah laporan laba (${tglPendek(laba!.tgl)}) — tunggu reaksi harganya dulu.`
        : modePantul && pantul!.tahap === 'pantau' ? 'Harga masih turun. Masuk saat tahap Mulai berbalik — pasang Alert supaya dikabari.'
        : modePantul && pantul!.tahap === 'zona' ? 'Harga sudah murah. Masuk saat tahap Mulai berbalik — pasang Alert supaya dikabari.'
        : remPantulPanjang ? 'Secara historis pola pantul ini hanya menguntungkan untuk pegang pendek. Pilih gaya Swing pendek (2–5 hari) di atas.'
        : remDistribusi ? 'Tunggu aliran dana berbalik masuk (CMF kembali positif) — pasang Alert sinyal.'
        : remRsi ? 'Tunggu harga istirahat dulu — masuk saat RSI kembali di bawah 70.'
        : remFund && rem.length === 1 ? `Bisnisnya lemah untuk dipegang ±${horizon} hari. Kalau hanya mau trading singkat, pilih gaya Swing pendek di atas.`
        : remHarapan ? 'Untuk gaya ini targetnya belum menguntungkan. Coba gaya posisi lain di atas.'
        : 'Masuk kalau skor naik ke Beli. Pasang Alert sinyal supaya dikabari.';
    const J: [string, string] = putus === 'masuk' ? ['✅', modePantul ? 'Layak masuk · reversal' : pendek ? 'Layak masuk · jangka pendek' : 'Layak masuk'] : putus === 'hindari' ? ['⛔', 'Hindari'] : ['⏸', 'Tunggu dulu'];
    const catatan = [
        proyeksi && proyeksi.stop.pct <= -15 && putus !== 'hindari' ? `Stop cukup jauh (${pct1(proyeksi.stop.pct)}%) — kecilkan jumlah lembar.` : '',
        modePantul ? 'Di pola pantul, teknikal Jual itu wajar karena harga baru jatuh. Wajib pakai stop.' : '',
        putus !== 'hindari' && volX != null && volX < 0.7 && (breakout || modePantul) ? `Volume masih tipis (${pct1(volX)}× rata-rata) — rawan false breakout.` : '',
    ].filter(Boolean);
    // Peringatan risiko pasar (tidak mengubah putusan): volatilitas tinggi & rilis data makro besar.
    if (putus !== 'hindari' && vix != null && vix > 22) catatan.push(`Volatilitas pasar tinggi (VIX ${pct1(vix)}) — pertimbangkan ukuran posisi setengah dari biasanya.`);
    const mk = putus !== 'hindari' ? (makro || []).map((m) => ({ m, n: hariLagi(m.tgl) })).filter((x) => x.n >= 0 && x.n <= 6).sort((a, b) => a.n - b.n)[0] : undefined; // ±4 hari bursa
    if (mk) catatan.push(`Waspada rilis ${mk.m.judul} ${mk.n === 0 ? 'hari ini' : mk.n === 1 ? 'besok' : `${mk.n} hari lagi`} — amankan sebagian untung / geser stop ke harga masuk sebelum rilis.`);

    return { putus, J, kapan, alasan, menahan, tgt, catatan, modePantul, gaya: modePantul ? 'reversal' : NAMA_GAYA[horizon] || `±${horizon} hari` };
}

/** Kartu Putusan: satu kesimpulan + kapan masuk, alasan singkat, yang menahan, dan rencana. */
export function Putusan({ s, harga, horizon, skor, rsi, proyeksi, onPegang, dipegang, pantul, volX, breakout, cmf, obv }: {
    volX?: number | null; breakout?: boolean; cmf?: number | null; obv?: number | null;
    pantul?: { tahap: 'pantau' | 'zona' | 'balik'; jenis?: 'koreksi' | 'diskon'; dariPuncak: number; alasan: string[] } | null;
    s: string; harga: number; horizon: number; skor: Partial<Record<'semua' | Fk, Skor | null>>; rsi: number | null | undefined; proyeksi: Proyeksi | null | undefined; onPegang: () => void; dipegang: boolean;
}) {
    const acara = useAcara();
    const tren = useApi<{ status: 'kuat' | 'campur' | 'lemah' }>(`/api/kantor/tren-fund/${encodeURIComponent(s)}`, 0).data;
    const short = useApi<{ short: { persen: number | null; hariTutup: number | null } }>(`/api/kantor/short/${encodeURIComponent(s)}`, 0).data?.short || null;
    const h = susunPutusan({ horizon, skor, rsi, proyeksi, pantul, laba: acara.data?.laba?.[s] || null, tren, vix: vixKini(), makro: acara.data?.makro || null, volX, breakout, cmf, obv, short });
    if (!h) return null;
    const { putus, J, kapan, alasan, menahan, tgt, catatan, modePantul } = h;
    return (
        <section className={`sb-card pt pt-${putus}`}>
            <div className="pt-vonis">
                <small>Putusan · {modePantul ? 'reversal' : NAMA_GAYA[horizon] || `±${horizon} hari`} <Info judul="Putusan" teks={INFO} /></small>
                <b><span aria-hidden>{J[0]}</span> {J[1]}</b>
                <span>{kapan}</span>
            </div>
            {(alasan.length > 0 || menahan.length > 0) && (
                <div className="pt-isi">
                    {alasan.length > 0 && <div className="pt-blok"><h4>Alasan</h4><ul>{alasan.map((a, i) => <li key={i} className="baik">{a}</li>)}</ul></div>}
                    {menahan.length > 0 && <div className="pt-blok"><h4>Yang menahan</h4><ul>{menahan.map((a, i) => <li key={i} className="awas">{a}</li>)}</ul></div>}
                </div>
            )}
            {proyeksi && tgt && putus !== 'hindari' && (
                <div className="pt-rencana">
                    <div><small>Masuk sekitar</small><b className="mono">{usd(harga)}</b></div>
                    <div><small>Stop</small><b className="mono down">{usd(proyeksi.stop.harga)}</b></div>
                    <div><small>Target {tgt.nama.toLowerCase()}</small><b className="mono up">{usd(tgt.harga)}</b></div>
                    <div><small>Peluang</small><b className="mono">{tgt.peluang}%</b></div>
                    {!dipegang && <button className={`btn ${putus === 'masuk' ? 'primary' : ''}`} onClick={onPegang}>Pegang posisi · hitung lembar</button>}
                </div>
            )}
            {catatan.length > 0 && <small className="pt-catatan">{catatan.join(' ')}</small>}
        </section>
    );
}
