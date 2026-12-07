import React from 'react';
import {Composition} from 'remotion';
import {Overlay} from './Overlay';

const FPS = 60;
const DURATION = 780;

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <Composition id="Overlay169" component={Overlay} durationInFrames={DURATION} fps={FPS} width={1920} height={1080} />
      <Composition id="Overlay916" component={Overlay} durationInFrames={DURATION} fps={FPS} width={1080} height={1920} />
    </>
  );
};
