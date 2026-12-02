// Server-only: Nebius Token Factory calls + rule evaluation for one tour.
import type { Lager, Meldung, Tour } from "./onslot-data";
import { bewerte, bewerteMit, findeTausch, neuerSlot, parseMeldung, type Aktion, type Risiko } from "./onslot-logic";

const BASE = "https://api.tokenfactory.nebius.com/v1/";

export type KiCall = { model: string; ms: number; promptTokens: number; completionTokens: number; totalTokens: number };
export type CheckTourResult = {
  tourId: string;
  analyse: { relevanteIds: string[]; verzoegerung: number; grund: string; call: KiCall };
  regel: {
    fahrzeit: number; pause: number; eta: number; puffer: number; risiko: Risiko; aktion: Aktion;
    sicherheitsregel: boolean; tauschTourId: string | null; neuerSlot: string | null; ms: number;
  };
  texte: { nachricht: string; begruendung: string; fahrerinfo: string; call: KiCall } | null;
  quellen: Record<string, "KI" | "Regel">;
};

async function chat(model: string, system: string, user: string, maxTokens: number): Promise<{ json: Record<string, unknown>; call: KiCall }> {
  const key = process.env["NEBIUS_API_KEY"];
  if (!key) throw new Error("NEBIUS_API_KEY missing");
  const t0 = performance.now();
  const res = await fetch(`${BASE}chat/completions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model,
      temperature: 0,
      max_tokens: maxTokens,
      chat_template_kwargs: { thinking: false, enable_thinking: false },
      response_format: { type: "json_object" },
      messages: [{ role: "system", content: system }, { role: "user", content: user }],
    }),
  });
  const ms = Math.round(performance.now() - t0);
  if (!res.ok) {
    console.error("Nebius error", res.status, await res.text());
    throw new Error(`Nebius ${res.status}`);
  }
  const body = (await res.json()) as {
    choices?: { message?: { content?: string } }[];
    usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
  };
  const raw = body.choices?.[0]?.message?.content ?? "{}";
  const match = /\{[\s\S]*\}/.exec(raw);
  if (!match) console.error("Nebius: no JSON in content", model, JSON.stringify(body.choices?.[0]).slice(0, 300));
  if (!match) throw new Error("Model returned no JSON");
  const json = JSON.parse(match[0]) as Record<string, unknown>;
  const u = body.usage ?? {};
  return {
    json,
    call: { model, ms, promptTokens: u.prompt_tokens ?? 0, completionTokens: u.completion_tokens ?? 0, totalTokens: u.total_tokens ?? 0 },
  };
}

export type CheckInput = { tour: Tour; lager: Lager; meldungen: Meldung[]; andereTouren: Tour[]; jetzt: number };
type Analyse = CheckTourResult["analyse"];

function regeln(input: CheckInput, relevanteIds: string[], verzoegerung: number) {
  const { tour, lager, meldungen, andereTouren, jetzt } = input;
  const t0 = performance.now();
  const relevant = meldungen.filter((m) => relevanteIds.includes(m.id)).map(parseMeldung);
  const b = bewerteMit(tour, lager, relevant, verzoegerung, jetzt); // safety rule overrides inside
  const parsedAll = meldungen.map(parseMeldung);
  const andere = andereTouren.map((o) => bewerte(o, parsedAll, jetzt));
  const tausch = b.aktion === "umbuchen" ? findeTausch(b, [b, ...andere]) : undefined;
  const slot = neuerSlot(b) ?? null;
  const ms = Math.round((performance.now() - t0) * 100) / 100;
  return { b, tausch, slot, ms };
}

/** Step 1+2: AI relevance/delay (fast model), then rule code. */
export async function checkTour(input: CheckInput): Promise<CheckTourResult> {
  const { tour, meldungen } = input;
  const fast = process.env["NEBIUS_MODEL_FAST"];
  if (!fast) throw new Error("NEBIUS_MODEL_FAST missing");
  const a = await chat(
    fast,
    'Du prüfst Verkehrsmeldungen für eine Lkw-Route. Antworte NUR mit JSON: {"relevante_meldungen": ["M1", ...] (nur Meldungs-IDs), "verzoegerung_min": Zahl, "grund": "kurzer Satz"}. Eine Meldung ist relevant, wenn sie eine Straße (inkl. Richtung) der Route betrifft. verzoegerung_min ist die Summe der Verzögerungen der relevanten Meldungen, aus dem Text gelesen. Antworte sofort, ohne lange Überlegung.',
    `Route: ${tour.route.join(", ")}\nMeldungen:\n${meldungen.map((m) => `${m.id}: ${m.text}`).join("\n")}`,
    1500,
  );
  if (!Array.isArray(a.json["relevante_meldungen"])) throw new Error("Invalid AI analysis");
  const relevanteIds = (a.json["relevante_meldungen"] as unknown[]).map(String).filter((id) => meldungen.some((m) => m.id === id));
  const verz = Number(a.json["verzoegerung_min"]);
  const verzoegerung = Number.isFinite(verz) && verz >= 0 ? Math.round(verz) : 0;
  const grund = typeof a.json["grund"] === "string" ? a.json["grund"] : "";
  const { b, tausch, slot, ms } = regeln(input, relevanteIds, verzoegerung);
  return {
    tourId: tour.id,
    analyse: { relevanteIds, verzoegerung, grund, call: a.call },
    regel: {
      fahrzeit: b.fahrzeit, pause: b.pause, eta: b.eta, puffer: b.puffer, risiko: b.risiko, aktion: b.aktion,
      sicherheitsregel: b.sicherheitsregel, tauschTourId: tausch?.tour.id ?? null, neuerSlot: slot, ms,
    },
    texte: null,
    quellen: {
      relevante_meldungen: "KI", verzoegerung: "KI", grund: "KI",
      eta: "Regel", puffer: "Regel", pause: "Regel", risiko: "Regel", aktion: "Regel", sicherheitsregel: "Regel", tausch: "Regel", neuer_slot: "Regel",
    },
  };
}

/** Step 3 (own request, own 8 s budget): German texts for high risk, text model. */
export async function checkTourTexte(input: CheckInput & { analyse: Omit<Analyse, "call"> }): Promise<NonNullable<CheckTourResult["texte"]>> {
  const text = process.env["NEBIUS_MODEL_TEXT"];
  if (!text) throw new Error("NEBIUS_MODEL_TEXT missing");
  const { tour, lager, analyse } = input;
  const { b, tausch, slot } = regeln(input, analyse.relevanteIds, analyse.verzoegerung);
  if (b.risiko !== "hoch") throw new Error("Texts only for high risk");
  const neu = tausch ? `${tausch.tour.slotBeginn}–${tausch.tour.slotEnde} (Tausch mit ${tausch.tour.kennzeichen})` : slot ?? "kein freier Slot";
  const r = await chat(
    text,
    'Du schreibst für eine Spedition auf Deutsch. Antworte NUR mit JSON: {"nachricht_lager": "...", "begruendung_umbuchung": "...", "fahrerinfo": "..."}. Erfinde keine Zahlen, nutze nur die gegebenen Fakten. Antworte sofort, ohne lange Überlegung.',
    `Lkw ${tour.kennzeichen} (${tour.ladung}), Fahrer ${tour.fahrer}, Lager ${lager.name}. Gebuchter Slot ${tour.slotBeginn}–${tour.slotEnde}. ETA ${Math.floor(b.eta / 60)}:${String(Math.round(b.eta) % 60).padStart(2, "0")}, Puffer ${b.puffer} min, Verzögerung ${analyse.verzoegerung} min, Pflichtpause ${b.pause} min. Sicherheitsregel aktiv: ${b.sicherheitsregel ? "ja (Slot nur ohne Pflichtpause erreichbar)" : "nein"}. Neuer Slot: ${neu}. Grund laut Analyse: ${analyse.grund}`,
    2000,
  );
  const s = (k: string) => (typeof r.json[k] === "string" ? (r.json[k] as string) : "");
  return { nachricht: s("nachricht_lager"), begruendung: s("begruendung_umbuchung"), fahrerinfo: s("fahrerinfo"), call: r.call };
}
