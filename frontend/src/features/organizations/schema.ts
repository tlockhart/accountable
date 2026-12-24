import { z } from "zod";
import { isValidWebsite } from "../../shared/lib/validation";

export const organizationSchema = z.object({
  name: z.string().trim().min(1, "Name is required"),
  website: z
    .string()
    .trim()
    .refine(isValidWebsite, "Enter a valid website address"),
  industry: z.string().trim(),
  notes: z.string().trim(),
});

export type OrganizationValues = z.infer<typeof organizationSchema>;

export const blankToNull = (value: string) =>
  value.trim() === "" ? null : value.trim();
