/**
 * Uji aturan (dijalankan di GitHub Actions, bukan di VPS): apakah usulan aturan baru benar-benar memperbaiki hasil
 * sinyal "Layak masuk"? Setiap hari bursa dihitung HANYA dari data sampai hari itu (tanpa mengintip masa depan),
 * lalu tiap sinyal disimulasikan: keluar saat stop / target ★ tersentuh, atau ditutup setelah H hari bursa.
 * Biaya 0,1% per sisi. Satu saham hanya boleh punya satu posisi berjalan (sinyal berturut-turut tidak dihitung dobel).
 * Hasil dibagi 2 periode supaya kelihatan apakah perbaikannya konsisten, bukan kebetulan satu periode.
 */
import fs from 'fs';
import { analisis } from './kantor/screener';
import { ekstra, proyeksi, skorTeknikal, skorWhales, gabung, type Proyeksi } from './kantor/skor';
import { cekDiskon } from './kantor/diskon';
import { hargaPanjang, type Bar } from './kantor/harga';

const SEMESTA = (process.env.SEMESTA || 'AAPL,MSFT,NVDA,AMZN,GOOGL,META,TSLA,AVGO,AMD,NFLX,ADBE,CRM,ORCL,INTC,QCOM,TXN,MU,AMAT,LRCX,KLAC,MRVL,PANW,CRWD,SNOW,PLTR,SHOP,UBER,ABNB,PYPL,SQ,COIN,HOOD,SOFI,AFRM,ROKU,DKNG,RBLX,U,NET,DDOG,ZS,MDB,TEAM,NOW,INTU,ISRG,JPM,BAC,WFC,GS,MS,C,SCHW,AXP,V,MA,BRK-B,UNH,LLY,JNJ,PFE,MRK,ABBV,TMO,DHR,AMGN,GILD,VRTX,REGN,MRNA,CVS,XOM,CVX,COP,SLB,OXY,DVN,HAL,MPC,CAT,DE,BA,GE,HON,LMT,RTX,UPS,FDX,UNP,WMT,COST,HD,LOW,TGT,NKE,SBUX,MCD,KO,PEP,PG,DIS,CMCSA,T,VZ,TMUS,F,GM,RIVN,LCID,NIO,SMCI,ARM,ON,ENPH,FSLR,CCL,AAL,DAL,UAL,MARA').split(',');
const BIAYA = 0.001;

interface Ctx {
    t: string; harga: number; rsi: number | null; label: string; cmf: number; obv: number; volX: number; atrPct: number;
    m1w: number; m1m: number; m3m: number; prDasar: Proyeksi | null; prAtr: Proyeksi | null; prAtr2: Proyeksi | null;
    pantul: string | null; i: number;
}
type Varian = { id: string; ket: string; jenis: 'trend' | 'reversal'; pr: 'prDasar' | 'prAtr' | 'prAtr2'; lolos: (x: Ctx) => boolean };

const naikL = (l: string) => l === 'Beli' || l === 'Beli kuat';
const harapanTerbaik = (p: Proyeksi | null) => (p && p.target.length ? Math.max(...p.target.map((t) => t.harapan ?? -99)) : null);
const bintang = (p: Proyeksi | null) => (p ? p.target.find((t) => t.nama === p.terbaik) || null : null);
// Putusan "Layak masuk" versi sekarang (bagian teknikal & aliran dana yang bisa direka ulang dari harga lampau).
const dasarTrend = (x: Ctx, p: Proyeksi | null) => naikL(x.label) && !(x.rsi != null && x.rsi >= 75) && (harapanTerbaik(p) ?? -1) >= 0;
const dasarRev = (x: Ctx) => x.pantul === 'balik' && !(x.rsi != null && x.rsi >= 75);

const VARIAN: Varian[] = [
    { id: 'T0', ket: 'Sekarang (dasar)', jenis: 'trend', pr: 'prDasar', lolos: (x) => dasarTrend(x, x.prDasar) },
    { id: 'T1', ket: 'Stop 1,5×ATR, maks −6%', jenis: 'trend', pr: 'prAtr', lolos: (x) => dasarTrend(x, x.prAtr) },
    { id: 'T2', ket: 'Stop 2×ATR, maks −8%', jenis: 'trend', pr: 'prAtr2', lolos: (x) => dasarTrend(x, x.prAtr2) },
    { id: 'T3', ket: 'Wajib R:R target ★ ≥ 1', jenis: 'trend', pr: 'prDasar', lolos: (x) => dasarTrend(x, x.prDasar) && (bintang(x.prDasar)?.rr ?? 0) >= 1 },
    { id: 'T4', ket: 'RSI ≥ 70 ditahan (bukan 75)', jenis: 'trend', pr: 'prDasar', lolos: (x) => dasarTrend(x, x.prDasar) && !(x.rsi != null && x.rsi >= 70) },
    { id: 'T5', ket: 'Blokir distribusi (CMF < −0,05 & OBV turun)', jenis: 'trend', pr: 'prDasar', lolos: (x) => dasarTrend(x, x.prDasar) && !(x.cmf < -0.05 && x.obv < 0) },
    { id: 'T6', ket: 'Volume tipis (< 0,7×) ditahan', jenis: 'trend', pr: 'prDasar', lolos: (x) => dasarTrend(x, x.prDasar) && x.volX >= 0.7 },
    { id: 'T7', ket: 'Hanya akumulasi (CMF ≥ 0,10 & OBV naik)', jenis: 'trend', pr: 'prDasar', lolos: (x) => dasarTrend(x, x.prDasar) && x.cmf >= 0.1 && x.obv > 0 },
    { id: 'R0', ket: 'Reversal sekarang (dasar)', jenis: 'reversal', pr: 'prDasar', lolos: (x) => dasarRev(x) },
    { id: 'R1', ket: 'Reversal + dana masuk (CMF > 0 & OBV naik)', jenis: 'reversal', pr: 'prDasar', lolos: (x) => dasarRev(x) && x.cmf > 0 && x.obv > 0 },
    { id: 'R2', ket: 'Reversal tanpa pisau jatuh (1mg,1bl,3bl turun & dana keluar)', jenis: 'reversal', pr: 'prDasar', lolos: (x) => dasarRev(x) && !(x.m1w < 0 && x.m1m < 0 && x.m3m < 0 && x.cmf < 0 && x.obv < 0) },
    { id: 'R3', ket: 'Reversal + stop 1,5×ATR maks −6%', jenis: 'reversal', pr: 'prAtr', lolos: (x) => dasarRev(x) },
    { id: 'R4', ket: 'Reversal + volume ≥ 0,7×', jenis: 'reversal', pr: 'prDasar', lolos: (x) => dasarRev(x) && x.volX >= 0.7 },
];

interface Trade { pct: number; t: string; sebab: 'target' | 'stop' | 'waktu' }
function jalankan(bar: Bar[], i: number, p: Proyeksi, H: number): Trade | null {
    const tg = bintang(p); if (!tg) return null;
    const masuk = bar[i].c, up = tg.harga, dn = p.stop.harga;
    for (let k = i + 1; k <= Math.min(bar.length - 1, i + H); k++) {
        if (bar[k].o <= dn) return { pct: bar[k].o / masuk - 1 - 2 * BIAYA, t: bar[i].t, sebab: 'stop' };   // celah turun saat buka
        if (bar[k].l <= dn) return { pct: dn / masuk - 1 - 2 * BIAYA, t: bar[i].t, sebab: 'stop' };          // stop dulu bila sehari kena dua-duanya (konservatif)
        if (bar[k].h >= up) return { pct: Math.max(up, bar[k].o) / masuk - 1 - 2 * BIAYA, t: bar[i].t, sebab: 'target' };
    }
    const akhir = Math.min(bar.length - 1, i + H);
    if (akhir <= i) return null;
    return { pct: bar[akhir].c / masuk - 1 - 2 * BIAYA, t: bar[i].t, sebab: 'waktu' };
}

function ringkas(xs: Trade[]) {
    if (!xs.length) return { n: 0, menang: 0, rata: 0, median: 0, p10: 0, rataRugi: 0, rataUntung: 0, stopPct: 0 };
    const p = xs.map((x) => x.pct * 100).sort((a, b) => a - b);
    const m = p.filter((x) => x > 0), r = p.filter((x) => x <= 0);
    return {
        n: xs.length, menang: +(m.length / p.length * 100).toFixed(1), rata: +(p.reduce((a, b) => a + b, 0) / p.length).toFixed(3),
        median: +p[Math.floor(p.length / 2)].toFixed(2), p10: +p[Math.floor(p.length * 0.1)].toFixed(2),
        rataUntung: m.length ? +(m.reduce((a, b) => a + b, 0) / m.length).toFixed(2) : 0, rataRugi: r.length ? +(r.reduce((a, b) => a + b, 0) / r.length).toFixed(2) : 0,
        stopPct: +(xs.filter((x) => x.sebab === 'stop').length / xs.length * 100).toFixed(1),
    };
}

/** Hanya untuk uji asap lokal (MOCK=1): jalur harga acak. */
function acakBar(s: string, n: number): Bar[] {
    let x = [...s].reduce((a, ch) => a * 31 + ch.charCodeAt(0), 7) >>> 0; const r = () => ((x = (x * 1103515245 + 12345) >>> 0) / 4294967296);
    let p = 100; const out: Bar[] = [];
    for (let i = 0; i < n; i++) { const o = p; p = Math.max(1, p * (1 + (r() - 0.49) * 0.04)); const hi = Math.max(o, p) * (1 + r() * 0.01), lo = Math.min(o, p) * (1 - r() * 0.01); out.push({ t: new Date(Date.UTC(2021, 0, 1) + i * 86400_000).toISOString().slice(0, 10), o, h: hi, l: lo, c: p, v: 1e6 * (0.5 + r()) }); }
    return out;
}

async function main() {
    const HS = (process.env.HS || '5,20').split(',').map(Number);
    const tahun = Number(process.env.TAHUN || 4);
    const hasil: Record<string, Record<string, Trade[]>> = {};
    for (const H of HS) { hasil[H] = {}; for (const v of VARIAN) hasil[H][v.id] = []; }
    let ok = 0; const gagal: string[] = [];
    for (const s of SEMESTA) {
        let bar: Bar[];
        try { bar = process.env.MOCK ? acakBar(s, Math.round((tahun + 1.2) * 252)) : await hargaPanjang(s, tahun + 1.2); } catch (e: any) { gagal.push(`${s}: ${e?.message || e}`); continue; }
        if (bar.length < 500) { gagal.push(`${s}: data pendek`); continue; }
        ok++;
        const o = bar.map((x) => x.o), h = bar.map((x) => x.h), l = bar.map((x) => x.l), c = bar.map((x) => x.c), v = bar.map((x) => x.v);
        const mulai = Math.max(260, bar.length - Math.round(tahun * 252));
        for (const H of HS) {
            const sibuk: Record<string, number> = {}; // id varian → indeks bar terakhir posisi berjalan
            for (let t = mulai; t < bar.length - 1; t++) {
                const cs = c.slice(0, t + 1), vs = v.slice(0, t + 1), hs = h.slice(0, t + 1), ls = l.slice(0, t + 1), os = o.slice(0, t + 1);
                const a = analisis(cs, vs);
                const x = ekstra(os, hs, ls, cs, vs, a.ma50, a.ma200, true);
                const b: any = { harga: c[t], sinyal: a.sinyal, rsi: a.rsi, ma50: a.ma50, ma200: a.ma200, chg1m: a.chg1m, chg1d: a.chg1d, volX: a.volX, x };
                const prR = proyeksi(hs, ls, cs, x.atr, H, true);
                const tek = skorTeknikal(b, H, prR);
                const wh = skorWhales(b, x, undefined, 0);
                const g = gabung({ teknikal: tek, whales: wh }, H);
                const pan = cekDiskon(b, null);
                const calonTrend = naikL(g.label), calonRev = pan?.tahap === 'balik';
                if (!calonTrend && !calonRev) continue;
                const butuh = (k: Varian['pr']) => VARIAN.some((vr) => vr.pr === k && (vr.jenis === 'trend' ? calonTrend : calonRev));
                const ctx: Ctx = {
                    t: bar[t].t, harga: c[t], rsi: a.rsi, label: g.label, cmf: x.cmf, obv: x.obv, volX: a.volX ?? 1, atrPct: x.atr / c[t] * 100,
                    m1w: c[t] / c[Math.max(0, t - 5)] - 1, m1m: c[t] / c[Math.max(0, t - 21)] - 1, m3m: c[t] / c[Math.max(0, t - 63)] - 1,
                    prDasar: proyeksi(hs, ls, cs, x.atr, H), prAtr: butuh('prAtr') ? proyeksi(hs, ls, cs, x.atr, H, false, { k: 1.5, cap: 0.06 }) : null,
                    prAtr2: butuh('prAtr2') ? proyeksi(hs, ls, cs, x.atr, H, false, { k: 2, cap: 0.08 }) : null, pantul: pan?.tahap || null, i: t,
                };
                for (const vr of VARIAN) {
                    if ((sibuk[vr.id] ?? -1) >= t) continue;
                    if (vr.jenis === 'trend' ? !calonTrend : !calonRev) continue;
                    if (!vr.lolos(ctx)) continue;
                    const p = ctx[vr.pr]; if (!p) continue;
                    if (t + 1 >= bar.length) continue;
                    const tr = jalankan(bar, t, p, H); if (!tr) continue;
                    hasil[H][vr.id].push(tr);
                    // posisi dianggap berjalan sampai keluar (paling lama H hari)
                    let k = t + 1; const tg = bintang(p)!;
                    for (; k <= Math.min(bar.length - 1, t + H); k++) if (bar[k].l <= p.stop.harga || bar[k].h >= tg.harga) break;
                    sibuk[vr.id] = k;
                }
            }
        }
        console.log(`${s} selesai (${ok} saham)`);
    }
    // Ringkasan: total & 2 periode.
    const out: any = { saham: ok, gagal, tahun, biayaPerSisi: BIAYA, hasil: {} as any };
    for (const H of HS) {
        out.hasil[H] = {};
        const semua = Object.values(hasil[H]).flat().map((x) => x.t).sort();
        const tengah = semua[Math.floor(semua.length / 2)] || '';
        for (const vr of VARIAN) {
            const xs = hasil[H][vr.id];
            out.hasil[H][vr.id] = { ket: vr.ket, jenis: vr.jenis, total: ringkas(xs), awal: ringkas(xs.filter((x) => x.t < tengah)), akhir: ringkas(xs.filter((x) => x.t >= tengah)), batasPeriode: tengah };
        }
    }
    fs.writeFileSync('hasil-uji-aturan.json', JSON.stringify(out, null, 2));
    // Tabel singkat
    const baris: string[] = [];
    for (const H of HS) {
        baris.push(`\n## H = ${H} hari bursa`, '| Varian | Ket | n | Menang % | Rata bersih % | Median % | P10 % | Rata untung | Rata rugi | Kena stop % | Rata periode awal | Rata periode akhir |', '|---|---|---|---|---|---|---|---|---|---|---|---|');
        for (const vr of VARIAN) { const r = out.hasil[H][vr.id]; baris.push(`| ${vr.id} | ${vr.ket} | ${r.total.n} | ${r.total.menang} | ${r.total.rata} | ${r.total.median} | ${r.total.p10} | ${r.total.rataUntung} | ${r.total.rataRugi} | ${r.total.stopPct} | ${r.awal.rata} (${r.awal.n}) | ${r.akhir.rata} (${r.akhir.n}) |`); }
    }
    fs.writeFileSync('hasil-uji-aturan.md', `# Uji aturan · ${ok} saham · ${tahun} tahun\n${baris.join('\n')}\n\nGagal: ${gagal.join('; ')}\n`);
    console.log(baris.join('\n'));
}
main().catch((e) => { console.error(e); process.exit(1); });
