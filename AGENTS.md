<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## OnSlot rules
- Slot check logic lives in src/lib/onslot-logic.ts (pure, tested); shared by the server and the frontend offline fallback.
- "check-tour" is a TanStack server function (src/lib/check-tour.functions.ts → check-tour.server.ts), not a Supabase Edge Function: AI (Nebius, secrets NEBIUS_API_KEY / NEBIUS_MODEL_FAST / NEBIUS_MODEL_TEXT) only picks relevant reports + delay and writes texts for high risk; all numbers come from rule code.
- Frontend calls check-tour only for tours a new report could touch (koenntBetreffen), caches by tour + candidate report ids, and falls back to local rules with "Offline-Modus" on error or >8 s. High-risk texts are a separate call (checkTourTexteFn) with its own 8 s budget; failure keeps rule texts. Model thinking is disabled (chat_template_kwargs) to stay under 8 s.
- Synthetic data in src/lib/onslot-data.ts; simulated "now" is LAGEZEIT so SSR and client render the same.
- MapLibre (OpenFreeMap dark style, 3D building extrusions, pitched view) is imported dynamically inside TruckMap useEffect behind ClientOnly, with setWorkerUrl for Vite; keyless, no Google setup needed.
- Every detail field shows a source label ("KI" or "Regel") plus model name and ms; labels now read "AI"/"Rule" since UI is English.
