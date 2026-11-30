import React, { useState } from 'react';
import { useApi } from '../../kantor/api';
import { Info } from './InfoI';

type Tingkat = 'aman' | 'waspada' | 'keluar';
interface Tanda { kode: string; tingkat: Tingkat; judul: string; teks: string }
interface ExitPosisi { symbol: string; tingkat: Tingkat; tanda: Tanda[]; ringkas: string; labelBeli: string | null; labelKini: string | null }
const INFO = 'Sinyal exit = tanda untuk saham yang sedang Bapak pegang:\n• Alasan beli hilang: skor saat beli Kuat/Sangat kuat, sekarang Lemah → pertimbangkan keluar.\n• Skor melemah, laporan laba ≤3 hari, ambil untung sebagian (harga sangat panas), hampir kena stop, lewat masa pegang → waspada.\n• Hijau = aman, termasuk info stop otomatis (naik ke harga beli di 70% jalan ke target, lalu ikut naik mengikuti harga).\n\nTanda keluar/waspada baru juga dikabarkan AI Trading lewat chat (sekali per tanda). Hanya kabar — keputusan jual tetap di Bapak.';
const NAMA: Record<Tingkat, string> = { aman: 'Pegang', waspada: 'Waspada', keluar: 'Pertimbangkan keluar' };

export function useExit() { return useApi<{ posisi: ExitPosisi[] }>('/api/kantor/posisi-exit', 300_000); }

/** Ringkasan di atas daftar posisi. */
export function RingkasExit() {
    const q = useExit(); const xs = q.data?.posisi || [];
    if (!xs.length) return null;
    const k = xs.filter((x) => x.tingkat === 'keluar'), w = xs.filter((x) => x.tingkat === 'waspada');
    return (
        <div className={`ex-ringkas ${k.length ? 'keluar' : w.length ? 'waspada' : 'aman'}`}>
            <b>Sinyal exit <Info judul="Sinyal exit" teks={INFO} /></b>
            <span>{k.length ? <><b className="down">{k.length} pertimbangkan keluar</b> ({k.map((x) => x.symbol).join(', ')}) · </> : null}{w.length ? <><b className="ex-k">{w.length} waspada</b> ({w.map((x) => x.symbol).join(', ')}) · </> : null}{xs.length - k.length - w.length} aman</span>
        </div>
    );
}

/** Baris sinyal exit di tiap kartu posisi (ketuk untuk rincian). */
export function BarisExit({ s }: { s: string }) {
    const q = useExit(); const e = q.data?.posisi.find((x) => x.symbol === s);
    const [buka, setBuka] = useState(false);
    if (!e) return null;
    return (
        <div className={`ex-baris ${e.tingkat}`}>
            <button onClick={() => setBuka(!buka)} aria-expanded={buka}>
                <span className="ex-chip"><i />{NAMA[e.tingkat]}</span>
                <span className="ex-teks">{e.ringkas}</span>
                <em aria-hidden>{buka ? '▴' : '▾'}</em>
            </button>
            {buka && <ul>{e.tanda.map((t) => <li key={t.kode} className={t.tingkat}><b>{t.judul}</b><span>{t.teks}</span></li>)}</ul>}
        </div>
    );
}
