import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import FreeScrolling from "./pages/FreeScrolling";
import "./styles.css";

function Root() {
  const path = window.location.pathname.replace(/\/+$/, "") || "/";
  if (path === "/branching") return <App />;
  return <FreeScrolling />;
}

const root = document.getElementById("root");
if (!root) throw new Error("Root element missing");

createRoot(root).render(
  <React.StrictMode>
    <Root />
  </React.StrictMode>
);
