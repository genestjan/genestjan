import React from 'react';
import type {OverlayProps} from '../config';
import {useT} from '../anim';
import {CardBack} from './card/CardBack';

/** Layer behind the player cut-out: card face, ghost portrait, foil SKY + number. */
export const FinaleBack: React.FC<OverlayProps> = ({config}) => {
  const {t} = useT();
  return <CardBack config={config} t={t} />;
};
