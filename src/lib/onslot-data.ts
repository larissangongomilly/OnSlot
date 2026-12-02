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
  { id: "gb", name: "Central Warehouse Großbeeren", lat: 52.355, lon: 13.31, freieSlots: ["15:30", "16:00", "17:30"] },
  { id: "lf", name: "Central Warehouse Ludwigsfelde", lat: 52.3, lon: 13.26, freieSlots: ["16:30", "17:00", "18:00"] },
  { id: "kr", name: "Central Warehouse Kremmen", lat: 52.76, lon: 13.03, freieSlots: ["16:00", "17:30", "18:30"] },
];

export const TOUREN: Tour[] = [
  { id: "T1", kennzeichen: "B-OS 1041", fahrer: "Driver 1", ladung: "Dairy products, chilled", lagerId: "gb", slotBeginn: "14:30", slotEnde: "15:00", route: ["A113", "A10 South"], restKm: 35, lenkzeitRestMin: 120, lat: 52.47, lon: 13.5 },
  // Schafft den Slot nur ohne Pflichtpause (Fahrzeit 84 min > Lenkzeit 80 min); Route bleibt von allen Meldungen unberührt.
  { id: "T2", kennzeichen: "B-OS 2207", fahrer: "Driver 2", ladung: "Fruit and vegetables", lagerId: "lf", slotBeginn: "15:00", slotEnde: "15:30", route: ["A2", "A9"], restKm: 98, lenkzeitRestMin: 80, lat: 52.4, lon: 12.2 },
  // T3 und T4 fahren beide nach Kremmen: Slot-Tausch möglich.
  { id: "T3", kennzeichen: "B-OS 3318", fahrer: "Driver 3", ladung: "Frozen goods", lagerId: "kr", slotBeginn: "15:00", slotEnde: "15:30", route: ["A10 North", "A24"], restKm: 70, lenkzeitRestMin: 200, lat: 52.6, lon: 13.68 },
  { id: "T4", kennzeichen: "B-OS 4420", fahrer: "Driver 4", ladung: "Beverages", lagerId: "kr", slotBeginn: "16:30", slotEnde: "17:00", route: ["A111", "B273"], restKm: 35, lenkzeitRestMin: 240, lat: 52.6, lon: 13.25 },
  { id: "T5", kennzeichen: "B-OS 5532", fahrer: "Driver 5", ladung: "Meat and sausage products", lagerId: "gb", slotBeginn: "15:30", slotEnde: "16:00", route: ["A10 South", "A115"], restKm: 98, lenkzeitRestMin: 240, lat: 52.55, lon: 13.95 },
  { id: "T6", kennzeichen: "B-OS 6604", fahrer: "Driver 6", ladung: "Baked goods", lagerId: "lf", slotBeginn: "16:00", slotEnde: "16:30", route: ["A9", "A10 South"], restKm: 117, lenkzeitRestMin: 270, lat: 51.6, lon: 12.85 },
];

export const MELDUNGEN: Meldung[] = [
  { id: "M1", zeit: "14:01", text: "A10 South, Berlin Ring, between Nuthetal interchange and Ludwigsfelde-Ost: 6 km queue after an accident, delay approx. 30 minutes." },
  { id: "M2", zeit: "14:03", text: "A100 Berlin city ring, near Funkturm interchange: slow-moving traffic, delay approx. 20 minutes." },
  { id: "M3", zeit: "14:05", text: "A10 North, Berlin Ring, between Barnim junction and Pankow interchange: full closure after a truck accident, delay approx. 40 minutes." },
  { id: "M4", zeit: "14:06", text: "A12 towards Frankfurt (Oder), between Fürstenwalde-West and Briesen: roadworks, delay approx. 25 minutes." },
  { id: "M5", zeit: "14:08", text: "A24 Hamburg towards Berlin, between Neuruppin and Kremmen: broken-down truck, delay approx. 15 minutes." },
  { id: "M6", zeit: "14:10", text: "A13 towards Dresden, between Schönefeld junction and Ragow: debris on the road, delay approx. 10 minutes." },
];
