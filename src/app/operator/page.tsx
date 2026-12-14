import Link from "next/link";
import { Activity, ArrowRight, CarFront, MapPinned, ShieldCheck } from "lucide-react";
import MetricCard from "@/components/dashboard/metric-card";
import { requireBorderOperator } from "@/modules/auth/access-control";
import { listOperatorOperations } from "@/modules/operations/service";
import { getOperatorOverview } from "@/modules/operations/operator-overview-service";
import OperatorOverviewCharts from "./operator-overview-charts";

export default async function BorderOperatorPage() {
  const { session, borderPost, device } = await requireBorderOperator();
  const [recentOperations, overview] = await Promise.all([
    listOperatorOperations(session.user.id, borderPost.id),
    getOperatorOverview(session.user.id, borderPost.id),
  ]);
  const recentItems = recentOperations.slice(0, 5);

  return (
    <div className="space-y-8">
      <section className="relative overflow-hidden rounded-3xl bg-[#102236] px-6 py-7 text-white shadow-[0_18px_45px_-28px_rgba(15,23,42,0.7)] sm:px-8 sm:py-8">
        <div aria-hidden="true" className="pointer-events-none absolute -right-12 -top-28 size-72 rounded-full border-[36px] border-[#078ece]/15" />
        <div aria-hidden="true" className="pointer-events-none absolute -bottom-24 right-36 size-48 rounded-full bg-[#078ece]/10 blur-2xl" />
        <div className="relative max-w-2xl">
          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#71cff4]">Border operator workspace</p>
          <h2 className="mt-2 text-2xl font-semibold tracking-tight sm:text-[28px]">
            Welcome back, {session.user.name.trim().split(/\s+/)[0] || "Operator"}
          </h2>
          <p className="mt-2 max-w-xl text-sm leading-6 text-slate-300">
            Your account and device are authorized for work at {borderPost.name}.
          </p>
        </div>
        <div className="relative mt-6 inline-flex items-center gap-2 rounded-full border border-emerald-300/20 bg-emerald-300/10 px-3 py-1.5">
          <ShieldCheck aria-hidden="true" className="size-3.5 text-emerald-300" />
          <span className="text-[10px] font-medium text-emerald-100">Ready for assigned border</span>
        </div>
        <div className="relative mt-5 flex flex-wrap gap-2">
          <Link className="inline-flex h-9 items-center gap-2 rounded-lg bg-[#078ece] px-3 text-xs font-semibold text-white transition hover:bg-[#067fb9]" href="/operator/operations/new">Start operation <ArrowRight className="size-3.5" /></Link>
          <Link className="inline-flex h-9 items-center gap-2 rounded-lg border border-white/20 px-3 text-xs font-semibold text-white transition hover:bg-white/10" href="/operator/history">View history <ArrowRight className="size-3.5" /></Link>
        </div>
      </section>

      <section aria-label="Operator access overview" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <MetricCard
          detail={`Border code ${borderPost.code}`}
          icon={MapPinned}
          label="Assigned border"
          value={borderPost.name}
          tone="blue"
        />
        <MetricCard
          detail="This browser is approved for operator access"
          icon={ShieldCheck}
          label="Device status"
          value="Approved"
          tone="green"
        />
        <MetricCard
          detail="Latest activity created by your account"
          icon={CarFront}
          label="Recent operations"
          value={recentItems.length}
          tone="slate"
        />
      </section>

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><p className="text-[10px] font-semibold uppercase tracking-[0.15em] text-[#078ece]">Workspace analytics</p><h2 className="mt-1 text-lg font-semibold text-slate-900">Your activity overview</h2></div>
        <p className="text-[10px] text-slate-500">Today and last 7 days · Africa/Kigali</p>
      </div>

      <section aria-label="Operator activity summary" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard detail="Operations opened today at your assigned border" icon={CarFront} label="Operations today" value={overview.totals.operationsToday} tone="blue" />
        <MetricCard detail="Opened in the last 7 days and currently cleared" icon={ShieldCheck} label="Cleared operations" value={overview.totals.clearedInPeriod} tone="green" />
        <MetricCard detail="Current operations waiting for verified payment" icon={Activity} label="Awaiting payment" value={overview.totals.awaitingPayment} tone="amber" />
        <MetricCard detail="Current operations needing review" icon={Activity} label="Under review" value={overview.totals.underReview} tone="slate" />
      </section>

      <OperatorOverviewCharts data={overview} />

      <div className="grid gap-5 xl:grid-cols-[1.1fr_0.9fr]">
        <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_4px_18px_-14px_rgba(15,23,42,0.3)] sm:p-6" aria-labelledby="shift-heading">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h3 id="shift-heading" className="text-sm font-semibold text-slate-900">Your shift workspace</h3>
              <p className="mt-1 text-xs text-slate-500">Current operator and device assignment</p>
            </div>
            <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[10px] font-medium text-emerald-700">Access active</span>
          </div>
          <dl className="mt-5 grid gap-4 sm:grid-cols-2">
            <div className="rounded-xl bg-slate-50 p-4">
              <dt className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400">Operator</dt>
              <dd className="mt-1.5 truncate text-sm font-medium text-slate-800">{session.user.name}</dd>
              <dd className="mt-1 truncate text-xs text-slate-500">{session.user.email}</dd>
            </div>
            <div className="rounded-xl bg-slate-50 p-4">
              <dt className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400">Approved device</dt>
              <dd className="mt-1.5 truncate text-sm font-medium text-slate-800">{device.label}</dd>
              <dd className="mt-1 text-xs text-slate-500">Authorized for {borderPost.name}</dd>
            </div>
          </dl>
        </section>

        <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_4px_18px_-14px_rgba(15,23,42,0.3)] sm:p-6" aria-labelledby="activity-heading">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-[#078ece] ring-1 ring-inset ring-sky-100">
              <Activity aria-hidden="true" className="size-[18px]" />
            </span>
            <div>
              <h3 id="activity-heading" className="text-sm font-semibold text-slate-900">Recent operations</h3>
              <p className="mt-1 text-xs text-slate-500">Activity for your assigned border</p>
            </div>
            </div>
            <Link className="inline-flex items-center gap-1 text-xs font-semibold text-[#078ece] hover:underline" href="/operator/history">History <ArrowRight className="size-3.5" /></Link>
          </div>
          {recentItems.length ? <ul className="mt-4 divide-y divide-slate-100">{recentItems.map((operation) => <li className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0" key={operation.id}><div><p className="text-xs font-semibold text-slate-800">{operation.reference} · {operation.vehicle.normalizedPlate}</p><p className="mt-1 text-[10px] text-slate-500">{operation.movementDirection} · {operation.vehicle.issuingCountry} · {new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Kigali" }).format(new Date(operation.createdAt))}</p></div><span className="rounded-full bg-sky-50 px-2.5 py-1 text-[10px] font-medium text-sky-700">{operation.status.replaceAll("_", " ")}</span></li>)}</ul> : <div className="mt-5 rounded-xl border border-dashed border-slate-200 bg-slate-50/80 px-5 py-6 text-center"><p className="text-sm font-medium text-slate-700">No operation history yet</p><p className="mx-auto mt-1.5 max-w-sm text-xs leading-5 text-slate-500">Start a new operation to register a crossing and capture its assessment.</p><Link className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[#078ece] px-3 py-2 text-xs font-semibold text-white" href="/operator/operations/new">Start operation <ArrowRight className="size-3.5" /></Link></div>}
        </section>
      </div>
    </div>
  );
}
