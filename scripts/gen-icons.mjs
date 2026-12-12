// Makes the app's icons: the journal (scripts/book-art/icon-book.png) lying on the book's own lawn.
// Run: node scripts/gen-icons.mjs, then mac/build.sh for the Mac app.
import sharp from "sharp";

/** A square of lawn with the book on it. `book` is how much of the square the book's frame takes. */
export async function art(size, book, { radius = 0 } = {}) {
  const lawn = await sharp("public/book/grass.webp")
    .extract({ left: 560, top: 820, width: 800, height: 800 })
    .resize(1024, 1024)
    .blur(0.8)
    .modulate({ brightness: 0.82 })
    .toBuffer();
  const side = Math.round(1024 * book);
  const offset = Math.round((1024 - side) / 2);
  let journal = sharp("scripts/book-art/icon-book.png").resize(side, side);
  // a frame wider than the square is trimmed to it
  if (side > 1024) journal = sharp(await journal.toBuffer()).extract({ left: -offset, top: -offset, width: 1024, height: 1024 });
  const layers = [{ input: await journal.toBuffer(), left: Math.max(0, offset), top: Math.max(0, offset) }];
  if (radius) {
    const mask = `<svg width="1024" height="1024"><rect width="1024" height="1024" rx="${radius}" fill="#fff"/></svg>`;
    layers.push({ input: Buffer.from(mask), blend: "dest-in" });
  }
  const flat = await sharp(lawn).ensureAlpha().composite(layers).png().toBuffer();
  return sharp(flat).resize(size, size).png({ quality: 92, compressionLevel: 9 }).toBuffer();
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const save = async (path, size, book, opts) => sharp(await art(size, book, opts)).toFile(path);
  await save("public/icons/icon-192.png", 192, 1.04, { radius: 226 });
  await save("public/icons/icon-512.png", 512, 1.04, { radius: 226 });
  await save("public/icons/maskable-512.png", 512, 0.8); // Android crops to a circle or a squircle
  await save("src/app/apple-icon.png", 180, 0.98); // iOS rounds the corners itself
  await save("src/app/icon.png", 64, 1.14, { radius: 180 }); // the browser tab: book as big as it will go
  console.log("icons written");
}
