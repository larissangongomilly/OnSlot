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
      { title: "OnSlot – Leitstelle für Anlieferslots" },
      { name: "description", content: "Verpasste Anlieferzeitfenster an Handelslagern vorhersehen und rechtzeitig umbuchen." },
      { property: "og:title", content: "OnSlot – Leitstelle für Anlieferslots" },
      { property: "og:description", content: "Verpasste Anlieferzeitfenster an Handelslagern vorhersehen und rechtzeitig umbuchen." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

const MODELL = "regelbasiert-v0";
type Status = "offen" | "bestaetigt" | "verworfen";

const risikoText: Record<Risiko, string> = { niedrig: "Niedrig", mittel: "Mittel", hoch: "Hoch" };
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
      <header className="flex items-center gap-8 border-b border-border px-5 py-3">
        <div className="flex items-baseline gap-3">
          <h1 className="text-lg font-semibold tracking-wide">ON<span className="text-primary">SLOT</span></h1>
          <span className="text-xs uppercase tracking-widest text-muted-foreground">Slot-Leitstelle</span>
        </div>
        <div className="ml-auto grid grid-cols-5 gap-px overflow-hidden rounded border border-border bg-border">
          <Kpi label="Lagezeit" wert={LAGEZEIT} />
          <Kpi label="Risiken erkannt" wert={String(risiken)} />
          <Kpi label="Umbuchungen vorbereitet" wert={String(vorbereitet)} />
          <Kpi label="Umbuchungen bestätigt" wert={String(bestaetigt)} />
          <Kpi
            label="Vermiedene Kosten"
            wert={`${(bestaetigt * KOSTEN_PRO_UMBUCHUNG).toLocaleString("de-DE")} €`}
            tooltip="Annahme: 2 Std. Wartezeit vermieden, Kühl-Lkw 60-90 Euro/Std."
          />
        </div>
      </header>

      <main className="grid min-h-0 flex-1 grid-cols-[340px_minmax(0,1fr)_420px]">
        <section className="flex min-h-0 flex-col border-r border-border">
          <PanelTitel>Touren ({bewertungen.length})</PanelTitel>
          <ul className="min-h-0 flex-1 overflow-y-auto">
            {bewertungen.map((b) => (
              <li key={b.tour.id}>
                <button
                  onClick={() => setSelected(b.tour.id)}
                  className={`grid w-full grid-cols-[12px_minmax(0,1fr)_auto] items-center gap-3 border-b border-border px-4 py-3 text-left transition-colors hover:bg-accent ${b.tour.id === selected ? "bg-accent" : ""}`}
                >
                  <span className={`size-3 rounded-full ${risikoBg[b.risiko]}`} aria-label={`Risiko ${risikoText[b.risiko]}`} />
                  <span className="min-w-0">
                    <span className="block truncate font-mono text-sm">{b.tour.id} · {b.tour.kennzeichen}</span>
                    <span className="block truncate text-xs text-muted-foreground">{b.lager.name}</span>
                    <span className="mt-1 block font-mono text-xs text-muted-foreground">
                      Slot {b.tour.slotBeginn}–{b.tour.slotEnde} · ETA {fmt(b.eta)}
                    </span>
                  </span>
                  <span className={`text-right font-mono text-sm ${risikoText2[b.risiko]}`}>
                    {b.puffer > 0 ? "+" : ""}{b.puffer}<span className="block text-[10px] text-muted-foreground">min Puffer</span>
                    {status[b.tour.id] === "bestaetigt" && <span className="block text-[10px] text-risk-low">bestätigt</span>}
                    {status[b.tour.id] === "verworfen" && <span className="block text-[10px] text-muted-foreground">verworfen</span>}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>

        <section className="grid min-h-0 grid-rows-[minmax(0,3fr)_minmax(0,2fr)]">
          <div className="relative border-b border-border">
            <ClientOnly fallback={<div className="h-full w-full bg-muted" />}>
              <TruckMap bewertungen={bewertungen} selected={selected} onSelect={setSelected} />
            </ClientOnly>
          </div>
          <div className="flex min-h-0 flex-col">
            <div className="flex items-center justify-between border-b border-border px-4 py-2">
              <h2 className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
                Verkehrsmeldungen ({anzahl}/{MELDUNGEN.length})
              </h2>
              <button
                onClick={abspielen}
                disabled={laeuft}
                className="rounded bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50"
              >
                {laeuft ? "Lage läuft …" : "Live-Lage abspielen"}
              </button>
            </div>
            <ol className="min-h-0 flex-1 overflow-y-auto">
              {anzahl === 0 && (
                <li className="px-4 py-6 text-sm text-muted-foreground">Noch keine Meldungen. Starten Sie die Live-Lage.</li>
              )}
              {MELDUNGEN.slice(0, anzahl).map(parseMeldung).reverse().map((p) => {
                const betroffen = bewertungen.filter((b) => b.meldungen.some((m) => m.meldung.id === p.meldung.id));
                return (
                  <li key={p.meldung.id} className="grid grid-cols-[52px_minmax(0,1fr)] gap-3 border-b border-border px-4 py-2.5 animate-in fade-in slide-in-from-top-1">
                    <span className="font-mono text-xs text-muted-foreground">{p.meldung.zeit}</span>
                    <div className="min-w-0">
                      <p className="text-sm">{p.meldung.text}</p>
                      <p className="mt-1 font-mono text-[11px] text-muted-foreground">
                        {p.strassen.join(", ")} · +{p.minuten} min · {betroffen.length ? `betrifft ${betroffen.map((b) => b.tour.id).join(", ")}` : "kein Bezug zu Touren"}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ol>
          </div>
        </section>

        <aside className="min-h-0 overflow-y-auto border-l border-border bg-panel">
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
    <div className="min-w-[130px] bg-background px-4 py-2" title={tooltip}>
      <div className="flex items-center gap-1 text-[10px] uppercase tracking-widest text-muted-foreground">
        {label}
        {tooltip && <span className="cursor-help rounded-full border border-border px-1 text-[9px]" aria-label={tooltip}>i</span>}
      </div>
      <div className="font-mono text-lg">{wert}</div>
    </div>
  );
}

function PanelTitel({ children }: { children: ReactNode }) {
  return <h2 className="border-b border-border px-4 py-2 text-xs font-semibold uppercase tracking-widest text-muted-foreground">{children}</h2>;
}

function Feld({ titel, quelle, ms, children }: { titel: string; quelle: "KI" | "Regel"; ms: number; children: ReactNode }) {
  const hydrated = useHydrated();
  return (
    <div className="border-b border-border px-4 py-3">
      <div className="mb-1 flex items-center gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">{titel}</span>
        <span className="ml-auto rounded-sm border border-border px-1.5 font-mono text-[10px] text-primary">{quelle}</span>
        <span className="font-mono text-[10px] text-muted-foreground">{MODELL} · {hydrated ? ms.toFixed(2) : "–"} ms</span>
      </div>
      <div className="text-sm">{children}</div>
    </div>
  );
}

function Detail({ b, alle, ms, status, setStatus }: { b: Bewertung; alle: Bewertung[]; ms: number; status: Status; setStatus: (s: Status) => void }) {
  const tausch = b.aktion === "umbuchen" ? findeTausch(b, alle) : undefined;
  const slot = neuerSlot(b);
  const neuerSlotText = tausch ? `${tausch.tour.slotBeginn}–${tausch.tour.slotEnde} (Tausch mit ${tausch.tour.kennzeichen})` : slot ?? "kein freier Slot";
  const grund = b.sicherheitsregel
    ? "Slot nur ohne gesetzliche Pflichtpause erreichbar"
    : b.ausschlaggebend
      ? `Verkehrsverzögerung ${b.verzoegerung} min (${b.ausschlaggebend.strassen.join(", ")})`
      : "Voraussichtliche Verspätung";

  const begruendung =
    `Fahrzeit ${Math.round(b.fahrzeit)} min (${b.tour.restKm} km bei 70 km/h)` +
    ` + Verzögerung ${b.verzoegerung} min` +
    ` + Pause ${b.pause} min (Lenkzeit Rest ${b.tour.lenkzeitRestMin} min)` +
    ` = Ankunft ${fmt(b.eta)}. Slot-Ende ${b.tour.slotEnde}, Puffer ${b.puffer} min.`;

  const nachricht =
    b.aktion === "keine"
      ? "Kein Handlungsbedarf. Anlieferung im gebuchten Slot erwartet."
      : `Sehr geehrte Damen und Herren,\n\nunser Lkw ${b.tour.kennzeichen} (${b.tour.ladung}) erreicht das ${b.lager.name} voraussichtlich um ${fmt(b.eta)} Uhr statt im gebuchten Slot ${b.tour.slotBeginn}–${b.tour.slotEnde} Uhr. Grund: ${grund}.` +
        (b.aktion === "umbuchen" ? `\n\nWir bitten um Umbuchung auf ${neuerSlotText}.` : "\n\nWir halten Sie über die weitere Entwicklung informiert.") +
        `\n\nMit freundlichen Grüßen\nDisposition`;

  const fahrerinfo =
    b.aktion === "umbuchen"
      ? `${b.tour.fahrer}: Neuer Slot ${neuerSlotText}. ${b.pause ? `Pflichtpause von ${b.pause} min einlegen. ` : ""}Route ${b.tour.route.join(" → ")} beibehalten.`
      : b.aktion === "melden"
        ? `${b.tour.fahrer}: Puffer knapp (${b.puffer} min). Lager ist informiert. ${b.pause ? `Pflichtpause von ${b.pause} min einlegen.` : ""}`
        : `${b.tour.fahrer}: Keine Änderung. Weiterfahrt wie geplant.`;

  return (
    <div>
      <div className="flex items-center gap-3 border-b border-border px-4 py-3">
        <div className="min-w-0">
          <div className="truncate font-mono text-base">{b.tour.id} · {b.tour.kennzeichen}</div>
          <div className="truncate text-xs text-muted-foreground">{b.tour.fahrer} · {b.tour.ladung}</div>
        </div>
        <span className={`ml-auto shrink-0 rounded-sm px-2 py-1 text-xs font-semibold text-background ${risikoBg[b.risiko]}`}>
          Risiko {risikoText[b.risiko]}
        </span>
      </div>

      {b.sicherheitsregel && (
        <div className="border-b border-border bg-destructive/15 px-4 py-3 text-sm">
          <div className="mb-1 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-widest text-risk-high">
            Sicherheitsregel aktiv <span className="ml-auto rounded-sm border border-border px-1.5 font-mono text-[10px] text-primary">Regel</span>
          </div>
          Pausenpflicht nach EU-Lenkzeitregeln, Slot wird nicht durch Pausenverzicht erzwungen.
        </div>
      )}

      <Feld titel="Risiko / ETA / Puffer" quelle="Regel" ms={ms}>
        <div className="grid grid-cols-3 gap-2 font-mono">
          <div><div className="text-[10px] text-muted-foreground">Risiko</div><span className={risikoText2[b.risiko]}>{risikoText[b.risiko]}</span></div>
          <div><div className="text-[10px] text-muted-foreground">ETA</div>{fmt(b.eta)}</div>
          <div><div className="text-[10px] text-muted-foreground">Puffer</div><span className={risikoText2[b.risiko]}>{b.puffer} min</span></div>
        </div>
        <div className="mt-2 text-xs text-muted-foreground">Empfohlene Aktion: <span className="text-foreground">{b.aktion === "keine" ? "keine" : b.aktion === "melden" ? "Lager informieren" : "Umbuchen"}</span></div>
      </Feld>
      <Feld titel="Begründung" quelle="Regel" ms={ms}>{begruendung}</Feld>
      <Feld titel="Ausschlaggebende Meldung" quelle="Regel" ms={ms}>
        {b.ausschlaggebend ? b.ausschlaggebend.meldung.text : <span className="text-muted-foreground">Keine Meldung betrifft diese Route.</span>}
      </Feld>
      <Feld titel="Entwurf Nachricht ans Lager" quelle="Regel" ms={ms}>
        <p className="whitespace-pre-line rounded-sm bg-background p-3 text-[13px] leading-relaxed">{nachricht}</p>
      </Feld>
      {b.aktion === "umbuchen" && (
        <Feld titel="Umbuchungsanfrage" quelle="Regel" ms={ms}>
          <dl className="grid grid-cols-[110px_minmax(0,1fr)] gap-y-1 text-[13px]">
            <dt className="text-muted-foreground">Lager</dt><dd>{b.lager.name}</dd>
            <dt className="text-muted-foreground">Lkw</dt><dd className="font-mono">{b.tour.kennzeichen}</dd>
            <dt className="text-muted-foreground">Alter Slot</dt><dd className="font-mono">{b.tour.slotBeginn}–{b.tour.slotEnde}</dd>
            <dt className="text-muted-foreground">Neuer Slot</dt><dd className="font-mono">{neuerSlotText}</dd>
            <dt className="text-muted-foreground">Grund</dt><dd>{grund}</dd>
          </dl>
          {tausch && (
            <p className="mt-2 text-xs text-muted-foreground">
              Tauschvorschlag: {tausch.tour.kennzeichen} (ETA {fmt(tausch.eta)}) übernimmt Slot {b.tour.slotBeginn}–{b.tour.slotEnde} mit {toMin(b.tour.slotEnde) - Math.round(tausch.eta)} min Puffer.
            </p>
          )}
        </Feld>
      )}
      <Feld titel="Fahrerinfo" quelle="Regel" ms={ms}>{fahrerinfo}</Feld>

      {b.aktion !== "keine" && (
        <div className="flex items-center gap-2 px-4 py-4">
          {status === "offen" ? (
            <>
              <button onClick={() => setStatus("bestaetigt")} className="rounded bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90">
                Bestätigen und senden
              </button>
              <button onClick={() => setStatus("verworfen")} className="rounded border border-input px-4 py-2 text-sm hover:bg-accent">
                Verwerfen
              </button>
            </>
          ) : (
            <>
              <span className="text-sm">{status === "bestaetigt" ? "Bestätigt – zum Versand markiert (kein echter Versand)." : "Verworfen."}</span>
              <button onClick={() => setStatus("offen")} className="ml-auto text-xs text-muted-foreground underline">Zurücksetzen</button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
