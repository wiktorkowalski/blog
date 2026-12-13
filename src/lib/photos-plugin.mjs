// Sätteri mdast plugin: paragraphs that hold only images become photo galleries with captions.
//
//   ![Alt text](./a.jpg "Caption")     -> one photo, caption under it
//   ![..](./a.jpg "A")                  -> consecutive images in one paragraph
//   ![..](./b.jpg "B")                     become justified rows, each photo with its caption
//
// The caption is the image title, or the alt text when there is no title.
// Plain markdown stays readable on GitHub and in the VS Code preview.
//
// Output (styled in src/styles/global.css, opened by src/components/Lightbox.astro):
//
//   <div class="photos single|rows" role="group">
//     <div class="row" style="--sum:2.67">
//       <figure class="photo" style="--ar:1.3333"><img ...><figcaption>…</figcaption></figure>
//
// --ar is the photo's aspect ratio, read from the file, and --sum the row's total. With
// `flex-grow: var(--ar)` every photo in a row gets the same height and nothing is cropped,
// so portrait and landscape photos can share a row.
//
// Tables are also wrapped in <div class="table-wrap"> so a wide one scrolls on its own.
import { closeSync, openSync, readSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineMdastPlugin } from "satteri";

// A row is full at about three landscape photos (3 × 4:3).
const ROW_SUM = 4.2;
const DEFAULT_AR = 4 / 3;
// Gallery width on desktop in CSS px (--gallery in global.css), for the `sizes` hint.
const GALLERY_PX = 992;

const isBlank = (n) => (n.type === "text" && !n.value.trim()) || n.type === "break";

const box = (type, hName, hProperties, children) => ({ type, data: { hName, hProperties }, children });

// Size of a local JPEG or PNG, from its header. Anything else: undefined.
const cache = new Map();
function imageSize(url, fileURL) {
  if (!fileURL || /^([a-z]+:)?\/\//i.test(url) || url.startsWith("/")) return;
  let path;
  try {
    path = fileURLToPath(new URL(url, fileURL));
  } catch {
    return;
  }
  // Keyed by modification time too, so a replaced file is read again in `astro dev`.
  const key = `${path}:${statSync(path, { throwIfNoEntry: false })?.mtimeMs}`;
  if (!cache.has(key)) cache.set(key, readSize(path));
  return cache.get(key);
}

function readSize(path) {
  let fd;
  try {
    fd = openSync(path, "r");
    const b = Buffer.alloc(256 * 1024);
    const len = readSync(fd, b, 0, b.length, 0);
    if (b.toString("latin1", 1, 4) === "PNG")
      return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) };
    if (b[0] !== 0xff || b[1] !== 0xd8) return;
    // JPEG: walk the segments up to the first start-of-frame marker.
    for (let i = 2; i + 9 < len;) {
      if (b[i] !== 0xff) return;
      const marker = b[i + 1];
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
        return { width: b.readUInt16BE(i + 7), height: b.readUInt16BE(i + 5) };
      }
      i += 2 + b.readUInt16BE(i + 2);
    }
  } catch {
    // Unreadable file: Astro reports it properly later.
  } finally {
    if (fd !== undefined) closeSync(fd);
  }
}

// Split photos into rows of similar total aspect ratio, keeping their order.
function toRows(items) {
  const total = items.reduce((s, p) => s + p.ar, 0);
  const count = Math.max(1, Math.ceil(total / ROW_SUM - 0.01));
  const rows = [];
  let row = [];
  let done = 0;
  for (const [n, item] of items.entries()) {
    const left = items.length - n;
    const target = (total * (rows.length + 1)) / count;
    // Close the row when adding this photo would overshoot the target more than stopping short.
    const overshoots = row.length > 0 && done + item.ar - target > target - done;
    if (rows.length < count - 1 && (overshoots || left < count - rows.length)) {
      rows.push(row);
      row = [];
    }
    row.push(item);
    done += item.ar;
  }
  rows.push(row);
  return rows;
}

const round = (n) => Math.round(n * 10000) / 10000;

export const photos = defineMdastPlugin({
  name: "photos",
  paragraph(node, ctx) {
    const kids = node.children.filter((c) => !isBlank(c));
    if (!kids.length || !kids.every((c) => c.type === "image")) return;
    const items = kids.map((img) => {
      const size = imageSize(img.url, ctx.fileURL);
      return { img, ar: size ? size.width / size.height : DEFAULT_AR, width: size?.width };
    });
    const rows = toRows(items).map((row) => {
      const sum = row.reduce((s, p) => s + p.ar, 0);
      const figures = row.map(({ img, ar }) => {
        const cap = (img.title || img.alt || "").trim();
        const share = ar / sum;
        // Phones show at most two photos side by side (see the flex-basis in global.css).
        const sizes = `(min-width: 66rem) ${Math.round(GALLERY_PX * share)}px, ${row.length > 1 ? Math.max(50, Math.round(100 * share)) : 100}vw`;
        const image = { ...img, title: null, data: { ...img.data, hProperties: { sizes } } };
        const caption = cap ? [box("photoCaption", "figcaption", {}, [{ type: "text", value: cap }])] : [];
        return box("photo", "figure", { className: ["photo"], style: `--ar:${round(ar)}` }, [
          image,
          ...caption,
        ]);
      });
      // A photo on its own is never shown larger than the file (--w).
      const natural = kids.length === 1 && row[0].width ? `;--w:${row[0].width}px` : "";
      return box("photoRow", "div", { className: ["row"], style: `--sum:${round(sum)}${natural}` }, figures);
    });
    const layout = kids.length === 1 ? "single" : "rows";
    ctx.replaceNode(node, box("photos", "div", { className: ["photos", layout], role: "group" }, rows));
  },
  table(node, ctx) {
    ctx.wrapNode(node, box("tableWrap", "div", { className: ["table-wrap"] }, []));
  },
});
