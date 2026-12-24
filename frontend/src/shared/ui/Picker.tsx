import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { api, withQuery } from "../api/client";
import type { Option } from "../api/types";

type PickerProps = {
  id: string;
  label: string;
  value: number | null;
  /** Name of the current choice, for when it isn't in the search results. */
  selectedLabel?: string | null;
  onChange: (id: number | null) => void;
  /** e.g. "/options/organizations" */
  path: string;
  params?: Record<string, string | number | undefined | null>;
  disabled?: boolean;
  hint?: string;
  error?: string;
  required?: boolean;
};

/** A search box over a list of choices loaded from an options endpoint. */
export function Picker(props: PickerProps) {
  const {
    id,
    label,
    value,
    selectedLabel,
    onChange,
    path,
    params,
    disabled,
    hint,
    error,
  } = props;
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");

  useEffect(() => {
    const timer = setTimeout(() => setQ(search), 200);
    return () => clearTimeout(timer);
  }, [search]);

  const url = withQuery(path, { ...params, q });
  const { data } = useQuery({
    queryKey: ["options", url],
    queryFn: () => api.get<Option[]>(url),
    enabled: !disabled,
  });

  const options = data ?? [];
  const hasValue = value !== null && options.some((o) => o.id === value);
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="picker">
        <input
          type="search"
          aria-label={`Search ${label.toLowerCase()}`}
          placeholder={`Search ${label.toLowerCase()}`}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          disabled={disabled}
        />
        <select
          id={id}
          value={value ?? ""}
          disabled={disabled}
          aria-invalid={!!error}
          onChange={(e) =>
            onChange(e.target.value ? Number(e.target.value) : null)
          }
        >
          <option value="">
            {props.required ? `Choose ${label.toLowerCase()}` : "None"}
          </option>
          {value !== null && !hasValue && (
            <option value={value}>{selectedLabel ?? `#${value}`}</option>
          )}
          {options.map((o) => (
            <option key={o.id} value={o.id}>
              {o.name}
            </option>
          ))}
        </select>
      </div>
      {hint && !error && <span className="hint">{hint}</span>}
      {error && <span className="error">{error}</span>}
    </div>
  );
}
