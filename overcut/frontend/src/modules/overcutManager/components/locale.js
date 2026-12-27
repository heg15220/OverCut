/** The language of the page, decided once: apart from texts.js so that its parts can be split without import cycles (RNF-08). */
const detectLocale = () => {
  if (typeof navigator === "undefined") return "es";
  const lang = (navigator.language || navigator.userLanguage || "es").toLowerCase();
  return lang.startsWith("es") ? "es" : "en";
};

export const locale = detectLocale();
export const t = (es, en) => (locale === "es" ? es : en);
