import { z } from "zod";
import { CONTACT_STATUSES } from "../../shared/lib/stages";
import { isValidEmail } from "../../shared/lib/validation";

export const contactSchema = z.object({
  name: z.string().trim().min(1, "Name is required"),
  email: z
    .string()
    .trim()
    .refine((v) => v === "" || isValidEmail(v), "Enter a valid email address"),
  phone: z.string().trim(),
  job_title: z.string().trim(),
  organization_id: z.number({
    required_error: "Choose an organization",
    invalid_type_error: "Choose an organization",
  }),
  status: z.enum(CONTACT_STATUSES),
});

export type ContactValues = z.infer<typeof contactSchema>;
