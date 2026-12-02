// Synthetische Testdaten für OnSlot. Uhrzeiten als "HH:MM".
export const LAGEZEIT = "14:00";

export type Lager = { id: string; name: string; lat: number; lon: number; freieSlots: string[] };
export type Tour = {
  id: string;
  kennzeichen: string;
  fahrer: string;
  ladung: string;
  lagerId: string;
  slotBeginn: string;
  slotEnde: string;
  route: string[];
  restKm: number;
  lenkzeitRestMin: number;
  lat: number;
  lon: number;
};
export type Meldung = { id: string; zeit: string; text: string };

export const LAGER: Lager[] = [
  { id: "gb", name: "Zentrallager Großbeeren", lat: 52.355, lon: 13.31, freieSlots: ["15:30", "16:00", "17:30"] },
  { id: "lf", name: "Zentrallager Ludwigsfelde", lat: 52.3, lon: 13.26, freieSlots: ["16:30", "17:00", "18:00"] },
  { id: "kr", name: "Zentrallager Kremmen", lat: 52.76, lon: 13.03, freieSlots: ["16:00", "17:30", "18:30"] },
];

export const TOUREN: Tour[] = [
  { id: "T1", kennzeichen: "B-OS 1041", fahrer: "Fahrer 1", ladung: "Molkereiprodukte, gekühlt", lagerId: "gb", slotBeginn: "14:30", slotEnde: "15:00", route: ["A113", "A10 Süd"], restKm: 35, lenkzeitRestMin: 120, lat: 52.47, lon: 13.5 },
  // Schafft den Slot nur ohne Pflichtpause (Fahrzeit 84 min > Lenkzeit 80 min).
  { id: "T2", kennzeichen: "B-OS 2207", fahrer: "Fahrer 2", ladung: "Obst und Gemüse", lagerId: "lf", slotBeginn: "15:00", slotEnde: "15:30", route: ["A2", "A10 West"], restKm: 98, lenkzeitRestMin: 80, lat: 52.4, lon: 12.2 },
  // T3 und T4 fahren beide nach Kremmen: Slot-Tausch möglich.
  { id: "T3", kennzeichen: "B-OS 3318", fahrer: "Fahrer 3", ladung: "Tiefkühlware", lagerId: "kr", slotBeginn: "15:00", slotEnde: "15:30", route: ["A10 Nord", "A24"], restKm: 70, lenkzeitRestMin: 200, lat: 52.6, lon: 13.68 },
  { id: "T4", kennzeichen: "B-OS 4420", fahrer: "Fahrer 4", ladung: "Getränke", lagerId: "kr", slotBeginn: "16:30", slotEnde: "17:00", route: ["A111", "B273"], restKm: 35, lenkzeitRestMin: 240, lat: 52.6, lon: 13.25 },
  { id: "T5", kennzeichen: "B-OS 5532", fahrer: "Fahrer 5", ladung: "Fleisch und Wurstwaren", lagerId: "gb", slotBeginn: "15:30", slotEnde: "16:00", route: ["A10 Süd", "A115"], restKm: 98, lenkzeitRestMin: 240, lat: 52.55, lon: 13.95 },
  { id: "T6", kennzeichen: "B-OS 6604", fahrer: "Fahrer 6", ladung: "Backwaren", lagerId: "lf", slotBeginn: "16:00", slotEnde: "16:30", route: ["A9", "A10 Süd"], restKm: 117, lenkzeitRestMin: 270, lat: 51.6, lon: 12.85 },
];

export const MELDUNGEN: Meldung[] = [
  { id: "M1", zeit: "14:01", text: "A10 Süd, Berliner Ring, zwischen Dreieck Nuthetal und Ludwigsfelde-Ost: 6 km Stau nach Unfall, Zeitverlust ca. 30 Minuten." },
  { id: "M2", zeit: "14:03", text: "A100 Stadtring Berlin, Höhe Dreieck Funkturm: stockender Verkehr, Zeitverlust ca. 20 Minuten." },
  { id: "M3", zeit: "14:05", text: "A10 Nord, Berliner Ring, zwischen Kreuz Barnim und Dreieck Pankow: Vollsperrung nach Lkw-Unfall, Zeitverlust ca. 40 Minuten." },
  { id: "M4", zeit: "14:06", text: "A12 Richtung Frankfurt (Oder), zwischen Fürstenwalde-West und Briesen: Baustelle, Zeitverlust ca. 25 Minuten." },
  { id: "M5", zeit: "14:08", text: "A24 Hamburg Richtung Berlin, zwischen Neuruppin und Kremmen: liegengebliebener Lkw, Zeitverlust ca. 15 Minuten." },
  { id: "M6", zeit: "14:10", text: "A13 Richtung Dresden, zwischen Schönefelder Kreuz und Ragow: Gegenstände auf der Fahrbahn, Zeitverlust ca. 10 Minuten." },
];
