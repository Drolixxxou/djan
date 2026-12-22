import { useLayoutEffect } from "react";

/** La couleur de l'écran dit où on en est : vert = calme, orange = on peut encore annuler, rouge = alerte. */
export type Scene = "accueil" | "calme" | "annuler" | "alerte";

const BAR: Record<Scene, string> = { accueil: "#000a05", calme: "#00391c", annuler: "#ff6a00", alerte: "#e30a17" };

export function useScene(scene: Scene) {
  useLayoutEffect(() => {
    const apply = (s: Scene) => {
      document.documentElement.dataset.scene = s;
      document.querySelector('meta[name="theme-color"]')?.setAttribute("content", BAR[s]);
    };
    apply(scene);
    return () => apply("calme");
  }, [scene]);
}
