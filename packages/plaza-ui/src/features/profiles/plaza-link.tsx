import { forwardRef, type ComponentPropsWithoutRef } from "react";
import { Link, useInRouterContext } from "react-router";

/**
 * A link to a Plaza page from something that may render outside a router (the profile popup in an embed): a router
 * link where there is one, a plain link where there is not.
 */
export const PlazaLink = forwardRef<HTMLAnchorElement, ComponentPropsWithoutRef<"a"> & { to: string }>(
  function PlazaLink({ to, ...rest }, ref) {
    const routed = useInRouterContext();
    return routed ? <Link ref={ref} to={to} {...rest} /> : <a ref={ref} href={to} {...rest} />;
  },
);
