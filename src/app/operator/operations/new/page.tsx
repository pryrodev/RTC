import { requireBorderOperator } from "@/modules/auth/access-control";
import NewOperationWorkflow from "./workflow";

export default async function NewOperationPage() {
  await requireBorderOperator();
  return <NewOperationWorkflow />;
}
