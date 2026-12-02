import { useEffect, useRef } from "react";
import type { Map as LMap, LayerGroup } from "leaflet";
import { LAGER } from "@/lib/onslot-data";
import type { Bewertung } from "@/lib/onslot-logic";

const farbe = (v: string) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();

export function TruckMap({ bewertungen, selected, onSelect }: { bewertungen: Bewertung[]; selected: string; onSelect: (id: string) => void }) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<LMap | null>(null);
  const layer = useRef<LayerGroup | null>(null);
  const L = useRef<typeof import("leaflet") | null>(null);
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;

  const draw = () => {
    const lf = L.current;
    if (!lf || !layer.current) return;
    layer.current.clearLayers();
    for (const l of LAGER) {
      lf.rectangle([[l.lat - 0.012, l.lon - 0.02], [l.lat + 0.012, l.lon + 0.02]], { color: farbe("--primary"), weight: 2, fillOpacity: 0.35 })
        .bindTooltip(l.name, { permanent: true, direction: l.id === "lf" ? "left" : "right" })
        .addTo(layer.current);
    }
    for (const b of bewertungen) {
      const c = farbe(b.risiko === "hoch" ? "--risk-high" : b.risiko === "mittel" ? "--risk-mid" : "--risk-low");
      const m = lf.circleMarker([b.tour.lat, b.tour.lon], {
        radius: b.tour.id === selected ? 11 : 8,
        color: b.tour.id === selected ? farbe("--foreground") : c,
        weight: b.tour.id === selected ? 3 : 2,
        fillColor: c,
        fillOpacity: 0.9,
      });
      m.bindTooltip(`${b.tour.id} · ${b.tour.kennzeichen}`, { direction: "top" });
      m.on("click", () => onSelectRef.current(b.tour.id));
      m.addTo(layer.current);
    }
  };

  useEffect(() => {
    let cancelled = false;
    import("leaflet").then((mod) => {
      const lf = (mod as unknown as { default?: typeof import("leaflet") }).default ?? mod;
      if (cancelled || !el.current || map.current) return;
      L.current = lf;
      map.current = lf.map(el.current, { zoomControl: true }).setView([52.42, 13.2], 8);
      lf.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "© OpenStreetMap contributors",
        maxZoom: 18,
      }).addTo(map.current);
      layer.current = lf.layerGroup().addTo(map.current);
      draw();
    });
    return () => {
      cancelled = true;
      map.current?.remove();
      map.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(draw);

  return <div ref={el} className="h-full w-full" aria-label="Map with trucks and warehouses" />;
}
