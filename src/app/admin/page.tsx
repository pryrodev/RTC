import Link from "next/link";
import { Activity, ArrowRight, MapPinned, ShieldCheck, Users } from "lucide-react";
import { Badge } from "@/components/reui/badge";
import { Frame, FrameDescription, FrameHeader, FramePanel, FrameTitle } from "@/components/reui/frame";
import { StatCard, StatCardGroup } from "@/components/reui/stat-card";
import { MonthlyCollectionsChart } from "@/components/admin/monthly-collections-chart";
import { requireCentralAdmin } from "@/modules/auth/access-control";
import { getAdminOverview } from "@/modules/admin/overview/service";

export default async function CentralAdminPage() {
  const { session } = await requireCentralAdmin();
  const overview = await getAdminOverview();
  const setupItems = [
    {
      label: "Border posts",
      ready: overview.activeBorderPosts > 0,
      detail: `${overview.activeBorderPosts} active ${overview.activeBorderPosts === 1 ? "location" : "locations"}`,
      href: "/admin/borders",
    },
    {
      label: "Operator accounts",
      ready: overview.activeOperators > 0,
      detail: `${overview.activeOperators} active ${overview.activeOperators === 1 ? "account" : "accounts"}`,
      href: "/admin/users",
    },
    {
      label: "Approved devices",
      ready: overview.approvedDevices > 0,
      detail: overview.enrolledDevices > 0
        ? `${overview.enrolledDevices} awaiting approval`
        : `${overview.approvedDevices} ready to use`,
      href: "/admin/devices",
    },
  ];

  return (
    <div className="space-y-6">
      <section aria-label="Administration overview">
        <h2 className="text-xl font-semibold tracking-tight text-foreground">
          Welcome, {session.user.name.trim().split(/\s+/)[0] || "Administrator"}
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">A live view of access and border setup.</p>
      </section>

      <StatCardGroup>
        <StatCard
          detail="Available for border operations"
          icon={MapPinned}
          label="Active border posts"
          value={overview.activeBorderPosts}
        />
        <StatCard
          detail="Enabled for operator sign-in"
          icon={Users}
          label="Active operators"
          value={overview.activeOperators}
        />
        <StatCard
          detail="Assigned to active border posts"
          icon={ShieldCheck}
          label="Approved devices"
          value={overview.approvedDevices}
        />
        <StatCard
          detail="Awaiting administrator approval"
          icon={Activity}
          label="Enrolled devices"
          value={overview.enrolledDevices}
        />
      </StatCardGroup>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(18rem,0.8fr)]">
        <MonthlyCollectionsChart
          currencies={overview.collectionActivity.currencies}
          previousYear={overview.collectionActivity.previousYear}
          year={overview.collectionActivity.year}
        />
        <Frame aria-labelledby="setup-title" spacing="sm">
          <FrameHeader>
            <FrameTitle id="setup-title">Border setup</FrameTitle>
            <FrameDescription>Access checks depend on these records.</FrameDescription>
          </FrameHeader>
          <FramePanel className="p-0">
            <ul className="divide-y divide-border">
              {setupItems.map((item) => (
                <li className="flex min-h-16 items-center gap-3 px-4 py-3 sm:px-5" key={item.label}>
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-foreground">{item.label}</p>
                    <p className="text-sm text-muted-foreground">{item.detail}</p>
                  </div>
                  <Badge variant={item.ready ? "success-light" : "warning-light"}>
                    {item.ready ? "Ready" : "Needs setup"}
                  </Badge>
                  <Link
                    aria-label={`${item.ready ? "Manage" : "Set up"} ${item.label.toLowerCase()}`}
                    className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-primary transition-colors hover:bg-primary/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                    href={item.href}
                  >
                    <span className="hidden sm:inline">{item.ready ? "Manage" : "Set up"}</span>
                    <ArrowRight aria-hidden="true" className="size-4" />
                  </Link>
                </li>
              ))}
            </ul>
          </FramePanel>
        </Frame>
      </div>
    </div>
  );
}
