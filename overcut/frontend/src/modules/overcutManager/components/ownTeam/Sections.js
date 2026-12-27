/**
 * What each section of the studio asks for (RF-CAR-06). A section shows one decision at a time: the rest stay folded
 * with their current value in sight. Every change goes through `setBrand` (the look) or `set` (names and project).
 */
import React, { useMemo, useState } from "react";
import { catalog, colorOf } from "../../engine/ownTeam/brand";
import { HEADQUARTERS } from "../../engine/identity";
import { Flag, TeamBadge, contrastRatio } from "../atoms";
import { IconBolt, IconFlag, IconHelmet, IconShuffle, IconStar, IconTrash, IconTyre, IconWallet, IconChevronRight } from "../icons";
import { LOOKS, PALETTES, SPONSOR_NAMES, baseName, cleanShort, followsBase, lookBrand, shortOf, zonesFor } from "./design";
import { colorName } from "./colorNames";
import { Field, Fold, Group, NationPicker, RoleColor, Slider, Swatches, Thumbs, radioKeys } from "./Controls";
import { HelmetSide, PaintedCar, SuitFigure, ZoneDiagram } from "./Pictures";
import { PartShape } from "./PartShape";
import { ownNumberOf } from "../../three/ownCar/ownTeams";
import { FINISH, HELMET, NUMBER, PART, PATTERN, ROLE, SLOT, SUIT, ZONE, partName, t } from "./texts";

/** The part's own colour, or another of the team's when it would be lost on the dark card (RNF-09). */
const shapeColor = (brand, part) => {
  const card = "#102a4b";
  const own = colorOf(brand, brand.livery.zones[part]);
  return contrastRatio(own, card) >= 1.8 ? own : ["primary", "accent"].map((role) => colorOf(brand, role)).find((color) => contrastRatio(color, card) >= 1.8) || "#c3cad4";
};

/** Decisions in a column: the open one shows its controls, the others their value. */
export const Decisions = ({ items, initial = items[0].id }) => {
  const [open, setOpen] = useState(initial);
  return (
    <div className="mt-steps">
      {items.map((item) => {
        const on = open === item.id;
        return (
          <section key={item.id} className={on ? "is-open" : ""}>
            <h4>
              <button type="button" aria-expanded={on} onClick={() => setOpen(on ? null : item.id)}>
                <item.icon size={18} /><span>{item.name}</span><em>{item.value}</em><IconChevronRight size={16} className="mt-steps__mark" />
              </button>
            </h4>
            {on && <div className="mt-steps__body">{item.body}</div>}
          </section>
        );
      })}
    </div>
  );
};

const Dots = ({ colors }) => <span className="mt-dots">{colors.map((color, index) => <i key={index} style={{ background: color }} />)}</span>;

export function LookSection({ custom, onLook }) {
  return (
    <div className="mt-looks">
      {LOOKS.map((look) => {
        const brand = lookBrand(look.id);
        const on = custom.brand.colors.primary === brand.colors.primary && custom.brand.livery.pattern === brand.livery.pattern && custom.brand.logo.symbol === brand.logo.symbol;
        return (
          <button type="button" key={look.id} className={on ? "is-active" : ""} aria-pressed={on} onClick={() => onLook(look.id)} style={{ "--a": brand.colors.primary, "--b": brand.colors.secondary }}>
            <span className="mt-looks__car"><PaintedCar brand={brand} /></span>
            <TeamBadge team={{ custom: true, name: look.name, short: look.short, color: brand.colors.primary, color2: brand.colors.secondary, brand }} size={34} />
            <strong>{look.name}</strong>
            <Dots colors={Object.values(brand.colors)} />
          </button>
        );
      })}
    </div>
  );
}
export function IdentitySection({ custom, set, setBrand, year, mode }) {
  const { brand } = custom;
  const { limits } = catalog;
  const letters = custom.short.length;
  const tooShort = letters > 0 && letters < limits.short;
  // The city goes with the base until the player writes another (one change, one step back).
  const setBase = (hq) => set({ hq, ...(followsBase(brand.city) ? { brand: { ...brand, city: baseName(hq) } } : {}) });
  return (
    <>
      <div className="mt-row mt-row--name">
        <Field label={t("Nombre del equipo", "Team name")}>
          <input className="mt-input mt-input--big" value={custom.name} maxLength={limits.name} onChange={(event) => set({ name: event.target.value }, "name")} placeholder="OverCut Racing" />
        </Field>
        <Field label={t("Siglas", "Letters")}>
          <input className="mt-input mt-input--big mt-input--code" value={custom.short} maxLength={limits.short} placeholder={shortOf({ ...custom, short: "" })}
            aria-describedby={tooShort ? "mt-letters" : undefined} onChange={(event) => set({ short: cleanShort(event.target.value) }, "short")} />
        </Field>
        {tooShort && <p className="mt-note" id="mt-letters" role="status">{t(`Faltan letras: son ${limits.short}. Si lo dejas así, usaremos ${shortOf(custom)}.`, `You need ${limits.short} letters. Leave it like this and we will use ${shortOf(custom)}.`)}</p>}
      </div>
      <div className="mt-field">
        <span>{t("Nacionalidad", "Nationality")}</span>
        <NationPicker value={custom.country} onChange={(country) => set({ country })} />
      </div>
      {mode !== "manage" && <Group title={t("Sede", "Base")}>
        <div className="mt-bases" role="radiogroup" aria-label={t("Sede", "Base")} onKeyDown={radioKeys}>
          {HEADQUARTERS.map((hq) => (
            <button type="button" key={hq.id} role="radio" aria-checked={custom.hq === hq.id} tabIndex={custom.hq === hq.id ? 0 : -1} className={custom.hq === hq.id ? "is-active" : ""} onClick={() => setBase(hq.id)}>
              <Flag code={hq.country} width={20} /><span>{baseName(hq.id)}</span>
              <em title={t("Nivel de los técnicos que puedes contratar", "Level of the staff you can hire")}>{hq.staff > 0 ? `+${hq.staff}` : hq.staff}</em>
            </button>
          ))}
        </div>
        <p className="mt-note">{t("El número es la ventaja al contratar técnicos en esa zona.", "The number is the advantage when hiring staff in that area.")}</p>
      </Group>}
      <Fold title={t("Más detalles: lema, ciudad y fundación", "More details: motto, city and founding year")}>
        <Field label={t("Lema", "Motto")}><input className="mt-input" value={brand.motto} maxLength={limits.motto} onChange={(event) => setBrand({ motto: event.target.value }, "motto")} /></Field>
        <Field label={t("Nombre completo", "Full name")}><input className="mt-input" value={brand.fullName} maxLength={limits.fullName} placeholder={`${custom.name || "OverCut Racing"} Formula One Team`} onChange={(event) => setBrand({ fullName: event.target.value }, "fullName")} /></Field>
        <div className="mt-row">
          <Field label={t("Ciudad de origen", "Home town")}><input className="mt-input" value={brand.city} placeholder={baseName(custom.hq)} maxLength={limits.city} onChange={(event) => setBrand({ city: event.target.value }, "city")} /></Field>
          <YearField label={t("Fundado en", "Founded in")} value={brand.founded} max={year} onChange={(founded) => setBrand({ founded })} />
        </div>
      </Fold>
    </>
  );
}

/** A founding year no later than the season; empty means the team is born with the career. */
function YearField({ label, value, max, onChange }) {
  const [text, setText] = useState(value ? String(value) : "");
  const number = Number(text);
  const wrong = text !== "" && !(number >= 1900 && number <= max);
  React.useEffect(() => { setText(value ? String(value) : ""); }, [value]);
  return (
    <Field label={label} hint={wrong ? t(`Entre 1900 y ${max}`, `Between 1900 and ${max}`) : undefined} className={wrong ? "is-wrong" : ""}>
      <input className="mt-input" inputMode="numeric" maxLength={4} value={text} placeholder={String(max)} aria-invalid={wrong}
        onChange={(event) => {
          const next = event.target.value.replace(/\D/g, "");
          setText(next);
          if (next === "") onChange(null);
          else if (Number(next) >= 1900 && Number(next) <= max) onChange(Number(next));
        }} />
    </Field>
  );
}

export function CarSection({ custom, setBrand, year }) {
  const { brand } = custom;
  return (
    <div className="mt-parts">
      {Object.entries(catalog.parts).map(([part, list]) => (
        <section key={part}>
          <h4>{PART[part]()}</h4>
          <Thumbs label={PART[part]()} options={list} value={brand.parts[part]} columns={3} name={(id) => partName(part, id, year)}
            draw={(id) => <PartShape part={part} variant={id} year={year} color={shapeColor(brand, part)} trim={colorOf(brand, "accent")} />}
            onChange={(id) => setBrand({ parts: { [part]: id } })} />
        </section>
      ))}
    </div>
  );
}

function Colours({ brand, setBrand }) {
  const [role, setRole] = useState("primary");
  const same = (palette) => ["primary", "secondary", "accent"].every((key, index) => brand.colors[key] === palette[index]);
  return (
    <>
      <div className="mt-palettes" role="radiogroup" aria-label={t("Combinaciones", "Palettes")} onKeyDown={radioKeys}>
        {PALETTES.map((palette, index) => (
          <button type="button" key={palette.join()} role="radio" aria-checked={same(palette)} tabIndex={same(palette) || (!index && !PALETTES.some(same)) ? 0 : -1} className={same(palette) ? "is-active" : ""} aria-label={`${t("Combinación", "Palette")} ${index + 1}: ${palette.map((color) => colorName(color)).join(", ")}`} title={palette.map((color) => colorName(color)).join(", ")}
            onClick={() => setBrand({ colors: { primary: palette[0], secondary: palette[1], accent: palette[2] } })}>
            {palette.map((color) => <i key={color} style={{ background: color }} />)}
          </button>
        ))}
      </div>
      <div className="mt-trio" role="tablist" aria-label={t("Color que cambias", "Colour you are changing")}>
        {["primary", "secondary", "accent"].map((key) => (
          <button type="button" role="tab" key={key} aria-selected={role === key} className={role === key ? "is-active" : ""} onClick={() => setRole(key)}><i style={{ background: brand.colors[key] }} />{ROLE[key]()}</button>
        ))}
      </div>
      <Swatches value={brand.colors[role]} label={ROLE[role]()} onChange={(color) => setBrand({ colors: { [role]: color } }, `color-${role}`)} />
    </>
  );
}

function Zones({ brand, setBrand, year }) {
  const zones = zonesFor(year);
  const [zone, setZone] = useState("sidepods");
  return (
    <>
      <p className="mt-note">{t("Pulsa una parte del coche y dale color.", "Pick a part of the car and give it a colour.")}</p>
      <ZoneDiagram brand={brand} year={year} value={zones.includes(zone) ? zone : zones[0]} onChange={setZone} />
      <p className="mt-zone-name"><strong>{ZONE[zone]()}</strong></p>
      <RoleColor brand={brand} value={brand.livery.zones[zone]} label={ZONE[zone]()} onChange={(value) => setBrand({ livery: { zones: { [zone]: value } } }, `zone-${zone}`)} />
    </>
  );
}

function Sponsors({ brand, setBrand }) {
  const free = (slot) => SPONSOR_NAMES.find((name) => !brand.sponsors.some((entry) => entry.name === name && entry.slot !== slot)) || SPONSOR_NAMES[0];
  const put = (slot, patch, key) => {
    const old = brand.sponsors.find((entry) => entry.slot === slot);
    const next = { slot, name: "", color: "accent", ...old, ...patch };
    setBrand({ sponsors: [...brand.sponsors.filter((entry) => entry.slot !== slot), ...(next.name ? [next] : [])] }, key);
  };
  const fill = () => {
    const names = [...SPONSOR_NAMES].sort(() => Math.random() - 0.5);
    setBrand({ sponsors: catalog.sponsorSlots.map((slot, index) => ({ slot, name: names[index], color: "accent" })) });
  };
  return (
    <>
      <div className="mt-inline"><p className="mt-note">{t("Marcas inventadas, solo de adorno. Los contratos con dinero se firman en la Oficina.", "Invented brands, for looks only. Paying contracts are signed in the Office.")}</p>
        <button type="button" className="mn-btn mn-btn--sm" onClick={fill}><IconShuffle size={14} />{t("Rellenar", "Fill in")}</button></div>
      <ul className="mt-sponsors">
        {catalog.sponsorSlots.map((slot) => {
          const entry = brand.sponsors.find((item) => item.slot === slot);
          return (
            <li key={slot}>
              <span>{SLOT[slot]()}</span>
              <input className="mt-input" value={entry?.name || ""} maxLength={18} placeholder={t("Vacío", "Empty")} aria-label={`${t("Patrocinador", "Sponsor")}: ${SLOT[slot]()}`} onChange={(event) => put(slot, { name: event.target.value }, `sponsor-${slot}`)} />
              {entry ? (
                <>
                  <label className="mt-dot-pick" style={{ background: colorOf(brand, entry.color) }}><input type="color" value={colorOf(brand, entry.color)} aria-label={`${t("Color de", "Colour of")} ${entry.name}`} onChange={(event) => put(slot, { color: event.target.value }, `sponsor-color-${slot}`)} /></label>
                  <button type="button" className="mt-icon" aria-label={`${t("Quitar", "Remove")} ${entry.name}`} onClick={() => put(slot, { name: "" })}><IconTrash size={16} /></button>
                </>
              ) : <button type="button" className="mt-icon mt-icon--wide" aria-label={`${t("Proponer un nombre", "Suggest a name")}: ${SLOT[slot]()}`} onClick={() => put(slot, { name: free(slot) })}><IconShuffle size={16} /></button>}
            </li>
          );
        })}
      </ul>
    </>
  );
}

export function LiverySection({ custom, setBrand, year }) {
  const { brand } = custom;
  const { livery } = brand;
  const numbers = [0, 1].map((seat) => ownNumberOf({ custom: true, brand }, seat));
  const paint = (patch, key) => setBrand({ livery: patch }, key);
  // A thumbnail says which drawing it is: always straight, at its normal size and in the middle of the car.
  const plainBrand = useMemo(() => ({ ...brand, livery: { ...livery, angle: 0, scale: 1, offset: 0 } }), [brand, livery]);
  return (
    <Decisions items={[
      { id: "colors", icon: IconStar, name: t("Colores", "Colours"), value: <Dots colors={Object.values(brand.colors)} />, body: <Colours brand={brand} setBrand={setBrand} /> },
      { id: "pattern", icon: IconFlag, name: t("Diseño", "Design"), value: PATTERN[livery.pattern](), body: (
        <>
          <Thumbs label={t("Diseño", "Design")} options={catalog.patterns} value={livery.pattern} name={(id) => PATTERN[id]()} draw={(id) => <PaintedCar brand={plainBrand} pattern={id} />} onChange={(pattern) => paint({ pattern })} />
          {livery.pattern !== "solid" && (
            <Fold title={t("Ajustar el dibujo", "Adjust the pattern")}>
              <Slider label={t("Inclinación", "Angle")} min={-60} max={60} step={1} value={livery.angle} format={(v) => `${v}°`} onChange={(angle) => paint({ angle }, "angle")} />
              <Slider label={t("Tamaño", "Size")} min={0.4} max={2.5} value={livery.scale} format={(v) => `${Math.round(v * 100)}%`} onChange={(scale) => paint({ scale }, "scale")} />
              <Slider label={t("Posición", "Position")} min={-1} max={1} value={livery.offset} format={(v) => Math.round(v * 100)} onChange={(offset) => paint({ offset }, "offset")} />
            </Fold>
          )}
        </>
      ) },
      { id: "zones", icon: IconTyre, name: t("Color por zonas", "Colour by zone"), value: "", body: <Zones brand={brand} setBrand={setBrand} year={year} /> },
      { id: "finish", icon: IconBolt, name: t("Acabado, dorsal y llantas", "Finish, number and rims"), value: FINISH[livery.finish](), body: (
        <>
          <Group title={t("Acabado", "Finish")}><Thumbs label={t("Acabado", "Finish")} options={catalog.finishes} value={livery.finish} columns={4} name={(id) => FINISH[id]()} draw={(id) => <span className={`mt-ball is-${id}`} style={{ "--c": brand.colors.primary }} />} onChange={(finish) => paint({ finish })} /></Group>
          <Group title={t("Dorsal", "Race number")}>
            <div className="mt-row">
              {[0, 1].map((seat) => (
                <Field key={seat} label={seat ? t("Segundo coche", "Second car") : t("Primer coche", "First car")}>
                  <input className="mt-input" inputMode="numeric" maxLength={2} value={livery.numbers[seat] ?? ""} placeholder={String(ownNumberOf(null, seat))}
                    onChange={(event) => paint({ numbers: livery.numbers.map((old, k) => (k === seat ? Number(event.target.value.replace(/\D/g, "")) || null : old)) }, `number-${seat}`)} />
                </Field>
              ))}
            </div>
            {numbers[0] === numbers[1] && <p className="mt-note" role="status">{t("Los dos coches llevan el mismo número.", "Both cars carry the same number.")}</p>}
            <Thumbs label={t("Dorsal", "Race number")} options={catalog.numberStyles} value={livery.number} columns={5} name={(id) => NUMBER[id]()}
              draw={(id) => <span className={`mt-no is-${id}`} style={{ "--ink": colorOf(brand, livery.numberColor), "--ground": colorOf(brand, livery.zones.nose) }}>{numbers[0]}</span>} onChange={(number) => paint({ number })} />
            <RoleColor brand={brand} value={livery.numberColor} label={t("Color del dorsal", "Number colour")} onChange={(numberColor) => paint({ numberColor }, "numberColor")} />
          </Group>
          <Group title={t("Llantas", "Rims")}><Swatches value={livery.rim} label={t("Llantas", "Rims")} onChange={(rim) => paint({ rim }, "rim")} /></Group>
          <Slider label={t("Tamaño del logotipo", "Logo size")} min={0.4} max={2} value={livery.logoSize} format={(v) => `${Math.round(v * 100)}%`} onChange={(logoSize) => paint({ logoSize }, "logoSize")} />
        </>
      ) },
      { id: "sponsors", icon: IconWallet, name: t("Patrocinadores", "Sponsors"), value: brand.sponsors.length ? `${brand.sponsors.length} / ${catalog.sponsorSlots.length}` : t("Ninguno", "None"), body: <Sponsors brand={brand} setBrand={setBrand} /> },
    ]} />
  );
}

export function KitSection({ custom, setBrand, team }) {
  const { brand } = custom;
  return (
    <>
      <figure className="mt-kit" role="img" aria-label={t("Tu piloto, su casco y un mecánico", "Your driver, his helmet and a mechanic")}>
        <span><SuitFigure brand={brand} team={team} helmet={false} /><small>{t("Piloto", "Driver")}</small></span>
        <span className="mt-kit__helmet"><HelmetSide brand={brand} /><small>{t("Casco", "Helmet")}</small></span>
        <span><SuitFigure brand={brand} team={team} /><small>{t("Mecánico", "Mechanic")}</small></span>
      </figure>
      <Decisions items={[
        { id: "suit", icon: IconFlag, name: t("Mono", "Suit"), value: SUIT[brand.suit.style](), body: (
          <>
            <Thumbs label={t("Mono", "Suit")} options={catalog.suitStyles} value={brand.suit.style} columns={6} name={(id) => SUIT[id]()} draw={(id) => <SuitFigure brand={brand} style={id} helmet={false} />} onChange={(style) => setBrand({ suit: { style } })} />
            <KitColours brand={brand} part="suit" setBrand={setBrand} />
          </>
        ) },
        { id: "helmet", icon: IconHelmet, name: t("Casco", "Helmet"), value: HELMET[brand.helmet.style](), body: (
          <>
            <Thumbs label={t("Casco", "Helmet")} options={catalog.helmetStyles} value={brand.helmet.style} columns={3} name={(id) => HELMET[id]()} draw={(id) => <HelmetSide brand={brand} style={id} />} onChange={(style) => setBrand({ helmet: { style } })} />
            <KitColours brand={brand} part="helmet" setBrand={setBrand} />
            <p className="mt-note">{t("Lo llevan los mecánicos y los pilotos sin casco propio.", "Worn by the crew and by drivers without a helmet of their own.")}</p>
          </>
        ) },
      ]} />
    </>
  );
}
const KitColours = ({ brand, part, setBrand }) => (
  <>
    <Group title={t("Color de base", "Base colour")}><RoleColor brand={brand} value={brand[part].base} label={t("Color de base", "Base colour")} onChange={(base) => setBrand({ [part]: { base } }, `${part}-base`)} /></Group>
    {brand[part].style !== "plain" && <Group title={t("Color del detalle", "Trim colour")}><RoleColor brand={brand} value={brand[part].trim} label={t("Color del detalle", "Trim colour")} onChange={(trim) => setBrand({ [part]: { trim } }, `${part}-trim`)} /></Group>}
  </>
);
