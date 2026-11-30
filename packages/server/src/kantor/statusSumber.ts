/**
 * Status data: catatan berhasil/gagal tiap sumber data luar (SEC, Nasdaq, Yahoo, NY Fed, …).
 * Disimpan di memori + file kecil supaya tetap terlihat sesudah server dimulai ulang.
 */
import fs from 'fs';
import path from 'path';

export interface CatatanSumber { nama: string; ok: number; gagal: number; terakhirOk: number | null; terakhirGagal: number | null; pesan: string | null }
const data = new Map<string, CatatanSumber>();
let file = '';
let tulisTunda: NodeJS.Timeout | null = null;

export function mulaiStatusSumber(dataDir: string) {
    file = path.join(dataDir, 'status-sumber.json');
    try { for (const x of JSON.parse(fs.readFileSync(file, 'utf8')) as CatatanSumber[]) data.set(x.nama, x); } catch { /* kosong */ }
}
function simpanNanti() { if (!file || tulisTunda) return; tulisTunda = setTimeout(() => { tulisTunda = null; try { fs.writeFileSync(file, JSON.stringify([...data.values()])); } catch { /* */ } }, 5000); }
function ambil(nama: string) { let x = data.get(nama); if (!x) { x = { nama, ok: 0, gagal: 0, terakhirOk: null, terakhirGagal: null, pesan: null }; data.set(nama, x); } return x; }
export function sumberOk(nama: string) { const x = ambil(nama); x.ok++; x.terakhirOk = Date.now(); simpanNanti(); }
export function sumberGagal(nama: string, pesan: string) { const x = ambil(nama); x.gagal++; x.terakhirGagal = Date.now(); x.pesan = String(pesan).slice(0, 200); simpanNanti(); }
export function daftarSumber() { return [...data.values()]; }
