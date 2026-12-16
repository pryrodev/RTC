import {
  CarFront,
  CreditCard,
  History,
  LayoutDashboard,
  ReceiptText,
  type LucideIcon,
} from "lucide-react";

export type OperatorNavigationItem = {
  label: string;
  href: string;
  icon: LucideIcon;
  available?: boolean;
};

export const navigationGroups: { label: string; items: OperatorNavigationItem[] }[] = [
  { label: "Workspace", items: [{ label: "Overview", href: "/operator", icon: LayoutDashboard, available: true }] },
  { label: "Vehicle operations", items: [
    { label: "Vehicle registry", href: "/operator/vehicles", icon: CarFront, available: true },
    { label: "Operation history", href: "/operator/history", icon: History, available: true },
  ] },
  { label: "Payments & receipts", items: [
    { label: "Payments", href: "/operator/payments", icon: CreditCard },
    { label: "Receipts", href: "/operator/receipts", icon: ReceiptText, available: true },
  ] },
];

export function isItemActive(pathname: string, href: string) {
  return pathname === href || (href !== "/operator" && pathname.startsWith(`${href}/`));
}

export function getPageTitle(pathname: string) {
  return navigationGroups.flatMap((group) => group.items).find((item) => isItemActive(pathname, item.href))?.label ?? "Operator workspace";
}

export function getInitials(name: string) {
  const initials = name.trim().split(/\s+/).slice(0, 2).map((part) => part.charAt(0)).join("").toUpperCase();
  return initials || "OP";
}
