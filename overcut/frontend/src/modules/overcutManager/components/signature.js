/**
 * The signature (GESTION-VIVA §10.1, gesture 7): the pen runs, the seal falls, the paper goes. It is shown by the shell, not
 * by whoever signs, because the engine has already resolved the deal and the screen that asked for it may be gone. Any key
 * or click completes it; with less motion there is nothing to wait for.
 */

import React, { useEffect, useState } from "react";
import { reducedMotion } from "./motion";

let publish = null;
/** How long the paper stays: the stroke (450), the seal (280) and a moment to read it. */
const STAY = 1350;

export const showSignature = (paper) => {
  if (paper?.team && !reducedMotion()) publish?.({ ...paper, at: Date.now() });
};

export function SignatureHost({ Paper }) {
  const [paper, setPaper] = useState(null);
  useEffect(() => {
    publish = setPaper;
    return () => {
      publish = null;
    };
  }, []);
  useEffect(() => {
    if (!paper) return undefined;
    const done = () => setPaper(null);
    const timer = window.setTimeout(done, STAY);
    // The click that signed is still on its way up: listen from the next one.
    const later = window.setTimeout(() => {
      window.addEventListener("keydown", done);
      window.addEventListener("pointerdown", done);
    }, 60);
    return () => {
      window.clearTimeout(timer);
      window.clearTimeout(later);
      window.removeEventListener("keydown", done);
      window.removeEventListener("pointerdown", done);
    };
  }, [paper]);
  if (!paper) return null;
  const { at, ...rest } = paper;
  return <div className="oc-signed" key={at} aria-hidden="true"><Paper {...rest} signed /></div>;
}
