"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowLeft, ArrowRight, History } from "lucide-react";
import { Badge } from "@/components/reui/badge";
import { Frame, FrameHeader, FramePanel, FrameTitle } from "@/components/reui/frame";
import { Button } from "@/components/ui/button";
import { OperationProgress } from "@/components/operator/operation-progress";
import { OperatorPageContent } from "@/components/operator/operator-page-content";
import VehicleScanWorkspace from "@/app/operator/scan/vehicle-scan-workspace";

type RecentOperation = {
  id: string;
  reference: string;
  movementDirection: string;
  status: string;
  createdAt: string;
  vehicle: { normalizedPlate: string; issuingCountry: string };
};

type Props = { recentOperations: RecentOperation[] };

function statusVariant(status: string) {
  if (status === "CLEARED") return "success-light" as const;
  if (status === "UNDER_REVIEW") return "warning-light" as const;
  if (status === "CANCELLED") return "destructive-light" as const;
  return "primary-light" as const;
}

function readableStatus(status: string) {
  return status.toLowerCase().replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Africa/Kigali",
  }).format(new Date(value));
}

export default function OperatorOverviewWorkspace({ recentOperations }: Props) {
  const router = useRouter();
  const [workflowOpen, setWorkflowOpen] = useState(false);
  const [operationStarted, setOperationStarted] = useState(false);
  const [workflowStep, setWorkflowStep] = useState(0);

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
    router.refresh();
  }

  return (
    <OperatorPageContent className="flex-1">
      <header className="flex flex-col gap-4">
        <div className="flex flex-row items-start justify-between gap-3 sm:items-end">
          <div className="flex min-w-0 flex-col gap-1">
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">{workflowOpen ? "Vehicle operation" : "Operator workspace"}</h1>
          </div>
          <div className="flex shrink-0 flex-col items-end gap-2 min-[480px]:flex-row min-[480px]:items-center">
            <Button className="w-auto" nativeButton={false} render={<Link href="/operator/history" />} size="lg" variant="outline">
              <History />History
            </Button>
            {workflowOpen ? operationStarted ? (
              <Badge aria-label="Operation in progress" className="gap-1.5 px-2.5" radius="full" size="lg" variant="primary-light"><span aria-hidden="true" className="size-1.5 rounded-full bg-current" />In progress</Badge>
            ) : (
              <Button className="w-auto" onClick={closeWorkflow} size="lg" type="button" variant="outline"><ArrowLeft />Back to overview</Button>
            ) : recentOperations.length > 0 ? (
              <Button aria-controls="operator-start-operation" aria-expanded={workflowOpen} className="w-auto" onClick={startWorkflow} size="lg" type="button">
                Start operation<ArrowRight />
              </Button>
            ) : null}
          </div>
        </div>
        {workflowOpen ? <OperationProgress currentStep={workflowStep} /> : null}
      </header>

      <section aria-label="Start an operation" className="scroll-mt-4" hidden={!workflowOpen} id="operator-start-operation">
        {workflowOpen ? <VehicleScanWorkspace currentStep={workflowStep} embedded onOperationStarted={handleOperationStarted} onOperationUpdated={() => router.refresh()} onWorkflowStepChange={setWorkflowStep} /> : null}
      </section>

      {!workflowOpen ? <Frame spacing="sm">
        <FrameHeader>
          <FrameTitle aria-level={2} role="heading">Recent operations</FrameTitle>
        </FrameHeader>
        {recentOperations.length ? (
          <FramePanel fit>
            <ul className="divide-y divide-border">
              {recentOperations.map((operation) => (
                <li className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between" key={operation.id}>
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <p className="truncate text-sm font-medium text-foreground">
                      {operation.reference}<span className="text-muted-foreground"> · </span>{operation.vehicle.normalizedPlate}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {operation.movementDirection.toLowerCase()} · {operation.vehicle.issuingCountry} · {formatDate(operation.createdAt)}
                    </p>
                  </div>
                  <div className="flex items-center justify-between gap-2 sm:justify-end">
                    <Badge className="self-start sm:self-auto" variant={statusVariant(operation.status)}>{readableStatus(operation.status)}</Badge>
                    {operation.status !== "CLEARED" && operation.status !== "CANCELLED" ? <Button className="w-auto" nativeButton={false} render={<Link href={`/operator/operations/${operation.id}`} />} size="sm" variant="outline">Resume<ArrowRight /></Button> : null}
                  </div>
                </li>
              ))}
            </ul>
          </FramePanel>
        ) : (
          <FramePanel className="flex min-h-32 flex-1 flex-col items-center justify-center gap-3 text-center">
            <div className="flex items-center justify-center gap-2 text-foreground">
              <History aria-hidden="true" className="size-[1lh] shrink-0 text-muted-foreground" />
              <h2 className="text-sm font-semibold">No operations yet</h2>
            </div>
            <p className="text-sm text-muted-foreground">Completed crossings will appear here.</p>
            <Button aria-controls="operator-start-operation" aria-expanded={workflowOpen} className="w-full min-[480px]:w-auto" onClick={startWorkflow} size="lg" type="button">
              Start operation<ArrowRight />
            </Button>
          </FramePanel>
        )}
      </Frame> : null}
    </OperatorPageContent>
  );
}
