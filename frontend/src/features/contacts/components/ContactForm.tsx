import { useState } from "react";
import { Controller } from "react-hook-form";
import type { Contact } from "../../../shared/api/types";
import { CONTACT_STATUSES, STATUS_LABEL } from "../../../shared/lib/stages";
import { Field, FormShell, useSaveForm } from "../../../shared/ui/forms";
import { Picker } from "../../../shared/ui/Picker";
import { ConfirmDialog } from "../../../shared/ui/ConfirmDialog";
import { plural } from "../../../shared/lib/validation";
import { blankToNull } from "../../organizations/schema";
import { contactsApi } from "../api";
import { contactSchema, type ContactValues } from "../schema";

type Props = {
  contact?: Contact;
  defaultOrganization?: { id: number; name: string };
  onClose: () => void;
  onSaved?: (contact: Contact) => void;
};

function contactDefaults(
  contact?: Contact,
  organization?: Props["defaultOrganization"],
) {
  return {
    name: contact?.name ?? "",
    email: contact?.email ?? "",
    phone: contact?.phone ?? "",
    job_title: contact?.job_title ?? "",
    organization_id: contact?.organization_id ?? organization?.id,
    status: contact?.status ?? "lead",
  };
}

function selectedOrganizationName(
  contact?: Contact,
  organization?: Props["defaultOrganization"],
) {
  return contact?.organization_name ?? organization?.name;
}

export function ContactForm({
  contact,
  defaultOrganization,
  onClose,
  onSaved,
}: Props) {
  const save = contactsApi.useSave();
  // Moving a contact to another organization clears it from deals, so the form asks first.
  const detail = contactsApi.useDetail(contact?.id ?? 0, !!contact);
  const dealsCount = detail.data?.deals_count ?? 0;
  const [confirmMove, setConfirmMove] = useState(false);
  const organizationName = selectedOrganizationName(
    contact,
    defaultOrganization,
  );

  const state = useSaveForm<ContactValues, Contact>({
    schema: contactSchema,
    defaultValues: contactDefaults(contact, defaultOrganization),
    save: (values, confirm) =>
      save.mutateAsync({
        id: contact?.id,
        body: {
          name: values.name,
          email: blankToNull(values.email),
          phone: blankToNull(values.phone),
          job_title: blankToNull(values.job_title),
          organization_id: values.organization_id,
          status: values.status,
          confirm_duplicate: confirm,
        },
      }) as Promise<Contact>,
    onSaved: (saved) => {
      onSaved?.(saved);
      onClose();
    },
  });
  const { register, formState, control, watch } = state.form;
  const errors = formState.errors;
  const movingOrganization =
    !!contact &&
    dealsCount > 0 &&
    watch("organization_id") !== contact.organization_id;

  const submit = (event?: React.BaseSyntheticEvent) => {
    if (movingOrganization && !confirmMove) {
      event?.preventDefault();
      setConfirmMove(true);
      return Promise.resolve();
    }
    return state.submit(event);
  };

  return (
    <>
      <FormShell
        title={contact ? "Edit contact" : "Add contact"}
        submitLabel={contact ? "Save changes" : "Add contact"}
        state={{ ...state, submit }}
        onClose={onClose}
      >
        <Field label="Name" htmlFor="contact-name" error={errors.name?.message}>
          <input
            id="contact-name"
            {...register("name")}
            aria-invalid={!!errors.name}
          />
        </Field>
        <Controller
          control={control}
          name="organization_id"
          render={({ field }) => (
            <Picker
              id="contact-organization"
              label="Organization"
              required
              value={field.value ?? null}
              selectedLabel={organizationName}
              onChange={(id) => field.onChange(id ?? undefined)}
              path="/options/organizations"
              error={errors.organization_id?.message}
            />
          )}
        />
        <div className="field-row">
          <Field label="Job title" htmlFor="contact-title">
            <input id="contact-title" {...register("job_title")} />
          </Field>
          <Field label="Status" htmlFor="contact-status">
            <select id="contact-status" {...register("status")}>
              {CONTACT_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {STATUS_LABEL[s]}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <Field
          label="Email"
          htmlFor="contact-email"
          error={errors.email?.message}
        >
          <input
            id="contact-email"
            type="email"
            {...register("email")}
            aria-invalid={!!errors.email}
          />
        </Field>
        <Field label="Phone" htmlFor="contact-phone">
          <input id="contact-phone" {...register("phone")} />
        </Field>
      </FormShell>
      {confirmMove && (
        <ConfirmDialog
          title="Change organization"
          confirmLabel="Change organization"
          onCancel={() => setConfirmMove(false)}
          onConfirm={() => {
            setConfirmMove(false);
            void state.submit();
          }}
        >
          <p>
            A deal's contact must belong to the deal's organization. Changing
            the organization clears {contact?.name} from{" "}
            {plural(dealsCount, "deal")}.
          </p>
        </ConfirmDialog>
      )}
    </>
  );
}
