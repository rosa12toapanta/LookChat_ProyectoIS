import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App.jsx";
import { AppearanceProvider } from "./frontend/AppearanceProvider";
import { applyTheme, readTheme } from "./frontend/appearance";

applyTheme(readTheme());

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <AppearanceProvider>
      <App />
    </AppearanceProvider>
  </StrictMode>,
);
