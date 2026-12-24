import { Controller } from "react-hook-form";
import { z } from "zod";
import type { Activity, Deal } from "../../../shared/api/types";
import { fromLocalInput, toLocalInput } from "../../../shared/lib/dates";
import { Field, FormShell, useSaveForm } from "../../../shared/ui/forms";
import { Picker } from "../../../shared/ui/Picker";
import { useSaveActivity } from "../api";
import "../activities.css";

const activitySchema = z.object({
  kind: z.enum(["note", "call", "email"]),
  description: z.string().trim().min(1, "Description is required"),
  occurred_at: z
    .string()
    .min(1, "Enter when it happened")
    .refine((v) => !Number.isNaN(Date.parse(v)), "Enter when it happened"),
  follow_up_on: z.string(),
  follow_up_done: z.boolean(),
  contact_id: z.number().nullable(),
});

type ActivityValues = z.infer<typeof activitySchema>;

type Props = {
  /** Editing this entry. Leave out to log a new one. */
  activity?: Activity;
  /** Logging from a deal: sends deal_id and links the deal's main contact unless cleared. */
  deal?: Pick<
    Deal,
    "id" | "name" | "organization_id" | "contact_id" | "contact_name"
  >;
  /** Logging from a contact: sends contact_id only. */
  contact?: { id: number; name: string };
  /** Organization that limits the contact choice when editing a deal entry. */
  organizationId?: number | null;
  onClose: () => void;
  onSaved?: (activity: Activity) => void;
};

function activityDefaults(activity?: Activity, deal?: Props["deal"]) {
  return {
    kind:
      activity && activity.kind !== "stage_change"
        ? activity.kind
        : ("note" as const),
    description: activity?.description ?? "",
    occurred_at: toLocalInput(activity ? activity.occurred_at : new Date()),
    follow_up_on: activity?.follow_up_on ?? "",
    follow_up_done: activity?.follow_up_done ?? false,
    contact_id: activity ? activity.contact_id : (deal?.contact_id ?? null),
  };
}

export function ActivityDrawer({
  activity,
  deal,
  contact,
  organizationId = null,
  onClose,
  onSaved,
}: Props) {
  const save = useSaveActivity();
  const dealLinked = !!deal || !!activity?.deal_id;
  const limitTo = deal?.organization_id ?? organizationId;
  const contactLabel = activity ? activity.contact_name : deal?.contact_name;

  const state = useSaveForm<ActivityValues, Activity>({
    schema: activitySchema,
    defaultValues: activityDefaults(activity, deal),
    save: (values) => {
      const body: Record<string, unknown> = {
        kind: values.kind,
        description: values.description,
        occurred_at: fromLocalInput(values.occurred_at),
        follow_up_on: values.follow_up_on || null,
      };
      if (activity) {
        body.follow_up_done = values.follow_up_done;
        if (dealLinked) body.contact_id = values.contact_id;
      } else if (deal) {
        body.deal_id = deal.id;
        body.contact_id = values.contact_id;
      } else if (contact) {
        body.contact_id = contact.id;
      }
      return save.mutateAsync({ id: activity?.id, body }) as Promise<Activity>;
    },
    onSaved: (saved) => {
      onSaved?.(saved);
      onClose();
    },
  });
  const { register, formState, control } = state.form;
  const errors = formState.errors;

  return (
    <FormShell
      title={activity ? "Edit activity" : "Log activity"}
      submitLabel="Save activity"
      state={state}
      onClose={onClose}
    >
      <Field label="Type" htmlFor="activity-type">
        <select id="activity-type" {...register("kind")}>
          <option value="note">Note</option>
          <option value="call">Call</option>
          <option value="email">Email</option>
        </select>
      </Field>
      <Field
        label="Description"
        htmlFor="activity-description"
        error={errors.description?.message}
      >
        <textarea
          id="activity-description"
          rows={4}
          {...register("description")}
          aria-invalid={!!errors.description}
        />
      </Field>
      <Field
        label="When it happened"
        htmlFor="activity-when"
        error={errors.occurred_at?.message}
      >
        <input
          id="activity-when"
          type="datetime-local"
          {...register("occurred_at")}
          aria-invalid={!!errors.occurred_at}
        />
      </Field>
      {dealLinked && (
        <Controller
          control={control}
          name="contact_id"
          render={({ field }) => (
            <Picker
              id="activity-contact"
              label="Contact"
              value={field.value}
              selectedLabel={contactLabel}
              onChange={field.onChange}
              path="/options/contacts"
              params={{ organization_id: limitTo }}
              hint="Choose None to keep this off the contact's timeline."
            />
          )}
        />
      )}
      <Field
        label="Follow-up date"
        htmlFor="activity-follow-up"
        error={errors.follow_up_on?.message}
      >
        <input
          id="activity-follow-up"
          type="date"
          {...register("follow_up_on")}
        />
      </Field>
      {activity && (
        <div className="checkbox-field">
          <input
            id="activity-follow-up-done"
            type="checkbox"
            {...register("follow_up_done")}
          />
          <label htmlFor="activity-follow-up-done">Follow-up done</label>
        </div>
      )}
    </FormShell>
  );
}
