/**
 * Talking a driver into your car (RF-STF-04): what he asks on one side, your
 * offer on the other - salary, years, status and, for a new signing, when he
 * starts and which seat he takes - and the agent's patience in between.
 */

import React, { useState } from "react";
import { MARKET } from "../engine/marketAI";
import { AgentDesk } from "./MarketDesk";
import { PHASES } from "../engine/career";
import { eligibleYear } from "../engine/academy";
import { ROLES, askingTerms, buyoutFee, makeOffer, marketStatusOf, releaseCompensation, signDriver, userTeam } from "../engine/market";
import { ContractButton, contractAmount, contractPeriod } from "./Contract";
import { roundMoney } from "../engine/economy";
import { driversOf } from "../engine/world";
import { useManager } from "./context";
import { Flag, Meter, Rating, Segmented, Sheet } from "./atoms";
import { ROLE, money, t } from "./texts";
import "./styles/people.css";

export default function Negotiation({ driverId, onClose }) {
  const { career, act } = useManager();
  const driver = career.world.drivers[driverId];
  const status = driver ? marketStatusOf(career, driver) : null;
  const ask = driver && (career.market.talks[driverId]?.ask || askingTerms(career, driver));
  const last = career.paddock?.history[0];
  const proposal = last?.topic === "role" && last.driverId === driverId && last.salary && last.year === career.year
    && last.round === career.round ? last : null;
  const saved = career.market.talks[driverId];
  const draft = saved?.agreed || proposal || saved?.counter || saved?.last;
  const [salary, setSalary] = useState(() => draft?.salary ?? (ask ? roundMoney(ask.salary * 0.9) : 0));
  const [years, setYears] = useState(draft?.years || ask?.years || 2);
  const [role, setRole] = useState(draft?.role || ask?.role || "equal");
  const winter = career.phase === PHASES.OFFSEASON || career.phase === PHASES.REVIEW;
  const canStartNow = !winter && ["free", "junior", "reserve"].includes(status) && eligibleYear(career, driver) <= career.year;
  const [start, setStart] = useState(draft?.start || (canStartNow ? "now" : "next"));
  const [seat, setSeat] = useState(draft?.seat || (status === "own" && driver.status === "reserve" ? "reserve" : "race"));
  const [bonus, setBonus] = useState(draft?.bonus ?? 0);
  const current = driversOf(career.world, career.teamId);
  const [replace, setReplace] = useState(draft?.replace || current[current.length - 1]?.id || null);
  const [answer, setAnswer] = useState(null);
  const [error, setError] = useState(null);
  if (!driver || !ask) return null;

  const fee = status === "contracted" ? buyoutFee(career, driver) : 0;
  const talks = career.market.talks[driverId];
  const own = status === "own";
  const agreed = talks?.agreed;
  const team = userTeam(career);
  const firstYear = own || start === "next" ? career.year + 1 : career.year;
  const reserve = own ? driver.status === "reserve" : seat === "reserve";
  const outgoing = !own && start === "now" && (reserve ? career.world.drivers[team.reserve]
    : current.length >= 2 && (current.find(entry => entry.id === replace) || current[current.length - 1]));
  const rounds = talks?.rounds || 0;
  const min = Math.round(ask.salary * 0.4);
  const max = Math.round(ask.salary * 1.6);
  const askAt = ((ask.salary - min) / (max - min)) * 100;
  const versus = Math.round(((salary - ask.salary) / ask.salary) * 100);
  const immediate = bonus + fee + (outgoing && !reserve ? releaseCompensation(career, outgoing) : 0);
  const maxBonus = Math.round(ask.salary * MARKET.negotiation.bonusLimit);
  const apply = terms => {
    setSalary(terms.salary);
    setYears(terms.years);
    setRole(terms.role);
    setBonus(terms.bonus || 0);
    if (terms.seat) setSeat(terms.seat);
    setError(null);
  };

  const offer = () => {
    const result = act((c) => makeOffer(c, driverId, { salary, years, role, start, seat, bonus,
      ...(start === "now" && !reserve && outgoing && { replace: outgoing.id }) }));
    setAnswer(result);
    if (result?.status === "counter") apply(result.counter);
  };

  const sign = () => {
    const result = act((c) => signDriver(c, driverId, { start: own ? "next" : start, seat, replace }));
    if (result?.ok) onClose();
    else setError(result?.error || "error");
  };

  const answerText = {
    accepted: t("Preacuerdo. El asiento se confirma al firmar.", "Terms agreed. Sign to confirm the seat."),
    error: t("Revisa las condiciones de la oferta.", "Review the proposed terms."),
    counter: t("Contraoferta: hemos ajustado tu oferta a lo que pide. Revísala y vuelve a intentarlo.", "Counter-offer: your offer now shows what he wants. Review it and try again."),
    rejected: t("Muy lejos de lo que pide.", "Far from what he wants."),
    walked: t("Se ha cansado de negociar contigo.", "He has had enough of talking to you."),
    "not-interested": t("No le interesa tu equipo.", "He is not interested in your team."),
    protected: t("Es de los mejores de la parrilla: su equipo no lo vende y tu proyecto no le basta.", "One of the best on the grid: his team will not sell and your project is not enough for him."),
    precontract: t("Ya ha firmado con otro equipo para el año que viene.", "He has already signed elsewhere for next year."),
  };
  const tone = { accepted: "pos", counter: "warn", rejected: "neg", walked: "neg", "not-interested": "neg", protected: "neg", precontract: "neg" };
  const where = driver.teamId && !own ? career.world.teams[driver.teamId]?.name : status === "junior" ? t("Promesa", "Prospect") : own ? userTeam(career).name : t("Libre", "Free agent");

  return (
    <Sheet open onClose={onClose} title={own ? t("Renovación", "Renewal") : t("Negociación", "Negotiation")} wide>
      <div className="mn-nego">
        <section className="mn-nego__ask" aria-label={t("Lo que pide", "What he asks")}>
          <header className="mn-nego__driver">
            <Rating value={driver.rating} size="lg" />
            <div>
              <h3>
                <Flag code={driver.nat} width={20} /> {driver.name}
              </h3>
              <p>
                {driver.age} {t("años", "yrs")} · {where}
              </p>
            </div>
          </header>
          <div className="mn-nego__interest">
            <span>{t("Interés en tu equipo", "Interest in your team")}</span>
            <b>{Math.round(ask.interest * 100)}%</b>
            <Meter value={ask.interest * 100} label={t("Interés en tu equipo", "Interest in your team")} />
          </div>
          <dl className="mn-nego__terms">
            <div>
              <dt>{t("Pide", "Asks for")}</dt>
              <dd>
                {money(ask.salary)}
                <small>/{t("año", "yr")}</small>
              </dd>
            </div>
            <div>
              <dt>{t("Años", "Years")}</dt>
              <dd>{ask.years}</dd>
            </div>
            <div>
              <dt>{t("Estatus", "Status")}</dt>
              <dd>{ROLE[ask.role]()}</dd>
            </div>
            {fee > 0 && (
              <div>
                <dt>{t("Cláusula de salida", "Release fee")}</dt>
                <dd>{money(fee)}</dd>
              </div>
            )}
          </dl>
          <div className="mn-nego__patience">
            <span>{t("Paciencia del agente", "Agent's patience")}</span>
            <span className="mn-nego__pips" aria-label={t(`${rounds} de ${ask.patience} rondas`, `${rounds} of ${ask.patience} rounds`)}>
              {Array.from({ length: ask.patience }, (_, index) => (
                <i key={index} className={index < rounds ? "is-used" : ""} />
              ))}
            </span>
            <small>{t(`Rondas: ${rounds}/${ask.patience}`, `Rounds: ${rounds}/${ask.patience}`)}</small>
          </div>
          <AgentDesk driver={driver} apply={apply} />
          {answer && (!career.paddock || ["error","precontract"].includes(answer.status)) && <p className={`mn-nego__answer is-${tone[answer.status] || "neutral"}`}>{answerText[answer.status] || ""}</p>}
        </section>

        <section className="mn-nego__offer" aria-label={t("Tu oferta", "Your offer")}>
          <h4>{agreed ? t("Preacuerdo pendiente de firma","Agreed terms awaiting signature") : talks?.counter ? t("Revisar contraoferta","Review counter-offer") : t("Tu oferta", "Your offer")}</h4>
          <label className="mn-nego__salary">
            <span className="mn-nego__label">
              {t("Salario por temporada", "Salary per season")}
              <b>{money(salary)}</b>
              <small className={versus < 0 ? "is-neg" : versus > 0 ? "is-pos" : ""}>
                {versus === 0 ? t("lo que pide", "what he asks") : t(`${versus > 0 ? "+" : "−"}${Math.abs(versus)} % vs. lo que pide`, `${versus > 0 ? "+" : "−"}${Math.abs(versus)}% vs his ask`)}
              </small>
            </span>
            <span className="mn-nego__range" style={{ "--ask": askAt.toFixed(2) }}>
              <input type="range" disabled={!!agreed} min={min} max={max} step={Math.max(1000, Math.round(ask.salary / 100))} value={salary} onChange={(event) => setSalary(Number(event.target.value))} />
              <i aria-hidden="true" title={t("Lo que pide", "What he asks")} />
            </span>
          </label>
          <label className="mn-nego__field">
            <span className="mn-nego__label">{t("Prima de firma", "Signing bonus")} <b>{money(bonus)}</b></span>
            <input type="range" min={0} max={maxBonus} step={Math.max(1,Math.floor(maxBonus / 30))}
              disabled={!!agreed} value={bonus} onChange={event => setBonus(Number(event.target.value))} />
          </label>
          <div className="mn-nego__field">
            <span className="mn-nego__label">{t("Años", "Years")}</span>
            <Segmented label={t("Años", "Years")} value={years} onChange={setYears} options={[1, 2, 3].map((value) => ({ value, label: String(value), disabled: !!agreed }))} />
          </div>
          <div className="mn-nego__field">
            <span className="mn-nego__label">{t("Estatus", "Status")}</span>
            <Segmented label={t("Estatus", "Status")} value={role} onChange={setRole} options={ROLES.map((value) => ({ value, label: ROLE[value](), disabled: !!agreed }))} />
          </div>
          {!own && (
            <div className="mn-nego__pair">
              <div className="mn-nego__field">
                <span className="mn-nego__label">{t("Empieza", "Starts")}</span>
                <Segmented
                  label={t("Empieza", "Starts")}
                  value={start}
                  onChange={setStart}
                  options={[
                    { value: "now", label: t("Ahora", "Now"), disabled: !canStartNow || !!agreed },
                    { value: "next", label: String(career.year + 1), disabled: !!agreed },
                  ]}
                />
              </div>
              <div className="mn-nego__field">
                <span className="mn-nego__label">{t("Asiento", "Seat")}</span>
                <Segmented label={t("Asiento", "Seat")} value={seat} onChange={setSeat} options={[{ value: "race", label: t("Titular", "Race seat"), disabled: !!agreed }, { value: "reserve", label: t("Reserva", "Reserve"), disabled: !!agreed }]} />
              </div>
            </div>
          )}
          {!own && start === "now" && seat === "race" && current.length >= 2 && (
            <label className="mn-nego__field">
              <span className="mn-nego__label">{t("Sustituye a", "Replaces")}</span>
              <select className="mn-nego__select" disabled={!!agreed} value={replace || ""} onChange={(event) => setReplace(event.target.value)}>
                {current.map((entry) => (
                  <option key={entry.id} value={entry.id}>
                    {entry.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <dl className="mn-md-cost">
            <div><dt>{t("Salarios garantizados","Guaranteed salaries")}</dt><dd>{money(years * salary)}</dd></div>
            <div><dt>{t("Pago al firmar","Due on signing")}</dt><dd>{money(immediate)}</dd></div>
            <div><dt>{t("Caja tras la firma","Cash after signing")}</dt><dd className={immediate > career.finances.balance ? "is-neg" : ""}>{money(career.finances.balance - immediate)}</dd></div>
          </dl>
          {error && <p className="mn-error">{error === "full" ? t("No queda plaza para ese rol. Libera un asiento antes de firmar.", "No vacancy. Release a driver before signing.") : error === "early" ? t("Disponible desde ", "Available from ") + eligibleYear(career, driver) : error === "money" ? t("Caja insuficiente para pagar la firma.", "Insufficient cash for signing.") : error === "not-now" ? t("Solo puede venir la próxima temporada.", "He can only join next season.") : t("No se pudo cerrar el fichaje.", "The signing could not be completed.")}</p>}
        </section>

        <footer className="mn-nego__actions">
          {agreed ? (
            <ContractButton className="mn-btn mn-btn--primary" kind="driver" onSign={sign}
              team={team} manager={career.managerName} year={career.year}
              title={own ? t("Renovación de piloto", "Driver renewal") : t("Contrato de piloto", "Driver contract")}
              party={own ? t(`${driver.name} renueva su vínculo con ${team.name}.`, `${driver.name} renews with ${team.name}.`)
                : t(`${team.name} incorpora a ${driver.name} en las siguientes condiciones.`, `${team.name} signs ${driver.name} on the following terms.`)}
              terms={[
                [t("Temporadas", "Seasons"), contractPeriod(firstYear, agreed.years)],
                [t("Asiento", "Seat"), reserve ? t("Reserva", "Reserve") : t("Titular", "Race seat")],
                !reserve && [t("Estatus", "Status"), ROLE[agreed.role]()],
                [t("Salario anual", "Annual salary"), contractAmount(agreed.salary)],
                bonus > 0 && [t("Prima de firma", "Signing bonus"), contractAmount(bonus)],
                fee > 0 && [t("Cláusula de salida", "Release fee"), contractAmount(fee)],
                outgoing && [t("Sustituye a", "Replaces"), outgoing.name],
                outgoing && !reserve && [t("Indemnización", "Compensation"), contractAmount(releaseCompensation(career, outgoing))],
              ]} />
          ) : (
            <button type="button" className="mn-btn mn-btn--primary" disabled={talks?.walked} onClick={offer}>
              {t("Hacer oferta", "Make offer")}
            </button>
          )}
          {talks?.counter && <button className="mn-btn mn-btn--ghost" type="button" onClick={() => apply(talks.counter)}>{t("Recuperar contraoferta","Restore counter-offer")}</button>}
          <button type="button" className="mn-btn mn-btn--ghost" onClick={onClose}>
            {t("Cerrar", "Close")}
          </button>
          <small>{t(`Oferta de ${userTeam(career).name}`, `Offer from ${userTeam(career).name}`)}</small>
        </footer>
      </div>
    </Sheet>
  );
}
