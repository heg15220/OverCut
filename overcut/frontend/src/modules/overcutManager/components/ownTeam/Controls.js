/** The studio's form pieces: colours, thumbnails to choose from, a slider, the nation search (RNF-09). */
import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import { catalog, colorOf } from "../../engine/ownTeam/brand";
import { inkOn } from "../../engine/identity";
import { Flag } from "../atoms";
import { IconCheck, IconChevronRight, IconPlus } from "../icons";
import { SWATCHES } from "./design";
import { colorName } from "./colorNames";
import { COUNTRIES, countryName, fold } from "./countries";
import { ROLE, t } from "./texts";

/** Arrow keys move inside a group of radios; Tab leaves it. */
export const radioKeys = (event) => {
  const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
  if (!step && event.key !== "Home" && event.key !== "End") return;
  const all = [...event.currentTarget.querySelectorAll('[role="radio"]:not(:disabled)')];
  const at = all.indexOf(event.target.closest('[role="radio"]'));
  if (at < 0) return;
  event.preventDefault();
  const next = event.key === "Home" ? all[0] : event.key === "End" ? all[all.length - 1] : all[(at + step + all.length) % all.length];
  next.focus();
  next.click?.();
};

export const Field = ({ label, hint, children, className = "" }) => (
  <label className={`mt-field ${className}`.trim()}>
    <span>{label}</span>
    {children}
    {hint && <small>{hint}</small>}
  </label>
);

export const Group = ({ title, action, children }) => (
  <section className="mt-group">
    {(title || action) && <header><h4>{title}</h4>{action}</header>}
    {children}
  </section>
);

export const Fold = ({ title, children, open = false }) => (
  <details className="mt-fold" open={open || undefined}>
    <summary><IconChevronRight size={16} />{title}</summary>
    <div>{children}</div>
  </details>
);

/** Choices shown as small pictures with a name. `draw(id)` returns the picture. */
export const Thumbs = ({ label, options, value, onChange, draw, name, columns }) => (
  <div className="mt-thumbs" role="radiogroup" aria-label={label} onKeyDown={radioKeys} style={columns ? { "--mt-cols": columns } : undefined}>
    {options.map((id, index) => {
      const active = id === value;
      return (
        <button type="button" key={id} role="radio" aria-checked={active} tabIndex={active || (!options.includes(value) && !index) ? 0 : -1} className={active ? "is-active" : ""} onClick={() => onChange(id)}>
          {draw && <span className="mt-thumbs__art">{draw(id)}</span>}
          <span className="mt-thumbs__name">{name(id)}</span>
          {active && <i aria-hidden="true"><IconCheck size={12} /></i>}
        </button>
      );
    })}
  </div>
);

export const Slider = ({ label, value, min, max, step = 0.05, onChange, format = (v) => v }) => (
  <label className="mt-slider">
    <span>{label}</span>
    <input type="range" min={min} max={max} step={step} value={value} onChange={(event) => onChange(Number(event.target.value))} />
    <output>{format(value)}</output>
  </label>
);

/** A grid of tuned colours, and the browser's picker for any other. */
export const Swatches = ({ value, onChange, label }) => {
  const known = SWATCHES.includes(value);
  return (
    <div className="mt-swatches" role="radiogroup" aria-label={label} onKeyDown={radioKeys}>
      {SWATCHES.map((color, index) => (
        <button type="button" key={color} role="radio" aria-checked={color === value} tabIndex={color === value || (!known && !index) ? 0 : -1} aria-label={colorName(color)} title={colorName(color)} className={color === value ? "is-active" : ""}
          style={{ background: color, color: inkOn(color) }} onClick={() => onChange(color)}>
          {color === value && <IconCheck size={14} />}
        </button>
      ))}
      <label className={`mt-swatches__any${known ? "" : " is-active"}`} style={known ? undefined : { background: value, color: inkOn(value) }}>
        <IconPlus size={14} />
        <input type="color" value={value} onChange={(event) => onChange(event.target.value)} aria-label={known ? t("Otro color", "Another colour") : `${t("Otro color", "Another colour")}: ${colorName(value)}`} />
      </label>
    </div>
  );
};

/** A colour of the car: one of the team's three, carbon, or a colour of its own. */
export const RoleColor = ({ brand, value, onChange, label }) => {
  const own = !catalog.roles.includes(value);
  return (
    <div className="mt-roles" role="radiogroup" aria-label={label} onKeyDown={radioKeys}>
      {catalog.roles.map((role) => (
        <button type="button" key={role} role="radio" aria-checked={value === role} tabIndex={value === role || (own && role === "primary") ? 0 : -1} className={value === role ? "is-active" : ""} onClick={() => onChange(role)}>
          <i style={{ background: colorOf(brand, role) }} />{ROLE[role]()}
        </button>
      ))}
      <label className={own ? "is-active" : ""}>
        <i style={own ? { background: value } : undefined}>{!own && <IconPlus size={12} />}</i>{t("Otro", "Other")}
        <input type="color" value={colorOf(brand, value)} onChange={(event) => onChange(event.target.value)} aria-label={`${label}: ${t("otro color", "another colour")}`} />
      </label>
    </div>
  );
};

/** Nationality with a search box: type, arrows, Enter. */
export const NationPicker = ({ value, onChange }) => {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [at, setAt] = useState(0);
  const box = useRef(null);
  const list = useRef(null);
  const found = useMemo(() => {
    const text = fold(query);
    if (!text) return COUNTRIES;
    const starts = COUNTRIES.filter((entry) => fold(entry.name).startsWith(text));
    return [...starts, ...COUNTRIES.filter((entry) => !starts.includes(entry) && (fold(entry.name).includes(text) || entry.code === text))];
  }, [query]);
  useEffect(() => {
    if (!open) return undefined;
    const outside = (event) => { if (!box.current?.contains(event.target)) setOpen(false); };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);
  useEffect(() => { if (open) list.current?.children[at]?.scrollIntoView?.({ block: "nearest" }); }, [open, at]);
  const show = () => { setOpen(true); setQuery(""); setAt(Math.max(0, COUNTRIES.findIndex((entry) => entry.code === value))); };
  const choose = (entry) => { if (entry) onChange(entry.code); setOpen(false); };
  const keys = (event) => {
    if (event.key === "Escape" && open) { event.preventDefault(); event.stopPropagation(); setOpen(false); }
    else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!open) show();
      else setAt((k) => Math.min(found.length - 1, Math.max(0, k + (event.key === "ArrowDown" ? 1 : -1))));
    } else if (event.key === "Enter" && open) { event.preventDefault(); choose(found[at]); }
    else if (event.key === "Tab") setOpen(false);
  };
  return (
    <div className="mt-nation" ref={box}>
      <span className="mt-nation__flag"><Flag code={value} width={24} /></span>
      <input role="combobox" aria-expanded={open} aria-controls={`${id}-list`} aria-autocomplete="list" aria-activedescendant={open && found[at] ? `${id}-${found[at].code}` : undefined}
        aria-label={t("Nacionalidad", "Nationality")} value={open ? query : countryName(value)} placeholder={t("Escribe un país", "Type a country")} autoComplete="off"
        onFocus={show} onClick={() => !open && show()} onKeyDown={keys} onChange={(event) => { setOpen(true); setQuery(event.target.value); setAt(0); }} />
      {open && (
        <ul id={`${id}-list`} role="listbox" ref={list} aria-label={t("Países", "Countries")}>
          {found.map((entry, index) => (
            <li key={entry.code} id={`${id}-${entry.code}`} role="option" aria-selected={entry.code === value} className={index === at ? "is-at" : ""} onPointerDown={(event) => event.preventDefault()} onClick={() => choose(entry)}>
              <Flag code={entry.code} width={20} />{entry.name}{entry.code === value && <IconCheck size={14} />}
            </li>
          ))}
          {!found.length && <li className="is-none">{t("Ningún país con ese nombre", "No country by that name")}</li>}
        </ul>
      )}
    </div>
  );
};
