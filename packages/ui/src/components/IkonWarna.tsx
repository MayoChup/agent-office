import React from 'react';

/**
 * Ikon berwarna untuk "pintu masuk" fitur (Akses cepat & kartu sorotan). Sengaja hanya dipakai di sana:
 * menu, tab, tombol & label tetap memakai ikon garis polos (components/Ikon).
 * Gaya: bentuk membulat, 2–3 warna dengan kilap lembut, satu aksen kecil di pojok.
 */
export type NamaIkonWarna = 'trend' | 'reversal' | 'watchlist' | 'portofolio' | 'heatmap' | 'radar' | 'bandingkan' | 'riset' | 'alert' | 'recap' | 'catat' | 'struk' | 'anggaran' | 'ai' | 'mutasi' | 'pasar';

const BIRU = ['#7cb6ff', '#2f7bff'] as const, BIRU_TUA = ['#4d8dff', '#1d4fd8'] as const;
const EMAS = ['#ffe08a', '#f5a524'] as const, HIJAU = ['#7ef0a8', '#16a34a'] as const, MERAH = ['#ff9aa8', '#e11d48'] as const, UNGU = ['#c4b5fd', '#7c3aed'] as const;

function G({ id, c, arah = 'v' }: { id: string; c: readonly [string, string]; arah?: 'v' | 'd' }) {
    return <linearGradient id={id} x1="0" y1="0" x2={arah === 'd' ? '1' : '0'} y2="1"><stop offset="0" stopColor={c[0]} /><stop offset="1" stopColor={c[1]} /></linearGradient>;
}
/** Kilap lembut di bagian atas bentuk. */
const Kilap = ({ d }: { d: string }) => <path d={d} fill="#fff" opacity=".22" />;

function isi(n: NamaIkonWarna, u: string): React.ReactNode {
    const g = (k: string) => `url(#${u}${k})`;
    switch (n) {
        case 'trend': return <>
            <defs><G id={`${u}a`} c={BIRU} /><G id={`${u}b`} c={HIJAU} /></defs>
            <rect x="5" y="7" width="34" height="34" rx="10" fill={g('a')} />
            <Kilap d="M5 17c0-5.5 4.5-10 10-10h14c5.5 0 10 4.5 10 10v1H5z" />
            <path d="M12 31l7-7 5 4 8-9" fill="none" stroke="#fff" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M27 19h5v5" fill="none" stroke="#fff" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
            <circle cx="38" cy="38" r="7" fill={g('b')} stroke="#0e1115" strokeWidth="2" /><path d="M35 39l3-3 3 3" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </>;
        case 'reversal': return <>
            <defs><G id={`${u}a`} c={['#a78bfa', '#4d8dff']} arah="d" /><G id={`${u}b`} c={EMAS} /></defs>
            <rect x="5" y="7" width="34" height="34" rx="10" fill={g('a')} />
            <Kilap d="M5 17c0-5.5 4.5-10 10-10h14c5.5 0 10 4.5 10 10v1H5z" />
            <path d="M11 15c3 9 5 15 9 15s5-8 9-13" fill="none" stroke="#fff" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M24 16.5l5.5-.5.8 5.5" fill="none" stroke="#fff" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
            <circle cx="38" cy="38" r="7" fill={g('b')} stroke="#0e1115" strokeWidth="2" /><path d="M35.2 37.5a3 3 0 1 1 1 2.6M35 35.6v2.2h2.2" fill="none" stroke="#7a4a00" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </>;
        case 'watchlist': return <>
            <defs><G id={`${u}a`} c={EMAS} /><G id={`${u}b`} c={BIRU} /></defs>
            <path d="M22 5l5.2 10.6 11.6 1.7-8.4 8.2 2 11.6L22 31.6l-10.4 5.5 2-11.6-8.4-8.2 11.6-1.7z" fill={g('a')} stroke="#f59e0b" strokeWidth="1.5" strokeLinejoin="round" />
            <path d="M22 5l5.2 10.6 11.6 1.7-5 4.8C26 20 17 19 10 21l-4.2-3.7 11.6-1.7z" fill="#fff" opacity=".28" />
            <circle cx="37" cy="37" r="7.5" fill={g('b')} stroke="#0e1115" strokeWidth="2" />
            <path d="M34 39.5h6m-5-1v-2.5a2 2 0 0 1 4 0v2.5m-2.6 2.2h1.2" fill="none" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" />
        </>;
        case 'portofolio': return <>
            <defs><G id={`${u}a`} c={BIRU_TUA} /><G id={`${u}b`} c={EMAS} /></defs>
            <path d="M17 12v-2a3 3 0 0 1 3-3h6a3 3 0 0 1 3 3v2" fill="none" stroke="#9cc3ff" strokeWidth="3" />
            <rect x="5" y="12" width="34" height="25" rx="7" fill={g('a')} />
            <Kilap d="M5 19c0-3.9 3.1-7 7-7h20c3.9 0 7 3.1 7 7v3H5z" />
            <rect x="19" y="20" width="6" height="5" rx="1.5" fill="#cfe2ff" />
            <circle cx="37" cy="36" r="7.5" fill={g('b')} stroke="#0e1115" strokeWidth="2" />
            <path d="M37 32.5v7m-2-5.5h3a1.3 1.3 0 0 1 0 2.6h-2a1.3 1.3 0 0 0 0 2.6h3" fill="none" stroke="#7a4a00" strokeWidth="1.4" strokeLinecap="round" />
        </>;
        case 'heatmap': return <>
            <defs><G id={`${u}a`} c={HIJAU} /><G id={`${u}b`} c={BIRU} /><G id={`${u}c`} c={MERAH} /><G id={`${u}d`} c={['#a7f3d0', '#10b981']} /></defs>
            <rect x="5" y="6" width="20" height="18" rx="5" fill={g('a')} /><rect x="27" y="6" width="14" height="11" rx="4" fill={g('c')} />
            <rect x="27" y="19" width="14" height="20" rx="4" fill={g('b')} /><rect x="5" y="26" width="20" height="13" rx="4" fill={g('d')} />
            <path d="M5 11c0-2.8 2.2-5 5-5h10c2.8 0 5 2.2 5 5v1H5z" fill="#fff" opacity=".25" />
        </>;
        case 'radar': return <>
            <defs><G id={`${u}a`} c={BIRU} /><G id={`${u}b`} c={EMAS} /><radialGradient id={`${u}c`}><stop offset="0" stopColor="#9cc8ff" /><stop offset="1" stopColor="#2f7bff" /></radialGradient></defs>
            <circle cx="22" cy="24" r="17" fill={g('c')} />
            <circle cx="22" cy="24" r="11" fill="none" stroke="#fff" strokeOpacity=".45" strokeWidth="1.6" /><circle cx="22" cy="24" r="5" fill="none" stroke="#fff" strokeOpacity=".55" strokeWidth="1.6" />
            <path d="M22 24L35 13A17 17 0 0 1 39 24z" fill="#fff" opacity=".35" /><path d="M22 24L35 13" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" />
            <circle cx="31" cy="20" r="3.4" fill={g('b')} />
            <path d="M38 6a10 10 0 0 1 4 6M40.5 3a14 14 0 0 1 4.5 8" fill="none" stroke="#7cb6ff" strokeWidth="2" strokeLinecap="round" />
        </>;
        case 'bandingkan': return <>
            <defs><G id={`${u}a`} c={BIRU} /><G id={`${u}b`} c={EMAS} /></defs>
            <rect x="21" y="9" width="4" height="27" rx="2" fill={g('a')} /><rect x="13" y="35" width="20" height="5" rx="2.5" fill={g('a')} />
            <path d="M8 13h30" stroke={g('a')} strokeWidth="4" strokeLinecap="round" /><circle cx="23" cy="10" r="3.5" fill="#cfe2ff" />
            <path d="M3 27l6-13 6 13z" fill="none" stroke="#9cc3ff" strokeWidth="1.5" strokeLinejoin="round" /><path d="M31 27l6-13 6 13z" fill="none" stroke="#9cc3ff" strokeWidth="1.5" strokeLinejoin="round" />
            <path d="M2.5 27h13a6.5 6.5 0 0 1-13 0z" fill={g('b')} /><path d="M30.5 27h13a6.5 6.5 0 0 1-13 0z" fill={g('b')} />
        </>;
        case 'riset': return <>
            <defs><G id={`${u}a`} c={BIRU} /><G id={`${u}b`} c={HIJAU} /></defs>
            <rect x="6" y="26" width="6" height="13" rx="2" fill="#3b4656" /><rect x="14" y="20" width="6" height="19" rx="2" fill="#4b5a70" /><rect x="22" y="29" width="6" height="10" rx="2" fill="#3b4656" />
            <circle cx="27" cy="18" r="11" fill="#cfe2ff" fillOpacity=".25" stroke={g('a')} strokeWidth="5" />
            <path d="M21 17a6 6 0 0 1 6-6" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" opacity=".7" />
            <path d="M35 26l7 7" stroke={g('a')} strokeWidth="6" strokeLinecap="round" />
            <path d="M22 21l3-3 3 2 4-5" fill="none" stroke={g('b')} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        </>;
        case 'alert': return <>
            <defs><G id={`${u}a`} c={EMAS} /><G id={`${u}b`} c={BIRU} /></defs>
            <path d="M22 6a11 11 0 0 1 11 11c0 9 4 11 4 13H7c0-2 4-4 4-13A11 11 0 0 1 22 6z" fill={g('a')} />
            <path d="M22 6a11 11 0 0 1 11 11v2C27 15 18 15 11 19v-2A11 11 0 0 1 22 6z" fill="#fff" opacity=".3" />
            <path d="M17.5 34a4.5 4.5 0 0 0 9 0z" fill="#f59e0b" />
            <circle cx="35" cy="11" r="6" fill={g('b')} stroke="#0e1115" strokeWidth="2" />
        </>;
        case 'recap': return <>
            <defs><G id={`${u}a`} c={BIRU} /><G id={`${u}b`} c={EMAS} /></defs>
            <rect x="8" y="6" width="28" height="35" rx="6" fill={g('a')} />
            <Kilap d="M8 12a6 6 0 0 1 6-6h16a6 6 0 0 1 6 6v2H8z" />
            <rect x="13" y="13" width="18" height="7" rx="2" fill="#e0ecff" /><path d="M13 25h18M13 30h18M13 35h11" stroke="#e0ecff" strokeWidth="2.4" strokeLinecap="round" />
            <circle cx="37" cy="36" r="7" fill={g('b')} stroke="#0e1115" strokeWidth="2" /><path d="M37 33v3.5l2 1.5" fill="none" stroke="#7a4a00" strokeWidth="1.6" strokeLinecap="round" />
        </>;
        case 'pasar': return <>
            <defs><G id={`${u}a`} c={BIRU} /><G id={`${u}b`} c={HIJAU} /></defs>
            <circle cx="22" cy="23" r="17" fill={g('a')} />
            <path d="M8 18c6 2 8-4 13-2s3 8 8 7 6-6 10-4M7 28c5-2 9 3 14 1" fill="none" stroke="#cfe2ff" strokeWidth="2" strokeLinecap="round" opacity=".7" />
            <Kilap d="M7 20a17 17 0 0 1 30 0c-9-4-21-4-30 0z" />
            <rect x="29" y="27" width="14" height="14" rx="4" fill={g('b')} stroke="#0e1115" strokeWidth="2" /><path d="M32 37l3-3 2 2 3-4" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </>;
        case 'catat': return <>
            <defs><G id={`${u}a`} c={BIRU} /><G id={`${u}b`} c={EMAS} /></defs>
            <rect x="6" y="6" width="26" height="34" rx="6" fill={g('a')} />
            <Kilap d="M6 12a6 6 0 0 1 6-6h14a6 6 0 0 1 6 6v2H6z" />
            <path d="M11 17h16M11 23h16M11 29h9" stroke="#e0ecff" strokeWidth="2.4" strokeLinecap="round" />
            <path d="M40 18l4 4-14 14-6 2 2-6z" fill={g('b')} stroke="#0e1115" strokeWidth="1.6" strokeLinejoin="round" /><path d="M37 21l4 4" stroke="#7a4a00" strokeWidth="1.4" />
        </>;
        case 'struk': return <>
            <defs><G id={`${u}a`} c={['#f1f6ff', '#bcd4ff']} /><G id={`${u}b`} c={HIJAU} /></defs>
            <path d="M9 5h24v34l-4-3-4 3-4-3-4 3-4-3-4 3z" fill={g('a')} />
            <path d="M14 13h14M14 19h14M14 25h8" stroke="#2f7bff" strokeWidth="2.4" strokeLinecap="round" />
            <circle cx="36" cy="35" r="7.5" fill={g('b')} stroke="#0e1115" strokeWidth="2" /><path d="M32.8 35l2.2 2.2 4.2-4.4" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </>;
        case 'anggaran': return <>
            <defs><G id={`${u}a`} c={BIRU} /><G id={`${u}b`} c={EMAS} /><G id={`${u}c`} c={HIJAU} /></defs>
            <path d="M22 23V5a18 18 0 0 1 17.3 22.9z" fill={g('b')} />
            <path d="M22 23l17.3 4.9A18 18 0 0 1 9.3 35.7z" fill={g('c')} />
            <path d="M22 23L9.3 35.7A18 18 0 0 1 22 5z" fill={g('a')} />
            <path d="M22 5a18 18 0 0 0-17 12c6-4 11-4 17-3z" fill="#fff" opacity=".25" />
            <circle cx="22" cy="23" r="5" fill="#0e1115" />
        </>;
        case 'ai': return <>
            <defs><G id={`${u}a`} c={BIRU} /><G id={`${u}b`} c={EMAS} /><G id={`${u}c`} c={UNGU} /></defs>
            <path d="M6 14a8 8 0 0 1 8-8h14a8 8 0 0 1 8 8v8a8 8 0 0 1-8 8H17l-7 6v-6.6A8 8 0 0 1 6 22z" fill={g('a')} />
            <Kilap d="M6 14a8 8 0 0 1 8-8h14a8 8 0 0 1 8 8v1H6z" />
            <circle cx="15" cy="18" r="2.2" fill="#fff" /><circle cx="21" cy="18" r="2.2" fill="#fff" /><circle cx="27" cy="18" r="2.2" fill="#fff" />
            <path d="M38 26l1.8 4.2L44 32l-4.2 1.8L38 38l-1.8-4.2L32 32l4.2-1.8z" fill={g('b')} />
            <path d="M42 12l1 2.4 2.4 1-2.4 1-1 2.4-1-2.4-2.4-1 2.4-1z" fill={g('c')} />
        </>;
        case 'mutasi': return <>
            <defs><G id={`${u}a`} c={BIRU} /><G id={`${u}b`} c={EMAS} /></defs>
            <path d="M10 5h16l10 10v22a5 5 0 0 1-5 5H10a5 5 0 0 1-5-5V10a5 5 0 0 1 5-5z" fill={g('a')} />
            <path d="M26 5v7a3 3 0 0 0 3 3h7z" fill="#cfe2ff" />
            <path d="M12 22h14M12 28h14M12 34h8" stroke="#e0ecff" strokeWidth="2.4" strokeLinecap="round" />
            <circle cx="37" cy="36" r="7.5" fill={g('b')} stroke="#0e1115" strokeWidth="2" /><path d="M37 39.5v-7m-3 3l3-3 3 3" fill="none" stroke="#7a4a00" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </>;
    }
}

let urut = 0;
export function IkonWarna({ n, size = 44 }: { n: NamaIkonWarna; size?: number }) {
    const u = React.useMemo(() => `iw${++urut}`, []);
    return <svg className="iw" width={size} height={size} viewBox="0 0 48 48" aria-hidden focusable="false">{isi(n, u)}</svg>;
}
