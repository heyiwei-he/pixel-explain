import React from 'react';
import {Composition} from 'remotion';
import {PixelSceneComposition} from './PixelSceneComposition';
import {previewProps} from './previewProps';
import type {PixelSceneProps} from './types';

export const RemotionRoot: React.FC = () => {
  return (
    <Composition
      id="PixelScene"
      component={PixelSceneComposition}
      width={1920}
      height={1080}
      fps={30}
      durationInFrames={150}
      defaultProps={previewProps}
      calculateMetadata={({props}) => {
        const p = props as PixelSceneProps;
        return {
          width: p.width,
          height: p.height,
          fps: p.fps,
          durationInFrames: p.scene.durationInFrames,
        };
      }}
    />
  );
};
