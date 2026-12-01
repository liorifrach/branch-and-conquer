import { $ } from "./dom";

/** Opens or closes the secondary-order tray between selection and production. */
export function setMoreOrdersOpen(open: boolean): void {
  const panel = $("more-orders-panel");
  const toggle = $<HTMLButtonElement>("more-orders-toggle");
  panel.hidden = !open;
  toggle.setAttribute("aria-expanded", String(open));
}

export function closeMoreOrders(): void {
  setMoreOrdersOpen(false);
}

export function bindMoreOrders(): void {
  const toggle = $<HTMLButtonElement>("more-orders-toggle");
  toggle.addEventListener("click", () => {
    setMoreOrdersOpen($("more-orders-panel").hidden);
  });
  $("more-orders-close").addEventListener("click", closeMoreOrders);
}
