/**
 * The studio of Mi equipo (RF-CAR-06, RF-3D-01/02, RNF-08, RNF-09): the car on its turntable, always in sight, and one
 * section of decisions next to it. Controlled: `value` is the wizard's `custom` object and every change replaces it.
 * "create" is the wizard's step; "manage" is the redesign of a team that is already racing (MyTeam.js).
 */
import React, { Suspense, lazy, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Flag, Livery, Sheet, TeamBadge, readableOn } from "../atoms";
import { IconBook, IconBriefcase, IconCheck, IconCopy, IconFlag, IconHelmet, IconRearWing, IconShuffle, IconStar, IconTyre, IconTrophy } from "../icons";
import LogoEditor from "./logo/LogoEditor";
import { applyLook, baseName, decodeDesign, encodeDesign, homeTown, newDesign, shortOf, shuffleDesign, useDesignHistory, warningsOf, withBrand } from "./design";
import { CarSection, IdentitySection, KitSection, LiverySection, LookSection } from "./Sections";
import { ColourWarning, ProjectSection, SummarySection } from "./Project";
import { countryName } from "./countries";
import { SECTION, t } from "./texts";
import "../styles/ownTeam.css";

/** The driver and a mechanic take the car's place while their clothes are chosen; three.js loads with them. */
const KitPreview = lazy(() => import("../../three/ownKit/KitPreview"));

const ICONS = { look: IconStar, identity: IconFlag, logo: IconBook, car: IconRearWing, livery: IconTyre, kit: IconHelmet, project: IconBriefcase, summary: IconTrophy };
export const STUDIO_SECTIONS = {
  create: ["look", "identity", "logo", "car", "livery", "kit", "project", "summary"],
  manage: ["look", "identity", "logo", "car", "livery", "kit"],
};

/** The value once it has stopped changing for a moment: a colour being dragged does not repaint the 3D car every frame. */
const useSettled = (value, ms = 130) => {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return settled;
};

/** How far down the page the studio starts, so its height ends at the bottom of the window. */
const useTop = (ref) => {
  useLayoutEffect(() => {
    const node = ref.current;
    if (!node) return undefined;
    const fit = () => {
      node.style.setProperty("--mt-top", `${Math.max(0, Math.round(node.getBoundingClientRect().top + window.scrollY))}px`);
      const header = document.querySelector(".header, .mobile-header");
      const style = header && window.getComputedStyle(header);
      const covers = style && style.display !== "none" && ["fixed", "sticky"].includes(style.position);
      node.style.setProperty("--mt-head", `${covers ? Math.max(0, Math.round(header.getBoundingClientRect().bottom)) : 0}px`);
    };
    fit();
    const late = setTimeout(fit, 700);
    window.addEventListener("resize", fit);
    return () => { clearTimeout(late); window.removeEventListener("resize", fit); };
  }, [ref]);
};

/** Where Ctrl+Z belongs to the browser: only in a field being written. */
const isText = (target) => target instanceof HTMLElement && (target.tagName === "TEXTAREA" || (target.tagName === "INPUT" && !["range", "color", "radio", "checkbox"].includes(target.type)));

export default function Studio({ value: custom, onChange, year, world, engines = [], engineId = null, mode = "create", section: controlled, onSection, onReset }) {
  const sections = STUDIO_SECTIONS[mode];
  const [own, setOwn] = useState(sections[0]);
  const section = sections.includes(controlled) ? controlled : own;
  const root = useRef(null);
  const panel = useRef(null);
  const [codeOpen, setCodeOpen] = useState(false);
  const history = useDesignHistory(custom, onChange);
  useTop(root);

  const set = (patch, key) => history.set({ ...history.get(), ...patch }, key);
  const setBrand = (patch, key) => history.set(withBrand(history.get(), patch), key);
  const go = (id) => {
    if (onSection) onSection(id);
    setOwn(id);
  };
  useEffect(() => { if (panel.current) panel.current.scrollTop = 0; }, [section]);

  useEffect(() => {
    const keys = (event) => {
      if (!(event.ctrlKey || event.metaKey) || isText(event.target) || codeOpen) return;
      const key = event.key.toLowerCase();
      if (key !== "z" && key !== "y") return;
      event.preventDefault();
      if (key === "y" || event.shiftKey) history.redo();
      else history.undo();
    };
    window.addEventListener("keydown", keys);
    return () => window.removeEventListener("keydown", keys);
  });

  const { brand } = custom;
  const shown = useSettled(brand);
  const name = custom.name.trim() || "OverCut Racing";
  const team = useMemo(() => ({ custom: true, name, short: shortOf(custom), color: brand.colors.primary, color2: brand.colors.secondary, country: custom.country, brand }), [name, custom, brand]);
  const warnings = ["summary", "logo"].includes(section) ? [] : warningsOf(brand).filter((entry) => entry.section === section);
  const tabKeys = (event) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const next = sections[(sections.indexOf(section) + step + sections.length) % sections.length];
    go(next);
    event.currentTarget.querySelector(`[data-id="${next}"]`)?.focus();
  };

  return (
    <section className={`mt mt--${mode}`} ref={root} style={{ "--mt-a": brand.colors.primary, "--mt-b": brand.colors.secondary, "--mt-line": readableOn(brand.colors.primary) }}>
      <div className="mt-nav" role="tablist" aria-label={t("Partes del diseño", "Parts of the design")} onKeyDown={tabKeys}>
        {sections.map((id) => {
          const Icon = ICONS[id];
          return (
            <button type="button" role="tab" key={id} id={`mt-tab-${id}`} data-id={id} aria-selected={id === section} aria-controls="mt-panel" tabIndex={id === section ? 0 : -1} className={id === section ? "is-active" : ""} onClick={() => go(id)}>
              <Icon size={18} /><span>{SECTION[id].name()}</span>
            </button>
          );
        })}
      </div>

      <div className="mt-stage">
        <header className="mt-plate">
          <TeamBadge team={team} size={60} />
          <div>
            <h2>{name}</h2>
            <p><Flag code={custom.country} width={18} />{[countryName(custom.country), homeTown(custom.hq, brand.city), baseName(custom.hq) && t(`Sede en ${baseName(custom.hq)}`, `Based in ${baseName(custom.hq)}`)].filter(Boolean).join(" · ")}</p>
          </div>
        </header>
        <div className="mt-stage__car">{section === "kit" ? <Suspense fallback={null}><KitPreview brand={shown} year={year} short={team.short} name={name} height="100%" /></Suspense> : <Livery brand={shown} color={shown.colors.primary} color2={shown.colors.secondary} width={760} height="100%" year={year} name={name} short={team.short} />}</div>
        <div className="mt-tools">
          <span className="mt-tools__pair">
            <button type="button" onClick={history.undo} disabled={!history.canUndo} title="Ctrl+Z" aria-label={t("Deshacer", "Undo")}><Turn /></button>
            <button type="button" onClick={history.redo} disabled={!history.canRedo} title="Ctrl+Y" aria-label={t("Rehacer", "Redo")}><Turn flip /></button>
          </span>
          <button type="button" onClick={() => history.set(shuffleDesign(history.get()))}><IconShuffle size={16} /><span>{t("Sorpréndeme", "Surprise me")}</span></button>
          <button type="button" className="mt-tools__code" onClick={() => setCodeOpen(true)}><IconCopy size={16} /><span>{t("Código", "Code")}</span></button>
          {onReset && <button type="button" onClick={onReset}><span>{t("Empezar de cero", "Start over")}</span></button>}
        </div>
      </div>

      <div className="mt-panel" ref={panel} role="tabpanel" id="mt-panel" aria-labelledby={`mt-tab-${section}`} data-section={section}>
        <header className="mt-panel__head"><h3>{SECTION[section].title()}</h3><p>{SECTION[section].copy()}</p></header>
        {warnings.length > 0 && <ul className="mt-issues">{warnings.map((warning) => <ColourWarning key={warning.id} warning={warning} setBrand={setBrand} />)}</ul>}
        {section === "look" && <LookSection custom={custom} onLook={(id) => history.set(applyLook(history.get(), id, mode))} />}
        {section === "identity" && <IdentitySection custom={custom} set={set} setBrand={setBrand} year={year} mode={mode} />}
        {section === "logo" && <LogoEditor brand={brand} onChange={(next, gesture) => history.set(withBrand({ ...history.get(), brand: next }, {}), gesture && `logo-${gesture}`)} short={team.short} name={name} />}
        {section === "car" && <CarSection custom={custom} setBrand={setBrand} year={year} />}
        {section === "livery" && <LiverySection custom={custom} setBrand={setBrand} year={year} />}
        {section === "kit" && <KitSection custom={custom} setBrand={setBrand} team={team} />}
        {section === "project" && <ProjectSection custom={custom} set={set} year={year} world={world} engines={engines} engineId={engineId} />}
        {section === "summary" && <SummarySection custom={custom} set={set} setBrand={setBrand} year={year} world={world} engineId={engineId} team={team} go={go} />}
      </div>

      <CodeSheet open={codeOpen} onClose={() => setCodeOpen(false)} custom={custom} mode={mode} onApply={(next) => history.set(next)} />
    </section>
  );
}

const Turn = ({ flip = false }) => (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={flip ? { transform: "scaleX(-1)" } : undefined}><path d="M9 6 4.5 10.5 9 15" /><path d="M5 10.5h9a5 5 0 0 1 0 10h-3" /></svg>
);

/** The design as a code to keep or share, and the way back in. */
function CodeSheet({ open, onClose, custom, onApply, mode }) {
  const code = useMemo(() => (open ? encodeDesign(custom) : ""), [open, custom]);
  const [text, setText] = useState("");
  const [state, setState] = useState(null);
  useEffect(() => { if (open) { setText(""); setState(null); } }, [open]);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setState("copied");
    } catch {
      setState("manual");
    }
  };
  const apply = (event) => {
    event.preventDefault();
    const next = decodeDesign(custom, text);
    if (!next) { setState("wrong"); return; }
    onApply(mode === "manage" ? { ...next, name: custom.name, short: custom.short, country: custom.country } : next);
    onClose();
  };
  return (
    <Sheet open={open} onClose={onClose} title={t("Código del diseño", "Design code")}>
      <div className="mt-code">
        <p>{t("Guarda o comparte este diseño. Una imagen subida como logotipo no se incluye.", "Keep or share this design. A picture uploaded as a logo is not included.")}</p>
        <textarea readOnly rows={3} value={code} aria-label={t("Tu código", "Your code")} onFocus={(event) => event.target.select()} />
        <button type="button" className="mn-btn" onClick={copy}>{state === "copied" ? <IconCheck size={16} /> : <IconCopy size={16} />}{state === "copied" ? t("Copiado", "Copied") : t("Copiar", "Copy")}</button>
        {state === "manual" && <p role="status">{t("Selecciona el texto y cópialo.", "Select the text and copy it.")}</p>}
        <form onSubmit={apply}>
          <label htmlFor="mt-code-in">{t("Usar otro diseño", "Use another design")}</label>
          <textarea id="mt-code-in" rows={3} value={text} spellCheck={false} placeholder="OCT1.…" onChange={(event) => { setText(event.target.value); setState(null); }} />
          {state === "wrong" && <p className="mn-error" role="alert">{t("Ese código no es de un diseño válido.", "That is not a valid design code.")}</p>}
          <button type="submit" className="mn-btn mn-btn--primary" disabled={!text.trim()}>{t("Aplicar", "Apply")}</button>
        </form>
      </div>
    </Sheet>
  );
}

export { newDesign };
