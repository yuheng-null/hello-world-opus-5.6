// Shared timeline: 100 BPM, 10:00, 250 bars, 30 fps.
export const FPS = 30;
export const BPM = 100;
export const BEAT = 60 / BPM;       // 0.6 s
export const BAR = BEAT * 4;        // 2.4 s
export const DURATION = 600;        // seconds
export const TOTAL_BARS = 250;
export const TOTAL_FRAMES = DURATION * FPS;
export const WIDTH = 1920;
export const HEIGHT = 1080;

export const SECTIONS = [
  { id: 'open',      num: '00', en: 'COLD OPEN',        zh: '序章',     startBar: 0,   endBar: 20  },
  { id: 'language',  num: '01', en: 'LANGUAGE',         zh: '语言之海', startBar: 20,  endBar: 45  },
  { id: 'attention', num: '02', en: 'ATTENTION',        zh: '注意力',   startBar: 45,  endBar: 70  },
  { id: 'scale',     num: '03', en: 'SCALE',            zh: '尺度',     startBar: 70,  endBar: 95  },
  { id: 'time',      num: '04', en: 'TIME',             zh: '时间',     startBar: 95,  endBar: 120 },
  { id: 'mind',      num: '05', en: 'MIND',             zh: '思考',     startBar: 120, endBar: 143 },
  { id: 'care',      num: '06', en: 'CARE',             zh: '关怀',     startBar: 143, endBar: 168 },
  { id: 'opus',      num: '07', en: 'OPUS 5.6',         zh: '登场',     startBar: 168, endBar: 194 },
  { id: 'together',  num: '08', en: 'TOGETHER',         zh: '与你',     startBar: 194, endBar: 219 },
  { id: 'finale',    num: '09', en: 'HELLO, WORLD',     zh: '致未来',   startBar: 219, endBar: 242 },
  { id: 'end',       num: '10', en: 'END CARD',         zh: '片尾',     startBar: 242, endBar: 250 },
].map(s => ({ ...s, start: s.startBar * BAR, end: s.endBar * BAR, startFrame: s.startBar * BAR * FPS, endFrame: s.endBar * BAR * FPS }));

export function sectionAt(t) {
  for (let i = SECTIONS.length - 1; i >= 0; i--) if (t >= SECTIONS[i].start) return SECTIONS[i];
  return SECTIONS[0];
}

// Musical / visual accents (bar numbers). Audio and picture both lock to these.
export const IMPACT_BARS = [4, 8, 12, 16, 20, 45, 57, 64, 70, 76, 80, 84, 88, 95, 98, 100, 102, 104, 106, 108, 110, 119, 120, 143, 156, 168, 170, 176, 180, 182, 184, 186, 194, 207, 214, 219, 226, 228, 230, 232, 238, 242];
export const IMPACTS = IMPACT_BARS.map(b => b * BAR);

if (typeof process !== 'undefined' && process.argv && process.argv[1] && process.argv[1].endsWith('timeline.mjs')) {
  const fs = await import('node:fs');
  const out = { FPS, BPM, BEAT, BAR, DURATION, TOTAL_BARS, SECTIONS, IMPACTS };
  fs.writeFileSync(new URL('./timeline.json', import.meta.url), JSON.stringify(out, null, 2));
  console.log('timeline.json written');
}
