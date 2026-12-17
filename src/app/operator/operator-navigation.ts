import {
  CarFront,
  History,
  LayoutDashboard,
  ReceiptText,
  type LucideIcon,
} from "lucide-react";

export type OperatorNavigationItem = {
  label: string;
  href: string;
  icon: LucideIcon;
};

export const navigationItems: OperatorNavigationItem[] = [
  { label: "Overview", href: "/operator", icon: LayoutDashboard },
  { label: "Vehicle registry", href: "/operator/vehicles", icon: CarFront },
  { label: "Operation history", href: "/operator/history", icon: History },
  { label: "Receipts", href: "/operator/receipts", icon: ReceiptText },
];

export function isItemActive(pathname: string, href: string) {
  return pathname === href || (href !== "/operator" && pathname.startsWith(`${href}/`));
}

export function getPageTitle(pathname: string) {
  if (pathname === "/operator") return "Operator workspace";
  if (pathname === "/operator/scan") return "Identify vehicle";
  if (pathname === "/operator/payments/return") return "Payment";
  if (pathname === "/operator/operations/new") return "Start a border operation";
  if (pathname.startsWith("/operator/operations/")) return "Resume operation";
  return navigationItems.find((item) => isItemActive(pathname, item.href))?.label ?? "Operator workspace";
}

export function getInitials(name: string) {
  const initials = name.trim().split(/\s+/).slice(0, 2).map((part) => part.charAt(0)).join("").toUpperCase();
  return initials || "OP";
}
