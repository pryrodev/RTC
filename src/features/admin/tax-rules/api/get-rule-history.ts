import { apiRequest } from "@/lib/api-client";
import type { TaxRulePageData, TaxRuleRecord } from "@/app/admin/tax-rules/types";

export async function getTaxRuleHistory(ruleIdentityId: string, signal?: AbortSignal): Promise<TaxRuleRecord[]> {
  const firstPage = await apiRequest<TaxRulePageData>(`/api/admin/tax-rules?familyId=${encodeURIComponent(ruleIdentityId)}&page=1`, { signal });
  const versions = [...firstPage.items];

  for (let page = 2; page <= firstPage.pageCount; page += 1) {
    const nextPage = await apiRequest<TaxRulePageData>(`/api/admin/tax-rules?familyId=${encodeURIComponent(ruleIdentityId)}&page=${page}`, { signal });
    versions.push(...nextPage.items);
  }

  return versions;
}
