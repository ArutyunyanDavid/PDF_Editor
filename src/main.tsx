import React from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/inter";
import "./styles.css";
import App from "./App";
import { loadTelegram } from "./telegram";
void loadTelegram().then((host) => {
  createRoot(document.getElementById("root")!).render(
    <React.StrictMode>
      <App host={host} />
    </React.StrictMode>,
  );
});
