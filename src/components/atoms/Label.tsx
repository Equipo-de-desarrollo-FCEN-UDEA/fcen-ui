import clsx from "clsx";
import { colors } from "../../theme/colors";

export type LabelProps = {
  text: string;
  htmlFor?: string;
  id?: string;
  required?: boolean;
  className?: string;
};

export const Label = ({ text, htmlFor, id, required, className }: LabelProps) => (
  <label id={id} htmlFor={htmlFor} className={clsx("block", colors.field.label, className)}>
    {text}
    {required && (
      <span aria-hidden className="ml-1 text-red-600 dark:text-rose-400">
        *
      </span>
    )}
  </label>
);
