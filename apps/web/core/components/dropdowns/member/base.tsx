/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useRef, useState } from "react";
import { observer } from "mobx-react";
import type { LucideIcon } from "lucide-react";
import { useTranslation } from "@plane/i18n";
import { ChevronDownIcon } from "@plane/propel/icons";
// plane imports
import type { IUserLite } from "@plane/types";
import { ComboDropDown } from "@plane/ui";
// helpers
import { cn } from "@plane/utils";
// components
import { PlazaName } from "@/components/plaza/plaza-cosmetics";
// hooks
import { useDropdown } from "@/hooks/use-dropdown";
// local imports
import { DropdownButton } from "../buttons";
import { BUTTON_VARIANTS_WITH_TEXT } from "../constants";
import { ButtonAvatars } from "./avatar";
import { MemberOptions } from "./member-options";
import type { MemberDropdownProps } from "./types";

type TMemberDropdownBaseProps = {
  getUserDetails: (userId: string) => IUserLite | undefined;
  icon?: LucideIcon;
  memberIds?: string[];
  onClose?: () => void;
  onDropdownOpen?: () => void;
  optionsClassName?: string;
  renderByDefault?: boolean;
} & MemberDropdownProps;

export const MemberDropdownBase = observer(function MemberDropdownBase(props: TMemberDropdownBaseProps) {
  const { t } = useTranslation();
  const {
    button,
    buttonClassName,
    buttonContainerClassName,
    buttonVariant,
    className = "",
    disabled = false,
    dropdownArrow = false,
    dropdownArrowClassName = "",
    getUserDetails,
    hideIcon = false,
    icon,
    memberIds,
    multiple,
    onChange,
    onClose,
    onDropdownOpen,
    optionsClassName = "",
    placeholder = t("members"),
    placement,
    renderByDefault = true,
    showTooltip = false,
    showUserDetails = false,
    showProfileCard = false,
    tabIndex,
    tooltipContent,
    value,
  } = props;
  // refs
  const dropdownRef = useRef<HTMLDivElement | null>(null);
  // popper-js refs
  const [referenceElement, setReferenceElement] = useState<HTMLButtonElement | null>(null);
  // states
  const [isOpen, setIsOpen] = useState(false);

  const comboboxProps = {
    value,
    onChange,
    disabled,
    multiple,
  };

  const { handleClose, handleKeyDown, handleOnClick } = useDropdown({
    dropdownRef,
    isOpen,
    onClose,
    setIsOpen,
  });

  const dropdownOnChange = (val: string & string[]) => {
    onChange(val);
    if (!multiple) handleClose();
  };

  // oxlint-disable-next-line no-shadow -- parameter fungsi sengaja memakai nama prop
  const getDisplayName = (value: string | string[] | null, showUserDetails: boolean, placeholder: string = "") => {
    if (Array.isArray(value)) {
      if (value.length > 0) {
        if (value.length === 1) {
          return getUserDetails(value[0])?.display_name || placeholder;
        } else {
          return showUserDetails ? `${value.length} ${t("members").toLocaleLowerCase()}` : "";
        }
      } else {
        return placeholder;
      }
    } else {
      if (showUserDetails && value) {
        return getUserDetails(value)?.display_name || placeholder;
      } else {
        return placeholder;
      }
    }
  };

  const hasMembers = Array.isArray(value) ? value.length > 0 : Boolean(value);
  const hasText = BUTTON_VARIANTS_WITH_TEXT.includes(buttonVariant);
  // Paradise: varian tanpa teks berisi avatar saja; kalau avatar membuka kartu
  // profil, panah ini jadi satu-satunya sasaran klik untuk membuka pemilih.
  const showArrow = dropdownArrow || (showProfileCard && hasMembers && !hasText && !disabled);

  // Satu orang yang namanya tampil di tombol: namanya ikut gaya Plaza-nya.
  const renderDisplayName = () => {
    const text = getDisplayName(value, showUserDetails, placeholder);
    const singleId = Array.isArray(value) ? (value.length === 1 ? value[0] : null) : showUserDetails ? value : null;
    return singleId && getUserDetails(singleId) ? <PlazaName userId={singleId}>{text}</PlazaName> : text;
  };

  const buttonContent = (
    <DropdownButton
      className={buttonClassName}
      isActive={isOpen}
      tooltipHeading={placeholder}
      tooltipContent={tooltipContent ?? `${value?.length ?? 0} ${value?.length !== 1 ? t("assignees") : t("assignee")}`}
      showTooltip={showTooltip}
      variant={buttonVariant}
      renderToolTipByDefault={renderByDefault}
    >
      {!hideIcon && (
        <ButtonAvatars showTooltip={showTooltip} userIds={value} icon={icon} showProfileCard={showProfileCard} />
      )}
      {hasText && (
        <span className="flex-grow truncate text-left text-caption-sm-medium leading-5">{renderDisplayName()}</span>
      )}
      {showArrow && (
        <ChevronDownIcon className={cn("h-2.5 w-2.5 flex-shrink-0", dropdownArrowClassName)} aria-hidden="true" />
      )}
    </DropdownButton>
  );

  // Paradise: tombol `disabled` menelan klik anak-anaknya, jadi avatar tidak bisa
  // membuka kartu profil. Tampilan baca-saja yang memuat anggota dirender tanpa
  // tombol dan tanpa combobox; isinya sama persis.
  if (disabled && showProfileCard && hasMembers && !button)
    return (
      <div className={cn("h-full", className)}>
        <div className={cn("block h-full max-w-full text-secondary", buttonContainerClassName)}>{buttonContent}</div>
      </div>
    );

  // Paradise (audit a11y): avatar yang membuka kartu profil adalah tombol sendiri. Di dalam tombol pemicu
  // dropdown, itu tombol di dalam tombol (axe nested-interactive): Tab berhenti di dua tempat yang bertumpuk dan
  // pembaca layar tidak bisa memisahkan keduanya. Jadi chip-nya dibelah: avatar (kartu profil) berdiri sendiri,
  // tombol pemicu hanya membungkus nama + panah. Tampilannya tetap satu chip.
  const splitProfileTrigger = showProfileCard && hasMembers && !disabled && !button;
  const splitButton = splitProfileTrigger ? (
    <div className={cn("flex h-full max-w-full items-center", buttonContainerClassName)}>
      <DropdownButton
        className={buttonClassName}
        isActive={isOpen}
        tooltipHeading={placeholder}
        tooltipContent={
          tooltipContent ?? `${value?.length ?? 0} ${value?.length !== 1 ? t("assignees") : t("assignee")}`
        }
        showTooltip={showTooltip}
        variant={buttonVariant}
        renderToolTipByDefault={renderByDefault}
      >
        {!hideIcon && (
          <ButtonAvatars showTooltip={showTooltip} userIds={value} icon={icon} showProfileCard={showProfileCard} />
        )}
        <button
          ref={setReferenceElement}
          type="button"
          // min-w-6: sasaran sentuh 24px di samping avatar (WCAG 2.5.8)
          className={cn(
            "clickable flex h-full min-w-6 cursor-pointer items-center gap-1.5 self-stretch outline-none",
            hasText ? "min-w-0 justify-start" : "justify-center"
          )}
          onClick={handleOnClick}
          tabIndex={tabIndex}
          aria-label={hasText ? undefined : placeholder}
        >
          {hasText && (
            <span className="flex-grow truncate text-left text-caption-sm-medium leading-5">{renderDisplayName()}</span>
          )}
          {(dropdownArrow || !hasText) && (
            <ChevronDownIcon className={cn("h-2.5 w-2.5 flex-shrink-0", dropdownArrowClassName)} aria-hidden="true" />
          )}
        </button>
      </DropdownButton>
    </div>
  ) : null;

  const comboButton = (
    <>
      {splitButton ? (
        splitButton
      ) : button ? (
        <button
          ref={setReferenceElement}
          type="button"
          className={cn("clickable block h-full w-full outline-none", buttonContainerClassName)}
          onClick={handleOnClick}
          disabled={disabled}
          tabIndex={tabIndex}
        >
          {button}
        </button>
      ) : (
        <button
          ref={setReferenceElement}
          type="button"
          className={cn(
            "clickable block h-full max-w-full outline-none",
            {
              "cursor-not-allowed text-secondary": disabled,
              "cursor-pointer": !disabled,
            },
            buttonContainerClassName
          )}
          onClick={handleOnClick}
          disabled={disabled}
          tabIndex={tabIndex}
        >
          {buttonContent}
        </button>
      )}
    </>
  );

  return (
    // oxlint-disable-next-line jsx-a11y/no-static-element-interactions -- ComboDropDown mengelola peran dan fokus sendiri
    <ComboDropDown
      as="div"
      ref={dropdownRef}
      {...comboboxProps}
      className={cn("h-full", className)}
      onChange={dropdownOnChange}
      onKeyDown={handleKeyDown}
      button={comboButton}
      renderByDefault={renderByDefault}
    >
      {isOpen && (
        <MemberOptions
          getUserDetails={getUserDetails}
          isOpen={isOpen}
          memberIds={memberIds}
          onDropdownOpen={onDropdownOpen}
          optionsClassName={optionsClassName}
          placement={placement}
          referenceElement={referenceElement}
          value={value}
        />
      )}
    </ComboDropDown>
  );
});
