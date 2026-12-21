import "@fontsource-variable/plus-jakarta-sans";
import "./index.css";
import "./styles/inos-theme.css";

// Public pages must work without ERP storage, credentials or a reachable API.
const path = window.location.pathname.replace(/\/+$/, "");
if (["/about", "/privacy-policy", "/terms-and-conditions"].includes(path)) {
  import("./public-entry.jsx");
} else {
  import("./erp-entry.jsx");
}
