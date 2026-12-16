/**
 * Uji mundur (backtest) di thread terpisah, supaya server utama tetap lancar menjawab halaman lain
 * selama ±20–40 menit perhitungan ±500 saham. Status dikirim ke thread utama tiap detik.
 * jenis 'verdict' = kalibrasi mingguan verdict per industri (AS atau IDX).
 */
import { parentPort, workerData } from 'worker_threads';
import { ujiMundur, type StatusUji } from './kantor/ujimundur';
import { jalankanKalibrasi } from './kantor/verdictJalan';

const st: StatusUji = { jalan: true, progres: 'memulai…', mulai: Date.now(), selesai: 0, galat: '' };
const kirim = (akhir?: { ok: boolean; galat?: string; info?: any }) => parentPort?.postMessage({ st: { ...st }, akhir });
const t = setInterval(() => kirim(), 1000);
const kerja: Promise<any> = workerData.jenis === 'verdict'
    ? jalankanKalibrasi(workerData.dataDir, workerData.pasar, workerData.simbol || [], (p) => { st.progres = p; }).then((h) => ({ diterima: h.diterima, alasan: h.alasan, v: h.versi.v }))
    : ujiMundur(workerData.daftar as string[], workerData.file as string, st, undefined, undefined, workerData.kelompok || {});
kerja.then((info) => { clearInterval(t); kirim({ ok: true, info }); })
    .catch((e: any) => { clearInterval(t); kirim({ ok: false, galat: String(e?.message || e) }); });
