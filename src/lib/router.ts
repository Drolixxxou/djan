import { useEffect, useState } from "react";

// Routeur minimal basé sur le « # » de l'adresse : marche partout
// (sous-dossier GitHub Pages, fichier local dans l'app PC…).
export type Route =
  | { name: "home" }
  | { name: "groups" }
  | { name: "group"; id: string }
  | { name: "history" }
  | { name: "settings" }
  | { name: "alert"; id: string };

export function parseRoute(hash: string): Route {
  const path = hash.startsWith("#/") ? hash.slice(1) : "/";
  const parts = path.split("?")[0].split("/").filter(Boolean);
  switch (parts[0]) {
    case "groups":
      return parts[1] ? { name: "group", id: parts[1] } : { name: "groups" };
    case "history":
      return { name: "history" };
    case "settings":
      return { name: "settings" };
    case "alert":
      return parts[1] ? { name: "alert", id: parts[1] } : { name: "home" };
    default:
      return { name: "home" };
  }
}

export function navigate(path: string) {
  const target = path.startsWith("#") ? path : `#${path}`;
  if (window.location.hash !== target) window.location.hash = target;
}

export function useRoute(): Route {
  const [route, setRoute] = useState<Route>(() => parseRoute(window.location.hash));
  useEffect(() => {
    const onChange = () => {
      // Les jetons de connexion (#access_token=…) ne sont pas des routes.
      if (window.location.hash && !window.location.hash.startsWith("#/")) return;
      setRoute(parseRoute(window.location.hash));
      window.scrollTo({ top: 0 });
    };
    window.addEventListener("hashchange", onChange);
    return () => window.removeEventListener("hashchange", onChange);
  }, []);
  return route;
}
