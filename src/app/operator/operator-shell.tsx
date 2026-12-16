"use client";

import OperatorWorkspaceFrame from "./operator-workspace-frame";
import type { OperatorShellProps } from "./operator-shell-types";

export type { OperatorShellProps } from "./operator-shell-types";

export default function OperatorShell(props: OperatorShellProps) {
  return <OperatorWorkspaceFrame {...props} />;
}
