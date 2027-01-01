import type {PixelSceneProps} from './types';

/** Remotion Studio 预览用默认 props（正式渲染由 scripts/render.mjs 注入真实时间轴） */
export const previewProps: PixelSceneProps = {
  scene: {
    id: 'preview',
    type: 'section_title',
    section: '01 / PREVIEW',
    title: 'AI 怎么替你点面?',
    subtitle: 'MCP / 工具清单',
    mascot: 'cat_laptop',
    index: 0,
    total: 1,
    startFrame: 0,
    durationInFrames: 150,
    audio: '',
    sentences: [{text: '这是一句用于预览的字幕文本。', start: 0.2, end: 3.2}],
  },
  themeName: 'pixel_grid_orange',
  aspect: '16:9',
  width: 1920,
  height: 1080,
  fps: 30,
  assets: {
    cat_laptop: {src: 'assets/sprites/cat_laptop.png', w: 48, h: 48, blink: 'assets/sprites/cat_laptop_blink.png'},
    cat_avatar: {src: 'assets/sprites/cat_avatar.png', w: 24, h: 24, blink: 'assets/sprites/cat_avatar_blink.png'},
  },
  placeholder: {src: 'assets/sprites/_placeholder.png', w: 40, h: 40},
};
