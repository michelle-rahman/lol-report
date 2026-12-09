import { signInWithGoogleAction } from "@/app/actions/auth";
import { ThemeToggle } from "@/components/theme-toggle";
import { getMissingAuthEnvVars } from "@/utils/supabase/env";

type LoginPageProps = {
  searchParams: Promise<{ error?: string }>;
};

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  const isAuthConfigured = getMissingAuthEnvVars().length === 0;

  return (
    <main className="page-shell flex min-h-screen flex-col px-5 py-6 text-foreground sm:px-8 sm:py-8">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span
            className="flex size-11 items-center justify-center rounded-2xl text-sm font-black tracking-tight text-white shadow-lg"
            style={{ background: "var(--accent-strong)" }}
          >
            LOL
          </span>
          <p className="font-semibold tracking-tight">The LOL Report</p>
        </div>
        <ThemeToggle />
      </header>

      <section className="app-panel mx-auto my-auto w-full max-w-lg rounded-3xl p-7 sm:p-10">
        <p className="app-kicker text-xs font-bold uppercase tracking-[0.2em]">
          Humor Project
        </p>
        <h1 className="mt-4 text-3xl font-semibold leading-tight tracking-tight sm:text-4xl">
          Humor study reports.
        </h1>
        <p className="app-muted mt-3 text-sm leading-6 sm:text-base">
          Review caption votes, compare studies, and track participation.
        </p>

        {params.error ? (
          <p
            role="alert"
            className="mt-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm leading-5 text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-200"
          >
            {params.error}
          </p>
        ) : null}

        {!isAuthConfigured ? (
          <p
            role="status"
            className="mt-6 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-5 text-amber-900 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-100"
          >
            Google sign-in is unavailable. Contact an administrator.
          </p>
        ) : null}

        <form action={signInWithGoogleAction} className="mt-7">
          <button
            type="submit"
            disabled={!isAuthConfigured}
            className="app-button app-button-primary flex min-h-12 w-full cursor-pointer items-center justify-center gap-3 rounded-xl px-4 py-3 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50"
          >
            <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5">
              <path
                fill="currentColor"
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a6.48 6.48 0 0 1-2.21 3.31v2.77h3.57a10.83 10.83 0 0 0 3.28-8.09Z"
              />
              <path
                fill="currentColor"
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77a6.45 6.45 0 0 1-3.71 1.06 6.28 6.28 0 0 1-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23Z"
              />
              <path
                fill="currentColor"
                d="M5.84 14.09A6.57 6.57 0 0 1 5.5 12c0-.73.13-1.43.35-2.09V7.07H2.18A11 11 0 0 0 1 12c0 1.78.43 3.45 1.18 4.93l3.66-2.84Z"
              />
              <path
                fill="currentColor"
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15A10.93 10.93 0 0 0 12 1 11 11 0 0 0 2.18 7.07l3.66 2.84A6.28 6.28 0 0 1 12 5.38Z"
              />
            </svg>
            Continue with Google
          </button>
        </form>
        <p className="app-muted mt-4 text-center text-xs">
          For authorized Humor Project admins
        </p>
      </section>
    </main>
  );
}
