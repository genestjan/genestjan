import React from 'react';
import {AllOverlays} from './components/AllOverlays';
import type {OverlayProps} from './config';

// Transparent all-in-one overlay (Overlay169 / Overlay916). No backdrop.
export const Overlay: React.FC<OverlayProps> = ({config}) => <AllOverlays config={config} showBackground={false} />;
