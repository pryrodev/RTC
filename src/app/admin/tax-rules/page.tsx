import { requireCentralAdmin } from "@/modules/auth/access-control";
import { listTaxRules } from "@/modules/tax-rules/service";
import { listTaxExemptions } from "@/modules/tax-rules/exemption-service";
import { listTaxCatalogs } from "@/modules/tax-rules/catalog-service";
import TaxRulesManager from "./tax-rules-manager";

export default async function TaxRulesPage() {
  await requireCentralAdmin();
  const [initialData, initialExemptions, initialCatalogs] = await Promise.all([
    listTaxRules({ search: "", status: "all", page: 1 }),
    listTaxExemptions({ search: "", status: "all", page: 1 }),
    listTaxCatalogs(),
  ]);
  return <TaxRulesManager initialData={initialData} initialExemptions={initialExemptions} initialCatalogs={initialCatalogs} />;
}
