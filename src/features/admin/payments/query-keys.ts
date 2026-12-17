export const adminPaymentKeys = {
  all: ["admin", "payments"] as const,
  detail: (id: string) => [...adminPaymentKeys.all, "detail", id] as const,
};
