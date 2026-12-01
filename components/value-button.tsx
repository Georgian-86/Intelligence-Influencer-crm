"use client";

import type { ButtonHTMLAttributes } from "react";

/**
 * A submit button that sends `name=value` with its form. The clicked button's own name/value isn't
 * reliably included when a form posts to a server action, so the value is written into a hidden
 * input of the form just before it submits.
 */
export function ValueButton({ name, value, onClick, ...rest }: Omit<ButtonHTMLAttributes<HTMLButtonElement>, "name" | "value" | "type"> & { name: string; value: string }) {
  return (
    <button
      type="submit"
      {...rest}
      onClick={(e) => {
        const form = e.currentTarget.form;
        if (form) {
          let input = form.querySelector<HTMLInputElement>(`input[type="hidden"][data-value-button="${name}"]`);
          if (!input) {
            input = document.createElement("input");
            input.type = "hidden";
            input.name = name;
            input.dataset.valueButton = name;
            form.appendChild(input);
          }
          input.value = value;
        }
        onClick?.(e);
      }}
    />
  );
}
