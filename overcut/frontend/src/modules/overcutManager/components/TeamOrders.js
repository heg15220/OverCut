import React from "react";
import balance from "../data/balance/race-sim.json";
import { Segmented } from "./atoms";
import { IconBattle, IconHeadset, IconLock, IconShuffle } from "./icons";
import { t } from "./texts";

const orderIcons = { free: IconBattle, hold: IconLock, swap: IconShuffle };

export const teamOrderStatus = ({ order, request, available, carsBetween, neutral }) => {
  if (!available) return t("Se necesitan dos coches en pista", "Two running cars required");
  if (order === "hold") return t("Sin adelantarse entre compañeros", "No passing your team-mate");
  if (order === "free") {
    if (request?.stage === "done") return t("Intercambio completado · Libres", "Swap complete · Free to race");
    if (request?.stage === "settled") return t("Posiciones ya invertidas · Libres", "Order already reversed · Free to race");
    return t("Órdenes de equipo · Pueden competir", "Team orders · Free to race");
  }
  if (neutral || request?.stage === "restricted") return t("Esperando pista segura", "Waiting for safe conditions");
  if (request?.stage === "boxes") return t("Esperando salida de boxes", "Waiting for pit exit");
  if (request?.stage === "lap") return t("Pendiente · Distinta vuelta", "Waiting · Different laps");
  if (request?.stage === "passing" || request?.engaged) return t("Cediendo la posición", "Yielding position");
  if (request?.stage === "closing") return t("Reduciendo la distancia", "Closing the gap");
  if (carsBetween > 0) return carsBetween === 1 ? t("Pendiente · Un coche entre ambos", "Waiting · One car in between") :
    t(`Pendiente · ${carsBetween} coches entre ambos`, `Waiting · ${carsBetween} cars in between`);
  if (request?.stage === "traffic") return t("Esperando a que pase el tráfico", "Waiting for traffic to clear");
  if (request?.stage === "gap") {
    const gap = balance.teamOrders.swapGapSec;
    return t(`Acercarse a ${String(gap).replace(".", ",")} s o menos`, `Close to within ${gap} s`);
  }
  return t("Esperando una recta segura", "Waiting for a safe straight");
};

export const TeamOrders = ({ cars, rows, flagged, state, options, command }) => {
  const teamId = cars[0].teamId;
  const order = state.teamOrders?.[teamId] || "free";
  const request = state.teamSwaps?.[teamId];
  const available = cars.length === 2 && cars.every((car) =>
    car.status === "running" && !flagged(car) && !rows[car.id]?.out && car.teamId === teamId);
  const position = (car) => rows[car.id]?.position ?? car.position;
  const carsBetween = Math.abs(position(cars[0]) - position(cars[1])) - 1;
  const status = teamOrderStatus({ order, request, available, carsBetween, neutral: state.safetyCar });
  const labels = { free: t("Libres", "Race"), hold: t("Mantener", "Hold"), swap: t("Intercambiar", "Swap") };
  const title = t("Órdenes de equipo", "Team orders");
  return (
    <div className="lv-orders__team" data-order={order} data-stage={request?.stage}>
      <span role="status" title={title + " · " + status}>
        <IconHeadset size={14} />{status}
      </span>
      <Segmented label={title} value={available ? order : null}
        onChange={(value) => { if (available && (value !== order || (value === "free" && request))) command("setTeamOrder", teamId, value); }}
        options={options.map((value) => {
          const Icon = orderIcons[value];
          return { value, disabled: !available, label: <>{Icon && <Icon size={15} />}{labels[value]}</> };
        })}
      />
    </div>
  );
};
