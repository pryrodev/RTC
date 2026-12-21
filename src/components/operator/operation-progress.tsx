const entrySteps = ["Identify", "Match", "Movement", "Assess", "Payment"] as const;
const exitSteps = ["Identify", "Match", "Movement", "Exit recorded"] as const;

export function OperationProgress({ currentStep, movementDirection = "ENTRY" }: { currentStep: number; movementDirection?: "ENTRY" | "EXIT" }) {
  const steps = movementDirection === "EXIT" ? exitSteps : entrySteps;
  const activeIndex = Math.min(Math.max(currentStep, 0), steps.length - 1);
  const activeStep = steps[activeIndex];
  const progress = ((activeIndex + 1) / steps.length) * 100;
  return (
    <nav aria-label="Operation progress">
      <div className="flex items-center gap-3 sm:hidden" aria-label={`Step ${activeIndex + 1} of ${steps.length}: ${activeStep}`}>
        <span className="shrink-0 text-sm font-medium tabular-nums text-primary">{activeIndex + 1}/{steps.length}</span>
        <div className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuemin={1} aria-valuemax={steps.length} aria-valuenow={activeIndex + 1} aria-valuetext={`${activeStep}, step ${activeIndex + 1} of ${steps.length}`}>
          <div className="h-full rounded-full bg-primary transition-[width] duration-300 ease-out" style={{ width: `${progress}%` }} />
        </div>
        <span className="shrink-0 text-sm font-medium text-foreground">{activeStep}</span>
      </div>
      <ol className={`hidden gap-2 sm:grid ${steps.length === 4 ? "grid-cols-4" : "grid-cols-5"}`}>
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
