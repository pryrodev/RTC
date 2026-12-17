import { notFound } from "next/navigation";
import NewOperationWorkflow from "../new/workflow";
import { requireBorderOperator } from "@/modules/auth/access-control";
import { getOperatorOperation } from "@/modules/operations/service";

type PageProps = { params: Promise<{ id: string }> };

export default async function ResumeOperationPage({ params }: PageProps) {
  const [{ id }, { session, borderPost }] = await Promise.all([params, requireBorderOperator()]);
  const operation = await getOperatorOperation(id, session.user.id, borderPost.id);

  if (!operation || operation.status === "CANCELLED") {
    notFound();
  }

  return <NewOperationWorkflow
    scope={{ userId: session.user.id, borderPostId: borderPost.id }}
    initialOperation={operation}
    initialPlate={operation.vehicle.normalizedPlate}
    initialCountry={operation.vehicle.issuingCountry}
    initialVehicle={operation.vehicle}
  />;
}
