import { normalizePathname } from "@router/matching";

export interface RouterLocation {
  readonly pathname: string;
  readonly search: string;
  readonly hash: string;
}

export interface NavigateOptions {
  readonly replace?: boolean;
  readonly scroll?: boolean;
}

const EXTERNAL_PROTOCOL_RE = /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i;
const listeners = new Set<() => void>();

function notifyListeners(): void {
  for (const listener of listeners) {
    listener();
  }
}

export function isExternalHref(href: string): boolean {
  return EXTERNAL_PROTOCOL_RE.test(href);
}

export function parseLocation(rawHref: string): RouterLocation {
  const url = new URL(rawHref, "https://gib.local");
  return {
    pathname: normalizePathname(url.pathname),
    search: url.search,
    hash: url.hash,
  };
}

export function getBrowserLocationSnapshot(): string {
  if (typeof window === "undefined") {
    return "/";
  }

  return `${window.location.pathname}${window.location.search}${window.location.hash}`;
}

export function subscribeLocation(listener: () => void): () => void {
  listeners.add(listener);

  if (typeof window === "undefined") {
    return () => {
      listeners.delete(listener);
    };
  }

  window.addEventListener("popstate", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("popstate", listener);
  };
}

export function navigate(to: string, options: NavigateOptions = {}): void {
  if (typeof window === "undefined") {
    return;
  }

  if (isExternalHref(to)) {
    window.location.assign(to);
    return;
  }

  const targetUrl = new URL(to, window.location.origin);
  if (targetUrl.origin !== window.location.origin) {
    window.location.assign(targetUrl.href);
    return;
  }

  const normalizedPath = normalizePathname(targetUrl.pathname);
  const nextHref = `${normalizedPath}${targetUrl.search}${targetUrl.hash}`;
  const currentHref = `${normalizePathname(window.location.pathname)}${window.location.search}${window.location.hash}`;

  if (nextHref !== currentHref) {
    if (options.replace) {
      window.history.replaceState(null, "", nextHref);
    } else {
      window.history.pushState(null, "", nextHref);
    }
    notifyListeners();
  }

  if (options.scroll === false) {
    return;
  }

  if (targetUrl.hash.length > 1) {
    const targetId = targetUrl.hash.slice(1);
    const targetElement = document.getElementById(targetId);
    if (targetElement) {
      targetElement.scrollIntoView();
      return;
    }
  }

  window.scrollTo({ top: 0, left: 0 });
}
