import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { initializeAnalytics } from "./game/analytics";
import "./styles/globals.css";

initializeAnalytics();

const root = document.getElementById("root")!;

// Scale the shared desktop frame once, independent of the active game screen.
const fitGame = () => {
  if (getComputedStyle(root).position !== "fixed") return;
  const scale = Math.min(window.innerWidth / root.offsetWidth, window.innerHeight / root.offsetHeight);
  root.style.setProperty("--screen-scale", String(scale));
};
fitGame();
window.addEventListener("resize", fitGame);

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
