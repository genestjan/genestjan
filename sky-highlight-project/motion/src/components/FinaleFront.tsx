import React from 'react';
import type {OverlayProps} from '../config';
import {useT} from '../anim';
import {CardFront} from './card/CardFront';

/** Layer in front of the player cut-out: border, labels, crests, signature, badge, shine. */
export const FinaleFront: React.FC<OverlayProps> = ({config}) => {
  const {t} = useT();
  return <CardFront config={config} t={t} />;
};
