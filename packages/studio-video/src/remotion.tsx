/** Titik masuk bundel Remotion (dipakai Agen Studio untuk render). */
import React from 'react';
import { Composition, registerRoot } from 'remotion';
import { VideoKonten, lamaFrame } from './Video';
import { UKURAN, TEMA_BAWAAN, type PropsVideo } from './tipe';

const contoh: PropsVideo = {
    judul: 'Contoh', gaya: 'animasi', rasio: '9:16', fps: 30, caption: { aktif: true, gaya: 'sorot', posisi: 'bawah' }, tema: TEMA_BAWAAN,
    adegan: [{ id: 'a1', narasi: 'Ini contoh video dari kantor.', teksLayar: 'Contoh video', gambar: [] }], akhir: { teks: 'Ikuti untuk tips berikutnya' }
};

function Root() {
    return (
        <Composition
            id="Konten"
            component={VideoKonten as any}
            defaultProps={contoh as any}
            fps={30} width={1080} height={1920} durationInFrames={90}
            calculateMetadata={({ props }) => { const p = props as unknown as PropsVideo; const u = UKURAN[p.rasio] || UKURAN['9:16']; return { durationInFrames: lamaFrame(p), fps: p.fps || 30, width: u.w, height: u.h }; }}
        />
    );
}
registerRoot(Root);
