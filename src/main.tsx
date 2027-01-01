import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import { AppearanceProvider } from "./lib/theme.tsx";
import "./index.css";

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  });
}

// Prevent mouse-wheel / trackpad scrolling from incrementing or decrementing focused number inputs
document.addEventListener(
  "wheel",
  (e) => {
    const active = document.activeElement;
    if (
      active instanceof HTMLInputElement &&
      active.type === "number" &&
      (e.target === active || active.contains(e.target as Node))
    ) {
      active.blur();
    }
  },
  { capture: true, passive: true },
);

createRoot(document.getElementById("root")!).render(
  <AppearanceProvider>
    <App />
  </AppearanceProvider>,
);
