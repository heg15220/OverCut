import React, { useMemo, useState } from "react";
import { projectTitles } from "../engine/titleRace";
import { categoryName, PointsTable, TitleMark } from "./TitleTable";
import TitleTargets from "./TitleTargets";
import { IconArrowDown, IconTrophy, IconStar } from "./icons";
import { t } from "./texts";

// A primitive snapshot is the memo boundary. A minute spent in the same
// running order at 60 fps still needs just one recalculation, even on mobile.
function TitleLive({ ctx, order, fastest, open, onOpen, category, onCategory, floating }) {
  const [targets, setTargets] = useState(false);
  const rows = useMemo(() => JSON.parse(order), [order]);
  const tables = useMemo(() => projectTitles(ctx, rows, fastest), [ctx, rows, fastest]);
  const key = ctx.titles.includes(category) ? category : ctx.titles[0];
  const table = tables[key];
  const label = t("Mundial en directo", "Live championship");
  if (!table) return null;
  if (!open) return <button type="button" className="tc-chip" aria-label={label} title={label} aria-expanded={false} onClick={() => onOpen(true)}>
    <IconTrophy size={17} />{t("Mundial", "Titles")}
    {ctx.titles.map(id => <span key={id}><TitleMark category={id} size={15} /> P{tables[id]?.focus?.position || "–"}</span>)}
  </button>;
  return <section className="tc-live" aria-label={label} data-floating={floating || undefined}>
    <header>
      <span className="tc-live__label"><IconTrophy size={18} /><b>{t("Mundial", "Titles")}</b></span>
      <div role="group" aria-label={label}>{ctx.titles.map(id => <button type="button" key={id}
        aria-pressed={key === id} onClick={() => onCategory(id)}>
        <TitleMark category={id} size={16} />{categoryName(id)}
        {tables[id]?.winner?.mine && <span aria-label={t("Opción de título", "Title chance")}><IconStar filled size={12} /></span>}
      </button>)}</div>
      <button type="button" className="tc-hide" aria-expanded="true" aria-label={t("Minimizar Mundial", "Collapse championship")}
          title={t("Minimizar Mundial", "Collapse championship")} onClick={() => onOpen(false)}>
        <IconArrowDown size={17} />
      </button>
    </header>
    <div className="tc-inplay">
      <b>{t("Si termina así", "As it stands")}</b>
      <span>{t("Provisional · orden en pista", "Provisional · track order")}</span>
      <button type="button" aria-pressed={targets} onClick={() => setTargets(active => !active)}>
        {targets ? t("Ver puntos", "Points") : t("Objetivos", "Targets")}
      </button>
    </div>
    {targets ? <TitleTargets ctx={ctx} category={key} rows={rows} fastest={fastest} /> : <PointsTable table={table} ctx={ctx} />}
  </section>;
}

export default React.memo(TitleLive);
