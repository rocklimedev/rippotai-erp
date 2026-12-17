import AppDialogHost from "@/components/AppDialogHost";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Provider } from "react-redux";
import "@fontsource-variable/plus-jakarta-sans";
import "./index.css";
import "./styles/inos-theme.css";
import App from "./App.jsx";
import { store } from "./store"; // adjust path to wherever this store file lives
import { initializeSession } from './lib/session';
import { toast } from "sonner";
import { watchUpdates } from "./lib/watch-updates";

if (import.meta.env.PROD && "serviceWorker" in navigator) {
  navigator.serviceWorker.ready.then((registration) => {
    watchUpdates(registration, (apply) => {
      toast("A new version of Rippotai ERP is available", {
        id: "frontend-update",
        description: "Save your changes before reloading.",
        duration: Infinity,
        action: { label: "Clear Cache and Reload", onClick: apply },
      });
    });
  });
}

Promise.resolve(initializeSession()).then(() => {
createRoot(document.getElementById("root")).render(
  <StrictMode>
    <Provider store={store}>
        <App />
        <AppDialogHost />
    </Provider>
  </StrictMode>,
);
});
