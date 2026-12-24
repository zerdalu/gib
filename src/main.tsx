import App from "@/app";
import "@/index.css";
import { normalizePathname } from "@router/index";
import { StrictMode } from "react";
import { createRoot, hydrateRoot } from "react-dom/client";

const rootElement = document.getElementById("root");
if (!rootElement) {
  throw new Error("Root element '#root' was not found in the document");
}

const appTree = (
  <StrictMode>
    <App />
  </StrictMode>
);

const prerenderedPath = rootElement.dataset.prerenderedPath;
const isMatchingPrerender =
  prerenderedPath !== undefined &&
  normalizePathname(prerenderedPath) === normalizePathname(window.location.pathname) &&
  rootElement.hasChildNodes();

if (isMatchingPrerender) {
  hydrateRoot(rootElement, appTree);
} else {
  createRoot(rootElement).render(appTree);
}
