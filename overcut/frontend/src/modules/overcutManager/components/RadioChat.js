// RF-CMD-03, RF-3D-05, RNF-08/09. The live plate and the log use the same speakers.
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { hasSeasonPack, loadSeasonPack } from "../engine/packs/seasonPacks";
import { BOOST, COMPOUND, DEFENCE, ERS, MIX, MODE, RISK, cardWord, t } from "./texts";
import { IconClose, IconRadio } from "./icons";
import { helmetFor } from "../three/assets/helmetPick";
import HelmetProfile from "./replay/HelmetProfile";
import { useManager } from "./context";
import { ownTeamOf } from "../three/ownCar/ownTeams";
import "./styles/radioChat.css";

export function useRadioDetails(source) {
  const [calendar, setCalendar] = useState(null);
  const teams = useManager()?.career?.world?.teams;
  const { year } = source.current;
  useEffect(() => {
    let active = true;
    if (hasSeasonPack(year)) loadSeasonPack(year).then(({ pack }) => {
      if (active) setCalendar({ year, ids: pack.calendar.map((race) => race.grandPrixId) });
    }).catch(() => {});
    return () => { active = false; };
  }, [year]);
  return useMemo(() => {
    const { cars, race } = source.current;
    return { year, round: race?.round, grandPrixId: race?.grandPrixId, calendar: calendar?.year === year ? calendar.ids : null,
      names: Object.fromEntries(cars.map((car) => [car.id, car.name])),
      // RF-CAR-06: a driver of the player's own team may wear its helmet, which needs the brand.
      drivers: Object.fromEntries(cars.map((car) => { const own = ownTeamOf(teams, car.teamId); return [car.id, own ? { ...car, brand: own.brand, teamShort: own.short } : car]; })) };
  }, [source, calendar, year, teams]);
}

const Engineer = () => (
  <svg className="rc-engineer" viewBox="0 0 96 96" fill="none" aria-hidden="true">
    <path fill="#131e30" stroke="#71819b" strokeWidth="1.5" d="M4 96l3-14q1-5 10-9l15-6 2-12c-7-10-10-24-4-36Q37 6 55 10q15 3 16 15l-1 9 5 10-5 2-1 5-2 2-1 6q-1 4-12 3l-1 6 18 7q11 4 14 21"/>
    <path fill="#354660" d="M30 65l11 9 11 4 2-14 8 5-4 14-9-3-7 6-16-16zM12 80l13-6 13 14-3 8H8zM64 74l11 5q6 4 8 17H62z"/>
    <path stroke="#b3c1d5" strokeWidth="4" d="M21 45C14-4 65-3 68 23M37 50q8 11 32 8"/>
    <rect x="20" y="33" width="21" height="25" rx="8" fill="#09121f" stroke="#c3ccda" strokeWidth="2"/>
    <rect x="25" y="37" width="11" height="17" rx="5" fill="#50637b"/>
    <path stroke="currentColor" strokeWidth="3" d="M29 40v10M11 85l15-7M68 79l11 5"/>
    <rect x="63" y="54" width="12" height="7" rx="3.5" fill="currentColor"/>
  </svg>
);

function Helmet({ id, details }) {
  const { year, round, grandPrixId, calendar } = details;
  const driver = details.drivers[id];
  const { driverId = id, teamId, color, color2, brand, teamShort } = driver || {};
  const [image, setImage] = useState(null);
  useEffect(() => {
    if (!year || typeof WebGL2RenderingContext === "undefined") return undefined;
    const pick = helmetFor({ driverId, year, round, grandPrixId, calendar, team: { id: teamId, color, color2, brand, short: teamShort } });
    if (!pick.asset?.lods?.length) return undefined;
    let live = true;
    import("../three/assets/radioPortrait")
      .then(({ radioPortrait }) => radioPortrait(pick))
      .then((src) => { if (live && src) setImage(src); })
      .catch(() => {}); // The painted profile remains if WebGL or the asset is unavailable.
    return () => { live = false; };
  }, [driverId, teamId, color, color2, brand, teamShort, year, round, grandPrixId, calendar]);
  return image ? <img src={image} alt="" data-helmet-glb={driverId} />
    : <HelmetProfile {...{ id, driver, year, round, grandPrixId, calendar }} />;
}

export const RadioAvatar = ({ pilot, id, details }) => (
  <span className="rc-avatar" aria-hidden="true">
    {pilot && details?.drivers?.[id] ? <Helmet key={id} id={id} details={details} /> : <Engineer />}
  </span>
);

// Legacy messages in texts.js can contain a complete exchange. Preserve both turns in the log.
export const radioTurns = (message, text, name) => {
  if (message.kind === "driver-ai") return [{ pilot: true, text }];
  const turns = [];
  const quotes = /([^«»"]*?):\s*(?:«([^»]*)»|"([^"]*)")/g;
  let part;
  while ((part = quotes.exec(text))) {
    const speaker = part[1].trim();
    const line = part[2] || part[3];
    if (line) turns.push({ pilot: speaker === name, text: line });
  }
  return turns.length ? turns : [{ pilot: false, text }];
};

const topics = [
  [["pass", "wetPass", "fightBack", "battle-passed"], "Adelantamiento", "Overtake"],
  [["defence", "wornDefence", "sustained", "defendOrder", "battle-defended", "battle-closing"], "Defensa", "Defence"],
  [["lost", "battle-lost"], "Posición perdida", "Position lost"],
  [["drs"], "DRS disponible", "DRS available"],
  [["overtake", "battle-gaining", "battle-attack-failed", "attack", "failed"], "Ataque", "Attack"],
  [["fuel", "fuelSave"], "Combustible", "Fuel"],
  [["battery"], "Batería", "Battery"],
  [["impact", "contact", "incident-impact"], "Contacto", "Contact"],
  [["out", "incident-out"], "Abandono", "Retirement"],
  [["pit", "stop", "slower", "cancel", "box-wet", "box-dry", "box-plan", "sc-box", "advice"], "Boxes", "Pit stop"],
  [["strategy", "extend", "fuelSave", "save", "sc-stay", "sc-window"], "Estrategia", "Strategy"],
  [["rain", "drying", "spray", "rain-coming", "rain-ending"], "Estado de pista", "Track conditions"],
  [["puncture", "hot", "cliff"], "Neumáticos", "Tyres"],
  [["yellow"], "Bandera amarilla", "Yellow flag"],
  [["red"], "Bandera roja", "Red flag"],
  [["green"], "Bandera verde", "Green flag"],
  [["sc", "rolling"], "Coche de seguridad", "Safety car"],
  [["vsc"], "VSC", "VSC"],
  [["penalty", "tia-pit", "tia-served"], "Sanción", "Penalty"],
  [["tia-dsq"], "Bandera negra", "Black flag"],
  [["win", "podium", "shockWin", "shockPodium", "surprise"], "Meta", "Finish"],
];

export const radioSubject = (message) => {
  const topic = topics.find(([keys]) => keys.includes(message.topic || message.kind));
  return topic ? t(topic[1], topic[2]) : t("Radio de equipo", "Team radio");
};

export const speakerName = (pilot, name) => pilot ? name : t("Ingeniero", "Engineer");

export const radioOrderText = (action, value) => {
  if (action === "setTeamOrder") {
    if (value === "hold") return t("Mantened posiciones entre vosotros. Podéis luchar con los rivales.", "Hold position against each other. Race the other teams.");
    if (value === "swap") return t("Intercambiad posiciones cuando estéis juntos y sea seguro.", "Swap positions when together and safe.");
    return t("Podéis volver a luchar entre vosotros.", "You're free to race each other again.");
  }
  if (action === "followPace") {
    const auto = {
      defence: ["Vuelve a elegir cómo defender según el ritmo.", "Adapt your defence to the pace again."],
      overtakeRisk: ["Tú decides cuánto arriesgar al adelantar.", "Overtaking risk is your call again."],
      avoidKerbs: ["Usa los pianos según el agarre.", "Use the kerbs as grip allows."],
      cleanAir: ["Tú decides cuándo descolgarte de la estela.", "Manage the gap for clean air."],
      battleAssist: ["Gestiona la energía según la lucha en pista.", "Manage energy according to the battle."],
    };
    return auto[value] ? t(...auto[value]) : t("Volvemos a ajustar toda la táctica al ritmo.", "All tactics follow the pace again.");
  }
  if (action === "setTactics") {
    if (typeof value?.avoidKerbs === "boolean") return value.avoidKerbs
      ? t("Evita los pianos. Cuida el fondo.", "Keep off the kerbs. Protect the floor.")
      : t("Puedes volver a usar los pianos.", "You can use the kerbs again.");
    if (typeof value?.cleanAir === "boolean") return value.cleanAir
      ? t("Sal de la estela. Busca aire limpio.", "Drop out of the wake. Find clean air.")
      : t("Ya puedes cerrar el hueco con el de delante.", "You can close the gap ahead again.");
    if (typeof value?.battleAssist === "boolean") return value.battleAssist
      ? t("Usa la batería cuando estés en lucha.", "Use the battery in battle.")
      : t("Sin despliegue extra en la lucha.", "No extra deployment in battle.");
    return null;
  }
  const orders = {
    setMode: {
      attack: ["Ahora sí, a fondo.", "Give it everything now."], push: ["Aprieta esta vuelta.", "Push this lap."],
      normal: ["Volvemos al ritmo normal.", "Back to normal pace."],
      conserve: ["Baja el ritmo, hay que alargar este juego.", "Ease right off. We need to extend this stint."],
      save: ["Cuida un poco las gomas.", "Look after the tyres for a bit."],
    },
    setErs: {
      harvest: ["Necesitamos recargar la batería.", "We need to recharge the battery."],
      deploy: ["Usa la batería ahora.", "Use the battery now."],
      balanced: ["Vuelve a neutro.", "Go back to balanced."],
      overtake: ["Activa el modo adelantamiento.", "Use overtake mode."],
    },
    setMix: { lean: ["Hay que ahorrar combustible. Levanta antes de frenar.", "Save fuel. Lift and coast."] },
    setDefence: {
      holdCarBehind: ["Defiende la posición.", "Defend the position."],
      block: ["Cúbrele el interior.", "Cover the inside."],
      holdRacingLine: ["Mantén la trazada.", "Hold your line."],
    },
    setOvertakeRisk: {
      low: ["Sin riesgos al adelantar.", "No risks on the overtake."], normal: ["Elige el momento.", "Pick your moment."],
      high: ["Si ves el hueco, a por él.", "If you see a gap, go for it."],
    },
  };
  const instruction = orders[action]?.[value];
  if (instruction) return t(...instruction);
  if (action === "setAuto") return t("Te lo dejamos a ti.", "Your call from here.");
  const formats = {
    requestPit: ["pit", COMPOUND], setMode: ["pace", MODE], setMix: ["mix", MIX],
    setBoost: ["boost", BOOST], setErs: ["energy", ERS], setDefence: ["tactic", DEFENCE], setOvertakeRisk: ["tactic", RISK],
  };
  if (action === "cancelPit") return cardWord("radio.order.cancel");
  if (action === "skipStop") return t("Eliminamos la parada prevista.", "Dropping the planned stop.");
  if (action === "delayStop") return t("Alargamos una vuelta.", "Stay out one more lap.");
  if (action === "requestPit" && !COMPOUND[value]) return t("Entra en boxes.", "Box this lap.");
  const [kind, labels] = formats[action] || [];
  return labels?.[value] ? cardWord("radio.order." + kind, { value: labels[value]() }) : "";
};

const ChatTurn = React.memo(function ChatTurn({ pilot, text, name, id, details, lap }) {
  return (
    <li className="rc-turn" data-from={pilot ? "pilot" : "engineer"}>
      <RadioAvatar pilot={pilot} id={id} details={details} />
      <div className="rc-bubble">
        <div className="rc-by"><strong>{speakerName(pilot, name)}{!pilot && name ? " › " + name : ""}</strong>
          {lap > 0 && <span>{t("V", "L")}{lap}</span>}</div>
        <p>{text}</p>
      </div>
    </li>
  );
});

export default function RadioChat({ entries, details, onClose }) {
  const [filter, setFilter] = useState("radio");
  const list = useRef(null);
  const pinned = useRef(true);
  const close = useRef(null);
  const shown = entries.filter((entry) => entry.text?.trim() && (filter === "all" || entry.kind === filter));
  const newest = shown[shown.length - 1]?.key;
  useLayoutEffect(() => {
    if (pinned.current && list.current) list.current.scrollTop = list.current.scrollHeight;
  }, [newest, filter]);
  useEffect(() => { close.current?.focus({ preventScroll: true }); }, []);
  return (
    <section className="rc-chat" aria-label={t("Radio de equipo", "Team radio")}
      onKeyDown={(e) => { if (e.key === "Escape" && onClose) { e.stopPropagation(); onClose(); } }}>
      <header>
        <IconRadio size={17} />
        <strong>{t("Radio de equipo", "Team radio")}</strong>
        {onClose && <button type="button" ref={close} onClick={onClose} aria-label={t("Cerrar radio", "Close radio")}><IconClose size={18} /></button>}
      </header>
      <div className="rc-tabs">
        {[["radio", "Radio"], ["race", t("Pista", "Track")], ["all", t("Todo", "All")]].map(([key, label]) => (
          <button type="button" key={key} aria-pressed={key === filter} onClick={() => { pinned.current = true; setFilter(key); }}>{label}</button>
        ))}
      </div>
      <ol ref={list} role="log" tabIndex={0} aria-live="polite" aria-relevant="additions"
        onScroll={({ currentTarget: el }) => { pinned.current = el.scrollHeight - el.scrollTop - el.clientHeight < 16; }}>
        {!shown.length && <li className="rc-track">{t("Sin mensajes todavía", "No messages yet")}</li>}
        {shown.map(({ key, kind, message, text, lap, alert }) => {
          if (kind === "race") return <li className={alert ? "rc-track is-alert" : "rc-track"} key={key}>{lap > 0 && <b>{t("V", "L")}{lap} · </b>}{text}</li>;
          const id = message.carId;
          const name = details.names[id];
          return radioTurns(message, text, name).map((part, i) => (
            <ChatTurn key={key + "/" + i} {...part} id={id} name={name} lap={lap} details={details} />
          ));
        })}
      </ol>
    </section>
  );
}
