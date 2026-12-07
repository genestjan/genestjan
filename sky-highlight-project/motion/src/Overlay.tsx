import React from 'react';
import {AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig} from 'remotion';

// Placeholder overlay: transparent background, "SKY" animating in.
export const Overlay: React.FC = () => {
  const frame = useCurrentFrame();
  const {fps, width} = useVideoConfig();
  const progress = spring({frame, fps, config: {damping: 14}});
  const opacity = interpolate(frame, [0, 15], [0, 1], {extrapolateRight: 'clamp'});
  const scale = interpolate(progress, [0, 1], [0.6, 1]);
  return (
    <AbsoluteFill style={{justifyContent: 'center', alignItems: 'center', backgroundColor: 'transparent'}}>
      <div
        style={{
          fontFamily: 'Helvetica, Arial, sans-serif',
          fontWeight: 800,
          fontSize: width * 0.18,
          letterSpacing: width * 0.02,
          color: 'white',
          opacity,
          transform: `scale(${scale})`,
          textShadow: '0 4px 24px rgba(0,0,0,0.5)',
        }}
      >
        SKY
      </div>
    </AbsoluteFill>
  );
};
