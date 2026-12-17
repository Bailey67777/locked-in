// Makes the app's icons: a black tile with a green music-note glyph (own drawing, layered like a glitch). Run: node scripts/gen-icons.mjs
import sharp from "sharp";

const note = (fill, dx, dy) => `<g transform="translate(${dx} ${dy})" fill="${fill}">
    <rect x="500" y="250" width="72" height="400" rx="10"/>
    <circle cx="440" cy="670" r="112"/>
    <path d="M572 250 C 580 350 660 410 770 420 L770 505 C 690 500 620 470 572 430 Z"/>
  </g>`;
const svg = (scale, radius) => `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
  <rect width="1024" height="1024" rx="${radius}" fill="#000"/>
  <g transform="translate(512 512) scale(${scale}) translate(-512 -512) translate(-34 -4)">
    ${note("#00b84a", -22, -14)}${note("#d4ff3a", 22, 14)}${note("#39ff7a", 0, 0)}
  </g></svg>`;
const save = (path, size, scale, radius = 0) => sharp(Buffer.from(svg(scale, radius))).resize(size, size).png().toFile(path);

await save("public/icons/icon-192.png", 192, 1.0, 226);
await save("public/icons/icon-512.png", 512, 1.0, 226);
await save("public/icons/maskable-512.png", 512, 0.8);
await save("src/app/apple-icon.png", 180, 1.0);
await save("src/app/icon.png", 64, 1.15, 180);
console.log("icons written");
