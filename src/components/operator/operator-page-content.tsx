import type { ComponentProps } from "react";
import { cn } from "cn";

type OperatorPageContentProps = ComponentProps<"div">;

export function OperatorPageContent({ className, ...props }: OperatorPageContentProps) {
  return (
    <div
      className={cn("mx-auto flex w-full max-w-5xl flex-col gap-4 sm:gap-6", className)}
      {...props}
    />
  );
}
