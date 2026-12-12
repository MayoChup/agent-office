/** Kabar "pekerjaan berat sedang jalan di VPS" (mis. render video cadangan), supaya fitur lain bisa mengalah dulu. */
import { EventEmitter } from 'events';

export const bebanBerat = new EventEmitter();
let jalan = 0;
export function mulaiBerat(nama: string) { jalan++; bebanBerat.emit('mulai', nama); }
export function selesaiBerat(nama: string) { jalan = Math.max(0, jalan - 1); if (!jalan) bebanBerat.emit('selesai', nama); }
export const adaBeban = () => jalan > 0;
