export type SceneAtmosphere = 'snow' | 'warm' | 'twinkle' | 'breeze' | 'sunbeams';

export interface KenBurnsMotion {
  fromScale: number;
  toScale: number;
  fromX: number; // percent
  toX: number;
  fromY: number;
  toY: number;
}

export interface StorySegment {
  id: string;
  index: number;
  isTitle?: boolean;
  sceneLabel: string;
  imageUrl: string;
  imageAlt: string;
  english: string;
  chinese: string;
  mode: 'title' | 'story' | 'dialogue';
  estimatedDuration: number; // seconds, updated once real TTS WAV decodes
  pauseAfter: number; // breathing room in seconds after speech finishes
  atmosphere: SceneAtmosphere;
  motion: KenBurnsMotion;
}

export interface VocabularyItem {
  word: string;
  phonetic: string;
  partOfSpeech: string;
  chinese: string;
  note: string;
  segmentId: string;
}

export interface VoiceOption {
  id: 'Kore' | 'Zephyr' | 'Puck' | 'Charon';
  label: string;
  description: string;
}

export const VOICE_OPTIONS: VoiceOption[] = [
  { id: 'Kore', label: 'Kore', description: 'Warm, clear storyteller' },
  { id: 'Zephyr', label: 'Zephyr', description: 'Soft, gentle bedside voice' },
  { id: 'Puck', label: 'Puck', description: 'Bright, friendly narrator' },
  { id: 'Charon', label: 'Charon', description: 'Calm, deep classic tone' },
];

export const STORY_SCENES = {
  eve: '/src/assets/images/scene_christmas_eve_1798016928842.jpg',
  stocking: '/src/assets/images/scene_red_stocking_1798016928340.jpg',
  tree: '/src/assets/images/scene_christmas_tree_1798016928687.jpg',
  window: '/src/assets/images/scene_wonder_window_1798016929691.jpg',
  wish: '/src/assets/images/scene_make_wish_1798016929907.jpg',
  morning: '/src/assets/images/scene_christmas_morning_1798016929721.jpg',
} as const;

export const STORY_SEGMENTS: StorySegment[] = [
  {
    id: 'title',
    index: 0,
    isTitle: true,
    sceneLabel: 'Title',
    imageUrl: STORY_SCENES.eve,
    imageAlt: 'Snowy village seen through a candlelit wooden bedroom window on Christmas Eve',
    english: 'A Christmas Wish',
    chinese: '一个圣诞愿望',
    mode: 'title',
    estimatedDuration: 2.6,
    pauseAfter: 1.0,
    atmosphere: 'snow',
    motion: { fromScale: 1.07, toScale: 1.13, fromX: -1, toX: 1, fromY: 0, toY: -0.6 },
  },
  {
    id: 'line-1',
    index: 1,
    sceneLabel: 'Scene 1',
    imageUrl: STORY_SCENES.eve,
    imageAlt: 'Peaceful Christmas Eve bedroom with falling snow outside the frosted window',
    english: 'It was Christmas Eve.',
    chinese: '平安夜到了。',
    mode: 'story',
    estimatedDuration: 2.5,
    pauseAfter: 0.75,
    atmosphere: 'snow',
    motion: { fromScale: 1.11, toScale: 1.06, fromX: 1, toX: -1.2, fromY: -0.4, toY: 0.5 },
  },
  {
    id: 'line-2',
    index: 2,
    sceneLabel: 'Scene 2',
    imageUrl: STORY_SCENES.stocking,
    imageAlt: 'Lily gently placing a red knitted Christmas stocking beside her wooden bed',
    english: 'Lily put a red stocking beside her bed.',
    chinese: '莉莉把一只红色长筒袜放在床边。',
    mode: 'story',
    estimatedDuration: 3.4,
    pauseAfter: 0.75,
    atmosphere: 'warm',
    motion: { fromScale: 1.06, toScale: 1.12, fromX: -1.2, toX: 0.8, fromY: 0.3, toY: -0.4 },
  },
  {
    id: 'line-3',
    index: 3,
    sceneLabel: 'Scene 3',
    imageUrl: STORY_SCENES.tree,
    imageAlt: 'Lily looking up at a bright Christmas tree decorated with golden stars and brass bells',
    english: 'She looked at the bright Christmas tree. There were stars and bells on it.',
    chinese: '她看着闪亮的圣诞树，树上挂着星星和铃铛。',
    mode: 'story',
    estimatedDuration: 5.5,
    pauseAfter: 0.85,
    atmosphere: 'twinkle',
    motion: { fromScale: 1.07, toScale: 1.14, fromX: 1.0, toX: -1.2, fromY: 0.6, toY: -0.8 },
  },
  {
    id: 'line-4',
    index: 4,
    sceneLabel: 'Scene 4',
    imageUrl: STORY_SCENES.window,
    imageAlt: 'Lily resting her chin on her hands by the frosted window, gazing at the starry sky',
    english: '“Will Santa Claus come?” she wondered.',
    chinese: '“圣诞老人会来吗？” 她心想。',
    mode: 'dialogue',
    estimatedDuration: 3.6,
    pauseAfter: 0.65,
    atmosphere: 'snow',
    motion: { fromScale: 1.08, toScale: 1.14, fromX: -0.8, toX: 1.2, fromY: 0.4, toY: -0.6 },
  },
  {
    id: 'line-5',
    index: 5,
    sceneLabel: 'Scene 4',
    imageUrl: STORY_SCENES.window,
    imageAlt: 'Lily dreaming of a warm Christmas gift beneath the crescent moon and golden stardust',
    english: 'She wanted a warm gift.',
    chinese: '她想要一份温暖的礼物。',
    mode: 'story',
    estimatedDuration: 2.7,
    pauseAfter: 0.8,
    atmosphere: 'snow',
    motion: { fromScale: 1.13, toScale: 1.07, fromX: 1.2, toX: -0.5, fromY: -0.6, toY: 0.4 },
  },
  {
    id: 'line-6',
    index: 6,
    sceneLabel: 'Scene 5',
    imageUrl: STORY_SCENES.wish,
    imageAlt: 'Sheer curtains billowing softly as Lily closes her eyes in bed to make a wish',
    english: 'The wind blew softly. Lily closed her eyes and made a wish.',
    chinese: '风儿轻轻吹着。莉莉闭上眼睛，许下一个愿望。',
    mode: 'story',
    estimatedDuration: 5.0,
    pauseAfter: 1.05,
    atmosphere: 'breeze',
    motion: { fromScale: 1.07, toScale: 1.13, fromX: 1.0, toX: -1.1, fromY: 0, toY: -0.5 },
  },
  {
    id: 'line-7',
    index: 7,
    sceneLabel: 'Scene 6',
    imageUrl: STORY_SCENES.morning,
    imageAlt: 'Golden Christmas morning sunlight streaming through Lily’s bedroom window',
    english: 'The next morning, she opened her eyes.',
    chinese: '第二天早上，她睁开眼睛。',
    mode: 'story',
    estimatedDuration: 3.1,
    pauseAfter: 0.55,
    atmosphere: 'sunbeams',
    motion: { fromScale: 1.12, toScale: 1.06, fromX: -1.2, toX: 0.8, fromY: -0.5, toY: 0.4 },
  },
  {
    id: 'line-8',
    index: 8,
    sceneLabel: 'Scene 6',
    imageUrl: STORY_SCENES.morning,
    imageAlt: 'A nicely wrapped present and red knit scarf peeking out of the stocking on Lily’s bed',
    english: 'There was a nice present in the stocking!',
    chinese: '长筒袜里放着一份漂亮的礼物！',
    mode: 'dialogue',
    estimatedDuration: 3.3,
    pauseAfter: 0.6,
    atmosphere: 'sunbeams',
    motion: { fromScale: 1.06, toScale: 1.13, fromX: 0.8, toX: -1.0, fromY: 0.3, toY: -0.4 },
  },
  {
    id: 'line-9',
    index: 9,
    sceneLabel: 'Ending',
    imageUrl: STORY_SCENES.morning,
    imageAlt: 'Lily smiling brightly holding her Christmas gift in the warm morning sun',
    english: 'Lily smiled. “Merry Christmas!”',
    chinese: '莉莉笑了：“圣诞快乐！”',
    mode: 'dialogue',
    estimatedDuration: 3.3,
    pauseAfter: 1.6,
    atmosphere: 'sunbeams',
    motion: { fromScale: 1.11, toScale: 1.06, fromX: -0.8, toX: 0.4, fromY: -0.4, toY: 0.2 },
  },
];

export const VOCABULARY_ITEMS: VocabularyItem[] = [
  {
    word: 'Christmas Eve',
    phonetic: '/ˌkrɪsməs ˈiːv/',
    partOfSpeech: 'noun',
    chinese: '平安夜',
    note: 'The evening or day before Christmas Day (December 24).',
    segmentId: 'line-1',
  },
  {
    word: 'stocking',
    phonetic: '/ˈstɑːkɪŋ/',
    partOfSpeech: 'noun',
    chinese: '长筒袜',
    note: 'A large sock hung up at Christmas to hold small gifts.',
    segmentId: 'line-2',
  },
  {
    word: 'bright',
    phonetic: '/braɪt/',
    partOfSpeech: 'adjective',
    chinese: '闪亮的；明亮的',
    note: 'Giving out or filled with warm, strong light.',
    segmentId: 'line-3',
  },
  {
    word: 'wonder',
    phonetic: '/ˈwʌndər/',
    partOfSpeech: 'verb',
    chinese: '心想；想知道',
    note: 'To think carefully about something with curiosity.',
    segmentId: 'line-4',
  },
  {
    word: 'warm',
    phonetic: '/wɔːrm/',
    partOfSpeech: 'adjective',
    chinese: '温暖的',
    note: 'Giving gentle heat, comfort, or kindness.',
    segmentId: 'line-5',
  },
  {
    word: 'softly',
    phonetic: '/ˈsɔːftli/',
    partOfSpeech: 'adverb',
    chinese: '轻轻地',
    note: 'In a quiet, gentle, and soothing way.',
    segmentId: 'line-6',
  },
  {
    word: 'wish',
    phonetic: '/wɪʃ/',
    partOfSpeech: 'noun',
    chinese: '愿望',
    note: 'A quiet hope for something special to happen.',
    segmentId: 'line-6',
  },
  {
    word: 'present',
    phonetic: '/ˈprezənt/',
    partOfSpeech: 'noun',
    chinese: '礼物',
    note: 'Something given to someone as a gift.',
    segmentId: 'line-8',
  },
];
