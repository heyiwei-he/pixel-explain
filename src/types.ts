export type AspectKey = '16:9' | '9:16';
export type TintName = 'mint' | 'amber' | 'orange' | 'sky' | 'pink';

export interface CardData {
  title: string;
  sub: string;
  icon: string;
  illustration?: string;
  tint: TintName;
  caption_title: string;
  caption_desc: string;
}

export interface SectionTitleData {
  id: string;
  type: 'section_title';
  section: string;
  title: string;
  subtitle: string;
  mascot: string;
}

export interface CompareCardsData {
  id: string;
  type: 'compare_cards';
  section: string;
  cards: CardData[];
}

export interface MetaphorLeft {
  label: string;
  scene_asset: string;
}

export interface MetaphorRight {
  header_left: string;
  header_right: string;
  item_asset: string;
  item_title: string;
  options: string[];
  cta: string;
  footer_tags: string[];
}

export interface MetaphorUiData {
  id: string;
  type: 'metaphor_ui';
  section: string;
  left: MetaphorLeft;
  right: MetaphorRight;
}

export interface SummaryData {
  id: string;
  type: 'summary';
  section: string;
  title: string;
  points: string[];
  closing: string;
  mascot: string;
}

export type SceneData = SectionTitleData | CompareCardsData | MetaphorUiData | SummaryData;

export interface SceneSentence {
  /** 字幕显示文本（已去掉句末逗号/句号等） */
  text: string;
  /** 相对场景起点的秒数（真实音频时长换算） */
  start: number;
  end: number;
}

export interface TimelineMeta {
  index: number;
  total: number;
  startFrame: number;
  durationInFrames: number;
  audio: string;
  sentences: SceneSentence[];
}

export type SceneProp = SceneData & TimelineMeta;

export interface AssetEntry {
  /** 相对 public/ 的路径，例如 assets/sprites/cat_laptop.png */
  src: string;
  w: number;
  h: number;
  blink?: string;
}

export type PixelSceneProps = {
  scene: SceneProp;
  themeName: string;
  aspect: AspectKey;
  width: number;
  height: number;
  fps: number;
  assets: Record<string, AssetEntry>;
  placeholder: AssetEntry;
};

/* ------------------------------------------------------------------ 主题 / 版式配置类型 */

export interface ThemeDef {
  label: string;
  brand: string;
  colors: Record<string, string>;
  tints: Record<TintName, {base: string; soft: string; deep: string}>;
  fonts: {latin: string; cjk: string; fallback: string};
  mascot: {default: string; avatar: string};
  /** 主题包 id（与 config/theme-packs.json 对应）；缺省视为 pixel */
  pack?: string;
}

export interface AspectDef {
  enabled: boolean;
  width: number;
  height: number;
  fps: number;
  minSceneSeconds: number;
  safe: {top: number; bottom: number; left: number; right: number};
  grid: {cell: number; majorEvery: number; minorWidth: number; majorWidth: number};
  topBar: {
    height: number; padLeft: number; padRight: number;
    avatarPx: number; avatarBox: number; avatarBorder: number; avatarShadow: number; avatarScale: number; avatarGap: number;
    brandSize: number; brandDot: number;
    sectionSize: number; sectionPadX: number; sectionPadY: number; sectionBorder: number; sectionShadow: number; sectionMaxWidth: number;
  };
  caption: {
    bottom: number; maxWidth: number; fontSize: number; lineHeight: number; padX: number; padY: number;
    maxLines: number; softChars: number; lineCapacity: number; radius: number; border: number; shadow: number;
  };
  sectionTitle: {
    maxWidth: number; titleSteps: number[]; titleUnitThresholds: number[]; titleLineHeight: number; titleShadow: number;
    typingStart: number; typingFramesPerChar: number;
    subtitle: {fontSize: number; padX: number; padY: number; gapTop: number; maxChars: number; shadow: number; marker: number};
    plus: {
      bigSize: number; smallSize: number;
      bigLeft: {x: number; y: number}; bigRight: {x: number; y: number};
      smallLeft: {x: number; y: number}; smallRight: {x: number; y: number};
      shadowBig: number; shadowSmall: number; period: number;
    };
    mascot: {scale: number; right: number; bottom: number};
  };
  compareCards: {
    direction: 'row' | 'column'; gap: number; cardWidth: number; cardHeight: number; border: number; shadow: number;
    header: {
      height: number; padX: number; titleSize: number; titleMin: number; subSize: number; subMin: number; titleGap: number;
      iconBox: number; iconBorder: number; iconShadow: number; iconScale: number; iconGap: number;
    };
    stage: {width: number; height: number; marginTop: number; border: number; shadow: number; dotSize: number; dotStep: number; spriteMaxScale: number};
    caption: {
      padX: number; padBottom: number; barW: number; barH: number; barGap: number; titleSize: number; descSize: number;
      descLineHeight: number; titleDescGap: number; descMaxLines: number; descSoftChars: number;
    };
    enter: {leftDelay: number; rightDelay: number; steps: number; stepFrames: number};
  };
  metaphorUi: {
    direction: 'row' | 'column'; gap: number; leftWidth: number; rightWidth: number; panelHeight: number; border: number; shadow: number; panelPad: number;
    left: {
      stageBorder: number; stagePad: number; dotSize: number; dotStep: number; spriteMaxScale: number;
      label: {height: number; marginTop: number; fontSize: number; marker: number; gap: number; shadow: number};
    };
    right: {
      titleBar: {height: number; padX: number; leftSize: number; rightSize: number; dot: number; dotGap: number; gap: number};
      body: {padX: number; padTop: number; padBottom: number; gap: number};
      item: {iconBox: number; iconBorder: number; iconShadow: number; iconScale: number; gap: number; titleSize: number; maxChars: number};
      chips: {fontSize: number; padX: number; padY: number; border: number; shadow: number; gap: number; maxCount: number; cycleFrames: number};
      cta: {fontSize: number; padX: number; padY: number; border: number; shadow: number; gap: number; pressEvery: number; pressHold: number; cursorBlink: number};
      footer: {
        fontSize: number; fontSteps: number[]; padX: number; padY: number; border: number; tagBorder: number; tagShadow: number;
        tagPadX: number; tagPadY: number; gap: number; vsSize: number; maxTags: number; maxChars: number;
      };
    };
    enter: {panelDelay: number; windowDelay: number; itemDelay: number; chipDelay: number; ctaDelay: number; footerDelay: number; stepFrames: number};
  };
  summary: {
    direction: 'row' | 'column'; gap: number; panelWidth: number; panelHeight: number; border: number; shadow: number; panelPad: number;
    titleSteps: number[]; titleUnitThresholds: number[]; titleLineHeight: number; titleMaxLines: number;
    titleBar: {width: number; height: number; gap: number};
    points: {
      minCount: number; maxCount: number; gap: number; rowHeight: number; badgeSize: number; badgeBorder: number; badgeShadow: number;
      badgeFont: number; fontSize: number; fontMin: number; padX: number; border: number; shadow: number; maxChars: number;
      enterBase: number; enterStagger: number; stepFrames: number;
    };
    closing: {height: number; marginTop: number; fontSize: number; padX: number; border: number; shadow: number; marker: number; markerGap: number};
    mascot: {columnWidth: number; maxScale: number; bottom: number; right: number};
    enter: {panelDelay: number; titleDelay: number; pointsDelay: number; closingDelay: number; mascotDelay: number; stepFrames: number};
  };
}
