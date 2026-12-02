import { createFileRoute, ClientOnly, useHydrated } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { TruckMap } from "@/components/TruckMap";
import { useServerFn } from "@tanstack/react-start";
import { ShieldAlert } from "lucide-react";
import { LAGER, LAGEZEIT, MELDUNGEN, TOUREN } from "@/lib/onslot-data";
import { checkTourFn, checkTourTexteFn } from "@/lib/check-tour.functions";
import type { CheckTourResult } from "@/lib/check-tour.server";
import {
  bewerte, findeTausch, fmt, koenntBetreffen, KOSTEN_PRO_UMBUCHUNG, neuerSlot, parseMeldung, toMin,
  type Bewertung, type Risiko,
} from "@/lib/onslot-logic";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "OnSlot – Delivery Slot Control Center" },
      { name: "description", content: "Predict missed delivery slots at retail warehouses and rebook them in time." },
      { property: "og:title", content: "OnSlot – Delivery Slot Control Center" },
      { property: "og:description", content: "Predict missed delivery slots at retail warehouses and rebook them in time." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

const MODELL = "rule-based-v0";
type Status = "offen" | "bestaetigt" | "verworfen";
type Cache = { key: string; result?: CheckTourResult; offline?: boolean; loading?: boolean };
const TIMEOUT_MS = 8000;
const kandidatenKey = (tourId: string, n: number) => {
  const t = TOUREN.find((x) => x.id === tourId)!;
  return tourId + ":" + MELDUNGEN.slice(0, n).filter((m) => koenntBetreffen(t, m)).map((m) => m.id).join(",");
};

const risikoText: Record<Risiko, string> = { niedrig: "Low", mittel: "Medium", hoch: "High" };
const risikoBg: Record<Risiko, string> = { niedrig: "bg-risk-low", mittel: "bg-risk-mid", hoch: "bg-risk-high" };
const risikoText2: Record<Risiko, string> = { niedrig: "text-risk-low", mittel: "text-risk-mid", hoch: "text-risk-high" };

function Index() {
  const jetzt = toMin(LAGEZEIT);
  const [anzahl, setAnzahl] = useState(0);
  const [laeuft, setLaeuft] = useState(false);
  const [selected, setSelected] = useState("T1");
  const [status, setStatus] = useState<Record<string, Status>>({});
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  const [cache, setCache] = useState<Record<string, Cache>>({});
  const cacheRef = useRef<Record<string, Cache>>({});
  const check = useServerFn(checkTourFn);
  const texte = useServerFn(checkTourTexteFn);

  // After each new report: call check-tour only for tours the report could affect; cache per (tour, candidate reports).
  useEffect(() => {
    const neu = MELDUNGEN[anzahl - 1];
    if (!neu) return;
    const arrived = MELDUNGEN.slice(0, anzahl);
    for (const t of TOUREN) {
      if (!koenntBetreffen(t, neu)) continue;
      const key = kandidatenKey(t.id, anzahl);
      if (cacheRef.current[key]) continue;
      const put = (c: Cache) => {
        cacheRef.current = { ...cacheRef.current, [key]: c };
        setCache(cacheRef.current);
      };
      put({ key, loading: true });
      const lager = LAGER.find((l) => l.id === t.lagerId)!;
      const mitTimeout = <T,>(p: Promise<T>) =>
        Promise.race([p, new Promise<never>((_, rej) => setTimeout(() => rej(new Error("timeout")), TIMEOUT_MS))]);
      const input = { tour: t, lager, meldungen: arrived.filter((m) => koenntBetreffen(t, m)), andereTouren: TOUREN.filter((o) => o.id !== t.id), jetzt };
      mitTimeout(check({ data: input }))
        .then((result) => {
          put({ key, result });
          if (result.regel.risiko !== "hoch") return;
          const { relevanteIds, verzoegerung, grund } = result.analyse;
          // Texts are optional: on error/timeout the rule texts stay.
          mitTimeout(texte({ data: { ...input, analyse: { relevanteIds, verzoegerung, grund } } }))
            .then((tx) => put({ key, result: { ...result, texte: tx, quellen: { ...result.quellen, nachricht: "KI", begruendung: "KI", fahrerinfo: "KI" } } }))
            .catch((e) => console.warn("check-tour texts unavailable", e));
        })
        .catch((e) => {
          console.warn("check-tour failed, offline mode", e);
          put({ key, offline: true });
        });
    }
  }, [anzahl, check, jetzt]);

  const { bewertungen, ms, ki } = useMemo(() => {
    const t0 = typeof performance !== "undefined" ? performance.now() : 0;
    const parsed = MELDUNGEN.slice(0, anzahl).map(parseMeldung);
    const ki: Record<string, Cache | undefined> = {};
    const bewertungen = TOUREN.map((t) => {
      const lokal = bewerte(t, parsed, jetzt);
      const c = cache[kandidatenKey(t.id, anzahl)];
      ki[t.id] = c;
      const r = c?.result;
      if (!r) return lokal;
      const relevant = parsed.filter((p) => r.analyse.relevanteIds.includes(p.meldung.id));
      return {
        ...lokal, ...r.regel, verzoegerung: r.analyse.verzoegerung, meldungen: relevant,
        ausschlaggebend: [...relevant].sort((a, b) => b.minuten - a.minuten)[0],
      };
    });
    const ms = (typeof performance !== "undefined" ? performance.now() : 0) - t0;
    return { bewertungen, ms, ki };
  }, [anzahl, jetzt, cache]);
  const offline = Object.values(ki).some((c) => c?.offline);

  useEffect(() => () => { if (timer.current) clearInterval(timer.current); }, []);

  const abspielen = () => {
    if (timer.current) clearInterval(timer.current);
    setAnzahl(0);
    setStatus({});
    setLaeuft(true);
    let n = 0;
    timer.current = setInterval(() => {
      n += 1;
      setAnzahl(n);
      if (n >= MELDUNGEN.length && timer.current) {
        clearInterval(timer.current);
        setLaeuft(false);
      }
    }, 2000);
  };

  const risiken = bewertungen.filter((b) => b.risiko !== "niedrig").length;
  const vorbereitet = bewertungen.filter((b) => b.aktion === "umbuchen" && status[b.tour.id] !== "verworfen").length;
  const bestaetigt = Object.values(status).filter((s) => s === "bestaetigt").length;
  const aktuell = bewertungen.find((b) => b.tour.id === selected) ?? bewertungen[0]!;

  return (
    <div className="flex h-screen min-w-[1200px] flex-col bg-background text-foreground">
      <header className="flex items-center gap-8 px-5 py-3">
        <div className="flex items-center gap-3">
          <div className="leading-tight">
            <h1 className="text-3xl font-semibold tracking-tight">
              On<span className="bg-linear-to-r from-brand-green to-brand-green-deep bg-clip-text text-transparent">Slot</span>
            </h1>
            <span className="text-[11px] font-medium uppercase tracking-[0.2em] whitespace-nowrap text-muted-foreground">Slot Control Center</span>
          </div>
        </div>
        <div className="ml-auto grid grid-cols-5 gap-2">
          <Kpi label="Current time" wert={LAGEZEIT} />
          {offline && <Kpi label="Mode" wert="Offline-Modus" tooltip="check-tour failed or took longer than 8 s; local rules are used." />}
          <Kpi label="Risks detected" wert={String(risiken)} />
          <Kpi label="Rebookings prepared" wert={String(vorbereitet)} />
          <Kpi label="Rebookings confirmed" wert={String(bestaetigt)} />
          <Kpi
            label="Costs avoided"
            wert={`€${(bestaetigt * KOSTEN_PRO_UMBUCHUNG).toLocaleString("en-US")}`}
            tooltip="Assumption: 2 hrs of waiting time avoided, refrigerated truck 60-90 euros/hr."
          />
        </div>
      </header>

      <main className="grid min-h-0 flex-1 grid-cols-[320px_minmax(0,1fr)_400px] gap-3 px-3 pb-3">
        <section className="glass flex min-h-0 flex-col overflow-hidden">
          <PanelTitel>Tours ({bewertungen.length})</PanelTitel>
          <ul className="min-h-0 flex-1 space-y-1 overflow-y-auto p-2">
            {bewertungen.map((b) => (
              <li key={b.tour.id}>
                <button
                  onClick={() => setSelected(b.tour.id)}
                  className={`grid w-full grid-cols-[12px_minmax(0,1fr)_auto] items-center gap-3 rounded-xl px-4 py-3 text-left transition-colors hover:bg-accent ${b.tour.id === selected ? "bg-accent" : ""}`}
                >
                  <span className={`size-3 rounded-full ${risikoBg[b.risiko]} shadow-[0_0_12px_currentColor] ${risikoText2[b.risiko]}`} aria-label={`Risk ${risikoText[b.risiko]}`} />
                  <span className="min-w-0">
                    <span className="block truncate font-mono text-sm">{b.tour.id} · {b.tour.kennzeichen}</span>
                    <span className="block truncate text-xs text-muted-foreground">{b.lager.name}</span>
                    <span className="mt-1 block font-mono text-xs text-muted-foreground">
                      Slot {b.tour.slotBeginn}–{b.tour.slotEnde} · ETA {fmt(b.eta)}
                    </span>
                  </span>
                  <span className={`text-right font-mono text-sm ${risikoText2[b.risiko]}`}>
                    {b.puffer > 0 ? "+" : ""}{b.puffer}<span className="block text-[10px] text-muted-foreground">min buffer</span>
                    {status[b.tour.id] === "bestaetigt" && <span className="block text-[10px] text-risk-low">confirmed</span>}
                    {status[b.tour.id] === "verworfen" && <span className="block text-[10px] text-muted-foreground">discarded</span>}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>

        <section className="glass relative min-h-0 overflow-hidden">
          <ClientOnly fallback={<div className="h-full w-full bg-muted" />}>
            <TruckMap bewertungen={bewertungen} selected={selected} onSelect={setSelected} />
          </ClientOnly>
          <div className="glass absolute bottom-3 left-3 flex max-h-[45%] w-[360px] flex-col overflow-hidden">
            <div className="flex items-center justify-between px-4 py-2.5">
              <h2 className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
                Traffic reports ({anzahl}/{MELDUNGEN.length})
              </h2>
              <button
                onClick={abspielen}
                disabled={laeuft}
                className="rounded-full bg-linear-to-r from-primary to-brand-glow px-4 py-1.5 text-sm font-medium text-primary-foreground shadow-brand transition-colors hover:bg-primary/90 disabled:opacity-50"
              >
                {laeuft ? "Playing …" : "Play live situation"}
              </button>
            </div>
            <ol className="min-h-0 flex-1 space-y-2 overflow-y-auto px-3 pb-3" aria-live="polite">
              {anzahl === 0 && (
                <li className="px-4 py-6 text-sm text-muted-foreground">No reports yet. Start the live situation.</li>
              )}
              {MELDUNGEN.slice(0, anzahl).map(parseMeldung).reverse().map((p) => {
                const betroffen = bewertungen.filter((b) => b.meldungen.some((m) => m.meldung.id === p.meldung.id));
                return (
                  <li key={p.meldung.id} className="grid grid-cols-[52px_minmax(0,1fr)] gap-3 rounded-xl bg-muted/50 px-4 py-2.5 animate-report-pop">
                    <span className="font-mono text-xs text-muted-foreground">{p.meldung.zeit}</span>
                    <div className="min-w-0">
                      <p className="text-sm">{p.meldung.text}</p>
                      <p className="mt-1 font-mono text-[11px] text-muted-foreground">
                        {p.strassen.join(", ")} · +{p.minuten} min · {betroffen.length ? `affects ${betroffen.map((b) => b.tour.id).join(", ")}` : "no tours affected"}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ol>
          </div>
        </section>

        <aside className="glass min-h-0 overflow-y-auto">
          <Detail
            key={aktuell.tour.id}
            b={aktuell}
            alle={bewertungen}
            ms={ms}
            ki={ki[aktuell.tour.id]}
            status={status[aktuell.tour.id] ?? "offen"}
            setStatus={(s) => setStatus((prev) => ({ ...prev, [aktuell.tour.id]: s }))}
          />
        </aside>
      </main>
    </div>
  );
}

function Kpi({ label, wert, tooltip }: { label: string; wert: string; tooltip?: string }) {
  return (
    <div className="glass min-w-[130px] px-4 py-2" title={tooltip}>
      <div className="flex items-center gap-1 text-[10px] uppercase tracking-widest text-muted-foreground">
        {label}
        {tooltip && <span className="cursor-help rounded-full border border-border px-1 text-[9px]" aria-label={tooltip}>i</span>}
      </div>
      <div className="font-mono text-lg">{wert}</div>
    </div>
  );
}

function PanelTitel({ children }: { children: ReactNode }) {
  return <h2 className="px-4 pt-3 pb-1 text-xs font-semibold uppercase tracking-widest text-muted-foreground">{children}</h2>;
}

function Feld({ titel, quelle, ms, modell = MODELL, children }: { titel: string; quelle: "AI" | "Rule"; ms: number; modell?: string; children: ReactNode }) {
  const hydrated = useHydrated();
  return (
    <div className="mx-2 my-1.5 rounded-xl bg-muted/30 px-3 py-3">
      <div className="mb-1 flex items-center gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">{titel}</span>
        <span className="ml-auto rounded-full bg-primary/10 px-2 font-mono text-[10px] text-primary">{quelle}</span>
        <span className="font-mono text-[10px] text-muted-foreground">{modell} · {hydrated ? ms.toFixed(ms >= 100 ? 0 : 2) : "–"} ms</span>
      </div>
      <div className="text-sm">{children}</div>
    </div>
  );
}

function Detail({ b, alle, ms, ki, status, setStatus }: { b: Bewertung; alle: Bewertung[]; ms: number; ki: Cache | undefined; status: Status; setStatus: (s: Status) => void }) {
  const r = ki?.result;
  const tausch = r
    ? alle.find((o) => o.tour.id === r.regel.tauschTourId)
    : b.aktion === "umbuchen" ? findeTausch(b, alle) : undefined;
  const slot = r ? (r.regel.neuerSlot ?? undefined) : neuerSlot(b);
  const rm = r ? r.regel.ms : ms;
  const rModell = r ? "rule-engine (server)" : MODELL;
  const a = r?.analyse.call;
  const tx = r?.texte;
  const tok = (c: { promptTokens: number; completionTokens: number }) => ` · ${c.promptTokens}/${c.completionTokens} tok`;
  const neuerSlotText = tausch ? `${tausch.tour.slotBeginn}–${tausch.tour.slotEnde} (swap with ${tausch.tour.kennzeichen})` : slot ?? "no free slot";
  const grund = b.sicherheitsregel
    ? "Slot only reachable by skipping the mandatory rest break"
    : b.ausschlaggebend
      ? `Traffic delay ${b.verzoegerung} min (${b.ausschlaggebend.strassen.join(", ")})`
      : "Expected delay";

  const begruendung =
    `Driving time ${Math.round(b.fahrzeit)} min (${b.tour.restKm} km at 70 km/h)` +
    ` + delay ${b.verzoegerung} min` +
    ` + break ${b.pause} min (driving time left ${b.tour.lenkzeitRestMin} min)` +
    ` = arrival ${fmt(b.eta)}. Slot end ${b.tour.slotEnde}, buffer ${b.puffer} min.`;

  const nachricht =
    b.aktion === "keine"
      ? "No action needed. Delivery expected within the booked slot."
      : `Dear Sir or Madam,\n\nour truck ${b.tour.kennzeichen} (${b.tour.ladung}) is expected to reach ${b.lager.name} at ${fmt(b.eta)} instead of within the booked slot ${b.tour.slotBeginn}–${b.tour.slotEnde}. Reason: ${grund}.` +
        (b.aktion === "umbuchen" ? `\n\nWe kindly request a rebooking to ${neuerSlotText}.` : "\n\nWe will keep you updated on further developments.") +
        `\n\nKind regards\nDispatch`;

  const fahrerinfo =
    b.aktion === "umbuchen"
      ? `${b.tour.fahrer}: New slot ${neuerSlotText}. ${b.pause ? `Take the mandatory ${b.pause} min break. ` : ""}Keep route ${b.tour.route.join(" → ")}.`
      : b.aktion === "melden"
        ? `${b.tour.fahrer}: Tight buffer (${b.puffer} min). Warehouse has been informed. ${b.pause ? `Take the mandatory ${b.pause} min break.` : ""}`
        : `${b.tour.fahrer}: No change. Continue as planned.`;

  return (
    <div>
      <div className="flex items-center gap-3 px-4 py-4">
        <div className="min-w-0">
          <div className="truncate font-mono text-base">{b.tour.id} · {b.tour.kennzeichen}</div>
          <div className="truncate text-xs text-muted-foreground">{b.tour.fahrer} · {b.tour.ladung}</div>
        </div>
        <span className={`ml-auto shrink-0 rounded-full px-3 py-1 text-xs font-semibold text-primary-foreground ${risikoBg[b.risiko]}`}>
          Risk {risikoText[b.risiko]}
        </span>
      </div>

      <div className="mx-3 mb-1 flex items-center gap-2 text-[11px] text-muted-foreground">
        {ki?.loading ? <span>AI check running…</span>
          : ki?.offline ? <span className="rounded-full bg-risk-mid/15 px-2 py-0.5 font-semibold text-risk-mid">Offline-Modus</span>
          : r ? <span className="rounded-full bg-risk-low/15 px-2 py-0.5 font-semibold text-risk-low">Checked by check-tour</span>
          : <span>Local rules (no new report on this route)</span>}
      </div>

      {b.sicherheitsregel && (
        <div role="alert" className="mx-3 my-2 flex items-start gap-3 rounded-xl border-2 border-risk-mid bg-risk-mid/10 px-4 py-3 text-sm">
          <ShieldAlert className="mt-0.5 size-6 shrink-0 text-risk-mid" aria-hidden="true" />
          <div className="min-w-0">
            <div className="mb-1 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-widest text-risk-mid">
              Safety rule active <span className="ml-auto rounded-full bg-primary/10 px-2 font-mono text-[10px] text-primary">Rule</span>
            </div>
            <span className="font-medium">Pausenpflicht nach EU-Lenkzeitregeln, Slot wird nicht durch Pausenverzicht erzwungen</span>
          </div>
        </div>
      )}

      <Feld titel="Risk / ETA / Buffer" quelle="Rule" ms={rm} modell={rModell}>
        <div className="grid grid-cols-3 gap-2 font-mono">
          <div><div className="text-[10px] text-muted-foreground">Risk</div><span className={risikoText2[b.risiko]}>{risikoText[b.risiko]}</span></div>
          <div><div className="text-[10px] text-muted-foreground">ETA</div>{fmt(b.eta)}</div>
          <div><div className="text-[10px] text-muted-foreground">Buffer</div><span className={risikoText2[b.risiko]}>{b.puffer} min</span></div>
        </div>
        <div className="mt-2 text-xs text-muted-foreground">Recommended action: <span className="text-foreground">{b.aktion === "keine" ? "none" : b.aktion === "melden" ? "Inform warehouse" : "Rebook"}</span></div>
      </Feld>
      {a && r && (
        <Feld titel="AI analysis" quelle="AI" ms={a.ms} modell={a.model + tok(a)}>
          {r.analyse.grund} <span className="text-muted-foreground">({r.analyse.relevanteIds.join(", ") || "no relevant reports"}, +{r.analyse.verzoegerung} min)</span>
        </Feld>
      )}
      <Feld titel="Reasoning" quelle={tx ? "AI" : "Rule"} ms={tx ? tx.call.ms : rm} modell={tx ? tx.call.model + tok(tx.call) : rModell}>
        {tx?.begruendung || begruendung}
      </Feld>
      <Feld titel="Decisive report" quelle={a ? "AI" : "Rule"} ms={a ? a.ms : rm} modell={a ? a.model : rModell}>
        {b.ausschlaggebend ? b.ausschlaggebend.meldung.text : <span className="text-muted-foreground">No report affects this route.</span>}
      </Feld>
      <Feld titel="Draft message to warehouse" quelle={tx ? "AI" : "Rule"} ms={tx ? tx.call.ms : rm} modell={tx ? tx.call.model : rModell}>
        <p className="whitespace-pre-line rounded-xl bg-muted p-3 text-[13px] leading-relaxed">{tx?.nachricht || nachricht}</p>
      </Feld>
      {b.aktion === "umbuchen" && (
        <Feld titel="Rebooking request" quelle="Rule" ms={rm} modell={rModell}>
          <dl className="grid grid-cols-[110px_minmax(0,1fr)] gap-y-1 text-[13px]">
            <dt className="text-muted-foreground">Warehouse</dt><dd>{b.lager.name}</dd>
            <dt className="text-muted-foreground">Truck</dt><dd className="font-mono">{b.tour.kennzeichen}</dd>
            <dt className="text-muted-foreground">Old slot</dt><dd className="font-mono">{b.tour.slotBeginn}–{b.tour.slotEnde}</dd>
            <dt className="text-muted-foreground">New slot</dt><dd className="font-mono">{neuerSlotText}</dd>
            <dt className="text-muted-foreground">Reason</dt><dd>{grund}</dd>
          </dl>
          {tausch && (
            <p className="mt-2 text-xs text-muted-foreground">
              Swap proposal: {tausch.tour.kennzeichen} (ETA {fmt(tausch.eta)}) takes slot {b.tour.slotBeginn}–{b.tour.slotEnde} with {toMin(b.tour.slotEnde) - Math.round(tausch.eta)} min buffer.
            </p>
          )}
        </Feld>
      )}
      <Feld titel="Driver info" quelle={tx ? "AI" : "Rule"} ms={tx ? tx.call.ms : rm} modell={tx ? tx.call.model : rModell}>{tx?.fahrerinfo || fahrerinfo}</Feld>

      {b.aktion !== "keine" && (
        <div className="flex items-center gap-2 px-4 py-4">
          {status === "offen" ? (
            <>
              <button onClick={() => setStatus("bestaetigt")} className="rounded-full bg-linear-to-r from-primary to-brand-glow px-5 py-2 text-sm shadow-brand font-medium text-primary-foreground hover:bg-primary/90">
                Confirm and send
              </button>
              <button onClick={() => setStatus("verworfen")} className="rounded-full bg-muted px-5 py-2 text-sm hover:bg-accent">
                Discard
              </button>
            </>
          ) : (
            <>
              <span className="text-sm">{status === "bestaetigt" ? "Confirmed – marked as sent (nothing is actually sent)." : "Discarded."}</span>
              <button onClick={() => setStatus("offen")} className="ml-auto text-xs text-muted-foreground underline">Reset</button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
