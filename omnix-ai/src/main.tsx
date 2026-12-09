import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import "./styles.css";
import { initTelegram } from "./lib/telegram";

initTelegram();

// Broken product photos (deleted file, blocked host) show a neat placeholder instead of the browser's broken icon.
const NO_IMG = "data:image/svg+xml;utf8," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><rect width="120" height="120" fill="#eef2f7"/><path d="M38 80l16-20 12 14 8-10 12 16z" fill="#cbd5e1"/><circle cx="76" cy="44" r="8" fill="#cbd5e1"/></svg>');
document.addEventListener(
  "error",
  (e) => {
    const t = e.target as HTMLImageElement;
    if (t?.tagName === "IMG" && t.src !== NO_IMG) {
      t.src = NO_IMG;
      t.alt = "";
    }
  },
  true,
);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
