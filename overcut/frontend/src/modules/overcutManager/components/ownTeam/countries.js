/** The nationalities a team can have and their names (RF-CAR-06, RNF-08). Apart from texts.js, which every screen loads. */
import { NATIONALITIES } from "../../../overcutTrayectoria/components/atoms";
import { locale } from "../locale";

/** ISO 3166 codes offered as nationality; the browser names them in the player's language. */
const CODES = "ad ae al am ar at au az ba be bg bh bo br by ca ch cl cn co cr cu cy cz de dk do dz ec ee eg es fi fr gb ge gr gt hk hn hr hu id ie il in iq ir is it jo jp ke kr kw kz lb li lt lu lv ma mc md me mk mt mx my ng ni nl no nz om pa pe ph pl pr pt py qa ro rs ru sa se sg si sk sm sn sv th tn tr tw tz ua us uy uz ve vn za".split(" ");
const known = Object.fromEntries(NATIONALITIES.map((entry) => [entry.code, entry[locale] || entry.en]));
let regions = null;
try { regions = new Intl.DisplayNames([locale], { type: "region" }); } catch { /* an old browser keeps the short list */ }
export const countryName = (code) => {
  if (known[code]) return known[code];
  try { return regions?.of(String(code).toUpperCase()) || String(code).toUpperCase(); } catch { return String(code || "").toUpperCase(); }
};
export const COUNTRIES = (regions ? [...new Set([...Object.keys(known), ...CODES])] : Object.keys(known))
  .map((code) => ({ code, name: countryName(code) }))
  .sort((a, b) => a.name.localeCompare(b.name, locale));
/** Accents and case do not matter when searching. */
export const fold = (value) => String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
