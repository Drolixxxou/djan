import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { useEffect, useRef } from "react";

interface Props {
  target: { lat: number; lng: number; accuracy?: number | null } | null;
  me?: { lat: number; lng: number } | null;
  label?: string;
}

/** Carte OpenStreetMap avec la position de la personne en danger (et la mienne). */
export function MapView({ target, me, label }: Props) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const targetMarker = useRef<L.Marker | null>(null);
  const circle = useRef<L.Circle | null>(null);
  const meMarker = useRef<L.Marker | null>(null);
  const fitted = useRef(false);

  useEffect(() => {
    if (!el.current || map.current) return;
    map.current = L.map(el.current, { zoomControl: false, attributionControl: true }).setView([46.6, 2.4], 5);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a>',
    }).addTo(map.current);
    L.control.zoom({ position: "bottomright" }).addTo(map.current);
    return () => {
      map.current?.remove();
      map.current = null;
      targetMarker.current = null;
      circle.current = null;
      meMarker.current = null;
      fitted.current = false;
    };
  }, []);

  useEffect(() => {
    const m = map.current;
    if (!m || !target) return;
    const ll = L.latLng(target.lat, target.lng);
    if (!targetMarker.current) {
      targetMarker.current = L.marker(ll, {
        icon: L.divIcon({ className: "map-target", html: `<span class="pulse"></span><span class="core"></span>`, iconSize: [24, 24] }),
        title: label,
      }).addTo(m);
      circle.current = L.circle(ll, { radius: target.accuracy ?? 30, color: "#e30a17", weight: 2, fillOpacity: 0.12 }).addTo(m);
    } else {
      targetMarker.current.setLatLng(ll);
      circle.current?.setLatLng(ll).setRadius(target.accuracy ?? 30);
    }
    if (!fitted.current) {
      fitted.current = true;
      if (me) m.fitBounds(L.latLngBounds([ll, L.latLng(me.lat, me.lng)]).pad(0.3), { maxZoom: 16 });
      else m.setView(ll, 16);
    }
  }, [target, me, label]);

  useEffect(() => {
    const m = map.current;
    if (!m || !me) return;
    const ll = L.latLng(me.lat, me.lng);
    if (!meMarker.current) {
      meMarker.current = L.marker(ll, {
        icon: L.divIcon({ className: "map-me", html: `<span class="core"></span>`, iconSize: [18, 18] }),
        title: "Moi",
      }).addTo(m);
    } else {
      meMarker.current.setLatLng(ll);
    }
  }, [me]);

  return (
    <div className="map-wrap">
      <div ref={el} className="map" />
      {!target && <div className="map-empty">Position pas encore reçue…</div>}
    </div>
  );
}
