// Prüflogik als Platzhalter im Frontend; wird später ins Backend verschoben.
import { LAGER, type Lager, type Meldung, type Tour } from "./onslot-data";

export const PAUSE_MIN = 45;
export const KMH = 70;
export const KOSTEN_PRO_UMBUCHUNG = 2 * 75;

export type Risiko = "niedrig" | "mittel" | "hoch";
export type Aktion = "keine" | "melden" | "umbuchen";

export const toMin = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
};
export const fmt = (min: number) => {
  const m = ((Math.round(min) % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
};

export type ParsedMeldung = { meldung: Meldung; strassen: string[]; minuten: number };

export function parseMeldung(m: Meldung): ParsedMeldung {
  const strassen = new Set<string>();
  for (const x of m.text.matchAll(/\b([AB]\d{1,3})(?: (North|South|East|West)\b)?/g)) {
    strassen.add(x[2] ? `${x[1]} ${x[2]}` : (x[1] ?? ""));
  }
  const min = /approx\.\s*(\d+)\s*minutes/.exec(m.text);
  return { meldung: m, strassen: [...strassen], minuten: min ? Number(min[1]) : 0 };
}

export type Bewertung = {
  tour: Tour;
  lager: Lager;
  fahrzeit: number;
  verzoegerung: number;
  pause: number;
  eta: number;
  puffer: number;
  risiko: Risiko;
  aktion: Aktion;
  sicherheitsregel: boolean;
  meldungen: ParsedMeldung[];
  ausschlaggebend: ParsedMeldung | undefined;
};

export function bewerte(tour: Tour, meldungen: ParsedMeldung[], jetzt: number): Bewertung {
  const lager = LAGER.find((l) => l.id === tour.lagerId)!;
  const relevant = meldungen.filter((p) => p.strassen.some((s) => tour.route.includes(s)));
  const verzoegerung = relevant.reduce((s, p) => s + p.minuten, 0);
  return bewerteMit(tour, lager, relevant, verzoegerung, jetzt);
}

/** Same rule logic, but relevance and delay come from outside (e.g. the AI step). */
export function bewerteMit(tour: Tour, lager: Lager, relevant: ParsedMeldung[], verzoegerung: number, jetzt: number): Bewertung {
  const fahrzeit = (tour.restKm / KMH) * 60;
  const pause = fahrzeit + verzoegerung > tour.lenkzeitRestMin ? PAUSE_MIN : 0;
  const eta = jetzt + fahrzeit + verzoegerung + pause;
  const ende = toMin(tour.slotEnde);
  const puffer = Math.round(ende - eta);
  let risiko: Risiko = puffer >= 15 ? "niedrig" : puffer >= 0 ? "mittel" : "hoch";
  let aktion: Aktion = risiko === "niedrig" ? "keine" : risiko === "mittel" ? "melden" : "umbuchen";
  const sicherheitsregel = pause > 0 && puffer < 0 && ende - (eta - pause) >= 0;
  if (sicherheitsregel) {
    risiko = "hoch";
    aktion = "umbuchen";
  }
  const ausschlaggebend = [...relevant].sort((a, b) => b.minuten - a.minuten)[0];
  return { tour, lager, fahrzeit, verzoegerung, pause, eta, puffer, risiko, aktion, sicherheitsregel, meldungen: relevant, ausschlaggebend };
}

/** Ein anderer Lkw zum selben Lager mit späterem Slot, der den früheren Slot mit >= 30 min Puffer schafft. */
export function findeTausch(b: Bewertung, alle: Bewertung[]): Bewertung | undefined {
  return alle.find(
    (o) =>
      o.tour.id !== b.tour.id &&
      o.tour.lagerId === b.tour.lagerId &&
      toMin(o.tour.slotBeginn) > toMin(b.tour.slotBeginn) &&
      toMin(b.tour.slotEnde) - o.eta >= 30,
  );
}

export function neuerSlot(b: Bewertung): string | undefined {
  return b.lager.freieSlots.find((s) => toMin(s) >= b.eta);
}

/** Loose pre-filter: could this report touch the tour's route at all (same road number)? */
export function koenntBetreffen(tour: Tour, m: Meldung): boolean {
  const roads = new Set(tour.route.map((r) => r.split(" ")[0]));
  return parseMeldung(m).strassen.some((s) => roads.has(s.split(" ")[0]));
}
