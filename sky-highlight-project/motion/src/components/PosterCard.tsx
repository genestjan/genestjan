import React from 'react';
import {AbsoluteFill, Img, staticFile} from 'remotion';
import type {OverlayProps} from '../config';
import {CardBack} from './card/CardBack';
import {CardFront} from './card/CardFront';
import {useCardRect} from './card/geometry';

/** Static settled card (5:7). Render with --scale=3 for print. Optional card.playerImage sits between the layers. */
export const PosterCard: React.FC<OverlayProps> = ({config}) => {
  const t = Math.min(config.timing.finaleStart + 3.5, config.timing.flipStart - 1); // fully settled, before shine/flip
  const r = useCardRect('poster');
  const img = config.card.playerImage;
  const bg = config.card.posterBackground;
  return (
    <AbsoluteFill>
      {bg ? (
        <Img src={staticFile(bg)} style={{position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover'}} />
      ) : (
        <AbsoluteFill style={{background: 'linear-gradient(160deg, #e9ecf0 0%, #c9cdd4 100%)'}} />
      )}
      <CardBack config={config} t={t} mode="poster" />
      {img && (
        <Img src={staticFile(img)} style={{position: 'absolute', left: r.x + r.w * 0.11, top: r.y + r.h * 0.12, width: r.w * 0.78, height: r.h * 0.86, objectFit: 'contain', objectPosition: 'bottom'}} />
      )}
      <CardFront config={config} t={t} mode="poster" />
    </AbsoluteFill>
  );
};
