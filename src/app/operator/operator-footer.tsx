export default function OperatorFooter({ borderName }: { borderName: string | null }) {
  return <footer className="hidden border-t border-slate-200/80 px-4 py-4 text-center text-xs text-slate-400 sm:block sm:px-6 lg:px-8">RTC staff system <span aria-hidden="true">·</span> {borderName ?? "Border operator setup"}</footer>;
}
