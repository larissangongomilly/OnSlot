import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { checkTour } from "./check-tour.server";

const tour = z.object({
  id: z.string(), kennzeichen: z.string(), fahrer: z.string(), ladung: z.string(), lagerId: z.string(),
  slotBeginn: z.string(), slotEnde: z.string(), route: z.array(z.string()), restKm: z.number(),
  lenkzeitRestMin: z.number(), lat: z.number(), lon: z.number(),
});
const schema = z.object({
  tour,
  lager: z.object({ id: z.string(), name: z.string(), lat: z.number(), lon: z.number(), freieSlots: z.array(z.string()) }),
  meldungen: z.array(z.object({ id: z.string(), zeit: z.string(), text: z.string().max(1000) })).max(50),
  andereTouren: z.array(tour).max(50),
  jetzt: z.number(),
});

/** "check-tour": AI relevance/delay, rule-based ETA/risk/action, AI texts for high risk. */
export const checkTourFn = createServerFn({ method: "POST" })
  .inputValidator((d) => schema.parse(d))
  .handler(async ({ data }) => checkTour(data));
