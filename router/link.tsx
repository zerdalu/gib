import { useLocation, useNavigate } from "@router/context";
import { normalizePathname } from "@router/matching";
import { isExternalHref } from "@router/navigation";
import type { ComponentProps, MouseEvent, ReactElement } from "react";

export interface LinkProps extends Omit<ComponentProps<"a">, "href"> {
  readonly to: string;
  readonly replace?: boolean;
  readonly scroll?: boolean;
}

export function Link({
  to,
  replace = false,
  scroll = true,
  target,
  download,
  onClick,
  children,
  "aria-current": ariaCurrent,
  ...props
}: LinkProps): ReactElement {
  const location = useLocation();
  const navigateTo = useNavigate();

  const isExternal = isExternalHref(to);
  const resolvedAriaCurrent =
    ariaCurrent ?? (!isExternal && normalizePathname(to) === location.pathname ? "page" : undefined);

  const handleClick = (event: MouseEvent<HTMLAnchorElement>): void => {
    onClick?.(event);

    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.altKey ||
      event.ctrlKey ||
      event.shiftKey ||
      download !== undefined ||
      (target !== undefined && target !== "_self") ||
      isExternal
    ) {
      return;
    }

    event.preventDefault();
    navigateTo(to, { replace, scroll });
  };

  return (
    <a
      {...props}
      href={to}
      target={target}
      download={download}
      aria-current={resolvedAriaCurrent}
      onClick={handleClick}
    >
      {children}
    </a>
  );
}
