"use client";

import Link from "next/link";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, Clock3, History, ReceiptText, ScanLine } from "lucide-react";
import { Badge } from "@/components/reui/badge";
import { Frame, FrameHeader, FramePanel, FrameTitle } from "@/components/reui/frame";
import { StatCard, StatCardGroup } from "@/components/reui/stat-card";
import { BorderPaymentChart } from "@/components/operator/border-payment-chart";
import { Button } from "@/components/ui/button";
import { OperationProgress } from "@/components/operator/operation-progress";
import { OperatorOperationsTable } from "@/components/operator/operator-operations-table";
import { OperatorPageContent } from "@/components/operator/operator-page-content";
import { useOperatorPageHeading } from "./operator-page-heading";
import VehicleScanWorkspace from "@/app/operator/scan/vehicle-scan-workspace";
import { Skeleton } from "@/components/ui/skeleton";
import { useOperatorOverview } from "@/features/operator/operations/hooks/use-operator-overview";
import { operatorOperationKeys, operatorOverviewKeys } from "@/features/operator/operations/query-keys";

type Props = {
  scope: { userId: string; borderPostId: string };
  borderName: string;
};

export default function OperatorOverviewWorkspace({ scope, borderName }: Props) {
  const queryClient = useQueryClient();
  const overviewQuery = useOperatorOverview(scope);
  const recentOperations = overviewQuery.data?.recentOperations ?? [];
  const stats = overviewQuery.data?.stats;
  const paymentActivity = overviewQuery.data?.paymentActivity ?? null;
  const [workflowOpen, setWorkflowOpen] = useState(false);
  const [operationStarted, setOperationStarted] = useState(false);
  const [workflowStep, setWorkflowStep] = useState(0);
  useOperatorPageHeading({ title: workflowOpen ? "Vehicle operation" : "Operator workspace" });

  function refreshOverview() {
    void queryClient.invalidateQueries({ queryKey: operatorOverviewKeys.detail(scope) });
    void queryClient.invalidateQueries({ queryKey: operatorOperationKeys.lists() });
  }

  function startWorkflow() {
    setOperationStarted(false);
    setWorkflowStep(0);
    setWorkflowOpen(true);
  }

  function closeWorkflow() {
    if (operationStarted) return;
    setWorkflowOpen(false);
  }

  function handleOperationStarted() {
    setOperationStarted(true);
    setWorkflowStep(3);
    refreshOverview();
  }

  function handleOperationCompleted() {
    setWorkflowOpen(false);
    setOperationStarted(false);
    setWorkflowStep(0);
    refreshOverview();
  }

  return (
    <OperatorPageContent className="flex-1">
      {workflowOpen ? <header className="flex flex-col gap-4">
        <div className="flex justify-end">
          <div className="flex shrink-0 flex-col items-end gap-2 min-[480px]:flex-row min-[480px]:items-center">
            <Button className="w-auto" nativeButton={false} render={<Link href="/operator/history" />} size="lg" variant="outline">
              <History />History
            </Button>
            {operationStarted ? (
              <Badge aria-label="Operation in progress" className="gap-1.5 px-2.5" radius="full" size="lg" variant="primary-light"><span aria-hidden="true" className="size-1.5 rounded-full bg-current" />In progress</Badge>
            ) : (
              <Button className="w-auto" onClick={closeWorkflow} size="lg" type="button" variant="outline"><ArrowLeft />Back to overview</Button>
            )}
          </div>
        </div>
        <OperationProgress currentStep={workflowStep} />
      </header> : null}

      <section aria-label="Start an operation" className="scroll-mt-4" hidden={!workflowOpen} id="operator-start-operation">
        {workflowOpen ? <VehicleScanWorkspace scope={scope} currentStep={workflowStep} embedded onOperationStarted={handleOperationStarted} onOperationUpdated={refreshOverview} onOperationCompleted={handleOperationCompleted} onWorkflowStepChange={setWorkflowStep} /> : null}
      </section>

      {!workflowOpen && stats ? <StatCardGroup>
          <StatCard icon={ScanLine} label="Operations today" value={stats.operationsToday.toLocaleString()} detail="Started by you at this border" />
          <StatCard icon={ReceiptText} label="Receipts today" value={stats.receiptsToday.toLocaleString()} detail="Issued for your operations" />
          <StatCard icon={Clock3} label="Awaiting payment" value={stats.awaitingPayment.toLocaleString()} detail="Your open operations" />
          <BorderPaymentChart activity={paymentActivity} borderName={borderName} onRetry={() => void overviewQuery.refetch()} />
      </StatCardGroup> : null}
      {!workflowOpen && overviewQuery.isPending ? <StatCardGroup>
          {["Operations today", "Receipts today", "Awaiting payment"].map((label) => <div className="flex min-h-36 flex-col justify-between gap-4 bg-card p-4 sm:p-5" key={label}><div className="flex items-center justify-between"><Skeleton className="h-4 w-32" /><Skeleton className="size-10 rounded-full" /></div><div className="flex flex-col gap-2"><Skeleton className="h-7 w-12" /><Skeleton className="h-3 w-36 max-w-full" /></div></div>)}
          <div className="flex min-h-36 flex-col gap-3 bg-card p-4 sm:p-5"><Skeleton className="h-4 w-32" /><Skeleton className="h-20 w-full" /></div>
      </StatCardGroup> : null}
      {!workflowOpen && overviewQuery.isError ? <div className="flex min-h-20 items-center justify-between gap-3 rounded-xl border border-destructive/30 bg-destructive/5 p-4" role="alert"><p className="text-sm text-foreground">Overview data could not be loaded.</p><Button onClick={() => void overviewQuery.refetch()} size="sm" variant="outline">Retry</Button></div> : null}

      {!workflowOpen ? <Frame spacing="sm">
        <FrameHeader className="flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 flex-col gap-0.5">
            <FrameTitle aria-level={2} role="heading">Recent operations</FrameTitle>
            {recentOperations.length ? <p className="text-xs text-muted-foreground">Latest {recentOperations.length} records</p> : null}
          </div>
          <div className="flex w-full flex-col gap-2 min-[480px]:w-auto min-[480px]:flex-row">
            <Button className="w-full min-[480px]:w-auto" nativeButton={false} render={<Link href="/operator/history" />} size="sm" variant="outline"><History />History</Button>
            <Button aria-controls="operator-start-operation" aria-expanded={workflowOpen} className="w-full min-[480px]:w-auto" onClick={startWorkflow} size="sm" type="button">New operation<ArrowRight /></Button>
          </div>
        </FrameHeader>
        {overviewQuery.isError && !overviewQuery.data ? (
          <FramePanel className="flex min-h-32 flex-col items-center justify-center gap-2 text-center" role="alert">
            <History aria-hidden="true" className="size-5 text-muted-foreground" />
            <p className="text-sm text-muted-foreground">Recent operations could not be loaded.</p>
            <Button onClick={() => void overviewQuery.refetch()} size="sm" variant="outline">Retry</Button>
          </FramePanel>
        ) : overviewQuery.isPending ? (
          <FramePanel className="flex flex-col gap-3" aria-label="Loading recent operations">{Array.from({ length: 3 }, (_, index) => <Skeleton className="h-11 w-full" key={index} />)}</FramePanel>
        ) : recentOperations.length ? (
          <FramePanel className="p-0">
            <OperatorOperationsTable rows={recentOperations} />
          </FramePanel>
        ) : (
          <FramePanel className="flex min-h-32 flex-1 flex-col items-center justify-center gap-3 text-center">
            <div className="flex items-center justify-center gap-2 text-foreground">
              <History aria-hidden="true" className="size-[1lh] shrink-0 text-muted-foreground" />
              <h2 className="text-sm font-semibold">No operations yet</h2>
            </div>
            <p className="text-sm text-muted-foreground">Completed crossings will appear here.</p>
          </FramePanel>
        )}
      </Frame> : null}
    </OperatorPageContent>
  );
}
