import type { ReactNode } from "react";

export type OperatorUser = { id: string; name: string; email: string };

export type OperatorShellProps = {
  children: ReactNode;
  user: OperatorUser;
  borderName: string | null;
  deviceLabel: string | null;
  twoFactorEnabled: boolean;
};
