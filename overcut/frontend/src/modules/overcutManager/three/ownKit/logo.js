/** The team's logo for the kit: components/ownTeam/logo draws it. `on` is the cloth or paint behind it. */
import { drawLogo, loadLogoImage } from "../../components/ownTeam/logo/draw";

/** Draw the logo centred on x, y inside a square of side `size`, in the canvas' current units. */
export const drawBrandLogo = (g, brand, { x, y, size, year, short = "", name = "", on = null }) => drawLogo(g, brand, { x, y, size, year, short, name, on });

/** Resolves when the logo's font and uploaded picture are ready: what was drawn before is then drawn again. */
export const loadBrandLogo = (brand) => loadLogoImage(brand).then(() => true, () => false);
