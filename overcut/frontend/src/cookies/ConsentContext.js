import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { resetAdSense } from "../modules/common/components/adSenseScript";
import { getConsent, saveConsent } from "../backend/consentService";
import { loadScriptOnce, insertRawScriptOnce, unloadAllByPrefix } from "./ScriptManager";

const ConsentContext = createContext(null);

export const ConsentProvider = ({ children }) => {
  const [loaded, setLoaded] = useState(false);
  const [preferences, setPreferences] = useState(false);
  const [analytics, setAnalytics] = useState(false);
  const [ads, setAds] = useState(false);
  const revision = useRef(0);

  // UI
  const [bannerOpen, setBannerOpen] = useState(true);   // muestra/oculta la modal
  const [configOpen, setConfigOpen] = useState(false);  // abre la sección de configuración dentro de la modal

  // Cargar estado desde backend al montar
  useEffect(() => {
    getConsent(
      (dto) => {
        if (revision.current) return;
        setPreferences(!!dto.preferences);
        setAnalytics(!!dto.analytics);
        setAds(!!dto.ads);
        const hasAny = !!dto.preferences || !!dto.analytics || !!dto.ads;
        setBannerOpen(!hasAny); // si ya hay consentimiento, no mostramos modal
        setLoaded(true);
      },
      () => {
        if (revision.current) return;
        setLoaded(true);
        setBannerOpen(true);
      }
    );
  }, []);

  // Montar / desmontar scripts en función del consentimiento
  useEffect(() => {
    if (!loaded) return;

    if (analytics) {
      loadScriptOnce("ga:gtag", "https://www.googletagmanager.com/gtag/js?id=G-XXXXXXX");
      insertRawScriptOnce("ga:init", `
        window.dataLayer = window.dataLayer || [];
        function gtag(){dataLayer.push(arguments);}
        gtag('js', new Date());
        gtag('config', 'G-XXXXXXX', { anonymize_ip: true });
      `);
    } else {
      unloadAllByPrefix("ga:");
    }

    if (!ads) resetAdSense();
  }, [loaded, analytics, ads]);

  const setAndPersist = useCallback((next) => {
    const request = ++revision.current;
    if (!next.ads) setAds(false);
    setLoaded(true);
    saveConsent(next, () => {
      if (revision.current !== request) return;
      setPreferences(!!next.preferences);
      setAnalytics(!!next.analytics);
      setAds(!!next.ads);
    });
  }, []);

  const acceptAll = useCallback(() => {
    setAndPersist({ preferences: true, analytics: true, ads: true });
    setBannerOpen(false);
    setConfigOpen(false);
  }, [setAndPersist]);

  const rejectAll = useCallback(() => {
    setAndPersist({ preferences: false, analytics: false, ads: false });
    setBannerOpen(false);
    setConfigOpen(false);
  }, [setAndPersist]);

  // Reabrir modal directamente en "Configurar" desde cualquier parte (p.ej. footer)
  const openConfig = () => {
    setBannerOpen(true);
    setConfigOpen(true);
  };

  const value = useMemo(() => ({
    loaded,
    preferences, analytics, ads,
    bannerOpen, setBannerOpen,
    configOpen, setConfigOpen,
    openConfig,
    acceptAll, rejectAll,
    save: (flags) => setAndPersist(flags),
  }), [loaded, preferences, analytics, ads, bannerOpen, configOpen, acceptAll, rejectAll, setAndPersist]);

  return <ConsentContext.Provider value={value}>{children}</ConsentContext.Provider>;
};

export const useOptionalConsent = () => useContext(ConsentContext);

export const useConsent = () => {
  const ctx = useOptionalConsent();
  if (!ctx) throw new Error("useConsent must be used within <ConsentProvider/>");
  return ctx;
};
