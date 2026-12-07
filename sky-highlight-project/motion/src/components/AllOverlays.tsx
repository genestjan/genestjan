import React from 'react';
import {AbsoluteFill, Img, staticFile} from 'remotion';
import type {OverlayProps} from '../config';
import {Badge} from './Badge';
import {Callout} from './Callout';
import {FinaleBack} from './FinaleBack';
import {FinaleFront} from './FinaleFront';
import {Impact} from './Impact';
import {Letterbox} from './Letterbox';

export type AllOverlaysProps = OverlayProps & {showBackground: boolean; backgroundImage?: string};

/** Everything stacked. showBackground paints a mid-grey QA backdrop; leave off for transparent export. */
export const AllOverlays: React.FC<AllOverlaysProps> = ({config, showBackground, backgroundImage}) => (
  <AbsoluteFill style={{background: showBackground ? config.colors.qaBackground : 'transparent'}}>
    {backgroundImage && <Img src={staticFile(backgroundImage)} style={{position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover'}} />}
    <FinaleBack config={config} />
    <Callout config={config} />
    <Badge config={config} />
    <FinaleFront config={config} />
    <Impact config={config} />
    <Letterbox config={config} />
  </AbsoluteFill>
);
