import { requireBorderOperator } from "@/modules/auth/access-control";
import { listOperatorOperations } from "@/modules/operations/service";
import OperatorOverviewWorkspace from "./operator-overview-workspace";

export default async function BorderOperatorPage() {
  const { session, borderPost } = await requireBorderOperator();
  const operations = await listOperatorOperations(session.user.id, borderPost.id, 5);
  const recentOperations = operations.map((operation) => ({
    id: operation.id,
    reference: operation.reference,
    movementDirection: operation.movementDirection,
    status: operation.status,
    createdAt: operation.createdAt,
    vehicle: {
      normalizedPlate: operation.vehicle.normalizedPlate,
      issuingCountry: operation.vehicle.issuingCountry,
    },
  }));
  return <OperatorOverviewWorkspace recentOperations={recentOperations} />;
}
