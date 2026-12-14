import { requireBorderOperator } from "@/modules/auth/access-control";
import NewOperationWorkflow from "./workflow";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function NewOperationPage({ searchParams }: { searchParams: SearchParams }) {
  await requireBorderOperator();
  const params = await searchParams;
  return <NewOperationWorkflow
    initialPlate={typeof params.plate === "string" ? params.plate : ""}
    initialCountry={typeof params.country === "string" ? params.country : ""}
    initialIdentification={params.identification === "ocr" ? "OCR" : "MANUAL"}
    initialOcrReceipt={typeof params.ocrReceipt === "string" ? params.ocrReceipt : ""}
  />;
}
