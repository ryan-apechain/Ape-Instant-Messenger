import { Children, isValidElement, type ReactNode } from "react";

/** Be conservative: an accessible name alone does not make an icon a text action. */
export function hasButtonLabel(children: ReactNode): boolean {
  return Children.toArray(children).some(child => {
    if (typeof child === "string") return child.trim().length > 0;
    if (typeof child === "number") return true;
    return isValidElement<{ children?: ReactNode }>(child) && hasButtonLabel(child.props.children);
  });
}
