// App.jsx
import React from "react";
import { HashRouter as Router, useLocation } from "react-router-dom";
import { Helmet } from "react-helmet";
import Body from "./Body";
import Footer from "./Footer";
import Header from "./Header";
import MobileHeader from "./MobileHeader";

import { ConsentProvider } from "../../../cookies/ConsentContext"; // <-- importa tu provider
import CookiePanel from "../../../cookies/CookiePanel";           // <-- panel 2ª capa

const FULLSCREEN_GAME_PATHS = new Set([
  "/minigames/overcutRacing",
  "/minigames/careerMode",
  "/minigames/trayectoria",
]);

const AppShell = () => {
  const [viewport, setViewport] = React.useState(() => ({width: window.innerWidth, height: window.innerHeight}));
  React.useEffect(() => {
    const onResize = () => setViewport({width: window.innerWidth, height: window.innerHeight});
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);
  const location = useLocation();
  const practice = location.pathname === "/quiz/ai";
  const isMobile = viewport.width <= (practice ? 991 : 768);
  const isFullscreenGame = FULLSCREEN_GAME_PATHS.has(location.pathname) ||
      (practice && viewport.height <= 540 && viewport.width > viewport.height);

  return (
    <div className={`App${isFullscreenGame ? " App--fullscreen" : ""}`}>
      {!isFullscreenGame && (isMobile ? <MobileHeader /> : <Header />)}
      <Body />
      {!isFullscreenGame && <Footer />}
    </div>
  );
};

const App = () => (
  <Router>
    <Helmet><meta charSet="UTF-8" /></Helmet>
    <ConsentProvider>
      <AppShell />
      <CookiePanel />
    </ConsentProvider>
  </Router>
);

export default App;
