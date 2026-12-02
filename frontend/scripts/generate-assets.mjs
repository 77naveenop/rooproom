import fs from 'node:fs';
import path from 'node:path';

import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.resolve(__dirname, '../public/images');
fs.mkdirSync(outDir, { recursive: true });

const specs = [
  { file: 'cat-scrunchies.svg', label: 'Scrunchies', subtitle: 'Silk & Handblock', bg: '#F8F5F0', accent: '#D8B7B0', detail: '#8B6255', shape: 'scrunchie' },
  { file: 'cat-hair-pins.svg', label: 'Hair Pins', subtitle: 'Pearl & Brass', bg: '#EAE2D8', accent: '#D3B77D', detail: '#352D2B', shape: 'pins' },
  { file: 'cat-hair-bands.svg', label: 'Hair Bands', subtitle: 'Padded & Zardozi', bg: '#F8F5F0', accent: '#8B6255', detail: '#D3B77D', shape: 'band' },
  { file: 'cat-hair-clips.svg', label: 'Hair Clips', subtitle: 'Acetate & Bows', bg: '#EAE2D8', accent: '#352D2B', detail: '#D8B7B0', shape: 'claw' },
  { file: 'cat-gift-sets.svg', label: 'Gift Sets', subtitle: 'Keepsake Boxes', bg: '#F8F5F0', accent: '#D3B77D', detail: '#8B6255', shape: 'gift' },

  { file: 'prod-satin-scrunchie.svg', label: 'Mulberry Satin', subtitle: 'Anti-Frizz Scrunchie', bg: '#F8F5F0', accent: '#D8B7B0', detail: '#D3B77D', shape: 'scrunchie' },
  { file: 'prod-floral-scrunchie.svg', label: 'Bagh Floral', subtitle: 'Block-Print Cotton', bg: '#EAE2D8', accent: '#8B6255', detail: '#D8B7B0', shape: 'scrunchie' },
  { file: 'prod-traditional-scrunchie.svg', label: 'Banarasi Zari', subtitle: 'Festive Brocade', bg: '#F8F5F0', accent: '#D3B77D', detail: '#8B6255', shape: 'scrunchie' },
  { file: 'prod-pearl-pins.svg', label: 'Moti Pearl', subtitle: 'Set of 4 Pins', bg: '#EAE2D8', accent: '#D3B77D', detail: '#F8F5F0', shape: 'pins' },
  { file: 'prod-floral-pins.svg', label: 'Gulab Enamel', subtitle: 'Rose Motif Pins', bg: '#F8F5F0', accent: '#D8B7B0', detail: '#D3B77D', shape: 'pins' },
  { file: 'prod-gold-pins.svg', label: 'Jhumar Gold', subtitle: 'Heritage Matte Pins', bg: '#EAE2D8', accent: '#D3B77D', detail: '#352D2B', shape: 'pins' },
  { file: 'prod-padded-band.svg', label: 'Velvet Cloud', subtitle: 'Zero-Pinch Padded', bg: '#F8F5F0', accent: '#352D2B', detail: '#D8B7B0', shape: 'band' },
  { file: 'prod-embroidered-band.svg', label: 'Zardozi Silk', subtitle: 'Artisan Threadwork', bg: '#EAE2D8', accent: '#8B6255', detail: '#D3B77D', shape: 'band' },
  { file: 'prod-printed-band.svg', label: 'Jaipur Knot', subtitle: 'Printed Cotton Band', bg: '#F8F5F0', accent: '#D8B7B0', detail: '#8B6255', shape: 'band' },
  { file: 'prod-floral-claw.svg', label: 'Kamal Matte', subtitle: 'Lotus Claw Clip', bg: '#EAE2D8', accent: '#D8B7B0', detail: '#8B6255', shape: 'claw' },
  { file: 'prod-premium-claw.svg', label: 'Atelier Tortoise', subtitle: 'Sculptural Acetate', bg: '#F8F5F0', accent: '#352D2B', detail: '#D3B77D', shape: 'claw' },
  { file: 'prod-decorative-clips.svg', label: 'Kundan & Pearl', subtitle: 'Statement Clip Pair', bg: '#EAE2D8', accent: '#D3B77D', detail: '#8B6255', shape: 'claw' },
  { file: 'prod-bow-clip.svg', label: 'Silk Organza', subtitle: 'Long-Tail Bow Clip', bg: '#F8F5F0', accent: '#D8B7B0', detail: '#352D2B', shape: 'claw' },
  { file: 'prod-traditional-set.svg', label: 'Utsav Edit', subtitle: '4-Piece Traditional Set', bg: '#EAE2D8', accent: '#D3B77D', detail: '#8B6255', shape: 'gift' },
  { file: 'prod-mixed-gift-set.svg', label: 'Signature Box', subtitle: 'Everyday Gift Edit', bg: '#F8F5F0', accent: '#8B6255', detail: '#D8B7B0', shape: 'gift' },
  { file: 'placeholder.svg', label: 'ROOPROOM', subtitle: 'Boutique Accessory', bg: '#F8F5F0', accent: '#D8B7B0', detail: '#D3B77D', shape: 'gift' },
];

function shapeSvg(spec) {
  switch (spec.shape) {
    case 'scrunchie':
      return `
        <g transform="translate(300 280)">
          <circle r="128" fill="none" stroke="${spec.accent}" stroke-width="58" stroke-dasharray="28 8" stroke-linecap="round"/>
          <circle r="128" fill="none" stroke="${spec.detail}" stroke-width="3" opacity="0.55"/>
          <circle r="76" fill="${spec.bg}" stroke="${spec.detail}" stroke-width="1.5" opacity="0.45"/>
        </g>`;
    case 'pins':
      return `
        <g transform="translate(300 280)">
          <line x1="-130" y1="-35" x2="120" y2="-35" stroke="${spec.accent}" stroke-width="7" stroke-linecap="round"/>
          <circle cx="-75" cy="-35" r="16" fill="#F8F5F0" stroke="${spec.detail}" stroke-width="2"/>
          <circle cx="-30" cy="-35" r="13" fill="#F8F5F0" stroke="${spec.detail}" stroke-width="2"/>
          <circle cx="10" cy="-35" r="10" fill="#F8F5F0" stroke="${spec.detail}" stroke-width="2"/>
          <line x1="-110" y1="38" x2="135" y2="38" stroke="${spec.accent}" stroke-width="7" stroke-linecap="round"/>
          <circle cx="-55" cy="38" r="14" fill="${spec.detail}" opacity="0.85"/>
          <circle cx="-12" cy="38" r="14" fill="#F8F5F0" stroke="${spec.detail}" stroke-width="2"/>
        </g>`;
    case 'band':
      return `
        <g transform="translate(300 300)">
          <path d="M -125 60 C -140 -130, 140 -130, 125 60" fill="none" stroke="${spec.accent}" stroke-width="34" stroke-linecap="round"/>
          <path d="M -125 60 C -140 -130, 140 -130, 125 60" fill="none" stroke="${spec.detail}" stroke-width="2" stroke-dasharray="8 8" opacity="0.7"/>
          <ellipse cx="0" cy="-76" rx="22" ry="14" fill="${spec.detail}" opacity="0.9"/>
        </g>`;
    case 'claw':
      return `
        <g transform="translate(300 280)">
          <path d="M -115 25 C -85 -95, 85 -95, 115 25 L 90 55 L -90 55 Z" fill="${spec.accent}" opacity="0.92"/>
          <line x1="-68" y1="55" x2="-68" y2="95" stroke="${spec.accent}" stroke-width="11" stroke-linecap="round"/>
          <line x1="-22" y1="55" x2="-22" y2="95" stroke="${spec.accent}" stroke-width="11" stroke-linecap="round"/>
          <line x1="22" y1="55" x2="22" y2="95" stroke="${spec.accent}" stroke-width="11" stroke-linecap="round"/>
          <line x1="68" y1="55" x2="68" y2="95" stroke="${spec.accent}" stroke-width="11" stroke-linecap="round"/>
          <circle cx="0" cy="-16" r="18" fill="${spec.detail}" opacity="0.75"/>
        </g>`;
    case 'gift':
      return `
        <g transform="translate(300 285)">
          <rect x="-115" y="-65" width="230" height="150" rx="14" fill="#F8F5F0" stroke="${spec.accent}" stroke-width="4"/>
          <rect x="-125" y="-85" width="250" height="36" rx="10" fill="${spec.accent}" opacity="0.9"/>
          <line x1="0" y1="-85" x2="0" y2="85" stroke="${spec.detail}" stroke-width="14"/>
          <path d="M 0 -85 C -38 -125, -60 -95, 0 -85 C 60 -95, 38 -125, 0 -85" fill="none" stroke="${spec.detail}" stroke-width="5"/>
        </g>`;
  }
}

for (const spec of specs) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 720" width="600" height="720">
  <rect width="600" height="720" fill="${spec.bg}"/>
  <rect x="24" y="24" width="552" height="672" rx="20" fill="none" stroke="#D3B77D" stroke-width="1.2" opacity="0.45"/>
  <circle cx="300" cy="285" r="185" fill="#FFFFFF" opacity="0.55"/>
  ${shapeSvg(spec)}
  <text x="300" y="575" text-anchor="middle" font-family="Georgia, serif" font-size="34" fill="#352D2B" letter-spacing="1.5">${spec.label}</text>
  <text x="300" y="612" text-anchor="middle" font-family="system-ui, sans-serif" font-size="16" fill="#8B6255" letter-spacing="2.5">${spec.subtitle.toUpperCase()}</text>
  <text x="300" y="655" text-anchor="middle" font-family="Georgia, serif" font-size="13" fill="#352D2B" opacity="0.55" letter-spacing="4">ROOPROOM ATELIER</text>
</svg>`;
  fs.writeFileSync(path.join(outDir, spec.file), svg, 'utf8');
}

console.log(`Generated ${specs.length} ROOPROOM SVG assets in ${outDir}`);
