import Link from "next/link";
import { redirect } from "next/navigation";
import { BrandMark } from "@/components/BrandMark";
import { FuturisticBackground } from "@/components/FuturisticBackground";
import { getAuth } from "@/lib/auth";
import { signIn } from "@/lib/auth-actions";
import { DEMO_EMAIL, DEMO_PASSWORD } from "@/lib/db";

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; reset?: string }>;
}) {
  const sp = await searchParams;
  if (await getAuth()) redirect("/");

  const error =
    sp.error === "invalid"
      ? "Email or password is not correct."
      : sp.error === "missing"
        ? "Enter your email and password."
        : null;

  return (
    <div className="auth-shell">
      <FuturisticBackground />
      <div className="auth-card">
      <div className="auth-brand">
        <BrandMark />
        <span className="auth-brand-name">QuoteDeck</span>
      </div>
      <h1 className="auth-title">Sign in</h1>
      <p className="auth-sub">
        Open your business workspace: your clients, quotes and invoices.
      </p>

      {sp.reset === "1" ? (
        <div className="banner banner-success">
          Your password was changed. Sign in with your new password.
        </div>
      ) : null}
      {error ? <div className="banner banner-error">{error}</div> : null}

      <form action={signIn} className="auth-form">
        <label className="field">
          <span>Email</span>
          <input
            className="input"
            type="email"
            name="email"
            required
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
            autoComplete="current-password"
          />
        </label>
        <button type="submit" className="btn btn-primary auth-btn">
          Sign in
        </button>
      </form>

      <p className="auth-forgot">
        <Link href="/forgot">Forgot your password?</Link>
      </p>

      <div className="auth-demo">
        <div className="auth-demo-title">Try the demo workspace</div>
        <div className="auth-demo-text">
          {DEMO_EMAIL}
          <br />
          {DEMO_PASSWORD}
        </div>
        <form action={signIn}>
          <input type="hidden" name="email" value={DEMO_EMAIL} />
          <input type="hidden" name="password" value={DEMO_PASSWORD} />
          <button type="submit" className="btn btn-secondary btn-sm">
            Open the demo workspace
          </button>
        </form>
      </div>

      <p className="auth-alt">
        Need an account for your business?{" "}
        <Link href="/signup">Create a workspace</Link>
      </p>
      </div>
    </div>
  );
}
