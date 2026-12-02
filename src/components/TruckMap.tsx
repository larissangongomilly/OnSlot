import { useEffect, useRef } from "react";
import type { Map as MLMap, Marker } from "maplibre-gl";
import { LAGER } from "@/lib/onslot-data";
import type { Bewertung } from "@/lib/onslot-logic";

const risikoKlasse = { niedrig: "bg-risk-low text-risk-low", mittel: "bg-risk-mid text-risk-mid", hoch: "bg-risk-high text-risk-high" } as const;

export function TruckMap({ bewertungen, selected, onSelect }: { bewertungen: Bewertung[]; selected: string; onSelect: (id: string) => void }) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<MLMap | null>(null);
  const lib = useRef<typeof import("maplibre-gl") | null>(null);
  const trucks = useRef<Marker[]>([]);
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;
  const state = useRef({ bewertungen, selected });
  state.current = { bewertungen, selected };

  const drawTrucks = () => {
    const ml = lib.current;
    if (!ml || !map.current) return;
    trucks.current.forEach((m) => m.remove());
    trucks.current = state.current.bewertungen.map((b) => {
      const sel = b.tour.id === state.current.selected;
      const node = document.createElement("button");
      node.type = "button";
      node.setAttribute("aria-label", `${b.tour.id} ${b.tour.kennzeichen}`);
      node.className = `flex items-center gap-1.5 rounded-full border border-border bg-popover/90 py-1 pl-1.5 pr-2.5 text-[11px] font-medium text-foreground backdrop-blur-md transition-transform ${sel ? "scale-110 ring-2 ring-primary" : ""}`;
      node.innerHTML = `<span class="size-2.5 rounded-full shadow-[0_0_10px_currentColor] ${risikoKlasse[b.risiko]}"></span>${b.tour.id}`;
      node.addEventListener("click", () => onSelectRef.current(b.tour.id));
      return new ml.Marker({ element: node }).setLngLat([b.tour.lon, b.tour.lat]).addTo(map.current!);
    });
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [mod, worker] = await Promise.all([
        import("maplibre-gl"),
        import("maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url") as Promise<{ default: string }>,
      ]);
      const ml = ((mod as unknown as { default?: typeof import("maplibre-gl") }).default ?? mod) as typeof import("maplibre-gl");
      if (cancelled || !el.current || map.current) return;
      ml.setWorkerUrl(worker.default);
      lib.current = ml;
      const m = new ml.Map({
        container: el.current,
        style: "https://tiles.openfreemap.org/styles/positron",
        center: [13.3, 52.45],
        zoom: 8.3,
        pitch: 58,
        bearing: -18,
        maxPitch: 75,
      });
      map.current = m;
      m.addControl(new ml.NavigationControl({ visualizePitch: true }), "top-right");
      m.on("load", () => {
        if (!m.getSource("openmaptiles")) return;
        m.addLayer({
          id: "3d-buildings",
          source: "openmaptiles",
          "source-layer": "building",
          type: "fill-extrusion",
          minzoom: 12,
          paint: {
            "fill-extrusion-color": "#dfe4ec",
            "fill-extrusion-height": ["coalesce", ["get", "render_height"], 8],
            "fill-extrusion-base": ["coalesce", ["get", "render_min_height"], 0],
            "fill-extrusion-opacity": 0.85,
          },
        });
      });
      for (const l of LAGER) {
        const node = document.createElement("div");
        node.className = "flex items-center gap-1.5 rounded-full bg-linear-to-r from-primary to-brand-glow px-3 py-1 text-[11px] font-semibold text-primary-foreground shadow-brand";
        node.textContent = l.name.replace("Central Warehouse ", "");
        new ml.Marker({ element: node }).setLngLat([l.lon, l.lat]).addTo(m);
      }
      drawTrucks();
    })();
    return () => {
      cancelled = true;
      map.current?.remove();
      map.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(drawTrucks, [bewertungen, selected]);

  useEffect(() => {
    const b = bewertungen.find((x) => x.tour.id === selected);
    if (b && map.current) map.current.easeTo({ center: [b.tour.lon, b.tour.lat], duration: 1200 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected]);

  return <div ref={el} className="h-full w-full" aria-label="Map with trucks and warehouses" />;
}
