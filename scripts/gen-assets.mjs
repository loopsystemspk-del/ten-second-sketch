import sharp from 'sharp';
import fs from 'node:fs';

fs.mkdirSync('/workspace/ten-second-sketch/public', { recursive: true });

const ogSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <defs>
    <pattern id="dots" width="28" height="28" patternUnits="userSpaceOnUse">
      <circle cx="4" cy="4" r="1.6" fill="#D6D0C4"/>
    </pattern>
  </defs>
  <rect width="1200" height="630" fill="#FFFDF7"/>
  <rect width="1200" height="630" fill="url(#dots)"/>

  <!-- Bold top accent bar -->
  <rect x="0" y="0" width="1200" height="14" fill="#FF4D2E"/>

  <!-- Left badge -->
  <g transform="translate(72, 76)">
    <rect x="5" y="5" width="248" height="48" rx="12" fill="#141414"/>
    <rect x="0" y="0" width="248" height="48" rx="12" fill="#FACC15" stroke="#141414" stroke-width="3.5"/>
    <text x="124" y="32" font-family="DejaVu Sans, Arial, sans-serif" font-weight="800" font-size="22" text-anchor="middle" fill="#141414">DAILY AI GAME</text>
  </g>

  <!-- Main Title -->
  <text x="72" y="225" font-family="DejaVu Sans, Arial, sans-serif" font-weight="900" font-size="84" fill="#141414" letter-spacing="-2">TEN SECOND</text>
  <text x="72" y="315" font-family="DejaVu Sans, Arial, sans-serif" font-weight="900" font-size="84" fill="#FF4D2E" letter-spacing="-2">SKETCH</text>

  <!-- Subtitle -->
  <text x="72" y="388" font-family="DejaVu Sans, Arial, sans-serif" font-weight="700" font-size="30" fill="#333333">7 wild prompts. 10 seconds each.</text>
  <text x="72" y="430" font-family="DejaVu Sans, Arial, sans-serif" font-weight="700" font-size="30" fill="#333333">Draw fast — AI judges your chaos.</text>

  <!-- Pills -->
  <g transform="translate(72, 485)">
    <rect x="4" y="4" width="210" height="54" rx="14" fill="#141414"/>
    <rect x="0" y="0" width="210" height="54" rx="14" fill="#10B981" stroke="#141414" stroke-width="3.5"/>
    <text x="105" y="35" font-family="DejaVu Sans, Arial, sans-serif" font-weight="800" font-size="22" text-anchor="middle" fill="#141414">PLAY IN BROWSER</text>

    <rect x="234" y="4" width="180" height="54" rx="14" fill="#141414"/>
    <rect x="230" y="0" width="180" height="54" rx="14" fill="#FFFFFF" stroke="#141414" stroke-width="3.5"/>
    <text x="320" y="35" font-family="DejaVu Sans, Arial, sans-serif" font-weight="800" font-size="22" text-anchor="middle" fill="#141414">100% FREE</text>
  </g>

  <!-- Right mockup sketch card -->
  <g transform="translate(745, 78) rotate(2.5)">
    <rect x="10" y="10" width="380" height="450" rx="24" fill="#141414"/>
    <rect x="0" y="0" width="380" height="450" rx="24" fill="#FFFFFF" stroke="#141414" stroke-width="4.5"/>

    <!-- Card header -->
    <rect x="24" y="24" width="160" height="38" rx="10" fill="#FFF3E0" stroke="#141414" stroke-width="2.5"/>
    <text x="104" y="49" font-family="DejaVu Sans, Arial, sans-serif" font-weight="800" font-size="18" text-anchor="middle" fill="#141414">"a sad fridge"</text>

    <rect x="268" y="24" width="88" height="38" rx="10" fill="#FF4D2E" stroke="#141414" stroke-width="2.5"/>
    <text x="312" y="49" font-family="DejaVu Sans, Arial, sans-serif" font-weight="900" font-size="20" text-anchor="middle" fill="#FFFFFF">03.4s</text>

    <!-- Sad fridge doodle -->
    <rect x="122" y="96" width="136" height="225" rx="16" fill="none" stroke="#141414" stroke-width="8"/>
    <line x1="122" y1="176" x2="258" y2="176" stroke="#141414" stroke-width="7"/>
    <line x1="234" y1="122" x2="234" y2="156" stroke="#141414" stroke-width="7" stroke-linecap="round"/>
    <line x1="234" y1="200" x2="234" y2="246" stroke="#141414" stroke-width="7" stroke-linecap="round"/>
    <circle cx="164" cy="222" r="7" fill="#141414"/>
    <circle cx="204" cy="222" r="7" fill="#141414"/>
    <path d="M 160 268 Q 184 244 208 268" fill="none" stroke="#141414" stroke-width="7" stroke-linecap="round"/>
    <path d="M 160 238 Q 154 252 160 256 Q 166 252 160 238" fill="#2563EB"/>

    <!-- Score bar -->
    <rect x="24" y="352" width="332" height="72" rx="14" fill="#FACC15" stroke="#141414" stroke-width="3.5"/>
    <text x="48" y="397" font-family="DejaVu Sans, Arial, sans-serif" font-weight="900" font-size="30" fill="#141414">AI SCORE: 91/100</text>
  </g>
</svg>`;

const favSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="192" height="192" viewBox="0 0 192 192">
  <rect width="192" height="192" rx="40" fill="#FF4D2E"/>
  <rect x="14" y="14" width="164" height="164" rx="30" fill="#FFFDF7" stroke="#141414" stroke-width="10"/>
  <text x="96" y="114" font-family="DejaVu Sans, Arial, sans-serif" font-weight="900" font-size="78" text-anchor="middle" fill="#141414">10s</text>
  <rect x="34" y="132" width="124" height="16" rx="8" fill="#FACC15" stroke="#141414" stroke-width="5"/>
</svg>`;

await sharp(Buffer.from(ogSvg)).png({ compressionLevel: 9, palette: true }).toFile('/workspace/ten-second-sketch/public/og-preview.png');
await sharp(Buffer.from(favSvg)).png({ compressionLevel: 9, palette: true }).toFile('/workspace/ten-second-sketch/public/favicon.png');

const ogStat = fs.statSync('/workspace/ten-second-sketch/public/og-preview.png');
const favStat = fs.statSync('/workspace/ten-second-sketch/public/favicon.png');
console.log('og-preview.png:', (ogStat.size / 1024).toFixed(1), 'KB');
console.log('favicon.png:', (favStat.size / 1024).toFixed(1), 'KB');
