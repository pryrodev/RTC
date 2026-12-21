const entrySteps = ["Identify", "Match", "Movement", "Assess", "Payment"] as const;
const exitSteps = ["Identify", "Match", "Movement", "Exit recorded"] as const;

export function OperationProgress({ currentStep, movementDirection = "ENTRY" }: { currentStep: number; movementDirection?: "ENTRY" | "EXIT" }) {
  const steps = movementDirection === "EXIT" ? exitSteps : entrySteps;
  return (
    <nav aria-label="Operation progress">
      <ol className={`grid gap-2 ${steps.length === 4 ? "grid-cols-4" : "grid-cols-3 sm:grid-cols-5"}`}>
        {steps.map((step, index) => {
          const complete = index < currentStep;
          const current = index === currentStep;
          return (
            <li aria-current={current ? "step" : undefined} className={`flex min-w-0 flex-col items-center gap-1.5 text-center text-xs ${current ? "font-medium text-primary" : complete ? "font-medium text-success-foreground" : "text-muted-foreground"}`} key={step}>
              <span aria-hidden="true" className={`flex size-6 items-center justify-center rounded-full border text-xs tabular-nums ${current ? "border-primary bg-primary text-primary-foreground" : complete ? "border-success/40 bg-success/15 text-success-foreground" : "border-border bg-background"}`}>
                {index + 1}
              </span>
              <span className="truncate">{step}</span>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
