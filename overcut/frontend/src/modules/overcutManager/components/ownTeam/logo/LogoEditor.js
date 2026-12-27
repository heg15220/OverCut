/**
 * The logo editor of a built team (RF-CAR-06, RNF-08, RNF-09). Controlled: it reads `brand` and hands a new brand to
 * `onChange` with only `logo` changed; the brand it was given is never touched. Undo belongs to the studio: the second
 * argument of `onChange` names a gesture (a dragged slider, a word) so its steps count as one. Every choice is a native radio, slider or button, so the keyboard and a screen reader need nothing special.
 */
import React, { useId, useMemo, useRef, useState } from "react";
import { catalog, colorOf, normalizeBrand } from "../../../engine/ownTeam/brand";
import { Tabs } from "../../atoms";
import { IconAlert, IconShuffle, IconTrash, IconUpload } from "../../icons";
import { t } from "../../texts";
import { FIELD, FONT, INK, ISSUE, LAYOUT, ROLE_NAME, SHAPE, SYMBOL, UPLOAD_ERROR } from "./logoTexts";
import { PANEL, PRESETS, applyPreset, contrastIssues, randomLogo } from "./presets";
import { SHAPES } from "./shapes";
import { SYMBOLS } from "./symbols";
import { TeamLogo } from "./TeamLogo";
import { ACCEPT, readLogoFile } from "./upload";
import "./logoEditor.css";

const { logo: marks, roles, limits } = catalog;
const LIGHT = "#f3f1e9";
const isHex = (value) => /^#/.test(value);

/** A group of radios drawn as tiles. */
const Tiles = ({ legend, options, names, value, onPick, draw, wide = false }) => {
  const name = useId();
  return (
    <fieldset className="lg-group">
      <legend>{legend}</legend>
      <div className={`lg-tiles${wide ? " lg-tiles--wide" : ""}`}>
        {options.map((id) => (
          <label key={id} className={`lg-tile${value === id ? " is-on" : ""}`}>
            <input type="radio" name={name} value={id} checked={value === id} onChange={() => onPick(id)} />
            {draw && <span className="lg-tile__art" aria-hidden="true">{draw(id)}</span>}
            <span className="lg-tile__name">{names[id]()}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
};

const Slider = ({ label, value, min, max, step, shown, onChange }) => (
  <label className="lg-slider">
    <span>{label}</span>
    <output>{shown}</output>
    <input type="range" min={min} max={max} step={step} value={value} aria-valuetext={shown} onChange={(event) => onChange(Number(event.target.value))} />
  </label>
);

/** One part of the logo and the team colour it wears, or any other. */
const InkRow = ({ brand, ink, value, onPick }) => {
  const name = useId();
  const own = isHex(value);
  return (
    <fieldset className="lg-ink">
      <legend>{INK[ink]()}</legend>
      <div className="lg-ink__row">
        {roles.map((role) => (
          <label key={role} className={`lg-swatch${value === role ? " is-on" : ""}`} title={ROLE_NAME[role]()}>
            <input type="radio" name={name} checked={value === role} onChange={() => onPick(role)} />
            <i style={{ background: colorOf(brand, role) }} aria-hidden="true" />
            <span className="mn-sr">{ROLE_NAME[role]()}</span>
          </label>
        ))}
        <label className={`lg-swatch lg-swatch--own${own ? " is-on" : ""}`}>
          <input type="color" value={colorOf(brand, value)} onChange={(event) => onPick(event.target.value)} />
          <span>{own ? value : t("Otro", "Other")}<span className="mn-sr"> · {INK[ink]()}</span></span>
        </label>
      </div>
    </fieldset>
  );
};

const mark = (d) => <svg viewBox="0 0 100 100" focusable="false"><path d={d} fill="currentColor" fillRule="evenodd" /></svg>;
const NOTHING = <svg viewBox="0 0 100 100" focusable="false"><path d="M18 82L82 18" stroke="currentColor" strokeWidth="7" /></svg>;

export default function LogoEditor({ brand: given, short = "", name = "", onChange }) {
  const brand = useMemo(() => normalizeBrand(given), [given]);
  const { logo } = brand;
  const [tab, setTab] = useState("ideas");
  const [message, setMessage] = useState(null); // { tone: "info" | "error", text }
  const [reading, setReading] = useState(false);
  const file = useRef(null);
  // The picture is read while the player may go on editing: apply it to the logo of that moment.
  const live = useRef(null);
  live.current = { given, logo };

  const change = (next, gesture = null) => {
    setMessage(null);
    onChange?.({ ...(live.current.given || brand), logo: next }, gesture);
  };
  const set = (patch, gesture) => change({ ...live.current.logo, ...patch }, gesture);
  const setInk = (ink, value) => set({ colors: { ...live.current.logo.colors, [ink]: value } }, isHex(value) ? `ink-${ink}` : null);

  const upload = async (event) => {
    const chosen = event.target.files?.[0];
    event.target.value = "";
    if (!chosen) return;
    setReading(true);
    try {
      const image = await readLogoFile(chosen);
      set({ image, symbolScale: 1, symbolY: 0 });
      setMessage({ tone: "info", text: t("Imagen añadida. Se guarda en tu partida y no sale de este navegador.", "Picture added. It is kept in your save and never leaves this browser.") });
    } catch (error) {
      setMessage({ tone: "error", text: (UPLOAD_ERROR[error?.code] || UPLOAD_ERROR.decode)() });
    } finally {
      setReading(false);
    }
  };

  const ideas = useMemo(() => PRESETS.map((preset) => {
    const base = { ...brand, logo: { ...brand.logo, image: null } };
    return { preset, brand: { ...brand, logo: normalizeBrand({ ...base, logo: applyPreset(base, preset) }).logo } };
    // Only the colours and the text change what an idea looks like.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [brand.colors.primary, brand.colors.secondary, brand.colors.accent, brand.logo.text]);
  const issues = contrastIssues(brand);
  const badgeOnly = (patch) => ({ ...brand, logo: { ...logo, image: null, ...patch } });
  const hasShape = logo.shape !== "none";
  const showsBadge = logo.layout !== "wordmark";
  const inks = ["field", "field2", "symbol", "border", "text"].filter((ink) => ({
    field: hasShape || !showsBadge, field2: (hasShape && logo.field !== "solid") || !showsBadge, symbol: showsBadge && !logo.image && logo.symbol !== "none", border: showsBadge && hasShape && logo.border >= 0.01, text: logo.layout !== "symbol",
  }[ink]));
  const percent = (value) => `${Math.round(value * 100)} %`;
  const tabs = [["ideas", t("Ideas", "Ideas")], ["badge", t("Escudo", "Badge")], ["symbol", t("Símbolo", "Symbol")], ["name", t("Nombre", "Name")], ["colors", t("Colores", "Colours")]].map(([value, label]) => ({ value, label }));
  const title = t(`Logotipo de ${name || "OverCut"}`, `${name || "OverCut"} logo`);
  const wordmarkNote = !showsBadge && <p className="lg-note">{t("Ahora solo se ve el nombre. El escudo sigue saliendo en las tablas.", "Only the name shows now. The badge still appears in the tables.")}</p>;

  return (
    <div className="lg">
     <div className="lg-cols">
      <div className="lg-view">
        <div className="lg-stage" style={{ background: PANEL }}><TeamLogo brand={brand} short={short} name={name} title={title} width="100%" height="100%" /></div>
        <div className="lg-proofs" aria-hidden="true">
          <span style={{ background: LIGHT }}><TeamLogo brand={brand} short={short} name={name} width="100%" height="100%" on={LIGHT} /></span>
          <span style={{ background: brand.colors.primary }}><TeamLogo brand={brand} short={short} name={name} width="100%" height="100%" on={brand.colors.primary} /></span>
          <span className="lg-proofs__row">
            <TeamLogo brand={brand} short={short} layout="symbol" size={20} compact />
            <b>{short || "OVC"}</b>
            <TeamLogo brand={brand} short={short} layout="symbol" size={36} />
          </span>
        </div>
        <div className="lg-tools">
          <button type="button" className="mn-btn" onClick={() => change(randomLogo(brand))}><IconShuffle size={16} />{t("Al azar", "Random")}</button>
        </div>
        {issues.length > 0 && (
          <ul className="lg-issues">
            {issues.map((issue) => (
              <li key={issue.id}>
                <IconAlert size={16} />
                <span>{ISSUE[issue.id]()}</span>
                <button type="button" className="mn-btn mn-btn--sm" onClick={() => set({ colors: { ...logo.colors, ...issue.fix } })}>{t("Corregir", "Fix")}<span className="mn-sr"> · {INK[Object.keys(issue.fix)[0]]()}</span></button>
              </li>
            ))}
          </ul>
        )}
        <p className={`lg-message${message?.tone === "error" ? " is-error" : ""}`} role={message?.tone === "error" ? "alert" : "status"}>{message?.text}</p>
      </div>

      <div className="lg-controls">
        <Tabs options={tabs} value={tab} onChange={setTab} label={t("Partes del logotipo", "Parts of the logo")} />
        <div role="tabpanel" aria-label={tabs.find((entry) => entry.value === tab).label} className="lg-panel">
          {tab === "ideas" && (
            <div className="lg-ideas">
              {ideas.map(({ preset, brand: idea }) => (
                <button type="button" key={preset.id} onClick={() => change(idea.logo)}>
                  <TeamLogo brand={idea} short={short} name={name} width="100%" height={92} />
                  <span>{t(preset.es, preset.en)}</span>
                </button>
              ))}
            </div>
          )}

          {tab === "badge" && (
            <>
              {wordmarkNote}
              <Tiles legend={t("Forma", "Shape")} options={marks.shapes} names={SHAPE} value={logo.shape} onPick={(shape) => set({ shape, border: shape !== "none" && !hasShape && logo.border < 0.01 ? 0.06 : logo.border })}
                draw={(id) => (id === "none" ? NOTHING : mark(SHAPES[id].d))} />
              {hasShape && (
                <>
                  <Tiles legend={t("Dibujo del fondo", "Background pattern")} options={marks.fields} names={FIELD} value={logo.field} onPick={(field) => set({ field })}
                    draw={(id) => <TeamLogo brand={badgeOnly({ field: id, symbol: "none" })} layout="symbol" width="100%" height="100%" />} />
                  <Slider label={t("Grosor del borde", "Border width")} value={logo.border} min={0} max={0.16} step={0.01} shown={percent(logo.border)} onChange={(border) => set({ border }, "border")} />
                </>
              )}
            </>
          )}

          {tab === "symbol" && (
            <>
              {wordmarkNote}
              <div className="lg-group">
                <h4>{t("Tu propia imagen", "Your own picture")}</h4>
                <div className="lg-upload">
                  {logo.image && <img src={logo.image} alt={t("Tu imagen", "Your picture")} width="56" height="56" />}
                  <button type="button" className="mn-btn" onClick={() => file.current?.click()} disabled={reading}><IconUpload size={16} />{reading ? t("Preparando la imagen", "Preparing the picture") : logo.image ? t("Cambiar imagen", "Change picture") : t("Subir imagen", "Upload picture")}</button>
                  {logo.image && <button type="button" className="mn-btn mn-btn--ghost" onClick={() => set({ image: null })}><IconTrash size={16} />{t("Quitar", "Remove")}</button>}
                  <input ref={file} type="file" accept={ACCEPT} onChange={upload} hidden aria-label={t("Subir imagen", "Upload picture")} />
                </div>
                <p className="lg-note">{t("PNG, JPEG o WebP. Mejor cuadrada y con fondo transparente. No sale de este navegador.", "PNG, JPEG or WebP. Best square, with a transparent background. It never leaves this browser.")}</p>
              </div>
              <Tiles legend={t("Símbolo", "Symbol")} options={marks.symbols} names={SYMBOL} value={logo.image ? null : logo.symbol} onPick={(symbol) => set({ symbol, image: null })}
                draw={(id) => (id === "none" ? NOTHING : id === "monogram" ? <b>{short || "OVC"}</b> : mark(SYMBOLS[id].d))} />
              <Slider label={t("Tamaño", "Size")} value={logo.symbolScale} min={0.5} max={1.6} step={0.05} shown={percent(logo.symbolScale)} onChange={(symbolScale) => set({ symbolScale }, "scale")} />
              <Slider label={t("Altura", "Height")} value={-logo.symbolY} min={-0.4} max={0.4} step={0.02} shown={`${logo.symbolY < 0 ? "+" : logo.symbolY > 0 ? "−" : ""}${Math.abs(Math.round(logo.symbolY * 100))}`} onChange={(up) => set({ symbolY: up ? -up : 0 }, "height")} />
            </>
          )}

          {tab === "name" && (
            <>
              <Tiles wide legend={t("Composición", "Layout")} options={marks.layouts} names={LAYOUT} value={logo.layout} onPick={(layout) => set({ layout })}
                draw={(id) => <TeamLogo brand={brand} short={short} name={name} layout={id} width="100%" height="100%" />} />
              <Tiles wide legend={t("Letra", "Lettering")} options={marks.fonts} names={FONT} value={logo.font} onPick={(font) => set({ font })}
                draw={(id) => <TeamLogo brand={badgeOnly({ font: id, shape: "none", symbol: "monogram", colors: { ...logo.colors, symbol: LIGHT } })} short={short} layout="symbol" compact width="100%" height="100%" />} />
              <label className="lg-text">
                <span>{t("Texto del logotipo", "Logo text")}</span>
                <input type="text" value={logo.text} maxLength={limits.name} placeholder={name || "OverCut Racing"} onChange={(event) => set({ text: event.target.value }, "text")} />
                <small>{t("Vacío usa el nombre del equipo.", "Empty uses the team name.")}</small>
              </label>
            </>
          )}

          {tab === "colors" && inks.map((ink) => <InkRow key={ink} brand={brand} ink={ink} value={logo.colors[ink]} onPick={(value) => setInk(ink, value)} />)}
        </div>
      </div>
     </div>
    </div>
  );
}
