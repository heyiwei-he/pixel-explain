import {continueRender, delayRender, staticFile} from 'remotion';

const FAMILIES: {family: string; file: string; weight?: string}[] = [
  {family: 'Press Start 2P', file: 'fonts/PressStart2P-Regular.ttf'},
  {family: 'Fusion Pixel', file: 'fonts/FusionPixel-12px-Proportional-zh_hans.ttf'},
  // dark_keynote：OFL 可变字体（Inter / Inter Tight / JetBrains Mono）
  {family: 'Inter', file: 'fonts/Inter-Variable.ttf', weight: '100 900'},
  {family: 'Inter Tight', file: 'fonts/InterTight-Variable.ttf', weight: '100 900'},
  {family: 'JetBrains Mono', file: 'fonts/JetBrainsMono-Variable.ttf', weight: '100 900'},
  // ascii_crt：OFL 等宽点阵风
  {family: 'VT323', file: 'fonts/VT323-Regular.ttf'},
  // whiteboard 拉丁手写（OFL）；中文手写走系统楷体栈，不随包分发
  {family: 'Architects Daughter', file: 'fonts/ArchitectsDaughter-Regular.ttf'},
];

let loadingPromise: Promise<void> | null = null;

/**
 * 本地字体加载：像素字体（Press Start 2P / Fusion Pixel）+ 三套新主题的 OFL 字体。
 * 字体就绪前阻塞渲染（delayRender），避免首帧回退到系统字体。
 * 中文手写体（楷体）为系统字体栈，无需加载。
 */
export const ensureFonts = (): Promise<void> => {
  if (loadingPromise) {
    return loadingPromise;
  }
  const handle = delayRender('加载本地字体');
  loadingPromise = (async () => {
    try {
      await Promise.all(
        FAMILIES.map(async ({family, file, weight}) => {
          const face = new FontFace(family, `url("${staticFile(file)}") format("truetype")`, {
            weight: weight ?? '400',
            style: 'normal',
            display: 'block',
          });
          const loaded = await face.load();
          document.fonts.add(loaded);
        }),
      );
      await document.fonts.ready;
    } catch (err) {
      // 字体加载失败也放行渲染，CSS 中仍有本地系统中文兜底
      console.error('[fonts] 本地字体加载失败：', err);
    } finally {
      continueRender(handle);
    }
  })();
  return loadingPromise;
};
