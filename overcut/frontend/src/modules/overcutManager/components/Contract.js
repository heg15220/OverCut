// RF-CAR-01/03/06, RF-STF-04, RF-FIN-01/03, RNF-08/09. Read-only until the principal confirms.
import React, { useLayoutEffect, useRef, useState } from "react";
import { Layer, TeamBadge, useLayerHost, useDialog } from "./atoms";
import { IconBriefcase, IconFlagWave, IconHeadset, IconHelmet, IconLock, IconWallet } from "./icons";
import { showSignature } from "./signature";
import { locale, t } from "./texts";
import "./styles/contract.css";

const categories = {
  principal: [IconBriefcase, t("Dirección de equipo", "Team management"), "TP"],
  entry: [IconFlagWave, t("Inscripción", "Registration"), "GP"],
  driver: [IconHelmet, t("Pilotos", "Drivers"), "DR"],
  staff: [IconHeadset, t("Personal técnico", "Technical staff"), "ST"],
  sponsor: [IconWallet, t("Patrocinio", "Sponsorship"), "SP"],
};

const dollars = new Intl.NumberFormat(locale === "es" ? "es-ES" : "en-US", { maximumFractionDigits: 2 });
export const contractAmount = amount => `${dollars.format(amount)} USD`;
export const contractPeriod = (first, years) => years === 1 ? String(first) : `${first} – ${first + years - 1}`;

export function Pen() {
  return <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M3 17l2-6 10-10 4 4L9 15zM12 4l4 4M3 21h18M14 16q3-5 4-2t4-1" />
  </svg>;
}

export function ContractPaper({ kind, team, manager, year, title, party, terms, signed = false }) {
  const [Icon, category, code] = categories[kind];
  return <article className={`oc-paper${signed ? " is-signed" : ""}`} aria-label={title} style={{ "--club": team.color }}>
    <div className="oc-paper__head">
      <b>OVER<span>CUT</span></b>
      <span><Icon size={16} />{category}</span>
      <small>OC / {code} / {year}</small>
    </div>
    <div className="oc-paper__content">
      <div className="oc-paper__parties">
        <TeamBadge team={team} size={50} />
        <div><strong>{team.name}</strong><h2>{title}</h2></div>
      </div>
      <p className="oc-paper__intro">{party}</p>
      <dl className="oc-paper__clauses">
        {terms.filter(Boolean).map(([label, value], i) => <div key={i}>
          <dt><i aria-hidden="true">{String(i + 1).padStart(2, "0")}</i>{label}</dt>
          <dd>{value}</dd>
        </div>)}
      </dl>
      <div className="oc-paper__endorse">
        <div className="oc-paper__signature">
          <strong>{manager?.trim() || <Pen />}</strong>
          {signed && <svg className="oc-paper__stroke" viewBox="0 0 220 34" aria-hidden="true"><path pathLength="1" d="M4 22c22-14 30-14 26-2s18 4 34-6 26-6 18 4 24 2 44-6 30-4 24 4 20 4 62-10" /></svg>}
          <small>{t("Firma del mánager", "Manager’s signature")}</small>
        </div>
        <div className="oc-paper__seal" aria-hidden="true"><span>OVERCUT</span><IconFlagWave size={23}/>{year}</div>
      </div>
    </div>
    <div className="oc-paper__foot"><IconLock size={14}/>{t("Confidencial", "Confidential")}<i/>{signed ? t("Firmado", "Signed") : t("Pendiente de firma", "Awaiting signature")}</div>
  </article>;
}

function Review({ paper, dismiss, sign, action }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const dialog = ref.current;
    if (!dialog.showModal) {
      dialog.setAttribute("open", "");
      dialog.querySelector("button")?.focus();
      return undefined;
    }
    dialog.showModal();
    return () => dialog.close();
  }, []);
  useDialog(ref, { open: true, onClose: dismiss, focus: (node) => node.querySelector("button") });
  return <dialog ref={ref} aria-modal="true" className="oc-signing" aria-label={paper.title}
    onCancel={dismiss} onKeyDown={e => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        dismiss();
      }
    }}>
    <div className="oc-signing__scroll">
      <ContractPaper {...paper} />
    </div>
    <div className="oc-signing__buttons">
      <button type="button" className="mn-btn mn-btn--ghost" onClick={dismiss}>{t("Volver", "Back")}</button>
      <button type="button" className="mn-btn mn-btn--primary" onClick={sign}>
        <Pen />{action || t("Firmar contrato", "Sign contract")}
      </button>
    </div>
  </dialog>;
}

export function ContractButton({ children, className = "mn-btn mn-btn--sm", disabled, onSign, action, ...paper }) {
  const [open, setOpen] = useState(false);
  const [anchor, host] = useLayerHost(open);
  const dismiss = () => setOpen(false);
  return <>
    <button ref={anchor} type="button" className={className} disabled={disabled}
      aria-haspopup="dialog" onClick={() => setOpen(true)}>
      <Pen />{children || t("Ver contrato", "Review contract")}
    </button>
    {open && <Layer host={host}>
      <Review paper={paper} dismiss={dismiss} action={action} sign={() => { dismiss(); onSign(); showSignature(paper); }} />
    </Layer>}
  </>;
}

export function JobContract({ career, team, takeJob }) {
  return <ContractButton kind="principal" team={team} year={career.year + 1} manager={career.managerName}
    title={t("Contrato de dirección", "Team principal contract")}
    party={t(`${team.name} ofrece a ${career.managerName} la dirección deportiva del equipo.`,
      `${team.name} offers ${career.managerName} the position of team principal.`)}
    terms={[[t("Incorporación", "Starting season"), career.year + 1],
      [t("Equipo de origen", "Previous team"), career.world.teams[career.teamId].name]]}
    onSign={() => takeJob(team.id)}>
    {t(`Oferta para ${career.year + 1}`, `Offer for ${career.year + 1}`)}
  </ContractButton>;
}
