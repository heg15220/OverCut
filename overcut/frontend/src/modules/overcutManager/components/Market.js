/**
 * The driver market (RF-STF-02..04): who is available, who is out of contract,
 * your shortlist and the deals already signed for next year. Data screen
 * (DESIGN.md §6.3): candidates as a table, the selected driver's card and the
 * negotiate button at the side; the negotiation itself opens a wide Sheet.
 */

import React, { useMemo, useRef, useState } from "react";
import { ATTRIBUTE_KEYS } from "../../overcutTrayectoria/engine/attributes";
import { buyoutDeal, buyoutFee, marketStatusOf, seatsFor } from "../engine/market";
import { refusesNewTeam } from "../engine/ownTeam";
import { dealError, findDeal } from "../engine/gestion/deals";
import { businessOf } from "../engine/gestion/parties/rival";
import { isProtected } from "../engine/marketAI";
import { useManager } from "./context";
import { Badge, Bar, DataTable, EmptyState, Flag, IconButton, Meter, PageHeader, Panel, Rating, Segmented, Tabs, TeamStripe } from "./atoms";
import { Facts, revealOnPhone } from "./dataScreen";
import { IconStar, IconTransfer, IconHelmet, IconBriefcase } from "./icons";
import { DRIVER_ATTRIBUTE, ROLE, money, t } from "./texts";
import useNegotiation from "./talk/useNegotiation";
import { MarketDesk, MarketOutlook } from "./MarketDesk";
import DriverModelPanel from "./DriverModelPanel";
import "./styles/market.css";

const STATUS_LABEL = {
  free: () => t("Libre", "Free agent"),
  junior: () => t("Promesa", "Prospect"),
  reserve: () => t("Reserva", "Reserve"),
  expiring: () => t("Acaba contrato", "Out of contract"),
  contracted: () => t("Con contrato", "Under contract"),
  own: () => t("Tu piloto", "Your driver"),
  precontract: () => t("Precontrato", "Pre-contract"),
};
const STATUS_TONE = { free: "pos", junior: "info", reserve: "neutral", expiring: "warn", contracted: "neutral", own: "accent", precontract: "neg" };

const FILTERS = [
  { value: "available", label: () => t("Disponibles", "Available"), test: (status) => ["free", "junior", "reserve"].includes(status) },
  { value: "expiring", label: () => t("Acaban contrato", "Out of contract"), test: (status) => status === "expiring" },
  { value: "contracted", label: () => t("Con contrato", "Contracted"), test: (status) => status === "contracted" || status === "precontract" },
  { value: "shortlist", label: () => t("Seguimiento", "Shortlist"), test: null },
];

const StarOn = (props) => <IconStar filled {...props} />;
const StarOff = (props) => <IconStar {...props} />;

export default function Market() {
  const { career, act, version, go } = useManager();
  const [filter, setFilter] = useState("available");
  const [sort, setSort] = useState("rating");
  const [negotiate, form] = useNegotiation();
  const [selected, setSelected] = useState(null);
  const seats = seatsFor(career, "next");
  const side = useRef(null);

  const pool = useMemo(
    () =>
      Object.values(career.world.drivers)
        .filter((driver) => driver.status !== "retired")
        .map((driver) => ({ driver, status: marketStatusOf(career, driver) }))
        .filter((entry) => entry.status !== "own" && !career.market.signed[entry.driver.id]),
    [career, version], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const counts = Object.fromEntries(FILTERS.map((entry) => [entry.value, pool.filter(row => entry.test ? entry.test(row.status) : career.market.shortlist.includes(row.driver.id)).length]));
  const list = useMemo(() => {
    const spec = FILTERS.find((entry) => entry.value === filter);
    const filtered = pool.filter((row) => (spec.test ? spec.test(row.status) : career.market.shortlist.includes(row.driver.id)));
    const key = { rating: (row) => -row.driver.rating, age: (row) => row.driver.age, talent: (row) => -(row.driver.scouted ? row.driver.talent : row.driver.rating) }[sort];
    return [...filtered].sort((a, b) => key(a) - key(b));
  }, [pool, filter, sort, career.market.shortlist]);

  const toggleShortlist = (id) =>
    act((c) => {
      const has = c.market.shortlist.includes(id);
      c.market.shortlist = has ? c.market.shortlist.filter((entry) => entry !== id) : [...c.market.shortlist, id];
    });

  const focus = list.find(row => row.driver.id === selected)?.driver || list[0]?.driver || null;
  const pickDriver = id => {
    const entry = pool.find(row => row.driver.id === id);
    if (!entry) return;
    setFilter(FILTERS.find(option => option.test?.(entry.status))?.value || "available");
    setSelected(id);
    window.requestAnimationFrame(() => side.current?.scrollIntoView?.({ block: "start" }));
  };
  const signed = Object.values(career.market.signed);
  const best = useMemo(() => {
    const out = {};
    ATTRIBUTE_KEYS.forEach((key) => {
      out[key] = Math.max(...Object.values(career.world.drivers).map((driver) => driver.attributes?.[key] ?? 0));
    });
    return out;
  }, [career.world.drivers]);

  return (
    <div className="mn-ds mn-market2">
      <PageHeader
        title={t("Mercado", "Market")}
        actions={<button type="button" className="mn-btn" onClick={() => go("paddock", { tab: "academy" })}>{t("Ojeo y academia", "Scouting & academy")}</button>}
        meta={t(`Fichajes para ${career.year + 1} · asientos titulares cubiertos ${seats.race}/2`, `Signings for ${career.year + 1} · race seats filled ${seats.race}/2`)}
      />
      <MarketDesk select={pickDriver} negotiate={negotiate} />
      <div className="mn-ds__grid">
        <div className="mn-ds__main">
          <Panel icon={IconTransfer} flush title={t("Mercado de pilotos", "Driver market")} meta={t(`${list.length} pilotos`, `${list.length} drivers`)}>
            <div className="mn-ds__filters">
              <Tabs label={t("Filtro", "Filter")} value={filter} onChange={setFilter} options={FILTERS.map((entry) => ({ value: entry.value, label: entry.label(), count: counts[entry.value] }))} />
              <div className="mn-ds__controls">
                <Segmented
                  label={t("Orden", "Sort")}
                  value={sort}
                  onChange={setSort}
                  options={[
                    { value: "rating", label: t("Nivel", "Rating") },
                    { value: "age", label: t("Edad", "Age") },
                    { value: "talent", label: t("Techo", "Ceiling") },
                  ]}
                />
              </div>
            </div>
            {list.length ? (
              <DataTable
                className="mn-ds-selectable"
                caption={t("Mercado de pilotos", "Driver market")}
                rowKey={(row) => row.driver.id}
                highlight={(row) => focus && row.driver.id === focus.id}
                onRowClick={(row) => {
                  setSelected(row.driver.id);
                  revealOnPhone(side.current);
                }}
                columns={[
                  { key: "rating", label: t("Val.", "Rtg"), width: 56, render: (row) => <Rating value={row.driver.rating} size="sm" /> },
                  {
                    key: "name",
                    label: t("Piloto", "Driver"),
                    render: ({ driver, status }) => (
                      <span className="mn-ds-who">
                        <Flag code={driver.nat} width={16} />
                        <span>
                          <strong>{driver.name}</strong>
                          <small>
                            {STATUS_LABEL[status] ? STATUS_LABEL[status]() : status}
                            {career.market.talks[driver.id]?.agreed ? ` · ${t("pendiente de firma", "awaiting signature")}` : ""}
                            {career.market.talks[driver.id]?.counter ? ` · ${t("contraoferta","counter-offer")}` : ""}
                            {career.market.talks[driver.id]?.walked ? ` · ${t("rompió", "walked")}` : ""}
                          </small>
                        </span>
                      </span>
                    ),
                  },
                  { key: "age", label: t("Edad", "Age"), align: "right", width: 52, render: (row) => row.driver.age },
                  {
                    key: "team",
                    label: t("Equipo", "Team"),
                    className: "mn-ds-hide-sm",
                    render: ({ driver }) => {
                      const team = driver.teamId ? career.world.teams[driver.teamId] : null;
                      return team ? (
                        <span className="mn-dt__team">
                          <TeamStripe color={team.color} />
                          {team.name}
                        </span>
                      ) : (
                        <span className="mn-ds-muted">—</span>
                      );
                    },
                  },
                  filter !== "available" && { key: "until", label: t("Hasta", "Until"), width: 56, mono: true, className: "mn-ds-hide-sm", render: ({ driver, status }) => (driver.contract && status !== "free" ? driver.contract.until : <span className="mn-ds-muted">—</span>) },
                  { key: "ceiling", label: t("Techo", "Ceiling"), align: "right", width: 60, className: "mn-ds-hide-sm", render: ({ driver }) => (driver.scouted ? Math.round(driver.talent) : <span className="mn-ds-muted">?</span>) },
                  ["contracted", "shortlist"].includes(filter) && { key: "fee", label: t("Cláusula", "Fee"), align: "right", width: 88, className: "mn-ds-hide-sm", render: ({ driver, status }) => (status === "contracted" ? <span className="mn-ds-mono">{money(buyoutFee(career, driver))}</span> : <span className="mn-ds-muted">—</span>) },
                  {
                    key: "star",
                    label: "",
                    align: "right",
                    width: 48,
                    render: ({ driver }) => {
                      const on = career.market.shortlist.includes(driver.id);
                      return (
                        <span onClick={(event) => event.stopPropagation()} onKeyDown={(event) => event.stopPropagation()} role="presentation">
                          <IconButton icon={on ? StarOn : StarOff} size={16} active={on} label={on ? t(`Quitar a ${driver.name} del seguimiento`, `Remove ${driver.name} from the shortlist`) : t(`Seguir a ${driver.name}`, `Shortlist ${driver.name}`)} onClick={() => toggleShortlist(driver.id)} className="mn-mk-star" />
                        </span>
                      );
                    },
                  },
                ].filter(Boolean)}
                rows={list}
              />
            ) : (
              <div className="mn-mk-pad">
                <EmptyState
                  compact
                  title={filter === "shortlist" ? t("Nadie en seguimiento", "Nobody on the shortlist") : t("Nadie con ese filtro", "Nobody matches")}
                  body={filter === "shortlist" ? t("Marca la estrella de un piloto para tenerlo aquí.", "Star a driver to keep them here.") : undefined}
                />
              </div>
            )}
          </Panel>
        </div>

        <div className="mn-ds__side" ref={side}>
          <DriverCard career={career} driver={focus} best={best} onTalk={negotiate} onStar={toggleShortlist} />
          <Panel icon={IconHelmet} flush title={t(`Plantilla ${career.year + 1}`, `${career.year + 1} line-up`)}>
            <div className="mn-mk-seats">
              <span>{t("Asientos titulares", "Race seats")}</span>
              <Meter value={(seats.race / 2) * 100} tone={seats.race >= 2 ? "pos" : "warn"} width="100%" label={t("Asientos titulares", "Race seats")} />
              <b>{seats.race}/2</b>
            </div>
            {Object.entries(career.market.talks).filter(([,talk]) => talk.agreed?.start === "next").map(([id,talk]) =>
              <div className="mn-mk-pad" key={id}><button type="button" className="mn-btn mn-btn--ghost mn-btn--sm" onClick={() => negotiate(id)}>
                {career.world.drivers[id]?.name} · {money(talk.agreed.salary)} · {t("Falta firmar","Awaiting signature")}</button></div>)}
            {signed.length ? (
              <DataTable
                dense
                caption={t("Fichajes", "Signings")}
                rowKey={(row) => row.driverId}
                columns={[
                  { key: "name", label: t("Piloto", "Driver"), render: (row) => career.world.drivers[row.driverId]?.name },
                  { key: "role", label: t("Papel", "Role"), render: (row) => (row.seat === "reserve" ? t("Reserva", "Reserve") : ROLE[row.role]()) },
                  { key: "salary", label: t("Salario", "Salary"), align: "right", render: (row) => <span className="mn-ds-mono">{money(row.salary)}</span> },
                  { key: "years", label: t("Años", "Yrs"), align: "right", width: 48 },
                ]}
                rows={signed}
              />
            ) : !Object.values(career.market.talks).some(talk => talk.agreed?.start === "next") && (
              <div className="mn-mk-pad">
                <EmptyState compact title={t("Sin nuevas incorporaciones firmadas", "No new signings yet")} body={t("Solo los contratos firmados reservan un asiento.", "Only signed contracts secure a seat.")} />
              </div>
            )}
          </Panel>
        </div>
      </div>
      {form}
    </div>
  );
}

/** Talking to his team about the price first (RF-STF-04): it saves money, and binds nobody until he signs. */
function TransferButton({ career, driver }) {
  const { openTalk } = useManager();
  const actor = `team:${driver.contract?.teamId}`;
  const subject = { kind: "driver", id: driver.id };
  if (!openTalk || !career.gestion || buyoutDeal(career, driver) || !businessOf(career, actor, subject)) return null;
  const open = findDeal(career, "rival_deal", actor);
  const blocked = open ? open.subject?.id !== driver.id : Boolean(dealError(career, { type: "rival_deal", actor }));
  return (
    <button type="button" className="mn-btn mn-btn--ghost" disabled={blocked} title={blocked ? t("Acabas de hablar con ese equipo. Dale unas carreras.", "You have just talked to that team. Give it a few races.") : undefined} onClick={() => openTalk({ type: "rival_deal", actor, subject })}>
      {t("Negociar el traspaso", "Negotiate the transfer")}
    </button>
  );
}

function DriverCard({ career, driver, best, onTalk, onStar }) {
  if (!driver) {
    return (
      <Panel icon={IconBriefcase} title={t("Ficha", "Profile")}>
        <EmptyState compact title={t("Elige un piloto de la tabla", "Pick a driver from the table")} />
      </Panel>
    );
  }
  const status = marketStatusOf(career, driver);
  const team = driver.teamId ? career.world.teams[driver.teamId] : null;
  const talks = career.market.talks[driver.id];
  const fee = status === "contracted" ? buyoutFee(career, driver) : 0;
  const on = career.market.shortlist.includes(driver.id);
  const deal = career.market.precontracts?.[driver.id];
  const dealTeam = deal ? career.world.teams[deal.teamId] : null;
  const top = status !== "own" && isProtected(career.world, driver.id);
  const unproven = refusesNewTeam(career, driver);
  return (
    <Panel icon={IconBriefcase} title={t("Ficha", "Profile")} action={<Badge tone={STATUS_TONE[status] || "neutral"} dot>{STATUS_LABEL[status] ? STATUS_LABEL[status]() : status}</Badge>}>
      <div className="mn-mk-card">
        <div className="mn-mk-card__id">
          <Rating value={driver.rating} size="lg" />
          <span>
            <strong>{driver.name}</strong>
            <small>
              <Flag code={driver.nat} width={16} /> {t(`${driver.age} años`, `${driver.age} years old`)}
              {team ? ` · ${team.name}` : ""}
            </small>
          </span>
        </div>
        {!deal && <MarketOutlook driver={driver} />}
        <div className="mn-mk-attrs">
          {ATTRIBUTE_KEYS.map((key) => {
            const value = driver.attributes?.[key];
            if (value === undefined) return null;
            return <Bar key={key} label={DRIVER_ATTRIBUTE[key] ? DRIVER_ATTRIBUTE[key]() : key} value={value} min={30} max={99} marker={best[key]} caption={Math.round(value)} tone="steel" />;
          })}
        </div>
        <DriverModelPanel model={driver.model} />
        <Facts
          label={t("Contrato", "Contract")}
          items={[
            [t("Contrato", "Contract"), driver.contract && status !== "free" ? t(`hasta ${driver.contract.until}`, `until ${driver.contract.until}`) : t("ninguno", "none")],
            status === "free" && driver.lastActive ? [t("Última temporada en pista","Last season on the grid"), driver.lastActive] : null,
            driver.contract?.salary ? [t("Salario actual", "Current salary"), <span className="mn-ds-mono">{money(driver.contract.salary)}</span>] : null,
            fee > 0 && !top ? [buyoutDeal(career, driver) ? t("Traspaso pactado", "Agreed transfer") : t("Cláusula de salida", "Release fee"), <span className="mn-ds-mono">{money(fee)}</span>] : null,
            top ? [t("Protegido", "Protected"), status === "contracted" ? t("Su equipo no vende el contrato", "His team will not sell the contract") : t("Exige ser piloto n.º 1 y un proyecto competitivo","Requires number one status and a competitive project")] : null,
            unproven ? [t("Fuera de tu alcance", "Out of your reach"), t("No negocia con un equipo en su primera temporada", "Will not negotiate with a team in its first season")] : null,
            dealTeam ? [t("Precontrato", "Pre-contract"), t(`${dealTeam.name}, hasta ${deal.until}`, `${dealTeam.name}, until ${deal.until}`)] : null,
            [t("Techo", "Ceiling"), driver.scouted ? Math.round(driver.talent) : t("sin ojear", "not scouted")],
            talks?.agreed ? [t("Negociación", "Talks"), <Badge tone="warn">{t("Pendiente de firma", "Awaiting signature")}</Badge>] : null,
            talks?.walked ? [t("Negociación", "Talks"), <Badge tone="neg">{t("Rompió", "Walked")}</Badge>] : null,
          ]}
        />
        <div className="mn-mk-card__actions">
          <button type="button" className="mn-btn mn-btn--primary" onClick={() => onTalk(driver.id)} disabled={talks?.walked || status === "precontract" || (unproven && !talks?.agreed)}>
            {talks?.agreed ? t("Revisar preacuerdo","Review terms") : t("Negociar", "Negotiate")}
          </button>
          <TransferButton career={career} driver={driver} />
          <button type="button" className="mn-btn mn-btn--ghost" onClick={() => onStar(driver.id)} aria-pressed={on}>
            <IconStar filled={on} size={16} />
            {on ? t("En seguimiento", "Shortlisted") : t("Seguir", "Shortlist")}
          </button>
        </div>
      </div>
    </Panel>
  );
}
