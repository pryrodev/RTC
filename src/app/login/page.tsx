import LoginForm from "./login-form";

export default function LoginPage() {
  return (
    <main
      className="flex min-h-screen items-center justify-center bg-[#5f6466] bg-cover bg-center bg-no-repeat px-4 py-6 sm:px-8 sm:py-10 lg:h-dvh lg:min-h-0 lg:overflow-hidden lg:py-4"
      style={{ backgroundImage: "url('/images/login-background.svg')" }}
    >
      <div className="relative isolate w-full max-w-[420px] overflow-hidden rounded-[22px] bg-[#f6f8f9] shadow-[0_24px_70px_-34px_rgba(0,0,0,0.6)] lg:h-[calc(100dvh-2rem)] lg:max-h-[570px] lg:min-h-0 lg:max-w-[1040px] lg:grid-cols-[46%_54%] lg:grid">
        {/* ---------- DESKTOP green shape ---------- */}
        <svg
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10 hidden h-full w-full lg:block"
          preserveAspectRatio="none"
          viewBox="0 0 100 100"
        >
          <defs>
            <linearGradient id="greenMain" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="var(--primary)" />
              <stop offset="1" stopColor="var(--foreground)" />
            </linearGradient>
          </defs>
          <path d="M0 0 H36 C58 22 57 80 50 100 H0 Z" fill="url(#greenMain)" />
        </svg>

        {/* Desktop: white swoosh bottom-left */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-40 -left-40 -z-[5] hidden size-80 rounded-full bg-[#f6f8f9] lg:block"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-36 -left-36 -z-[6] hidden size-80 rounded-full bg-[var(--foreground)]/60 lg:block"
        />

        {/* Desktop: green swoosh top-right */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 -top-24 -z-[5] hidden size-64 rounded-full bg-gradient-to-br from-[var(--primary)] to-[var(--foreground)] lg:block"
        />

        {/* ---------- DESKTOP left content ---------- */}
        <aside className="hidden flex-col items-center justify-between px-10 py-8 text-center text-white lg:flex lg:min-h-0">
          <div className="flex flex-col items-center">
            <div className="flex size-[52px] items-center justify-center rounded-full bg-white text-xl font-bold text-foreground shadow-sm">
              R
            </div>
            <p className="mt-2 text-sm font-semibold tracking-wide">RTC</p>
          </div>

          <div className="max-w-[300px]">
            <p className="text-[2rem] font-medium tracking-tight">
              Welcome Back!
            </p>
            <p className="mx-auto mt-3 max-w-[240px] text-xs leading-[1.6] text-white/85">
              To stay connected with us, please sign in to your staff workspace.
            </p>
            <a
              className="mt-8 inline-flex h-9 w-full max-w-[250px] items-center justify-center rounded-full border border-white/70 text-[10px] font-medium uppercase tracking-[0.12em] text-white transition-colors hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
              href="#staff-login"
            >
              Staff sign in
            </a>
          </div>

          <p className="text-[9px] font-medium uppercase tracking-[0.1em] text-white/75">
            Authorized staff · Development preview
          </p>
        </aside>

        {/* ---------- MOBILE header (logo on green curve) ---------- */}
        <div className="relative flex h-[230px] flex-col items-center justify-center overflow-hidden rounded-bl-[75%_62%] rounded-br-[12%_14%] bg-gradient-to-b from-primary to-[var(--foreground)] text-white sm:h-[250px] lg:hidden">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-24 -top-24 size-60 rounded-full bg-[#044e75]/40"
          />
          <div className="relative flex flex-col items-center">
            <div className="flex size-[52px] items-center justify-center rounded-full bg-white text-xl font-bold text-foreground shadow-sm">
              R
            </div>
            <p className="mt-2 text-sm font-semibold tracking-wide">RTC</p>
          </div>
        </div>

        {/* Mobile: green swoosh bottom-left */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-14 -left-14 -z-[5] size-36 rounded-full bg-gradient-to-tr from-[var(--foreground)] to-[var(--primary)] lg:hidden"
        />

        {/* ---------- FORM (both) ---------- */}
        <section
          id="staff-login"
          aria-labelledby="login-heading"
          className="relative flex items-center justify-center px-8 pb-12 pt-8 sm:px-10 lg:px-12 lg:py-6 lg:pl-[10%]"
        >
          <div className="w-full max-w-[340px]">
            <header className="mb-7 text-center">
              <p
                id="login-heading"
                className="text-[1.9rem] font-bold leading-none tracking-tight text-foreground lg:text-[2.6rem]"
              >
                welcome
              </p>
              <p className="mt-2 text-[10px] text-slate-700 lg:text-xs">
                Log in to your account to continue
              </p>
            </header>

            <LoginForm />

            <p className="mt-5 text-center text-[11px] text-slate-700">
              Staff accounts are provisioned by an authorized administrator.
            </p>

            {/* <p className="mt-6 text-center text-[9px] leading-4 text-slate-400">
              RTC is a development prototype and is not an authorized government
              service.
            </p> */}
          </div>
        </section>
      </div>
    </main>
  );
}
