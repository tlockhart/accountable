import { Controller } from "react-hook-form";
import type { Deal } from "../../../shared/api/types";
import { centsToDollars, dollarsToCents } from "../../../shared/lib/money";
import {
  STAGES,
  STAGE_LABEL,
  STAGE_PROBABILITY,
  type Stage,
} from "../../../shared/lib/stages";
import { Field, FormShell, useSaveForm } from "../../../shared/ui/forms";
import { Picker } from "../../../shared/ui/Picker";
import { dealsApi } from "../api";
import { dealSchema, type DealValues } from "../schema";

type Props = {
  deal?: Deal;
  /** Used when adding: a stage from a pipeline column, or the organization of the page it was opened from. */
  defaults?: { stage?: Stage; organization?: { id: number; name: string } };
  onClose: () => void;
  onSaved?: (deal: Deal) => void;
};

function dealDefaults(deal?: Deal, defaults?: Props["defaults"]) {
  const organizationId = defaultOrganizationId(deal, defaults);
  return {
    name: deal?.name ?? "",
    organization_id: organizationId,
    contact_id: deal?.contact_id ?? null,
    stage: deal?.stage ?? defaults?.stage ?? "new",
    value: deal ? centsToDollars(deal.value_cents) : "",
    probability: deal ? String(deal.probability) : "",
    close_date: deal?.close_date ?? "",
  };
}

function defaultOrganizationId(deal?: Deal, defaults?: Props["defaults"]) {
  return deal ? deal.organization_id : (defaults?.organization?.id ?? null);
}

export function DealForm({ deal, defaults, onClose, onSaved }: Props) {
  const save = dealsApi.useSave();

  const state = useSaveForm<DealValues, Deal>({
    schema: dealSchema,
    defaultValues: dealDefaults(deal, defaults),
    fieldMap: { value_cents: "value" },
    save: (values) => {
      const body: Record<string, unknown> = {
        name: values.name,
        organization_id: values.organization_id,
        contact_id: values.contact_id,
        stage: values.stage,
        value_cents: dollarsToCents(values.value) ?? 0,
        close_date: values.close_date || null,
      };
      const stageChanged = !!deal && values.stage !== deal.stage;
      const probabilityKept =
        !!deal && values.probability === String(deal.probability);
      // After a stage change, an untouched probability follows the new stage.
      if (values.probability !== "" && !(stageChanged && probabilityKept)) {
        body.probability = Number(values.probability);
      }
      return save.mutateAsync({ id: deal?.id, body }) as Promise<Deal>;
    },
    onSaved: (saved) => {
      onSaved?.(saved);
      onClose();
    },
  });
  const { register, formState, control, watch, setValue } = state.form;
  const errors = formState.errors;
  const organizationId = watch("organization_id");
  const stage = watch("stage");

  return (
    <FormShell
      title={deal ? "Edit deal" : "Add deal"}
      submitLabel={deal ? "Save changes" : "Add deal"}
      state={state}
      onClose={onClose}
    >
      <Field label="Name" htmlFor="deal-name" error={errors.name?.message}>
        <input
          id="deal-name"
          {...register("name")}
          aria-invalid={!!errors.name}
        />
      </Field>
      <Controller
        control={control}
        name="organization_id"
        render={({ field }) => (
          <Picker
            id="deal-organization"
            label="Organization"
            value={field.value}
            selectedLabel={
              deal?.organization_name ?? defaults?.organization?.name
            }
            onChange={(id) => {
              field.onChange(id);
              setValue("contact_id", null);
            }}
            path="/options/organizations"
            error={errors.organization_id?.message}
          />
        )}
      />
      <Controller
        control={control}
        name="contact_id"
        render={({ field }) => (
          <Picker
            id="deal-contact"
            label="Main contact"
            value={field.value}
            selectedLabel={deal?.contact_name}
            onChange={field.onChange}
            path="/options/contacts"
            params={{ organization_id: organizationId }}
            disabled={organizationId === null}
            hint={
              organizationId === null
                ? "Choose an organization first"
                : "Only contacts at this organization"
            }
            error={errors.contact_id?.message}
          />
        )}
      />
      <div className="field-row">
        <Field label="Stage" htmlFor="deal-stage">
          <select id="deal-stage" {...register("stage")}>
            {STAGES.map((s) => (
              <option key={s} value={s}>
                {STAGE_LABEL[s]}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Close date" htmlFor="deal-close">
          <input id="deal-close" type="date" {...register("close_date")} />
        </Field>
      </div>
      <div className="field-row">
        <Field
          label="Value (US$)"
          htmlFor="deal-value"
          error={errors.value?.message}
        >
          <input
            id="deal-value"
            inputMode="decimal"
            {...register("value")}
            aria-invalid={!!errors.value}
          />
        </Field>
        <Field
          label="Probability (%)"
          htmlFor="deal-probability"
          error={errors.probability?.message}
          hint={
            deal
              ? undefined
              : `Leave blank for the stage's ${STAGE_PROBABILITY[stage]}%`
          }
        >
          <input
            id="deal-probability"
            inputMode="numeric"
            {...register("probability")}
            aria-invalid={!!errors.probability}
          />
        </Field>
      </div>
    </FormShell>
  );
}
