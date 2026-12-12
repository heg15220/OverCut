/** RF-3D-04, RNF-05/09. A viewer preference, independent of the career and race worker. */
import { useState } from "react";

const KEY = "overcutManager.onboardHud";

export function useOnboardHud() {
  const [enabled, setEnabled] = useState(() => {
    try {
      return window.localStorage.getItem(KEY) !== "off";
    } catch {
      return true;
    }
  });
  const onToggle = (next) => {
    setEnabled(next);
    try {
      window.localStorage.setItem(KEY, next ? "on" : "off");
    } catch {
      // Private browsing can deny storage. The current race still honours the choice.
    }
  };
  return { enabled, onToggle };
}

export const onboardHidden = (airView, enabled) => airView === "onboard" && !enabled;
