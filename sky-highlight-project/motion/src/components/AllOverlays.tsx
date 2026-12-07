import React from 'react';
import {AbsoluteFill} from 'remotion';
import type {OverlayProps} from '../config';
import {Badge} from './Badge';
import {Callout} from './Callout';
import {FinaleBack} from './FinaleBack';
import {FinaleFront} from './FinaleFront';
import {Impact} from './Impact';
import {Letterbox} from './Letterbox';

export type AllOverlaysProps = OverlayProps & {showBackground: boolean};

/** Everything stacked. showBackground paints a mid-grey QA backdrop; leave off for transparent export. */
export const AllOverlays: React.FC<AllOverlaysProps> = ({config, showBackground}) => (
  <AbsoluteFill style={{background: showBackground ? config.colors.qaBackground : 'transparent'}}>
    <FinaleBack config={config} />
    <Callout config={config} />
    <Badge config={config} />
    <FinaleFront config={config} />
    <Letterbox config={config} />
    <Impact config={config} />
  </AbsoluteFill>
);
