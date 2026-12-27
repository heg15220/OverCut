/**
 * The player's own picture as a logo (RF-CAR-06, RNF-06): read, squared and re-encoded in the browser, so what is
 * saved is always a small bitmap this file made. Nothing is sent anywhere. An SVG is refused: it can carry scripts.
 */
import { catalog } from "../../../engine/ownTeam/brand";

export const MAX_SIDE = 256;
/** Larger than any photo of a phone; past it, decoding would only freeze the page. */
export const MAX_FILE_BYTES = 12 * 1024 * 1024;
export const MAX_SOURCE_SIDE = 10000;
export const ACCEPT = "image/png,image/jpeg,image/webp";

/** Codes: "type" | "svg" | "heavy" | "decode" | "small" | "size". The editor has the words. */
export class LogoFileError extends Error {
  constructor(code) {
    super(code);
    this.name = "LogoFileError";
    this.code = code;
  }
}

/** The kind of a picture from its first bytes: a file's name and declared type can lie. */
export const sniff = (bytes) => {
  const text = String.fromCharCode(...bytes.slice(0, 256));
  if (bytes[0] === 0x89 && text.slice(1, 4) === "PNG") return "png";
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "jpeg";
  if (text.slice(0, 4) === "RIFF" && text.slice(8, 12) === "WEBP") return "webp";
  if (/<svg|<\?xml|<!doctype svg/i.test(text)) return "svg";
  return null;
};

const readBytes = (blob) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(new Uint8Array(reader.result));
  reader.onerror = () => reject(new LogoFileError("decode"));
  reader.readAsArrayBuffer(blob);
});

const decode = (blob) => new Promise((resolve, reject) => {
  const url = URL.createObjectURL(blob);
  const image = new Image();
  image.onload = () => { URL.revokeObjectURL(url); resolve(image); };
  image.onerror = () => { URL.revokeObjectURL(url); reject(new LogoFileError("decode")); };
  image.src = url;
});

const QUALITIES = [0.92, 0.82, 0.7, 0.55];
const SIDES = [MAX_SIDE, 208, 160, 128, 96];

/** The whole picture, centred in a square with clear margins, as the biggest data URL that fits in `limit`. */
export const encodeSquare = (picture, limit = catalog.limits.image) => {
  const [width, height] = [picture.naturalWidth || picture.width, picture.naturalHeight || picture.height];
  if (!width || !height) throw new LogoFileError("decode");
  if (width > MAX_SOURCE_SIDE || height > MAX_SOURCE_SIDE) throw new LogoFileError("heavy");
  if (Math.max(width, height) < 16) throw new LogoFileError("small");
  const longest = Math.max(width, height);
  // A small picture is not blown up; a big one tries every step down until it fits the save.
  const first = Math.min(MAX_SIDE, longest);
  for (const side of [first, ...SIDES.filter((value) => value < first)]) {
    const canvas = document.createElement("canvas");
    canvas.width = side;
    canvas.height = side;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new LogoFileError("decode");
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    const fit = side / longest;
    ctx.drawImage(picture, (side - width * fit) / 2, (side - height * fit) / 2, width * fit, height * fit);
    // A browser without WebP encoding answers with a PNG, which is as valid.
    for (const quality of QUALITIES) {
      const url = canvas.toDataURL("image/webp", quality);
      if (/^data:image\/(webp|png);base64,/.test(url) && url.length <= limit) return url;
    }
  }
  throw new LogoFileError("size");
};

/** A chosen file as the text saved in `brand.logo.image`, or a `LogoFileError` that says why not. */
export const readLogoFile = async (file) => {
  if (!file) throw new LogoFileError("type");
  if (/svg/i.test(file.type || "") || /\.svgz?$/i.test(file.name || "")) throw new LogoFileError("svg");
  if (file.size > MAX_FILE_BYTES) throw new LogoFileError("heavy");
  const kind = sniff(await readBytes(file.slice(0, 512)));
  if (kind === "svg") throw new LogoFileError("svg");
  if (!kind) throw new LogoFileError("type");
  return encodeSquare(await decode(file));
};
