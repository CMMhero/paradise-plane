/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import * as React from "react";
import { ERowVariant, Row } from "../row";
import { cn } from "../utils";
import type { THeaderVariant } from "./helper";
import { EHeaderVariant, getHeaderStyle } from "./helper";

export interface HeaderProps {
  variant?: THeaderVariant;
  setHeight?: boolean;
  className?: string;
  children: React.ReactNode;
  showOnMobile?: boolean;
}

const HeaderContext = React.createContext<THeaderVariant | null>(null);

function Header(props: HeaderProps) {
  const {
    variant = EHeaderVariant.PRIMARY,
    className = "",
    showOnMobile = true,
    setHeight = true,
    children,
    ...rest
  } = props;

  const style = getHeaderStyle(variant, setHeight, showOnMobile);
  return (
    <HeaderContext.Provider value={variant}>
      <Row
        variant={variant === EHeaderVariant.PRIMARY ? ERowVariant.HUGGING : ERowVariant.REGULAR}
        className={cn(style, className)}
        {...rest}
      >
        {children}
      </Row>
    </HeaderContext.Provider>
  );
}

/**
 * In a narrow window the title keeps at least a word's width and gets cut with dots; actions that do
 * not fit beside it go to a second line instead of covering it.
 */
function LeftItem(props: HeaderProps) {
  const isPrimary = React.useContext(HeaderContext) === EHeaderVariant.PRIMARY;
  return (
    <div
      className={cn(
        "flex max-w-[80%] min-w-0 flex-grow flex-wrap items-center gap-2 overflow-ellipsis whitespace-nowrap",
        isPrimary &&
          "max-md:max-w-full max-md:flex-1 max-md:basis-24 max-md:flex-nowrap max-md:overflow-hidden max-md:[&>*]:min-w-0",
        props.className
      )}
    >
      {props.children}
    </div>
  );
}

function RightItem(props: HeaderProps) {
  const variant = React.useContext(HeaderContext);
  if (variant === undefined) throw new Error("RightItem must be used within Header");
  return (
    <div
      className={cn(
        "flex w-auto shrink-0 items-center justify-end gap-2",
        {
          "items-baseline": variant === EHeaderVariant.TERNARY,
          "max-md:ml-auto max-md:max-w-full max-md:flex-wrap": variant === EHeaderVariant.PRIMARY,
        },
        props.className
      )}
    >
      {props.children}
    </div>
  );
}

Header.LeftItem = LeftItem;
Header.RightItem = RightItem;
Header.displayName = "plane-ui-header";

export { Header, EHeaderVariant };
