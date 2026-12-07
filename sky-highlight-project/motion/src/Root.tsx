import React from 'react';
import {Composition} from 'remotion';
import {AllOverlays} from './components/AllOverlays';
import {Badge} from './components/Badge';
import {Callout} from './components/Callout';
import {FinaleBack} from './components/FinaleBack';
import {FinaleFront} from './components/FinaleFront';
import {Impact} from './components/Impact';
import {KineticText} from './components/KineticText';
import {Letterbox} from './components/Letterbox';
import {config, defaultProps} from './config';
import {Overlay} from './Overlay';
import {BoomBackLayer, BoomFrontLayer, BoomPoster, BoomPreview} from './components/boom/BoomLayers';
import {PosterCard} from './components/PosterCard';

const formats = [
  {suffix: '169', width: 1920, height: 1080},
  {suffix: '916', width: 1080, height: 1920},
] as const;

const layers = [
  {id: 'Letterbox', component: Letterbox},
  {id: 'Badge', component: Badge},
  {id: 'Callout', component: Callout},
  {id: 'Impact', component: Impact},
  {id: 'KineticText', component: KineticText},
  {id: 'FinaleBack', component: FinaleBack},
  {id: 'FinaleFront', component: FinaleFront},
  {id: 'BoomBack', component: BoomBackLayer},
  {id: 'BoomFront', component: BoomFrontLayer},
  {id: 'BoomPreview', component: BoomPreview},
] as const;

const duration = Math.round(config.timing.end * config.fps);

export const RemotionRoot: React.FC = () => (
  <>
    {formats.map((f) => (
      <React.Fragment key={f.suffix}>
        <Composition id={`Overlay${f.suffix}`} component={Overlay} durationInFrames={duration} fps={config.fps} width={f.width} height={f.height} defaultProps={defaultProps} />
        <Composition
          id={`AllOverlays${f.suffix}`}
          component={AllOverlays}
          durationInFrames={duration}
          fps={config.fps}
          width={f.width}
          height={f.height}
          defaultProps={{...defaultProps, showBackground: true}}
        />
        {layers.map((l) => (
          <Composition key={l.id} id={`${l.id}${f.suffix}`} component={l.component} durationInFrames={duration} fps={config.fps} width={f.width} height={f.height} defaultProps={defaultProps} />
        ))}
      </React.Fragment>
    ))}
    <Composition id="BoomPoster" component={BoomPoster} durationInFrames={1} fps={config.fps} width={1080} height={1512} defaultProps={defaultProps} />
    <Composition id="PosterCard" component={PosterCard} durationInFrames={1} fps={config.fps} width={1080} height={1512} defaultProps={defaultProps} />
  </>
);
