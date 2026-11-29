/** Risk X-Ray: risiko portofolio secara keseluruhan — konsentrasi, saham yang bergerak bareng, beta, dan simulasi pasar turun. */
interface Bar { t: string; c: number }
export interface PosisiXR { symbol: string; nilai: number | null; harga: number | null; shares: number }

const r2 = (x: number) => Math.round(x * 100) / 100;
const rata = (a: number[]) => a.reduce((s, x) => s + x, 0) / Math.max(1, a.length);
function kov(a: number[], b: number[]) { const ma = rata(a), mb = rata(b); let s = 0; for (let i = 0; i < a.length; i++) s += (a[i] - ma) * (b[i] - mb); return s / Math.max(1, a.length - 1); }
const sd = (a: number[]) => Math.sqrt(kov(a, a));
const f1 = (x: number) => x.toLocaleString('id-ID', { maximumFractionDigits: 1 });
const f2 = (x: number) => x.toLocaleString('id-ID', { maximumFractionDigits: 2 });

/** Imbal hasil harian per tanggal (tanggal = hari sesudahnya). */
function imbal(rows: Bar[]): Map<string, number> {
    const m = new Map<string, number>();
    for (let i = 1; i < rows.length; i++) if (rows[i - 1].c > 0 && rows[i].c > 0) m.set(rows[i].t, rows[i].c / rows[i - 1].c - 1);
    return m;
}

export function hitungRisk(posisi: PosisiXR[], kas: number, sektorDari: (s: string) => string, seri: Map<string, Bar[]>, spy: Bar[], HARI = 126) {
    const pos = posisi.filter((p) => (p.nilai || 0) > 0);
    const nilaiSaham = pos.reduce((a, p) => a + (p.nilai || 0), 0);
    const total = nilaiSaham + Math.max(0, kas);
    if (!pos.length || total <= 0) return null;

    // Tanggal bersama (SPY sebagai acuan), maksimal ±6 bulan bursa terakhir.
    const rSpy = imbal(spy);
    const rPos = new Map(pos.map((p) => [p.symbol, imbal(seri.get(p.symbol) || [])]));
    const tanggal = [...rSpy.keys()].sort().slice(-HARI).filter((t) => pos.every((p) => rPos.get(p.symbol)!.has(t) || (seri.get(p.symbol) || []).length < 30));
    const cukup = tanggal.length >= 40;
    const x = tanggal.map((t) => rSpy.get(t)!);
    const varSpy = cukup ? kov(x, x) : 0;

    const baris = pos.map((p) => {
        const r = rPos.get(p.symbol)!;
        const ada = cukup && (seri.get(p.symbol) || []).length >= 30;
        const y = ada ? tanggal.map((t) => r.get(t) ?? 0) : [];
        const beta = ada && varSpy > 0 ? kov(y, x) / varSpy : null;
        const vol = ada ? sd(y) * Math.sqrt(252) * 100 : null;
        return { symbol: p.symbol, sektor: sektorDari(p.symbol) || 'Lainnya', nilai: r2(p.nilai || 0), bobot: r2(((p.nilai || 0) / total) * 100), beta: beta != null ? r2(beta) : null, volTahunan: vol != null ? r2(vol) : null, _y: y };
    });

    // Porsi per sektor (+ kas).
    const sek = new Map<string, { nilai: number; saham: string[] }>();
    for (const b of baris) { const e = sek.get(b.sektor) || { nilai: 0, saham: [] }; e.nilai += b.nilai; e.saham.push(b.symbol); sek.set(b.sektor, e); }
    const sektor = [...sek.entries()].map(([nama, e]) => ({ nama, bobot: r2((e.nilai / total) * 100), saham: e.saham })).sort((a, b) => b.bobot - a.bobot);
    const kasPct = r2((Math.max(0, kas) / total) * 100);

    // Pasangan yang bergerak bareng (korelasi harian).
    const pasangan: Array<{ a: string; b: string; kor: number }> = [];
    for (let i = 0; i < baris.length; i++) for (let j = i + 1; j < baris.length; j++) {
        const A = baris[i], B = baris[j]; if (!A._y.length || !B._y.length) continue;
        const k = kov(A._y, B._y) / Math.max(1e-12, sd(A._y) * sd(B._y));
        pasangan.push({ a: A.symbol, b: B.symbol, kor: r2(k) });
    }
    pasangan.sort((p, q) => q.kor - p.kor);

    // Beta portofolio (kas beta 0) & simulasi S&P turun 10%.
    const adaBeta = baris.filter((b) => b.beta != null);
    const betaPorto = adaBeta.length ? r2(adaBeta.reduce((a, b) => a + (b.bobot / 100) * b.beta!, 0)) : null;
    const skenario = [-5, -10, -20].map((turun) => {
        const per = baris.map((b) => ({ symbol: b.symbol, dampak: b.beta != null ? r2(b.nilai * b.beta * turun / 100) : null }));
        const tot = per.reduce((a, p) => a + (p.dampak || 0), 0);
        return { spy: turun, dampak: r2(tot), dampakPct: r2((tot / total) * 100), terberat: per.filter((p) => p.dampak != null).sort((a, b) => a.dampak! - b.dampak!).slice(0, 3) };
    });

    // Naik-turun wajar: simpangan harian portofolio (bobot sekarang) → per bulan; hari terburuk dalam periode.
    let volBulan: number | null = null, hariTerburuk: { t: string; pct: number } | null = null;
    if (cukup && baris.every((b) => b._y.length)) {
        const rp = tanggal.map((_, i) => baris.reduce((a, b) => a + (b.bobot / 100) * b._y[i], 0));
        volBulan = r2(sd(rp) * Math.sqrt(21) * 100);
        let im = 0; rp.forEach((v, i) => { if (v < rp[im]) im = i; });
        if (rp[im] < 0) hariTerburuk = { t: tanggal[im], pct: r2(rp[im] * 100) };
    }

    // Diversifikasi: "setara berapa saham dengan bobot sama".
    const wS = baris.map((b) => b.nilai / nilaiSaham);
    const efektif = r2(1 / wS.reduce((a, w) => a + w * w, 0));

    // Catatan bahasa awam.
    const catatan: Array<{ tingkat: 'awas' | 'info' | 'baik'; teks: string }> = [];
    const besar = baris.filter((b) => b.bobot >= 25).sort((a, b) => b.bobot - a.bobot);
    for (const b of besar) catatan.push({ tingkat: 'awas', teks: `${b.symbol} sendirian ${f1(b.bobot)}% dari portofolio. Kalau saham ini jatuh 20%, total portofolio ikut turun ±${f1(b.bobot * 0.2)}%.` });
    if (sektor[0] && sektor[0].bobot >= 40) catatan.push({ tingkat: 'awas', teks: `${f1(sektor[0].bobot)}% portofolio menumpuk di sektor ${sektor[0].nama}. Kabar buruk untuk sektor itu akan memukul hampir semua posisi sekaligus.` });
    const bareng = pasangan.filter((p) => p.kor >= 0.7);
    if (bareng.length) catatan.push({ tingkat: 'info', teks: `${bareng.slice(0, 3).map((p) => `${p.a} & ${p.b}`).join(', ')} biasanya bergerak bareng (korelasi ≥ 0,7) — terlihat beragam, tapi efeknya mirip memegang satu saham yang lebih besar.` });
    if (betaPorto != null) catatan.push({ tingkat: betaPorto >= 1.3 ? 'awas' : betaPorto <= 0.8 ? 'baik' : 'info', teks: betaPorto >= 1.3 ? `Portofolio ini lebih liar dari pasar: tiap S&P bergerak 1%, portofolio rata-rata bergerak ±${f2(betaPorto)}%.` : betaPorto <= 0.8 ? `Portofolio ini lebih tenang dari pasar (beta ${f2(betaPorto)}): saat S&P turun 1%, rata-rata hanya turun ±${f2(betaPorto)}%.` : `Gerak portofolio kira-kira sejalan dengan pasar (beta ${f2(betaPorto)}).` });
    if (pos.length >= 3 && efektif < pos.length * 0.6) catatan.push({ tingkat: 'info', teks: `Walau ada ${pos.length} saham, bobotnya timpang — efeknya setara memegang ±${f1(efektif)} saham dengan porsi sama.` });
    if (!catatan.some((c) => c.tingkat === 'awas') && pos.length >= 4) catatan.push({ tingkat: 'baik', teks: 'Tidak ada saham atau sektor yang porsinya berlebihan.' });

    return {
        total: r2(total), nilaiSaham: r2(nilaiSaham), kasPct, betaPorto, volBulan, hariTerburuk, efektif, jumlah: pos.length,
        periodeHari: tanggal.length, cukupData: cukup,
        posisi: baris.map(({ _y, ...b }) => b).sort((a, b) => b.bobot - a.bobot),
        sektor, pasangan: pasangan.slice(0, 12), skenario, catatan,
    };
}
