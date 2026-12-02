import { createFileRoute, ClientOnly, useHydrated } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { TruckMap } from "@/components/TruckMap";
import { LAGEZEIT, MELDUNGEN, TOUREN } from "@/lib/onslot-data";
import {
  bewerte, findeTausch, fmt, KOSTEN_PRO_UMBUCHUNG, neuerSlot, parseMeldung, toMin,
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

  const { bewertungen, ms } = useMemo(() => {
    const t0 = typeof performance !== "undefined" ? performance.now() : 0;
    const parsed = MELDUNGEN.slice(0, anzahl).map(parseMeldung);
    const bewertungen = TOUREN.map((t) => bewerte(t, parsed, jetzt));
    const ms = (typeof performance !== "undefined" ? performance.now() : 0) - t0;
    return { bewertungen, ms };
  }, [anzahl, jetzt]);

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
          <div className="grid size-11 place-items-center rounded-[15px] bg-linear-to-br from-brand-green-bright via-brand-green to-brand-green-deep shadow-brand-green">
            <svg viewBox="0 0 24 24" className="size-5 text-primary-foreground" aria-hidden="true">
              <rect x="4" y="5.4" width="10" height="3.4" rx="1.7" fill="currentColor" opacity="0.62" />
              <rect x="4" y="10.3" width="16" height="3.4" rx="1.7" fill="currentColor" />
              <rect x="4" y="15.2" width="12.5" height="3.4" rx="1.7" fill="currentColor" opacity="0.82" />
            </svg>
          </div>
          <div className="leading-tight">
            <h1 className="text-2xl font-semibold tracking-tight">
              On<span className="bg-linear-to-r from-brand-green to-brand-green-deep bg-clip-text text-transparent">Slot</span>
            </h1>
            <span className="text-[11px] font-medium uppercase tracking-[0.2em] whitespace-nowrap text-muted-foreground">Slot Control Center</span>
          </div>
        </div>
        <div className="ml-auto grid grid-cols-5 gap-2">
          <Kpi label="Current time" wert={LAGEZEIT} />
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

function Feld({ titel, quelle, ms, children }: { titel: string; quelle: "AI" | "Rule"; ms: number; children: ReactNode }) {
  const hydrated = useHydrated();
  return (
    <div className="mx-2 my-1.5 rounded-xl bg-muted/30 px-3 py-3">
      <div className="mb-1 flex items-center gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">{titel}</span>
        <span className="ml-auto rounded-full bg-primary/10 px-2 font-mono text-[10px] text-primary">{quelle}</span>
        <span className="font-mono text-[10px] text-muted-foreground">{MODELL} · {hydrated ? ms.toFixed(2) : "–"} ms</span>
      </div>
      <div className="text-sm">{children}</div>
    </div>
  );
}

function Detail({ b, alle, ms, status, setStatus }: { b: Bewertung; alle: Bewertung[]; ms: number; status: Status; setStatus: (s: Status) => void }) {
  const tausch = b.aktion === "umbuchen" ? findeTausch(b, alle) : undefined;
  const slot = neuerSlot(b);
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

      {b.sicherheitsregel && (
        <div className="mx-3 my-2 rounded-xl bg-destructive/15 px-4 py-3 text-sm">
          <div className="mb-1 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-widest text-risk-high">
            Safety rule active <span className="ml-auto rounded-full bg-primary/10 px-2 font-mono text-[10px] text-primary">Rule</span>
          </div>
          Mandatory break under EU driving-time rules; the slot will not be forced by skipping the break.
        </div>
      )}

      <Feld titel="Risk / ETA / Buffer" quelle="Rule" ms={ms}>
        <div className="grid grid-cols-3 gap-2 font-mono">
          <div><div className="text-[10px] text-muted-foreground">Risk</div><span className={risikoText2[b.risiko]}>{risikoText[b.risiko]}</span></div>
          <div><div className="text-[10px] text-muted-foreground">ETA</div>{fmt(b.eta)}</div>
          <div><div className="text-[10px] text-muted-foreground">Buffer</div><span className={risikoText2[b.risiko]}>{b.puffer} min</span></div>
        </div>
        <div className="mt-2 text-xs text-muted-foreground">Recommended action: <span className="text-foreground">{b.aktion === "keine" ? "none" : b.aktion === "melden" ? "Inform warehouse" : "Rebook"}</span></div>
      </Feld>
      <Feld titel="Reasoning" quelle="Rule" ms={ms}>{begruendung}</Feld>
      <Feld titel="Decisive report" quelle="Rule" ms={ms}>
        {b.ausschlaggebend ? b.ausschlaggebend.meldung.text : <span className="text-muted-foreground">No report affects this route.</span>}
      </Feld>
      <Feld titel="Draft message to warehouse" quelle="Rule" ms={ms}>
        <p className="whitespace-pre-line rounded-xl bg-muted p-3 text-[13px] leading-relaxed">{nachricht}</p>
      </Feld>
      {b.aktion === "umbuchen" && (
        <Feld titel="Rebooking request" quelle="Rule" ms={ms}>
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
      <Feld titel="Driver info" quelle="Rule" ms={ms}>{fahrerinfo}</Feld>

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
