/** The words of the logo editor (RNF-08). Ids come from data/own-team.json logo. */
import { t } from "../../texts";

export const SHAPE = {
  none: () => t("Sin escudo", "No badge"), shield: () => t("Escudo", "Shield"), circle: () => t("Círculo", "Circle"), hexagon: () => t("Hexágono", "Hexagon"), diamond: () => t("Rombo", "Diamond"),
  crest: () => t("Blasón", "Crest"), badge: () => t("Placa", "Plate"), wing: () => t("Alas", "Winged"), square: () => t("Cuadrado", "Square"), pentagon: () => t("Pentágono", "Pentagon"),
};
export const FIELD = {
  solid: () => t("Liso", "Solid"), halves: () => t("Mitades", "Halves"), quarters: () => t("Cuartos", "Quarters"), diagonal: () => "Diagonal", stripes: () => t("Listas", "Stripes"),
  chevron: () => t("Flechas", "Chevron"), sunburst: () => t("Rayos", "Rays"), checker: () => t("Cuadros", "Chequers"),
};
export const SYMBOL = {
  none: () => t("Ninguno", "None"), bolt: () => t("Rayo", "Bolt"), bull: () => t("Toro", "Bull"), horse: () => t("Caballo", "Horse"), eagle: () => t("Águila", "Eagle"), lion: () => t("León", "Lion"),
  wolf: () => t("Lobo", "Wolf"), shark: () => t("Tiburón", "Shark"), phoenix: () => t("Fénix", "Phoenix"), crown: () => t("Corona", "Crown"), star: () => t("Estrella", "Star"), helmet: () => t("Casco", "Helmet"),
  piston: () => t("Pistón", "Piston"), gear: () => t("Engranaje", "Gear"), wheel: () => t("Rueda", "Wheel"), flag: () => t("Bandera", "Flag"), wings: () => t("Alas", "Wings"), arrow: () => t("Flechas", "Arrows"),
  mountain: () => t("Montaña", "Mountain"), wave: () => t("Ola", "Wave"), flame: () => t("Llama", "Flame"), comet: () => t("Cometa", "Comet"), monogram: () => t("Siglas", "Code"),
};
export const LAYOUT = { stacked: () => t("Nombre debajo", "Name below"), inline: () => t("Nombre al lado", "Name beside"), symbol: () => t("Solo escudo", "Badge only"), wordmark: () => t("Solo nombre", "Name only") };
export const FONT = { archivo: () => t("Ancha", "Wide"), condensed: () => t("Estrecha", "Narrow"), serif: () => t("Clásica", "Classic"), mono: () => t("Técnica", "Technical") };
export const INK = { field: () => t("Fondo", "Background"), field2: () => t("Dibujo del fondo", "Pattern"), symbol: () => t("Símbolo", "Symbol"), border: () => t("Borde", "Border"), text: () => t("Nombre", "Name") };
export const ROLE_NAME = { primary: () => t("Principal", "Main"), secondary: () => t("Secundario", "Second"), accent: () => t("Acento", "Accent"), carbon: () => t("Carbono", "Carbon") };

export const ISSUE = {
  symbol: () => t("El símbolo se distingue mal de su fondo.", "The symbol is hard to tell from its background."),
  field: () => t("El dibujo del fondo casi no se ve.", "The background pattern barely shows."),
  text: () => t("El nombre se lee mal sobre las pantallas oscuras del juego.", "The name is hard to read on the game's dark screens."),
};
export const UPLOAD_ERROR = {
  type: () => t("Ese archivo no es una imagen PNG, JPEG o WebP.", "That file is not a PNG, JPEG or WebP picture."),
  svg: () => t("Los SVG no se admiten. Expórtalo como PNG y vuelve a subirlo.", "SVG files are not accepted. Export it as PNG and upload it again."),
  heavy: () => t("La imagen es demasiado grande. El máximo son 12 MB y 10 000 px de lado.", "The picture is too large. The limit is 12 MB and 10,000 px per side."),
  small: () => t("La imagen es demasiado pequeña. Usa una de al menos 16 px de lado.", "The picture is too small. Use one at least 16 px wide or tall."),
  decode: () => t("No se ha podido abrir la imagen. Puede estar dañada.", "The picture could not be opened. It may be damaged."),
  size: () => t("La imagen tiene demasiado detalle para guardarla. Prueba con una más sencilla.", "The picture has too much detail to be saved. Try a simpler one."),
};
