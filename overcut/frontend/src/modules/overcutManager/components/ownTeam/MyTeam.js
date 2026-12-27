/**
 * "Mi equipo" in the hub, for the owner of the team (RF-CAR-06, RF-FIN-01/03, RNF-08/09): who it is, what it has done,
 * what it is after, who follows it, and the redesign with its price before anything is paid.
 */
import React, { useMemo, useState } from "react";
import { AMBITION_PICKS, MILESTONES, REBRAND_GROUPS, ambitionsFor, brandOf, designOpen, merchandisingFor, ownTeamOf, previewRebrandCost, rebrandTeam, takeAmbition } from "../../engine/ownTeam";
import { useManager } from "../context";
import { DataTable, EmptyState, Flag, Livery, PageHeader, Panel, Sheet, TeamBadge, readableOn } from "../atoms";
import { IconArrowLeft, IconCheck, IconClose, IconFlag, IconHeadset, IconHelmet, IconPlus, IconStar, IconTrophy, IconTyre, IconWallet, IconWrench } from "../icons";
import { locale, money, ordinal, raceName } from "../texts";
import Studio from "./Studio";
import { countryName } from "./countries";
import { baseName, homeTown, shortOf } from "./design";
import { AMBITION, FOUNDER, MILESTONE, REBRAND, REBRAND_ERROR, TROPHY, ambitionDeadline, fansText, t } from "./texts";
import "../styles/ownTeam.css";

const BETWEEN = ["preseason", "review", "offseason"];

function Hero({ career, team, own, onRedesign }) {
  const brand = brandOf(team);
  const { best } = own.history;
  const place = (value) => (value ? `P${value}` : "—");
  const facts = [
    [t("Fundado", "Founded"), brand.founded || own.entered], [t("Sede", "Base"), baseName(team.hq) || brand.city || "—"], [t("Motor", "Engine"), team.engine?.name || "—"],
    [t("Grandes Premios", "Grands Prix"), own.history.races], [t("Mejor carrera", "Best race"), place(best.race?.position)], [t("Mejor Mundial", "Best season"), place(best.constructors?.position)],
  ];
  return (
    <section className="my-hero" style={{ "--mt-a": brand.colors.primary, "--mt-line": readableOn(brand.colors.primary) }}>
      <div className="my-hero__car"><Livery brand={brand} color={team.color} color2={team.color2} width={760} height="100%" year={career.year} name={team.name} short={team.short} /></div>
      <header className="mt-plate">
        <TeamBadge team={team} size={76} />
        <div><h2>{team.name}</h2><p><Flag code={team.country} width={18} />{[homeTown(team.hq, brand.city), countryName(team.country), brand.motto].filter(Boolean).join(" · ")}</p></div>
      </header>
      <button type="button" className="mn-btn mn-btn--primary my-hero__go" onClick={onRedesign}><IconWrench size={16} />{designOpen(career) ? t("Diseñar el coche y la imagen", "Design the car and the look") : t("Cambiar la imagen", "Change the look")}</button>
      <dl>{facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
    </section>
  );
}

const share = (value) => (value * 100).toLocaleString(locale, { maximumFractionDigits: 1 });

const STATUS = { done: () => t("Cumplida", "Reached"), failed: () => t("No cumplida", "Missed") };

function Ambitions({ career, team, own, act }) {
  const [picking, setPicking] = useState(false);
  const active = own.ambitions.filter((entry) => entry.status === "active");
  const open = BETWEEN.includes(career.phase) && !career.weekend && !career.ended && active.length < AMBITION_PICKS;
  const year = career.phase === "preseason" ? career.year : career.year + 1;
  const terms = useMemo(() => Object.fromEntries(ambitionsFor({ world: career.world, year, team, state: own }).map((entry) => [entry.id, entry])), [career.world, year, team, own]);
  const take = (id) => {
    act((current) => takeAmbition(current, id));
    if (active.length + 1 >= AMBITION_PICKS) setPicking(false);
  };
  const cards = (
    <div className="mt-cards my-picks" style={{ "--mt-cols": 1 }}>
      {Object.values(terms).map((entry) => {
        const taken = active.some((item) => item.id === entry.id);
        return (
          <button type="button" key={entry.id} className={taken ? "is-active" : ""} disabled={taken || !entry.available} onClick={() => take(entry.id)}>
            <strong>{AMBITION[entry.id].name()}</strong>
            <span>{entry.available ? `${AMBITION[entry.id].goal(entry)} ${ambitionDeadline(entry)}.` : t(`No se corre en ${countryName(team.country)}.`, `There is no race in ${countryName(team.country)}.`)}</span>
              {entry.available && <small>{t(`Premio: ${share(entry.reward.cash)} % de los ingresos del año`, `Reward: ${share(entry.reward.cash)}% of the year's income`)}</small>}
          </button>
        );
      })}
    </div>
  );
  return (
    <Panel icon={IconFlag} title={t("Ambiciones", "Ambitions")} meta={`${active.length} / ${AMBITION_PICKS}`} className="my-goals"
      action={open && own.ambitions.length > 0 && <button type="button" className="mn-btn mn-btn--sm" onClick={() => setPicking(true)}><IconPlus size={14} />{t("Elegir", "Choose")}</button>}>
      {own.ambitions.length ? (
        <ul>
          {own.ambitions.map((entry) => {
            const left = entry.deadline - career.year;
            return (
              <li key={`${entry.id}-${entry.from}`} className={`is-${entry.status}`}>
                <strong>{AMBITION[entry.id].goal({ ...terms[entry.id], target: entry.target })}</strong>
                <span>{entry.status === "active" ? (left > 0 ? t(`Hasta ${entry.deadline}`, `Until ${entry.deadline}`) : t("Última temporada", "Final season")) : <>{entry.status === "done" ? <IconCheck size={14} /> : <IconClose size={14} />}{STATUS[entry.status]()} · {entry.year}</>}</span>
                <div className="my-goals__bar" role="progressbar" aria-valuemin={0} aria-valuemax={entry.target} aria-valuenow={entry.progress} aria-label={AMBITION[entry.id].name()}><i style={{ transform: `scaleX(${Math.min(1, entry.progress / entry.target)})` }} /></div>
                <b>{entry.progress} / {entry.target}</b>
                {entry.paid > 0 && <em>+{money(entry.paid)}</em>}
              </li>
            );
          })}
        </ul>
      ) : open ? (
        <><p className="my-lead">{t("Elige hasta dónde quieres llegar. Cada una paga un premio si la cumples a tiempo.", "Choose how far you want to go. Each one pays a reward if you make it in time.")}</p>{cards}</>
      ) : <EmptyState compact title={t("Sin ambiciones", "No ambitions yet")} body={t("Podrás elegirlas al acabar la temporada.", "You can choose them when the season ends.")} />}
      <Sheet open={picking} onClose={() => setPicking(false)} title={t("Elige una ambición", "Choose an ambition")}>
        {cards}
      </Sheet>
    </Panel>
  );
}

function Fans({ career, team, own }) {
  const home = career.world.races.find((race) => race.country && race.country === team.country);
  const last = own.history.seasons[own.history.seasons.length - 1];
  const change = last?.fans ? own.fans - last.fans : null;
  return (
    <Panel icon={IconStar} title={t("Afición", "Fans")} className="my-fans">
      <p className="my-fans__count"><b>{fansText(own.fans)}</b><span>{t("seguidores", "followers")}{change !== null && Math.round(change) !== 0 && <em className={change > 0 ? "is-up" : "is-down"}>{change > 0 ? "+" : "−"}{fansText(Math.abs(change))} {t(`desde ${last.year}`, `since ${last.year}`)}</em>}</span></p>
      <dl>
        <div><dt><IconWallet size={14} />{t("Tienda, por carrera", "Shop, per race")}</dt><dd>{money(merchandisingFor(career))}</dd></div>
        <div><dt><IconWallet size={14} />{t("Tienda, en total", "Shop, all time")}</dt><dd>{money(own.merchandising)}</dd></div>
        <div><dt><IconFlag size={14} />{t("Carrera de casa", "Home race")}</dt><dd>{home ? raceName(home.name) : t("No hay este año", "None this year")}</dd></div>
      </dl>
    </Panel>
  );
}

function Honours({ own }) {
  const { history } = own;
  const trophies = history.seasons.flatMap((season) => (season.titles || []).map((kind) => ({ year: season.year, kind })));
  const reached = Object.fromEntries(history.milestones.map((entry) => [entry.id, entry]));
  return (
    <Panel icon={IconTrophy} title={t("Palmarés", "Honours")} className="my-honours">
      <ul className="my-cups">
        {["constructors", "drivers"].map((kind) => {
          const won = trophies.filter((entry) => entry.kind === kind);
          return <li key={kind} className={won.length ? "is-won" : ""}>{kind === "drivers" ? <IconHelmet size={26} /> : <IconTrophy size={26} />}<b>{won.length}</b><span>{TROPHY[kind]()}</span><small>{won.map((entry) => entry.year).join(", ") || t("Aún por ganar", "Still to win")}</small></li>;
        })}
      </ul>
      <ol className="my-firsts">
        {MILESTONES.map((id) => {
          const entry = reached[id];
          return <li key={id} className={entry ? "is-reached" : ""}><i aria-hidden="true">{entry && <IconCheck size={12} />}</i><strong>{MILESTONE[id]()}</strong><span>{entry ? [entry.race && raceName(entry.race), entry.year, entry.name].filter(Boolean).join(" · ") : t("Pendiente", "Not yet")}</span></li>;
        })}
      </ol>
    </Panel>
  );
}

function Seasons({ own }) {
  const rows = [...own.history.seasons].reverse();
  return (
    <Panel icon={IconTyre} title={t("Temporada a temporada", "Season by season")} flush className="my-seasons">
      <DataTable rowKey={(row) => row.year} rows={rows} caption={t("Temporadas del equipo", "Team seasons")} 
        columns={[
          { key: "year", label: t("Año", "Year"), mono: true, width: 64 },
          { key: "position", label: t("Puesto", "Place"), render: (row) => ordinal(row.position), width: 72 },
          { key: "points", label: t("Puntos", "Points"), align: "right" }, { key: "wins", label: t("Victorias", "Wins"), align: "right" }, { key: "podiums", label: t("Podios", "Podiums"), align: "right", className: "my-wide" },
          { key: "drivers", label: t("Pilotos", "Drivers"), className: "my-wide", render: (row) => (row.drivers || []).map((driver) => driver.name).join(" · ") },
          { key: "titles", label: t("Títulos", "Titles"), align: "right", className: "my-wide", render: (row) => (row.titles?.length ? <span className="my-title"><IconTrophy size={16} />{row.titles.length}</span> : "—") },
        ]} />
    </Panel>
  );
}

const designOf = (team) => ({ name: team.name, short: team.short, country: team.country, hq: team.hq, color: team.color, color2: team.color2, brand: brandOf(team), driverIds: [] });

/** The studio over the running team: what changes, what it costs, and one button to pay for it. */
function Redesign({ career, team, act, onClose }) {
  const [design, setDesign] = useState(() => designOf(team));
  const [asking, setAsking] = useState(false);
  const patch = useMemo(() => ({ name: design.name, short: design.short === team.short ? team.short : shortOf(design), country: design.country, brand: design.brand }), [design, team.short]);
  const quote = useMemo(() => previewRebrandCost(career, patch), [career, patch]);
  const dirty = quote.groups.length > 0;
  const midSeason = !designOpen(career);
  const isFree = career.globalRound === 0 && !career.season.results.length; // as the engine: nothing is charged before the debut
  const confirm = () => {
    const result = act((current) => rebrandTeam(current, patch));
    setAsking(false);
    if (result?.ok) onClose(true);
  };
  return (
    <div className="my-redesign">
      <header className="my-redesign__head">
        <button type="button" className="mn-btn mn-btn--ghost" onClick={() => onClose(false)}><IconArrowLeft size={16} />{dirty ? t("Salir sin guardar", "Leave without saving") : t("Volver", "Back")}</button>
        <p>{isFree ? t("Hasta la primera carrera, todos los cambios son gratis.", "Every change is free until the first race.") : midSeason ? t(`Con la temporada en marcha puedes cambiar la pintura y los patrocinadores (te quedan ${quote.midSeasonLeft}). El resto, en invierno.`, `During the season you can change the livery and sponsors (${quote.midSeasonLeft} left). The rest waits for winter.`) : t("Hasta la primera carrera, rediseñar el coche, los colores, el logotipo y la equipación es gratis. Solo cuesta cambiar el nombre o la nacionalidad.", "Until the first race, redesigning the car, colours, logo and kit is free. Only a new name or nationality costs money.")}</p>
      </header>
      <Studio mode="manage" value={design} onChange={setDesign} year={career.year} world={career.world} onReset={dirty ? () => setDesign(designOf(team)) : undefined} />
      <footer className="my-bill" aria-live="polite">
        <div>{dirty ? <><strong>{quote.cost ? money(quote.cost) : t("Gratis", "Free")}</strong><span>{quote.groups.map((group) => REBRAND[group]()).join(", ")}</span></> : <span>{t("Cambia lo que quieras. Verás aquí el precio antes de pagar.", "Change what you like. The price shows here before you pay.")}</span>}</div>
        {dirty && quote.error && <p role="status">{(REBRAND_ERROR[quote.error] || REBRAND_ERROR.invalid)()}</p>}
        <button type="button" className="mn-btn mn-btn--primary mn-btn--xl" disabled={!dirty || Boolean(quote.error)} onClick={() => setAsking(true)}>{t("Revisar y aplicar", "Review and apply")}</button>
      </footer>
      <Sheet open={asking} onClose={() => setAsking(false)} title={t("Confirmar la nueva imagen", "Confirm the new look")}>
        <div className="my-confirm">
          <ul>{REBRAND_GROUPS.filter((group) => quote.groups.includes(group)).map((group) => <li key={group}><span>{REBRAND[group]()}</span><b>{quote.items[group] ? money(quote.items[group]) : t("Gratis", "Free")}</b></li>)}
            <li className="is-total"><span>{t("Total", "Total")}</span><b>{quote.cost ? money(quote.cost) : t("Gratis", "Free")}</b></li></ul>
          <p>{t(`En caja quedarán ${money(career.finances.balance - quote.cost)}.`, `${money(career.finances.balance - quote.cost)} will be left in the bank.`)}{quote.fans < 0 && ` ${t(`Perderás un ${Math.abs(quote.fans * 100).toLocaleString(locale, { maximumFractionDigits: 1 })} % de la afición.`, `You will lose ${Math.abs(quote.fans * 100).toLocaleString(locale, { maximumFractionDigits: 1 })}% of your fans.`)}`}</p>
          <div className="mn-su-form__actions"><button type="button" className="mn-btn mn-btn--primary" onClick={confirm}>{quote.cost ? t(`Pagar ${money(quote.cost)}`, `Pay ${money(quote.cost)}`) : t("Aplicar", "Apply")}</button>
            <button type="button" className="mn-btn mn-btn--ghost" onClick={() => setAsking(false)}>{t("Seguir editando", "Keep editing")}</button></div>
        </div>
      </Sheet>
    </div>
  );
}

export default function MyTeam({ params }) {
  const { career, act } = useManager();
  const [redesign, setRedesign] = useState(Boolean(params?.design));
  const [saved, setSaved] = useState(false);
  const own = ownTeamOf(career);
  const team = own && career.world.teams[own.teamId];
  if (!team) return <EmptyState title={t("Este equipo no es tuyo", "This team is not yours")} />;
  if (redesign) return <Redesign career={career} team={team} act={act} onClose={(done) => { setRedesign(false); setSaved(done); window.scrollTo?.({ top: 0, behavior: "auto" }); }} />;
  const founder = team.origin?.founder;
  return (
    <div className="my">
      <PageHeader title={t("Mi equipo", "My team")} meta={[brandOf(team).fullName || team.name, t(`En la parrilla desde ${own.entered}`, `On the grid since ${own.entered}`)].join(" · ")} />
      {saved && <p className="my-saved" role="status"><IconCheck size={16} />{t("Nueva imagen aplicada. La verás en la próxima sesión.", "New look applied. You will see it in the next session.")}</p>}
      <Hero career={career} team={team} own={own} onRedesign={() => { setSaved(false); setRedesign(true); }} />
      <div className={`my-grid${own.history.seasons.length ? "" : " is-new"}`}>
        <Ambitions career={career} team={team} own={own} act={act} />
        <Fans career={career} team={team} own={own} />
        <Honours own={own} />
        {own.history.seasons.length > 0 && <Seasons own={own} />}
      </div>
      {founder && FOUNDER[founder] && <p className="my-founder"><IconHeadset size={16} />{t(`${career.managerName}, ${FOUNDER[founder]().toLowerCase()} y dueño del equipo`, `${career.managerName}, ${FOUNDER[founder]().toLowerCase()} and team owner`)}</p>}
    </div>
  );
}
