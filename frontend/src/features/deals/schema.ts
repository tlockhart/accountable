import { z } from "zod";
import { STAGES } from "../../shared/lib/stages";
import { dollarsToCents } from "../../shared/lib/money";

export const dealSchema = z
  .object({
    name: z.string().trim().min(1, "Name is required"),
    organization_id: z.number().nullable(),
    contact_id: z.number().nullable(),
    stage: z.enum(STAGES),
    value: z
      .string()
      .trim()
      .superRefine((text, ctx) => {
        if (text === "") return;
        const cents = dollarsToCents(text);
        if (cents === null)
          ctx.addIssue({
            code: "custom",
            message: "Enter an amount such as 48,000",
          });
        else if (cents < 0)
          ctx.addIssue({
            code: "custom",
            message: "Value must be zero or more",
          });
      }),
    probability: z
      .string()
      .trim()
      .refine(
        (v) => v === "" || (/^\d+$/.test(v) && Number(v) <= 100),
        "Probability must be a whole number from 0 to 100",
      ),
    close_date: z.string(),
  })
  .refine((v) => v.contact_id === null || v.organization_id !== null, {
    path: ["contact_id"],
    message: "Choose the organization first",
  });

export type DealValues = z.infer<typeof dealSchema>;
