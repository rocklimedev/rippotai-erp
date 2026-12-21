import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import PublicRoutes from "./PublicRoutes";

createRoot(document.getElementById("root")).render(
  <BrowserRouter>
    <PublicRoutes />
  </BrowserRouter>
);
