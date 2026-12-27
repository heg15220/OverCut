/**
 * The logo on a canvas texture: car, garage, suits, helmet (RF-CAR-06, RF-3D-02). Same orders as the SVG.
 *
 *   await loadLogoImage(brand);                 // fonts and uploaded picture; never rejects
 *   drawLogo(ctx, brand, { x, y, size, short, name });   // centred on x, y, inside a square of side `size`
 */
import { cssFont, layoutLogo } from "./layout";

const images = new Map();

const decode = (href) => new Promise((resolve) => {
  const image = new Image();
  image.onload = () => resolve(image);
  image.onerror = () => resolve(null);
  image.src = href;
});

/** At most this long for a web font: a slow network must not hold a texture back (the fallback face is drawn). */
const FONT_WAIT_MS = 3000;

/**
 * Gets ready what `drawLogo` needs and cannot wait for: the font of the brand and its uploaded picture. Resolves to
 * the decoded picture, or null when there is none (or it cannot be read). Draw again when it resolves.
 */
export const loadLogoImage = async (brand) => {
  const { image, font } = brand.logo;
  const fonts = typeof document !== "undefined" && document.fonts?.load
    ? Promise.race([document.fonts.load(cssFont(font, 64), "OverCut 0123").catch(() => null), new Promise((resolve) => { setTimeout(resolve, FONT_WAIT_MS); })])
    : null;
  if (image && !images.has(image)) {
    // Pictures tried and dropped in the editor must not pile up.
    if (images.size > 7) images.delete(images.keys().next().value);
    images.set(image, { ready: null, pending: decode(image).then((picture) => { const entry = images.get(image); if (entry) entry.ready = picture; return picture; }) });
  }
  const [picture] = await Promise.all([image ? images.get(image).pending : null, fonts]);
  return picture;
};

const drawText = (ctx, node) => {
  ctx.font = cssFont(node.font, node.size);
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  const paint = (text, x) => {
    if (node.stroke) ctx.strokeText(text, x, 0);
    ctx.fillText(text, x, 0);
  };
  if (node.xs) [...node.text].forEach((glyph, k) => paint(glyph, node.xs[k]));
  else {
    ctx.scale(node.width / (ctx.measureText(node.text).width || node.width), 1);
    paint(node.text, 0);
  }
};

/** Paints a laid-out logo into a box, centred and whole. */
export const paintLayout = (ctx, layout, { x, y, width, height }, picture = null) => {
  const scale = Math.min(width / layout.width, height / layout.height);
  ctx.save();
  ctx.translate(x - (layout.width * scale) / 2, y - (layout.height * scale) / 2);
  ctx.scale(scale, scale);
  ctx.lineJoin = "miter";
  ctx.miterLimit = 4;
  layout.nodes.forEach((node) => {
    ctx.save();
    if (node.clip && layout.clip) {
      const outline = new Path2D();
      outline.addPath(new Path2D(layout.clip.d), new DOMMatrix(layout.clip.m));
      ctx.clip(outline);
    }
    if (node.fill) ctx.fillStyle = node.fill;
    if (node.stroke) {
      ctx.strokeStyle = node.stroke;
      ctx.lineWidth = node.lineWidth;
    }
    if (node.type === "image") {
      if (picture) {
        const fit = Math.min(node.width / picture.width, node.height / picture.height);
        const [w, h] = [picture.width * fit, picture.height * fit];
        ctx.drawImage(picture, node.x + (node.width - w) / 2, node.y + (node.height - h) / 2, w, h);
      }
    } else {
      ctx.transform(...node.m);
      if (node.type === "text") drawText(ctx, node);
      else {
        const path = new Path2D(node.d);
        if (node.fill) ctx.fill(path, "evenodd");
        if (node.stroke) ctx.stroke(path);
      }
    }
    ctx.restore();
  });
  ctx.restore();
};

/**
 * @param x, y the centre of the logo; `size` the side of the square it fits in, or `width` and `height` of another box
 * @param on the paint behind it, so the name never vanishes; `layout` overrides the brand's
 * @param image the picture `loadLogoImage` gave, when the caller keeps it; by default the one already loaded
 * Returns the box really covered, { width, height }. `year` is accepted for the callers that paint by season: the
 * badge itself does not change with it.
 */
export const drawLogo = (ctx, brand, { x = 0, y = 0, size = 100, width = size, height = size, short = "", name = "", layout, on = null, compact = false, image = null } = {}) => {
  const laid = layoutLogo(brand, { short, name, layout, on, compact });
  paintLayout(ctx, laid, { x, y, width, height }, image || images.get(brand.logo.image)?.ready || null);
  const scale = Math.min(width / laid.width, height / laid.height);
  return { width: laid.width * scale, height: laid.height * scale };
};

