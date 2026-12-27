/**
 * The optional model, seen from the interface (GESTION-VIVA §8.8, RF-INB-04, RNF-03). Its code is only fetched when there is
 * a copy on this computer or the player opens its panel; without it the templates answer and nothing is missing.
 */

import { useEffect, useState } from "react";
import { templateAdapter } from "../../engine/gestion/dialogue/templates";
import { PROMPT_VERSION } from "../../engine/gestion/dialogue/prompt";
import { hasModelRecord } from "../../llm/record";
import { devMode, planFor } from "../../llm/manifest";

const EMPTY = Object.freeze({ phase: "none", tier: "none", label: "off", loaded: 0, total: 0, error: null, notice: null, timings: null, version: null, release: {} });

let adapter = null;
let fetching = null;
let status = EMPTY;
const listeners = new Set();
const publish = (next) => {
  status = next;
  listeners.forEach((listener) => listener(next));
};

/** Is there anything to install? While nothing is published there is no control that would do nothing. */
export const modelOffered = () => {
  try {
    return Boolean(planFor());
  } catch {
    return false;
  }
};
export const inDevelopment = () => Boolean(devMode());

/** The adapter itself, fetched once. */
export const openModel = () => {
  if (adapter) return Promise.resolve(adapter);
  if (!fetching) {
    fetching = import(/* webpackChunkName: "manager-llm" */ "../../llm/adapter").then(({ createModelAdapter }) => {
      adapter = createModelAdapter({ promptVersion: PROMPT_VERSION });
      adapter.subscribe(publish);
      publish(adapter.status());
      return adapter;
    }).catch((error) => {
      fetching = null;
      throw error;
    });
  }
  return fetching;
};

/** Bring an installed model to memory. Anything that fails leaves the templates. */
export const wakeModel = async ({ signal } = {}) => {
  if (!hasModelRecord()) return null;
  try {
    const model = await openModel();
    return model.status().phase === "installed" ? await model.load({ signal }) : model.status();
  } catch {
    return null;
  }
};

/** The race needs the graphics card: give the memory back. */
export const restModel = () => adapter?.unload().catch(() => null);

/** Who answers now: the model when it is awake, the templates otherwise. */
export const voice = () => (adapter && status.phase === "ready" && status.tier !== "none" ? adapter : templateAdapter);
export const understands = (state) => state.phase === "ready" && state.tier !== "none" && state.release?.understand !== "off";

export const useModel = () => {
  const [state, setState] = useState(status);
  useEffect(() => {
    listeners.add(setState);
    setState(status);
    return () => {
      listeners.delete(setState);
    };
  }, []);
  return state;
};

/** Only for tests: put an adapter in place of the real one. */
export const setModelForTests = (fake) => {
  adapter = fake;
  fetching = fake ? Promise.resolve(fake) : null;
  publish(fake ? fake.status() : EMPTY);
};
