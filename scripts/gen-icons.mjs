// Makes the app's icons (and the profile picture) from scripts/icon-source.webp: just the scenery, nothing on it.
// Run: node scripts/gen-icons.mjs, then mac/build.sh for the Mac app.
import sharp from "sharp";

/** The scenery, cropped square around the tree and the meadow. scale is unused: the picture is always full-bleed. */
export async function art(size, _scale = 1, { radius = 0 } = {}) {
  const src = sharp("scripts/icon-source.webp");
  const { width, height } = await src.metadata();
  const top = Math.min(height - width, Math.round(height * 0.28));
  let img = sharp(await src.extract({ left: 0, top, width, height: width }).resize(1024, 1024).toBuffer()).ensureAlpha();
  if (radius) img = img.composite([{ input: Buffer.from(`<svg width="1024" height="1024"><rect width="1024" height="1024" rx="${radius}" fill="#fff"/></svg>`), blend: "dest-in" }]);
  return sharp(await img.png().toBuffer()).resize(size, size).png().toBuffer();
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const save = async (path, size, scale, opts) => sharp(await art(size, scale, opts)).toFile(path);
  await save("public/icons/icon-192.png", 192, 1, { radius: 226 });
  await save("public/icons/icon-512.png", 512, 1, { radius: 226 });
  await save("public/icons/maskable-512.png", 512, 1);
  await save("public/icons/profile.jpg", 512, 1);
  await save("src/app/apple-icon.png", 180, 1);
  await save("src/app/icon.png", 64, 1, { radius: 180 });
  console.log("icons written");
}
