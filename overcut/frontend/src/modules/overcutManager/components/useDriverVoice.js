// RF-CMD-03, RNF-08/09. Local voices only. Captions work without Web Speech.
import { useEffect, useRef, useState } from "react";
import { locale } from "./texts";
import { driverText } from "./radioLines";
import cfg from "../data/balance/driver-radio.json";

export const localVoices = (synth, language) => (synth?.getVoices?.() || [])
  .filter((voice) => voice.localService && voice.lang.toLowerCase().split(/[-_]/)[0] === language);

export const useDriverVoice = (message, audio, live, speed, users) => {
  const synth = typeof window !== "undefined" ? window.speechSynthesis : null;
  const [voices, setVoices] = useState([]);
  const [enabled, setEnabled] = useState(false);
  const own = useRef(null);
  const last = useRef(null);
  const settings = audio.settings || {};
  const volume = !audio.enabled || settings.muted || settings.uiMuted ? 0 : settings.master * settings.ui;
  const active = Boolean(enabled && live && volume > 0 && speed <= cfg.maxVoiceSpeed && voices.length);
  useEffect(() => {
    if (!synth || typeof window.SpeechSynthesisUtterance !== "function") return undefined;
    const refresh = () => setVoices(localVoices(synth, locale));
    refresh();
    synth.addEventListener?.("voiceschanged", refresh);
    return () => synth.removeEventListener?.("voiceschanged", refresh);
  }, [synth]);

  useEffect(() => {
    if (!active) return undefined;
    return () => {
      if (own.current) {
        own.current = null;
        synth.cancel();
      }
    };
  }, [active, synth]);

  useEffect(() => {
    if (!message || message.kind !== "driver-ai" || message.token === last.current) return;
    last.current = message.token;
    if (!active || document.hidden) return;
    if (own.current) {
      if (!message.result && !["out", "impact", "red", "penalty", "puncture"].includes(message.topic)) return;
      synth.cancel();
      own.current = null;
    } else if (synth.speaking || synth.pending) return;
    const speech = new window.SpeechSynthesisUtterance(driverText(message));
    const index = Math.max(0, users.findIndex((car) => car.id === message.carId));
    speech.voice = voices[index % voices.length];
    speech.lang = speech.voice.lang;
    const urgent = ["alarm", "frustration", "joy"].includes(message.intent) || message.mood === "Stressed";
    speech.rate = urgent ? cfg.urgentRate : message.mood === "Fatigued" ? cfg.tiredRate : cfg.rate;
    speech.pitch = message.mood === "Energised" || (!index && message.tone !== "caution") ? cfg.pitch : cfg.quietPitch;
    speech.volume = volume;
    speech.onend = speech.onerror = () => {
      if (own.current === speech) own.current = null;
    };
    own.current = speech;
    try {
      synth.speak(speech);
    } catch {
      own.current = null;
      setEnabled(false);
    }
  }, [active, message, synth, users, voices, volume]);
  return { available: Boolean(voices.length), enabled, setEnabled };
};
