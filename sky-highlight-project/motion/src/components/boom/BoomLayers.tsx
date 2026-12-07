import React from 'react';
import {AbsoluteFill} from 'remotion';
import type {OverlayProps} from '../../config';
import {useT} from '../../anim';
import {BoomBack} from './BoomBack';
import {BoomFront} from './BoomFront';

export const BoomBackLayer: React.FC<OverlayProps> = ({config}) => {
  const {t} = useT();
  return <BoomBack config={config} t={t} />;
};

export const BoomFrontLayer: React.FC<OverlayProps> = ({config}) => {
  const {t} = useT();
  return <BoomFront config={config} t={t} />;
};

/** Settled 5:7 poster (render with --scale=2). Optional card.playerImage sits between the layers. */
export const BoomPoster: React.FC<OverlayProps> = ({config}) => {
  const t = config.timing.boomHit + 2;
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{background: 'linear-gradient(160deg, #e9ecf0 0%, #c9cdd4 100%)'}} />
      <BoomBack config={config} t={t} mode="poster" />
      <BoomFront config={config} t={t} mode="poster" />
    </AbsoluteFill>
  );
};

/** QA preview: both BOOM layers over mid-grey (no player). */
export const BoomPreview: React.FC<OverlayProps> = ({config}) => {
  const {t} = useT();
  return (
    <AbsoluteFill style={{background: config.colors.qaBackground}}>
      <BoomBack config={config} t={t} />
      <BoomFront config={config} t={t} />
    </AbsoluteFill>
  );
};
