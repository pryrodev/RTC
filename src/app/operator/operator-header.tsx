"use client";

import { ShieldCheck } from "lucide-react";
import { Badge } from "@/components/reui/badge";
import WorkspaceHeader from "@/components/layout/workspace-header";
import OperatorGlobalSearch from "@/components/operator/operator-global-search";
import type { OperatorUser } from "./operator-shell-types";

export default function OperatorHeader({
  pageTitle,
  pageDescription,
  user,
  hasAuthorizedDevice,
  onToggleNavigation,
}: {
  pageTitle: string;
  pageDescription?: string;
  user: OperatorUser;
  hasAuthorizedDevice: boolean;
  onToggleNavigation: () => void;
}) {
  return (
    <WorkspaceHeader
      actions={hasAuthorizedDevice ? <OperatorGlobalSearch /> : null}
      onToggleNavigation={onToggleNavigation}
      pageDescription={pageDescription}
      pageTitle={pageTitle}
      status={<Badge className="hidden md:inline-flex" variant={hasAuthorizedDevice ? "success-light" : "warning-light"}>{hasAuthorizedDevice ? <ShieldCheck aria-hidden="true" /> : null}{hasAuthorizedDevice ? "Approved device" : "Device setup required"}</Badge>}
      user={user}
    />
  );
}
