// Pont vers l'application PC (Electron). Absent dans le navigateur.
export interface DesktopBridge {
  platform: string;
  notify: (title: string, body: string, route: string, urgent: boolean) => void;
  attention: () => void;
  /** Une alerte est en cours : l'app PC attend avant de se mettre à jour. */
  setBusy?: (on: boolean) => void;
  getAutoLaunch: () => Promise<boolean>;
  setAutoLaunch: (on: boolean) => Promise<boolean>;
  onNavigate: (cb: (route: string) => void) => () => void;
}

declare global {
  interface Window {
    tocsinDesktop?: DesktopBridge;
  }
}

export const desktop: DesktopBridge | undefined = typeof window !== "undefined" ? window.tocsinDesktop : undefined;
export const isDesktop = () => !!desktop;
