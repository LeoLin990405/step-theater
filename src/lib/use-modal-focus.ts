"use client";

import { useEffect, type RefObject } from "react";

const FOCUSABLE_SELECTOR = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled]):not([type='hidden'])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  '[tabindex]:not([tabindex="-1"])',
].join(",");

function isElementVisibleForFocus(element: HTMLElement): boolean {
  if (element.hasAttribute("disabled") || element.getAttribute("aria-hidden") === "true") {
    return false;
  }
  if (element.closest("[hidden], [inert], [aria-hidden='true']")) {
    return false;
  }
  if (typeof window !== "undefined" && typeof window.getComputedStyle === "function") {
    const style = window.getComputedStyle(element);
    if (style.display === "none" || style.visibility === "hidden") {
      return false;
    }
    if (element.offsetParent === null && style.position !== "fixed" && style.position !== "sticky") {
      const rect = element.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) return false;
    }
  }
  return true;
}

function getFocusableElements(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    isElementVisibleForFocus,
  );
}

export function useModalFocus(
  open: boolean,
  containerRef: RefObject<HTMLElement | null>,
  onClose: () => void,
  options: { disabled?: boolean; initialFocusRef?: RefObject<HTMLElement | null> } = {},
) {
  const { disabled = false, initialFocusRef } = options;

  useEffect(() => {
    if (!open) return;
    const previousFocus =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const container = containerRef.current;
    if (container) {
      const target = initialFocusRef?.current ?? getFocusableElements(container)[0] ?? container;
      target.focus();
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.isComposing || event.keyCode === 229) return;
      const activeContainer = containerRef.current;
      if (!activeContainer || !activeContainer.isConnected) return;

      // Only the topmost mounted modal handles keyboard trapping / Escape.
      const dialogs = Array.from(
        document.querySelectorAll<HTMLElement>('[role="dialog"][aria-modal="true"]'),
      );
      const topmost = dialogs.at(-1);
      if (topmost && topmost !== activeContainer && !activeContainer.contains(topmost)) {
        return;
      }

      if (event.key === "Escape") {
        if (!disabled) {
          event.preventDefault();
          event.stopPropagation();
          onClose();
        }
        return;
      }
      if (event.key !== "Tab") return;
      const focusable = getFocusableElements(activeContainer);
      if (focusable.length === 0) {
        event.preventDefault();
        activeContainer.focus();
        return;
      }
      const first = focusable[0]!;
      const last = focusable[focusable.length - 1]!;
      const current = document.activeElement;
      if (event.shiftKey) {
        if (current === first || !activeContainer.contains(current)) {
          event.preventDefault();
          last.focus();
        }
      } else if (current === last || !activeContainer.contains(current)) {
        event.preventDefault();
        first.focus();
      }
    }

    window.addEventListener("keydown", handleKeyDown, true);
    return () => {
      window.removeEventListener("keydown", handleKeyDown, true);
      // Do not steal focus back to background when another modal dialog (e.g. VerdictPlaybill) is active.
      const remainingModal = document.querySelector<HTMLElement>(
        '[role="dialog"][aria-modal="true"]',
      );
      if (remainingModal) return;
      if (previousFocus && previousFocus.isConnected) {
        previousFocus.focus();
      }
    };
  }, [open, containerRef, initialFocusRef, onClose, disabled]);
}
