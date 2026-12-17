import { requireBorderOperator } from "@/modules/auth/access-control";
import OperatorOverviewWorkspace from "./operator-overview-workspace";

export default async function BorderOperatorPage() {
  const { session, borderPost } = await requireBorderOperator();
  return <OperatorOverviewWorkspace scope={{ userId: session.user.id, borderPostId: borderPost.id }} borderName={borderPost.name} />;
}
