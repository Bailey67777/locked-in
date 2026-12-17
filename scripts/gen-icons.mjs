// Makes the app's icons: "Hugo" in big letters with the green music note underneath, on black.
// Run: node scripts/gen-icons.mjs, then mac/build.sh for the Mac app.
import sharp from "sharp";

const note = (fill, dx, dy) => `<g transform="translate(${dx} ${dy})" fill="${fill}">
    <rect x="500" y="250" width="72" height="400" rx="10"/>
    <circle cx="440" cy="670" r="112"/>
    <path d="M572 250 C 580 350 660 410 770 420 L770 505 C 690 500 620 470 572 430 Z"/>
  </g>`;
const word = (fill, dx, dy) =>
  `<text x="${512 + dx}" y="${455 + dy}" text-anchor="middle" font-family="Helvetica Neue, Helvetica, Arial, sans-serif" font-weight="800" font-size="330" letter-spacing="-8" fill="${fill}">Hugo</text>`;

/** scale < 1 leaves a margin around the artwork (maskable icons, the Mac's icon margin). */
const svg = (scale, radius) => `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
  <rect width="1024" height="1024" rx="${radius}" fill="#000"/>
  <g transform="translate(512 512) scale(${scale}) translate(-512 -512)">
    ${word("#00b84a", -9, -6)}${word("#d4ff3a", 9, 6)}${word("#39ff7a", 0, 0)}
    <g transform="translate(512 735) scale(0.62) translate(-549 -516)">
      ${note("#00b84a", -18, -12)}${note("#d4ff3a", 18, 12)}${note("#39ff7a", 0, 0)}
    </g>
  </g></svg>`;

export async function art(size, scale = 1, { radius = 0 } = {}) {
  return sharp(Buffer.from(svg(scale, radius))).resize(size, size).png().toBuffer();
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const save = async (path, size, scale, opts) => sharp(await art(size, scale, opts)).toFile(path);
  await save("public/icons/icon-192.png", 192, 1, { radius: 226 });
  await save("public/icons/icon-512.png", 512, 1, { radius: 226 });
  await save("public/icons/maskable-512.png", 512, 0.8);
  await save("src/app/apple-icon.png", 180, 1);
  await save("src/app/icon.png", 64, 1, { radius: 180 });
  console.log("icons written");
}
