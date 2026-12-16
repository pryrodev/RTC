import { useQuery } from "@tanstack/react-query";
import { getTaxRuleHistory } from "../api/get-rule-history";

export function useTaxRuleHistory(ruleIdentityId: string | undefined, enabled: boolean) {
  return useQuery({
    queryKey: ["admin", "tax-rules", "history", ruleIdentityId],
    queryFn: ({ signal }) => getTaxRuleHistory(ruleIdentityId!, signal),
    enabled: Boolean(ruleIdentityId) && enabled,
    staleTime: 60_000,
  });
}
