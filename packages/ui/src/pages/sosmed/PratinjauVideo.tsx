import React, { useMemo } from 'react';
import { Player } from '@remotion/player';
import { VideoKonten, lamaFrame, UKURAN, type PropsVideo } from '@agent-office/studio-video';

/** Pratinjau video langsung di browser (Remotion Player). Dimuat belakangan supaya halaman lain tetap ringan. */
export default function PratinjauVideo({ props }: { props: PropsVideo }) {
    const u = UKURAN[props.rasio] || UKURAN['9:16'];
    const durasi = useMemo(() => lamaFrame(props), [props]);
    return (
        <Player
            component={VideoKonten as any}
            inputProps={props as any}
            durationInFrames={durasi}
            fps={props.fps || 30}
            compositionWidth={u.w}
            compositionHeight={u.h}
            controls
            clickToPlay
            acknowledgeRemotionLicense
            style={{ width: '100%', aspectRatio: `${u.w} / ${u.h}`, borderRadius: 12, overflow: 'hidden', background: '#000' }}
        />
    );
}
