/** RF-STF-04/06/08. The desk and the paddock share one contact quota, history and transfer book. */
import React, { useState } from "react";
import { askPaddock, PADDOCK } from "../engine/paddock";
import { ambitionOf } from "../engine/paddockDialogue";
import { leverage } from "../engine/marketIntelligence";
import { MARKET } from "../engine/marketAI";
import { answerRumour, rumourOfLead } from "../engine/gestion/rumours";
import { ambitionText, conversation, evidenceText, stageName } from "./paddockTexts";
import { useManager } from "./context";
import { IconTransfer, IconHelmet } from "./icons";
import { money, ROLE, t } from "./texts";
import "./styles/marketDesk.css";

const Btn = ({ children, ...props }) => <button type="button" className="mn-btn mn-btn--ghost mn-btn--sm" {...props}>{children}</button>;
const publicStages = ["talks", "approach", "rumour"];
const quota = c => PADDOCK.contacts - c.paddock.contacts.length;
const period = (c, talks) => {
  if (!talks.untilRound) return null;
  const left = talks.untilRound - c.round;
  if (talks.untilRound > c.world.races.length) return t("Hasta el cambio de temporada", "Until season turnover");
  return talks.walked ? t(`Retomar en ${left} GP`, `Retry in ${left} GPs`)
    : t(`Vence al cerrar el GP ${talks.untilRound}`, `Expires after GP ${talks.untilRound}`);
};
const stage = talk => talk.revised ? t("Condiciones revisadas","Terms revised") : talk.agreed ? t("Pendiente de firma", "Awaiting signature") : talk.walked
  ? t("Ruptura", "Walked away") : talk.counter ? t("Contraoferta", "Counter-offer") : t("Oferta rechazada", "Bid declined");

export function MarketDesk({ select, negotiate }) {
  const { career: c, act, go } = useManager();
  const [all, setAll] = useState(false);
  const p = c.paddock;
  if (!p || c.customSeason) return null;
  const talks = Object.entries(c.market.talks).filter(([id]) => c.world.drivers[id] && !c.market.signed[id] && !c.market.precontracts?.[id]);
  const leads = Object.entries(p.teams).filter(([, team]) => team.lead)
    .map(([teamId, { lead }]) => ({ teamId, ...lead }))
    .sort((a,b) => publicStages.indexOf(a.stage) - publicStages.indexOf(b.stage));
  const deals = Object.entries(c.market.precontracts || {}).map(([driverId, deal]) => ({ driverId, ...deal }));
  for (const id of c.market.ai?.renewals || []) {
    const d = c.world.drivers[id];
    if (d?.contract) deals.push({ driverId: id, ...d.contract, renewed: true });
  }
  const stories = [...deals, ...leads];
  const opening = Math.ceil(c.world.races.length * MARKET.openShare);
  return <section className="mn-md" aria-label={t("Actividad del mercado","Market activity")}>
    <header><h2><IconTransfer size={18}/>{t("Radar del paddock","Paddock radar")}</h2>
      <span>{c.market.ai ? t("Mercado abierto","Market open") : t(`Decisiones rivales tras el GP ${opening}`, `Rival decisions after GP ${opening}`)}</span>
      <b>{t("Contactos libres","Contacts left")} · {quota(c)}/{PADDOCK.contacts}</b>
      <Btn onClick={() => go("paddock")}>{t("Abrir Paddock","Open paddock")}</Btn></header>
    {talks.map(([id,talk]) => <div key={id} className="mn-md-case">
      <IconHelmet size={16}/><strong>{c.world.drivers[id].name}</strong>
      <b>{stage(talk)}</b><span>{period(c,talk)}</span>
      {!talk.walked && <Btn onClick={() => negotiate(id)}>{talk.agreed ? t("Revisar preacuerdo","Review terms") : t("Retomar","Resume")}</Btn>}
    </div>)}
    <div className="mn-md-grid">
      {stories.slice(0,all ? undefined : 3).map(s => {
        const d = c.world.drivers[s.driverId];
        const watched = p.watching[s.teamId]?.driverId === s.driverId;
        const closed = !s.stage;
        const rumour = closed ? null : rumourOfLead(c, s.teamId);
        const verified = watched && p.history.find(e => e.teamId === s.teamId && e.driverId === s.driverId && e.stage === s.stage);
        return <article className={closed ? "is-deal" : "is-" + s.stage} key={s.teamId + "/" + s.driverId}>
          <div><b>{c.world.teams[s.teamId]?.name}</b>
            <strong>{s.stage ? stageName(s.stage) : s.renewed ? t("Renovación","Renewal") : t("Firmado","Signed")}</strong></div>
          <h3>{d?.name || s.driverId}</h3>
          <p>{closed ? t(`Contrato hasta ${s.until}`, `Under contract through ${s.until}`) : rumour?.check ? (rumour.check === "yes" ? t("Tu contacto lo confirma.","Your contact confirms it.") : t("Tu contacto no lo ve claro.","Your contact doubts it."))
            : verified ? conversation(c,verified)[2] : evidenceText(s.stage)}</p>
          <footer>
            {rumour && <Btn disabled={!!rumour.check || quota(c) <= 0} onClick={() => act(x => answerRumour(x, rumour.id, "rumour:check"))}>
              {rumour.check ? t("Contrastado","Checked") : t("Contrastar · 1 contacto","Check · 1 contact")}</Btn>}
            {!closed && !rumour && <Btn disabled={watched || quota(c) <= 0 || p.contacts.includes("verify:" + s.teamId)}
              onClick={() => act(x => askPaddock(x,s.teamId,"verify"))}>{watched ? t("En seguimiento","Tracking") : t("Contrastar · 1 contacto","Check · 1 contact")}</Btn>}
            {d && d.teamId !== c.teamId && <Btn onClick={() => select(d.id)}>{t("Ver ficha","Profile")}</Btn>}
          </footer>
        </article>;
      })}
    </div>
    {!stories.length && <p>{t("Sin movimientos de los rivales en esta ronda.","No rival moves this round.")}</p>}
    {stories.length > 3 && <Btn onClick={() => setAll(!all)}>{all ? t("Ver menos","Show less") : t(`Ver los ${stories.length} movimientos`,`Show all ${stories.length} moves`)}</Btn>}
  </section>;
}

export function MarketOutlook({ driver }) {
  const { career: c } = useManager();
  const { history, rivals } = leverage(c, driver);
  const team = c.world.teams[driver.teamId];
  const memory = c.paddock?.memory?.[driver.id];
  return <div className="mn-md-info">
    <strong>{t("Prioridad", "Priority")} · {ambitionText(ambitionOf(c,driver.id))}</strong>
    {team && history && <details>
      <summary>{t(`Continuidad en ${team.name}`, `Staying at ${team.name}`)} · {Math.round(history.continuity * 100)}%</summary>
      <p>{t("Estimación histórica entre pilotos que siguen en F1. No mide la aceptación de tu oferta.","Historical estimate among drivers staying in F1. It does not measure acceptance of your bid.")}</p>
      <p>{history.entered ? t(`Constructores P${history.position} · ${history.own} puntos frente a ${history.best} del mejor compañero.`,
        `Team P${history.position} · ${history.own} points vs ${history.best} for the best teammate.`) :
        t("Sin carreras disputadas. Referencia inicial por edad, época y ritmo del equipo.","No races yet. Initial estimate based on age, era and team pace.")}</p>
    </details>}
    {rivals.map(r => <span key={r.teamId}>{c.world.teams[r.teamId]?.name} · {evidenceText(r.stage)}</span>)}
    {memory?.trust !== undefined && <span>{t("Relación","Relationship")} · {memory.trust > 0 ? t("Favorable","Positive") : memory.trust < 0 ? t("Tensa","Strained") : t("Neutral","Neutral")}</span>}
  </div>;
}

const objections = {
  role: () => t("Necesitamos revisar la jerarquía entre los pilotos.", "We need to revisit the driver hierarchy."),
  reserve: () => t("Mi piloto quiere competir. Hablemos de un volante titular.", "My driver wants to race. Let's discuss a race seat."),
  years: () => t("El plazo del contrato es el punto pendiente.", "The contract length is the sticking point."),
  salary: () => t("Hay que mejorar el salario o la prima de firma.", "We need a higher salary or signing bonus."),
  competition: () => t("Hay otras conversaciones abiertas. Necesitamos una propuesta mejor.", "Other talks are ongoing. We need a better package."),
};
function Reply({ entry }) {
  const { career: c } = useManager();
  const [,author,line] = conversation(c,entry);
  const bid = entry.bid;
  return <div className="mn-md-reply">
    {bid && <span>{t("Tu oferta","Your offer")} · {entry.year + Number(bid.start !== "now")} · {money(bid.salary)} × {bid.years} · {bid.seat === "reserve" ? t("Reserva","Reserve") : ROLE[bid.role]()}
      {bid.bonus > 0 && " + " + money(bid.bonus)}</span>}
    <b>{author} · {entry.year} · {entry.round ? t(`Tras el GP ${entry.round}`, `After GP ${entry.round}`) : t("Antes del primer GP","Before the opening GP")}</b>
    <p>{line} {["rejected","counter"].includes(entry.status) && objections[entry.reason]?.()}</p>
  </div>;
}

export function AgentDesk({ driver, apply }) {
  const { career: c, act } = useManager();
  const p = c.paddock;
  const id = driver.id;
  const talk = c.market.talks[id];
  const history = (p?.history || []).filter(e => e.driverId === id && ["agent","role","offer","verify","follow","promise","kept","broken"].includes(e.topic));
  const contact = topic => {
    const result = act(x => askPaddock(x,x.teamId,topic,id));
    if (result?.ok && topic === "role") {
      const row = c.paddock.history[0];
      if (row.salary) apply({salary: row.salary, years: row.years, role: row.role, bonus: 0});
    }
  };
  return <div className="mn-md-chat">
    <MarketOutlook driver={driver}/>
    {talk && <b>{stage(talk)} · {period(c,talk)}</b>}
    {p && !talk?.agreed && !talk?.walked && <div>
      <Btn disabled={quota(c) <= 0 || p.contacts.includes("agent:" + id)} onClick={() => contact("agent")}>
        {t("Consultar al agente","Consult agent")} · {quota(c)}/{PADDOCK.contacts}</Btn>
      {p.rapport[id] && <Btn onClick={() => contact("role")}>{t("Explorar otro rol","Explore a different role")}</Btn>}
    </div>}
    {history.length > 0 && <Reply entry={history[0]}/>}
    {history.length > 1 && <details><summary>{t("Conversaciones anteriores","Earlier conversations")} · {history.length - 1}</summary>
      {history.slice(1).map((entry,i) => <Reply entry={entry} key={i}/>)}</details>}
  </div>;
}
