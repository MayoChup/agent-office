/**
 * Pengumpul data saham IDX (dijalankan di laptop Pak Rico, internet rumah).
 * Server kantor diblokir Yahoo (429) & situs IDX (403); dari laptop biasanya lolos.
 * Hanya MEMBACA data pasar publik: harga harian (Yahoo .JK), laporan keuangan tahunan (Yahoo),
 * dan ringkasan perdagangan harian IDX (beli/jual asing). Tidak ada login, tidak ada data pribadi.
 * Kalau sebuah sumber menolak, berhenti mencoba sumber itu (tidak memaksa / tidak mengakali pemblokiran).
 */
import fs from 'fs';
import os from 'os';
import path from 'path';

export interface AlatIdx {
    log: (...x: any[]) => void;
    kabar: (persen: number, langkah: string) => Promise<boolean>; // true = dibatalkan
    unggahBerkas: (nama: string, file: string) => Promise<void>;
}
export interface TugasIdx { penuh: string[]; baru: string[]; fundamental: string[]; asing: string[]; target?: string }

const UA = process.platform === 'win32' ? 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
    : process.platform === 'darwin' ? 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
        : 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const tidur = (ms: number) => new Promise((r) => setTimeout(r, ms));
const FUND = ['annualNetIncome', 'annualNetIncomeCommonStockholders', 'annualTotalRevenue', 'annualOperatingRevenue', 'annualStockholdersEquity', 'annualTotalAssets',
    'annualTotalLiabilitiesNetMinorityInterest', 'annualOrdinarySharesNumber', 'annualShareIssued', 'quarterlyStockholdersEquity', 'quarterlyTotalAssets',
    'quarterlyTotalLiabilitiesNetMinorityInterest', 'quarterlyOrdinarySharesNumber'];

async function ambil(url: string, headers: Record<string, string> = {}): Promise<{ status: number; teks: string }> {
    const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json, text/plain, */*', 'Accept-Language': 'id-ID,id;q=0.9,en;q=0.8', ...headers }, signal: AbortSignal.timeout(25_000) });
    return { status: r.status, teks: await r.text() };
}
/** Yahoo dengan jeda sopan; 429 → tunggu lalu coba lagi (maks 3×). */
async function yahoo(pathQ: string): Promise<any> {
    for (let i = 0; i < 3; i++) {
        for (const host of ['query1', 'query2']) {
            const j = await ambil(`https://${host}.finance.yahoo.com${pathQ}`);
            if (j.status === 200) return JSON.parse(j.teks);
            if (j.status === 404) throw new Error('tidak ditemukan');
            if (j.status !== 429) throw new Error(`Yahoo HTTP ${j.status}`);
        }
        await tidur(20_000 * (i + 1));
    }
    throw new Error('Yahoo membatasi permintaan (HTTP 429)');
}

function barisChart(r: any) {
    const q = r?.indicators?.quote?.[0] || {}, off = Number(r?.meta?.gmtoffset) || 7 * 3600;
    const rows = (r?.timestamp || []).map((t: number, i: number) => ({ t: new Date((t + off) * 1000).toISOString().slice(0, 10), o: q.open?.[i], h: q.high?.[i], l: q.low?.[i], c: q.close?.[i], v: q.volume?.[i] || 0 }))
        .filter((x: any) => [x.o, x.h, x.l, x.c].every((y) => Number.isFinite(y) && y > 0));
    return { nama: String(r?.meta?.longName || r?.meta?.shortName || ''), rows };
}

export async function kumpulIdx(a: AlatIdx, d: TugasIdx): Promise<any> {
    const hasil: any = { harga: {}, fund: {}, asing: {}, galat: [] as string[] };
    const total = d.penuh.length + d.baru.length + d.fundamental.length + d.asing.length || 1;
    let n = 0, yahooMati = false;
    const maju = async (langkah: string) => { n++; if (n % 5 === 1 || n === total) return a.kabar(Math.min(95, Math.round((n / total) * 95)), langkah); return false; };

    // 1. Harga harian (10 tahun untuk saham baru, 3 bulan untuk pembaruan).
    for (const [daftar, rentang] of [[d.penuh, '10y'], [d.baru, '3mo']] as const) {
        for (const sim of daftar) {
            if (await maju(`Harga ${sim.replace('.JK', '')}`)) return hasil;
            if (yahooMati) continue;
            try {
                const j = await yahoo(`/v8/finance/chart/${encodeURIComponent(sim)}?range=${rentang}&interval=1d&events=div%7Csplit`);
                const r = j?.chart?.result?.[0]; if (r) hasil.harga[sim] = barisChart(r);
            } catch (e: any) {
                const m = String(e?.message || e); if (/429/.test(m)) { yahooMati = true; hasil.galat.push(`Harga: ${m}`); } else hasil.galat.push(`${sim}: ${m}`);
            }
            await tidur(500);
        }
    }
    // 2. Laporan keuangan tahunan & kuartal terakhir.
    const p2 = Math.floor(Date.now() / 1000), p1 = p2 - 6 * 365 * 86400;
    for (const kode of d.fundamental) {
        if (await maju(`Laporan keuangan ${kode}`)) return hasil;
        if (yahooMati) continue;
        try {
            const j = await yahoo(`/ws/fundamentals-timeseries/v1/finance/timeseries/${encodeURIComponent(`${kode}.JK`)}?type=${FUND.join(',')}&period1=${p1}&period2=${p2}`);
            const seri: Record<string, Array<{ t: string; v: number }>> = {};
            for (const x of j?.timeseries?.result || []) {
                const tipe = x?.meta?.type?.[0]; const arr = tipe ? x[tipe] : null;
                if (!tipe || !Array.isArray(arr)) continue;
                const v = arr.filter((y: any) => y && Number.isFinite(y?.reportedValue?.raw)).map((y: any) => ({ t: String(y.asOfDate), v: Number(y.reportedValue.raw) }));
                if (v.length) seri[tipe] = v;
            }
            if (Object.keys(seri).length) hasil.fund[kode] = seri;
        } catch (e: any) { const m = String(e?.message || e); if (/429/.test(m)) { yahooMati = true; hasil.galat.push(`Laporan keuangan: ${m}`); } }
        await tidur(500);
    }
    // 3. Ringkasan harian IDX (beli/jual asing). Ditolak (403 / halaman pemeriksaan) → berhenti, dicoba lagi tugas berikutnya.
    for (const tgl of d.asing) {
        if (await maju(`Aliran asing ${tgl}`)) return hasil;
        try {
            const j = await ambil(`https://www.idx.co.id/primary/TradingSummary/GetStockSummary?length=9999&start=0&date=${tgl}`, { Referer: 'https://www.idx.co.id/id/data-pasar/ringkasan-perdagangan/ringkasan-saham/' });
            if (j.status !== 200 || !/^\s*[{[]/.test(j.teks)) { hasil.asingGagal = `Situs IDX menolak (HTTP ${j.status}) — aliran asing dicoba lagi lain kali`; break; }
            const data: any[] = JSON.parse(j.teks)?.data || [];
            const isi: Record<string, [number, number]> = {};
            for (const x of data) {
                const kode = String(x.StockCode || x.Code || '').toUpperCase();
                const kb = Object.keys(x).find((k) => /^foreign\s*buy$/i.test(k)), kj = Object.keys(x).find((k) => /^foreign\s*sell$/i.test(k));
                if (/^[A-Z0-9]{4}$/.test(kode) && kb && kj) isi[kode] = [Number(x[kb]) || 0, Number(x[kj]) || 0];
            }
            hasil.asing[tgl] = isi; // kosong = hari libur bursa
        } catch (e: any) { hasil.asingGagal = `Situs IDX tidak bisa dihubungi (${String(e?.message || e).slice(0, 80)})`; break; }
        await tidur(1500);
    }
    await a.kabar(97, 'Mengirim data ke kantor');
    const f = path.join(os.tmpdir(), `kantor-idx-${Date.now()}.json`);
    fs.writeFileSync(f, JSON.stringify(hasil));
    try { await a.unggahBerkas('idx.json', f); } finally { try { fs.rmSync(f, { force: true }); } catch { /* */ } }
    a.log(`Data IDX: ${Object.keys(hasil.harga).length} harga, ${Object.keys(hasil.fund).length} laporan, ${Object.keys(hasil.asing).length} hari asing`);
    return { harga: Object.keys(hasil.harga).length, fund: Object.keys(hasil.fund).length, asing: Object.keys(hasil.asing).length };
}

/**
 * Harga harian saham AS dari laptop — dipakai kantor HANYA saat server sedang diblokir sumber harga (Yahoo 429, dll.).
 * Sama sopannya dengan pengumpul IDX: jeda antarpermintaan, berhenti kalau Yahoo menolak.
 */
export async function kumpulHargaUs(a: AlatIdx, d: { simbol: string[]; rentang?: string }): Promise<any> {
    const daftar = (d.simbol || []).filter((s) => /^[\^A-Z0-9.\-]{1,12}$/.test(s)).slice(0, 2000);
    const rentang = /^(3mo|6mo|1y|2y)$/.test(d.rentang || '') ? d.rentang! : '1y';
    const hasil: any = { harga: {}, galat: [] as string[] };
    let n = 0;
    for (const sim of daftar) {
        n++;
        if (n % 10 === 1 && await a.kabar(Math.min(95, Math.round((n / daftar.length) * 95)), `Harga ${sim}`)) break;
        try {
            const j = await yahoo(`/v8/finance/chart/${encodeURIComponent(sim)}?range=${rentang}&interval=1d&events=div%7Csplit`);
            const r = j?.chart?.result?.[0]; if (r) hasil.harga[sim] = barisChart(r);
        } catch (e: any) {
            const m = String(e?.message || e); hasil.galat.push(`${sim}: ${m}`);
            if (/429/.test(m)) break; // Yahoo juga membatasi laptop: berhenti, kirim yang sudah terkumpul
        }
        await tidur(350);
    }
    const f = path.join(os.tmpdir(), `harga-us-${Date.now()}.json`);
    fs.writeFileSync(f, JSON.stringify(hasil));
    try { await a.unggahBerkas('harga.json', f); } finally { try { fs.rmSync(f, { force: true }); } catch { /* */ } }
    return { simbol: Object.keys(hasil.harga).length, galat: hasil.galat.slice(0, 5) };
}
