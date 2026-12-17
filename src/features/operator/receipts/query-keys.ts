export const operatorReceiptKeys = {
  all: ["operator", "receipts"] as const,
  lists: () => [...operatorReceiptKeys.all, "list"] as const,
  list: (scope: { userId: string; borderPostId: string }, filters: { q: string; from: string; to: string; page: number }) => [...operatorReceiptKeys.lists(), scope, filters] as const,
};
