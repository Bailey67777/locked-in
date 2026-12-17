// Makes the app's icons: a black tile with the red-and-cyan + post button. Run: node scripts/gen-icons.mjs
import sharp from "sharp";

const svg = (scale, radius) => `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
  <rect width="1024" height="1024" rx="${radius}" fill="#000"/>
  <g transform="translate(512 512) scale(${scale}) translate(-512 -512)">
    <rect x="262" y="372" width="420" height="280" rx="70" fill="#25f4ee"/>
    <rect x="342" y="372" width="420" height="280" rx="70" fill="#fe2c55"/>
    <rect x="292" y="372" width="440" height="280" rx="62" fill="#fff"/>
    <path d="M512 440v144M440 512h144" stroke="#000" stroke-width="26" stroke-linecap="round"/>
  </g></svg>`;
const save = (path, size, scale, radius = 0) => sharp(Buffer.from(svg(scale, radius))).resize(size, size).png().toFile(path);

await save("public/icons/icon-192.png", 192, 1.6, 226);
await save("public/icons/icon-512.png", 512, 1.6, 226);
await save("public/icons/maskable-512.png", 512, 1.3);
await save("src/app/apple-icon.png", 180, 1.6);
await save("src/app/icon.png", 64, 1.9, 180);
console.log("icons written");
