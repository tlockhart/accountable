import { zodResolver } from "@hookform/resolvers/zod";
import { useRef, useState, type ReactNode } from "react";
import {
  useForm,
  type DefaultValues,
  type FieldValues,
  type Path,
  type UseFormReturn,
} from "react-hook-form";
import type { ZodType } from "zod";
import { ApiError } from "../api/client";
import { Drawer } from "./Drawer";

type Options<TForm extends FieldValues, TResult> = {
  schema: ZodType<TForm>;
  defaultValues: DefaultValues<TForm>;
  /** Sends the values. `confirmDuplicate` is true after "Save anyway". */
  save: (values: TForm, confirmDuplicate: boolean) => Promise<TResult>;
  onSaved: (result: TResult) => void;
  /** Server field names that differ from the form's, e.g. value_cents -> value. */
  fieldMap?: Record<string, string>;
};

export type SaveForm<TForm extends FieldValues> = {
  form: UseFormReturn<TForm>;
  warnings: string[];
  formError: string | null;
  submit: (event?: React.BaseSyntheticEvent) => Promise<void>;
  saveAnyway: () => Promise<void>;
  submitting: boolean;
};

/** React Hook Form with Zod, plus the server's field errors and duplicate warnings. */
export function useSaveForm<TForm extends FieldValues, TResult>(
  options: Options<TForm, TResult>,
): SaveForm<TForm> {
  const form = useForm<TForm>({
    resolver: zodResolver(options.schema),
    defaultValues: options.defaultValues,
  });
  const [warnings, setWarnings] = useState<string[]>([]);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const last = useRef<TForm>();

  async function run(values: TForm, confirm: boolean) {
    setFormError(null);
    setSubmitting(true);
    try {
      const result = await options.save(values, confirm);
      setWarnings([]);
      options.onSaved(result);
    } catch (error) {
      if (
        error instanceof ApiError &&
        error.status === 409 &&
        error.warnings.length
      ) {
        setWarnings(error.warnings);
      } else if (
        error instanceof ApiError &&
        error.status === 422 &&
        Object.keys(error.fields).length
      ) {
        setWarnings([]);
        for (const [field, message] of Object.entries(error.fields)) {
          const name = (options.fieldMap?.[field] ?? field) as Path<TForm>;
          form.setError(name, { message });
        }
      } else {
        setFormError(
          error instanceof Error ? error.message : "Something went wrong",
        );
      }
    } finally {
      setSubmitting(false);
    }
  }

  return {
    form,
    warnings,
    formError,
    submitting,
    submit: (event) =>
      form.handleSubmit((values) => {
        last.current = values;
        return run(values, false);
      })(event),
    saveAnyway: async () => {
      if (last.current) await run(last.current, true);
    },
  };
}

type FormShellProps = {
  title: string;
  submitLabel: string;
  state: Pick<
    SaveForm<FieldValues>,
    "warnings" | "formError" | "submit" | "saveAnyway" | "submitting"
  >;
  onClose: () => void;
  children: ReactNode;
};

/** A drawer around a form: warnings with "Save anyway", errors, Cancel and Save. */
export function FormShell({
  title,
  submitLabel,
  state,
  onClose,
  children,
}: FormShellProps) {
  return (
    <Drawer title={title} onClose={onClose}>
      <form onSubmit={state.submit} noValidate>
        {state.formError && (
          <p className="form-error" role="alert">
            {state.formError}
          </p>
        )}
        {state.warnings.length > 0 && (
          <div className="warning-panel" role="alert">
            {state.warnings.map((w) => (
              <p key={w}>{w}</p>
            ))}
            <button
              type="button"
              className="btn secondary"
              onClick={state.saveAnyway}
              disabled={state.submitting}
            >
              Save anyway
            </button>
          </div>
        )}
        {children}
        <div className="form-actions">
          <button type="button" className="btn ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn" disabled={state.submitting}>
            {submitLabel}
          </button>
        </div>
      </form>
    </Drawer>
  );
}

type FieldProps = {
  label: string;
  htmlFor: string;
  error?: string;
  hint?: string;
  children: ReactNode;
};

export function Field({ label, htmlFor, error, hint, children }: FieldProps) {
  return (
    <div className="field">
      <label htmlFor={htmlFor}>{label}</label>
      {children}
      {hint && !error && <span className="hint">{hint}</span>}
      {error && (
        <span className="error" id={`${htmlFor}-error`}>
          {error}
        </span>
      )}
    </div>
  );
}
