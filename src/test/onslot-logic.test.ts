import { describe, expect, it } from "vitest";
import { MELDUNGEN, TOUREN } from "@/lib/onslot-data";
import { bewerte, findeTausch, neuerSlot, parseMeldung, toMin } from "@/lib/onslot-logic";

const jetzt = toMin("14:00");
const t = (id: string) => TOUREN.find((x) => x.id === id)!;
const alle = MELDUNGEN.map(parseMeldung);

describe("OnSlot Prüflogik", () => {
  it("liest Autobahn und Minuten aus Freitext", () => {
    const p = parseMeldung(MELDUNGEN[0]!);
    expect(p.strassen).toContain("A10 South");
    expect(p.minuten).toBe(30);
  });
  it("ETA = jetzt + Fahrzeit + Verzögerung, Puffer = Slot-Ende - ETA", () => {
    const b = bewerte(t("T1"), alle, jetzt); // 30 min Fahrt + 30 min Stau A10 Süd
    expect(b.eta).toBe(toMin("15:00"));
    expect(b.puffer).toBe(0);
    expect(b.risiko).toBe("mittel");
    expect(b.aktion).toBe("melden");
  });
  it("Sicherheitsregel: Slot nur ohne Pause erreichbar erzwingt Umbuchung", () => {
    const b = bewerte(t("T2"), [], jetzt);
    expect(b.pause).toBe(45);
    expect(b.sicherheitsregel).toBe(true);
    expect(b.aktion).toBe("umbuchen");
  });
  it("Risiko hoch bei negativem Puffer und Tausch mit späterem Lkw zum selben Lager", () => {
    const bs = TOUREN.map((x) => bewerte(x, alle, jetzt));
    const b3 = bs.find((b) => b.tour.id === "T3")!;
    expect(b3.risiko).toBe("hoch");
    expect(findeTausch(b3, bs)?.tour.id).toBe("T4");
    expect(neuerSlot(b3)).toBe("16:00");
  });
  it("ohne Meldungen bleibt Risiko niedrig", () => {
    expect(bewerte(t("T4"), [], jetzt).risiko).toBe("niedrig");
  });
});

describe("Vorfilter für check-tour", () => {
  it("nur Touren mit gleicher Straße gelten als möglicherweise betroffen", async () => {
    const { koenntBetreffen } = await import("@/lib/onslot-logic");
    const m1 = MELDUNGEN[0]!; // A10 South
    expect(koenntBetreffen(t("T1"), m1)).toBe(true);
    expect(koenntBetreffen(t("T4"), m1)).toBe(false);
  });
});

describe("T2 nach dem Abspielen", () => {
  it("Sicherheitsregel greift: ohne Pause erreichbar, mit 45 min Pause nicht", () => {
    const b = bewerte(t("T2"), alle, jetzt);
    expect(b.pause).toBe(45);
    expect(b.eta - b.pause).toBeLessThanOrEqual(toMin(t("T2").slotEnde));
    expect(b.eta).toBeGreaterThan(toMin(t("T2").slotEnde));
    expect(b.sicherheitsregel).toBe(true);
  });
});
