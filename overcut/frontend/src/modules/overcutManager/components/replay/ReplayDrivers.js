/** RF-3D-04/05, RNF-08/09. One set of profiles for the invitation and the on-air replay. */
import React, { useMemo } from "react";
import { useManager } from "../context";
import HelmetProfile from "./HelmetProfile";
import "./replay.css";

export default function ReplayDrivers({ ids, names = {}, drivers = {}, year, round, grandPrixId, divider = " · " }) {
  // As in Race3D, a round alone needs the season calendar to resolve special and mid-season designs.
  const rounds = useManager()?.engine?.packs?.[year]?.calendar;
  const calendar = useMemo(() => rounds?.map(race => race.grandPrixId), [rounds]);
  const participants = [...new Set(ids.filter(id => id != null && (names[id] || drivers[id]?.name)))];
  if (!participants.length) return null;
  return (
    <div className="mn-replay__drivers">
      {participants.map((id, i) => (
        <React.Fragment key={id}>
          {i > 0 && <span className="mn-replay__divider">{divider}</span>}
          <div className="mn-replay__driver" data-testid="replay-driver" style={{ "--team": drivers[id]?.color || "var(--mn-brand-gold)" }}>
            <HelmetProfile id={id} driver={drivers[id]} year={year} round={round} grandPrixId={grandPrixId} calendar={calendar} />
            <span>{names[id] || drivers[id].name}</span>
          </div>
        </React.Fragment>
      ))}
    </div>
  );
}
