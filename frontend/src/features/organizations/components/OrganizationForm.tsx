import { Field, FormShell, useSaveForm } from "../../../shared/ui/forms";
import type { Organization } from "../../../shared/api/types";
import { organizationsApi } from "../api";
import {
  blankToNull,
  organizationSchema,
  type OrganizationValues,
} from "../schema";

type Props = {
  organization?: Organization;
  onClose: () => void;
  onSaved?: (organization: Organization) => void;
};

export function OrganizationForm({ organization, onClose, onSaved }: Props) {
  const save = organizationsApi.useSave();
  const state = useSaveForm<OrganizationValues, Organization>({
    schema: organizationSchema,
    defaultValues: {
      name: organization?.name ?? "",
      website: organization?.website ?? "",
      industry: organization?.industry ?? "",
      notes: organization?.notes ?? "",
    },
    save: (values, confirm) =>
      save.mutateAsync({
        id: organization?.id,
        body: {
          name: values.name,
          website: blankToNull(values.website),
          industry: blankToNull(values.industry),
          notes: blankToNull(values.notes),
          confirm_duplicate: confirm,
        },
      }) as Promise<Organization>,
    onSaved: (saved) => {
      onSaved?.(saved);
      onClose();
    },
  });
  const { register, formState } = state.form;
  const errors = formState.errors;

  return (
    <FormShell
      title={organization ? "Edit organization" : "Add organization"}
      submitLabel={organization ? "Save changes" : "Add organization"}
      state={state}
      onClose={onClose}
    >
      <Field label="Name" htmlFor="org-name" error={errors.name?.message}>
        <input
          id="org-name"
          {...register("name")}
          aria-invalid={!!errors.name}
        />
      </Field>
      <Field
        label="Website"
        htmlFor="org-website"
        error={errors.website?.message}
      >
        <input
          id="org-website"
          {...register("website")}
          aria-invalid={!!errors.website}
        />
      </Field>
      <Field label="Industry" htmlFor="org-industry">
        <input id="org-industry" {...register("industry")} />
      </Field>
      <Field label="Notes" htmlFor="org-notes">
        <textarea id="org-notes" rows={4} {...register("notes")} />
      </Field>
    </FormShell>
  );
}
