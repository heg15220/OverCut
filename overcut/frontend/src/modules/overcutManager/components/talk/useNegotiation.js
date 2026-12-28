/**
 * Negotiating with a driver from any screen (GESTION-VIVA §7.1, §9.2; RF-STF-04): the conversation, and the older form where
 * there are no conversations (customised seasons, careers without the management layer). Both share `market.talks`.
 */

import React, { useCallback, useState } from "react";
import { useManager } from "../context";
import Negotiation from "../Negotiation";

export default function useNegotiation() {
  const { career, openTalk } = useManager();
  const [form, setForm] = useState(null);
  const talks = Boolean(openTalk && career.gestion && !career.customSeason);
  const negotiate = useCallback((driverId) => {
    if (talks) openTalk({ type: "driver_deal", actor: `driver:${driverId}` });
    else setForm(driverId);
  }, [talks, openTalk]);
  return [negotiate, form && <Negotiation driverId={form} onClose={() => setForm(null)} />];
}
