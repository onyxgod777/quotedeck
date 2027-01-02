import Link from "next/link";
import { redirect } from "next/navigation";
import { BrandMark } from "@/components/BrandMark";
import { FuturisticBackground } from "@/components/FuturisticBackground";
import { getAuth } from "@/lib/auth";
import { signUp } from "@/lib/auth-actions";

const ERRORS: Record<string, string> = {
  business: "Enter your business name.",
  name: "Enter your name.",
  email: "Enter a valid email address.",
  password: "Use at least 8 characters for your password.",
  exists: "This email already has an account. Sign in instead.",
};

export default async function SignUpPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const sp = await searchParams;
  if (await getAuth()) redirect("/");

  const error = sp.error ? ERRORS[sp.error] ?? null : null;

  return (
    <div className="auth-shell">
      <FuturisticBackground />
      <div className="auth-card">
      <div className="auth-brand">
        <BrandMark />
        <span className="auth-brand-name">QuoteDeck</span>
      </div>
      <h1 className="auth-title">Create your workspace</h1>
      <p className="auth-sub">
        Each business gets its own workspace. No other business can see your
        clients, quotes or invoices.
      </p>

      {error ? <div className="banner banner-error">{error}</div> : null}

      <form action={signUp} className="auth-form">
        <label className="field">
          <span>Business name</span>
          <input
            className="input"
            name="businessName"
            required
            maxLength={120}
            autoComplete="organization"
            placeholder="e.g. Marlow & Sons Electrical"
          />
        </label>
        <label className="field">
          <span>Your name</span>
          <input
            className="input"
            name="name"
            required
            maxLength={120}
            autoComplete="name"
            placeholder="e.g. Sam Marlow"
          />
        </label>
        <label className="field">
          <span>Email</span>
          <input
            className="input"
            type="email"
            name="email"
            required
            maxLength={160}
            autoComplete="email"
            placeholder="you@business.com"
          />
        </label>
        <label className="field">
          <span>Password</span>
          <input
            className="input"
            type="password"
            name="password"
            required
            minLength={8}
            autoComplete="new-password"
          />
          <span className="field-hint">At least 8 characters.</span>
        </label>
        <button type="submit" className="btn btn-primary auth-btn">
          Create workspace
        </button>
      </form>

      <p className="auth-alt">
        Already have an account? <Link href="/signin">Sign in</Link>
      </p>
      </div>
    </div>
  );
}
