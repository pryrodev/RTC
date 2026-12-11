import { Activity, MapPinned, ShieldCheck, Users, WalletCards } from "lucide-react";
import MetricCard from "@/components/dashboard/metric-card";
import { requireCentralAdmin } from "@/modules/auth/access-control";
import { getAdminOverview } from "@/modules/admin/overview/service";

export default async function CentralAdminPage() {
  const { session } = await requireCentralAdmin();
  const overview = await getAdminOverview();
  const setupItems = [
    {
      label: "Border posts",
      ready: overview.activeBorderPosts > 0,
      detail: overview.activeBorderPosts > 0
        ? `${overview.activeBorderPosts} active border ${overview.activeBorderPosts === 1 ? "post" : "posts"}`
        : "Add active border posts before assigning staff.",
      icon: MapPinned,
    },
    {
      label: "Operator accounts",
      ready: overview.activeOperators > 0,
      detail: overview.activeOperators > 0
        ? `${overview.activeOperators} active operator ${overview.activeOperators === 1 ? "account" : "accounts"}`
        : "Create operator accounts and assign them to a border.",
      icon: Users,
    },
    {
      label: "Approved devices",
      ready: overview.approvedDevices > 0,
      detail: overview.approvedDevices > 0
        ? `${overview.approvedDevices} approved device${overview.approvedDevices === 1 ? "" : "s"} at active border posts`
        : "Operators need an approved device to open their workspace.",
      icon: ShieldCheck,
    },
  ];

  return (
    <div className="space-y-8">
      <section className="relative overflow-hidden rounded-3xl bg-[#102236] px-6 py-7 text-white shadow-[0_18px_45px_-28px_rgba(15,23,42,0.7)] sm:px-8 sm:py-8">
        <div aria-hidden="true" className="pointer-events-none absolute -right-12 -top-28 size-72 rounded-full border-[36px] border-[#078ece]/15" />
        <div aria-hidden="true" className="pointer-events-none absolute -bottom-24 right-36 size-48 rounded-full bg-[#078ece]/10 blur-2xl" />
        <div className="relative max-w-2xl">
          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#71cff4]">Central administration</p>
          <h2 className="mt-2 text-2xl font-semibold tracking-tight sm:text-[28px]">
            Welcome back, {session.user.name.trim().split(/\s+/)[0] || "Administrator"}
          </h2>
          <p className="mt-2 max-w-xl text-sm leading-6 text-slate-300">
            Review system readiness and staff access across your active border posts.
          </p>
        </div>
      </section>

      <section aria-label="System totals" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          detail="Available locations for border operations"
          icon={MapPinned}
          label="Active border posts"
          value={overview.activeBorderPosts}
          tone="blue"
        />
        <MetricCard
          detail="Accounts enabled for operator sign-in"
          icon={Users}
          label="Active operators"
          value={overview.activeOperators}
          tone="green"
        />
        <MetricCard
          detail="Approved devices at active border posts"
          icon={ShieldCheck}
          label="Approved devices"
          value={overview.approvedDevices}
          tone="blue"
        />
        <MetricCard
          detail="Enrolled devices that still need approval"
          icon={Activity}
          label="Awaiting device approval"
          value={overview.enrolledDevices}
          tone={overview.enrolledDevices > 0 ? "amber" : "slate"}
        />
      </section>

      <div className="grid gap-5 xl:grid-cols-[1.1fr_0.9fr]">
        <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_4px_18px_-14px_rgba(15,23,42,0.3)] sm:p-6" aria-labelledby="readiness-heading">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h3 id="readiness-heading" className="text-sm font-semibold text-slate-900">System readiness</h3>
              <p className="mt-1 text-xs text-slate-500">Core setup for controlled border operations</p>
            </div>
            <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-medium text-slate-500">Live counts</span>
          </div>

          <ul className="mt-5 divide-y divide-slate-100">
            {setupItems.map((item) => {
              const Icon = item.icon;
              return (
                <li className="flex items-center gap-3 py-4 first:pt-0 last:pb-0" key={item.label}>
                  <span className={`flex size-9 shrink-0 items-center justify-center rounded-xl ${item.ready ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}>
                    <Icon aria-hidden="true" className="size-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-slate-800">{item.label}</p>
                    <p className="mt-1 text-[11px] leading-5 text-slate-500">{item.detail}</p>
                  </div>
                  <span className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-medium ${item.ready ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}>
                    {item.ready ? "Ready" : "Set up"}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>

        <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_4px_18px_-14px_rgba(15,23,42,0.3)] sm:p-6" aria-labelledby="revenue-heading">
          <div className="flex items-start gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-[#078ece] ring-1 ring-inset ring-sky-100">
              <WalletCards aria-hidden="true" className="size-[18px]" />
            </span>
            <div>
              <h3 id="revenue-heading" className="text-sm font-semibold text-slate-900">Revenue overview</h3>
              <p className="mt-1 text-xs text-slate-500">Verified collections and payment activity</p>
            </div>
          </div>
          <div className="mt-5 rounded-xl border border-dashed border-slate-200 bg-slate-50/80 px-5 py-6 text-center">
            <p className="text-sm font-medium text-slate-700">Reporting will appear here</p>
            <p className="mx-auto mt-1.5 max-w-sm text-xs leading-5 text-slate-500">
              Revenue figures will be shown after transaction and verified-payment workflows are available.
            </p>
            <span className="mt-4 inline-flex rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[10px] font-medium text-slate-500">
              Not yet available
            </span>
          </div>
        </section>
      </div>

      <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_4px_18px_-14px_rgba(15,23,42,0.3)] sm:p-6" aria-labelledby="activity-heading">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3 id="activity-heading" className="text-sm font-semibold text-slate-900">Recent system activity</h3>
            <p className="mt-1 text-xs text-slate-500">Changes to staff access, border setup and approved devices</p>
          </div>
          <span className="rounded-full border border-slate-200 px-2.5 py-1 text-[10px] font-medium text-slate-500">Audit history coming soon</span>
        </div>
        <div className="mt-5 flex min-h-28 items-center justify-center rounded-xl bg-slate-50 px-5 py-6 text-center">
          <p className="max-w-lg text-xs leading-5 text-slate-500">
            System events will appear here when the audit-history module is available.
          </p>
        </div>
      </section>
    </div>
  );
}
