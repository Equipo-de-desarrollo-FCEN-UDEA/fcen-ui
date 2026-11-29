import { useMemo, useState } from "react";
import { Chip } from "../atoms/Chip";
import { SearchableSelect, type SearchableSelectState } from "../atoms/SearchableSelect";

export type MultiSelectChipsOption = {
  value: string;
  label: string;
};

export type MultiSelectChipsProps = {
  id?: string;
  options: MultiSelectChipsOption[];
  selected: string[];
  onChange: (values: string[]) => void;
  placeholder?: string;
  label?: string;
  helperText?: string;
  state?: SearchableSelectState;
  "aria-describedby"?: string;
  className?: string;
};

export const MultiSelectChips = ({
  id,
  options,
  selected,
  onChange,
  placeholder = "Seleccionar...",
  label,
  helperText,
  state,
  "aria-describedby": ariaDescribedBy,
  className,
}: MultiSelectChipsProps) => {
  const [selectValue, setSelectValue] = useState("");
  const available = useMemo(() => options.filter((option) => !selected.includes(option.value)), [options, selected]);
  const selectedOptions = useMemo(() => options.filter((option) => selected.includes(option.value)), [options, selected]);

  const add = (value: string) => {
    if (!selected.includes(value)) onChange([...selected, value]);
    setSelectValue("");
  };
  const remove = (value: string) => onChange(selected.filter((item) => item !== value));

  return (
    <div className={className}>
      <SearchableSelect
        id={id}
        label={label}
        options={available}
        value={selectValue}
        onChange={add}
        placeholder={placeholder}
        helperText={helperText}
        state={state}
        aria-describedby={ariaDescribedBy}
      />
      {selectedOptions.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2">
          {selectedOptions.map((option) => (
            <Chip key={option.value} label={option.label} onRemove={() => remove(option.value)} />
          ))}
        </div>
      )}
    </div>
  );
};
