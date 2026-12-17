import type { ComponentProps } from "react";
import { cn } from "cn";

type OperatorPageContentProps = ComponentProps<"div">;

export function OperatorPageContent({ className, ...props }: OperatorPageContentProps) {
  return (
    <div
      className={cn("flex w-full min-w-0 max-w-none flex-col gap-4 sm:gap-6", className)}
      {...props}
    />
  );
}
