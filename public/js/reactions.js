// Sketchy mascot SVGs, tier ladder, funny pre-written AI quips,
// and a clean hook for plugging in a Gemini free-tier quip later.

export function getMascotSvg(mood = 'idle') {
  const faces = {
    idle: `
      <circle cx="38" cy="48" r="6" fill="#141414"/>
      <circle cx="62" cy="48" r="6" fill="#141414"/>
      <circle cx="40" cy="46" r="2" fill="#FFFFFF"/>
      <circle cx="64" cy="46" r="2" fill="#FFFFFF"/>
      <path d="M 38 64 Q 50 73 62 64" fill="none" stroke="#141414" stroke-width="4" stroke-linecap="round"/>
    `,
    hyped: `
      <path d="M 32 48 L 38 42 L 44 48 L 38 54 Z" fill="#FF4D2E"/>
      <path d="M 56 48 L 62 42 L 68 48 L 62 54 Z" fill="#FF4D2E"/>
      <path d="M 35 61 Q 50 76 65 61 Z" fill="#141414"/>
      <path d="M 43 68 Q 50 73 57 68" fill="#FF4D2E"/>
    `,
    impressed: `
      <circle cx="38" cy="48" r="6.5" fill="#141414"/>
      <circle cx="62" cy="48" r="6.5" fill="#141414"/>
      <circle cx="40" cy="46" r="2.2" fill="#FFFFFF"/>
      <circle cx="64" cy="46" r="2.2" fill="#FFFFFF"/>
      <path d="M 40 65 Q 50 72 60 65" fill="none" stroke="#141414" stroke-width="4" stroke-linecap="round"/>
    `,
    squint: `
      <line x1="31" y1="48" x2="45" y2="48" stroke="#141414" stroke-width="4.5" stroke-linecap="round"/>
      <circle cx="62" cy="48" r="6" fill="#141414"/>
      <path d="M 40 66 Q 50 62 60 66" fill="none" stroke="#141414" stroke-width="4" stroke-linecap="round"/>
    `,
    roast: `
      <line x1="32" y1="43" x2="44" y2="53" stroke="#141414" stroke-width="4" stroke-linecap="round"/>
      <line x1="44" y1="43" x2="32" y2="53" stroke="#141414" stroke-width="4" stroke-linecap="round"/>
      <line x1="56" y1="43" x2="68" y2="53" stroke="#141414" stroke-width="4" stroke-linecap="round"/>
      <line x1="68" y1="43" x2="56" y2="53" stroke="#141414" stroke-width="4" stroke-linecap="round"/>
      <path d="M 38 69 Q 50 60 62 69" fill="none" stroke="#141414" stroke-width="4" stroke-linecap="round"/>
    `,
  };

  return `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" width="100%" height="100%">
    <!-- Beret -->
    <ellipse cx="52" cy="21" rx="28" ry="11" fill="#FF4D2E" stroke="#141414" stroke-width="3.5" transform="rotate(-8 52 21)"/>
    <line x1="51" y1="11" x2="53" y2="5" stroke="#141414" stroke-width="3.5" stroke-linecap="round"/>
    <!-- Robot Head -->
    <rect x="16" y="25" width="68" height="62" rx="16" fill="#FFFFFF" stroke="#141414" stroke-width="4"/>
    <!-- Screen -->
    <rect x="24" y="34" width="52" height="44" rx="10" fill="#FACC15" stroke="#141414" stroke-width="2.5"/>
    <!-- Ears -->
    <rect x="8" y="46" width="8" height="18" rx="3" fill="#2563EB" stroke="#141414" stroke-width="3"/>
    <rect x="84" y="46" width="8" height="18" rx="3" fill="#2563EB" stroke="#141414" stroke-width="3"/>
    ${faces[mood] || faces.idle}
  </svg>`;
}

export function getScoreEmoji(score) {
  if (score >= 85) return '🔥';
  if (score >= 65) return '🎨';
  if (score >= 40) return '😅';
  return '💀';
}

export function getScoreMood(score) {
  if (score >= 85) return 'hyped';
  if (score >= 65) return 'impressed';
  if (score >= 40) return 'squint';
  return 'roast';
}

export function getTier(totalScore) {
  if (totalScore >= 600) return { title: 'Certified Sketch Genius 👑', mood: 'hyped' };
  if (totalScore >= 510) return { title: 'Speed Picasso ⚡', mood: 'hyped' };
  if (totalScore >= 420) return { title: 'Certified Doodler 🎨', mood: 'impressed' };
  if (totalScore >= 310) return { title: 'Napkin Artist ✏️', mood: 'impressed' };
  if (totalScore >= 180) return { title: 'Chaotic Scribbler 🌀', mood: 'squint' };
  return { title: 'Finger-Painting Felon 💀', mood: 'roast' };
}

const QUIP_POOLS = {
  blank: [
    "Bold minimalist choice: literally nothing.",
    "Invisible ink doesn't count, bestie.",
    "Did your finger freeze or is this modern art?",
    "Zero pixels, maximum confidence.",
    "I'm an AI, not a mind reader. Draw something!",
  ],
  legendary: [ // 85-100
    "Hang it in the Louvre before the ink dries.",
    "10 seconds?! Are you secretly a printer?",
    "I didn't even have to squint. Unbelievable.",
    "Picasso is shaking in his beret right now.",
    "Okay, show-off. That's genuinely impressive.",
    "Clean, iconic, instantly recognizable. 10/10 panic.",
    "My neural networks just stood up and clapped.",
    "Not a single wasted pixel. Pure speedrun art.",
    "You actually cooked in 10 seconds flat.",
    "Museum-grade chaos. Frame this immediately.",
  ],
  solid: [ // 65-84
    "Honestly? I see the vision. Nice work!",
    "A little chaotic, totally readable. Respect.",
    "My eyes hurt a tiny bit, but I got it right away!",
    "Solid doodle energy. Would stick on a fridge.",
    "You beat the panic timer AND my judgment.",
    "Slightly cursed, mostly accurate. I'll take it!",
    "Not gallery art, definitely group-chat gold.",
    "Fast hands! I knew what it was before I blinked.",
    "Surprisingly coherent for a 10-second sprint.",
    "Good lines, decent vibes, strong pass.",
  ],
  mid: [ // 40-64
    "If I tilt my head 45 degrees and squint... maybe?",
    "This is either {prompt} or a cry for help.",
    "I see what you TRIED to do. Keyword: tried.",
    "Half {prompt}, half abstract crime scene.",
    "My brain lagged trying to decode this one.",
    "You definitely had a concept. Execution ran out of time.",
    "Looks like {topGuess} had a rough week.",
    "I'm giving partial credit for pure confidence.",
    "Somewhere in those lines, {prompt} is screaming to get out.",
    "Close enough to argue about in the comments.",
  ],
  disaster: [ // 1-39
    "Be honest: did you draw this with your elbow?",
    "I'm 99% sure this is {topGuess}, not {prompt}.",
    "Not even NASA's computers could tell that's {prompt}.",
    "This looks like a Wi-Fi password drawn in the dark.",
    "I showed this to my circuits and they asked for a lawyer.",
    "That's not {prompt}, that's a Rorschach test.",
    "Somewhere an art teacher just felt a sudden chill.",
    "Did a sneeze happen mid-stroke? Tell the truth.",
    "Bold of you to submit a crime scene as art.",
    "If {prompt} ever looked like this, I'd call the police.",
    "I genuinely thought you drew {topGuess}. I'm sorry.",
    "10 seconds is short, yes, but WHAT is this?!",
  ],
};

function pickLine(pool, ctx) {
  const raw = pool[Math.floor(Math.random() * pool.length)];
  return raw
    .replaceAll('{prompt}', ctx.prompt)
    .replaceAll('{topGuess}', ctx.topGuess || 'a mystery blob');
}

/**
 * Clean hook for optional Gemini free-tier reaction quips later.
 * Currently unwired (no API key). To enable later, plug in your Gemini proxy/key here
 * and return a 1-sentence witty string; any failure automatically falls back to local quips.
 */
async function fetchGeminiQuip(_ctx) {
  return null;
}

export async function getReactionQuip(ctx) {
  // Optional future LLM quip hook (falls back immediately when null)
  try {
    const llmLine = await fetchGeminiQuip(ctx);
    if (llmLine && typeof llmLine === 'string') return llmLine.trim();
  } catch {}

  if (ctx.blank) return pickLine(QUIP_POOLS.blank, ctx);
  if (ctx.score >= 85) return pickLine(QUIP_POOLS.legendary, ctx);
  if (ctx.score >= 65) return pickLine(QUIP_POOLS.solid, ctx);
  if (ctx.score >= 40) return pickLine(QUIP_POOLS.mid, ctx);
  return pickLine(QUIP_POOLS.disaster, ctx);
}
