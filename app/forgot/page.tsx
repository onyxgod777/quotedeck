import Link from "next/link";
import { redirect } from "next/navigation";
import { BrandMark } from "@/components/BrandMark";
import { FuturisticBackground } from "@/components/FuturisticBackground";
import { getAuth } from "@/lib/auth";
import { requestPasswordReset } from "@/lib/auth-actions";

const ERRORS: Record<string, string> = {
  email: "Enter a valid email address.",
  config: "Password reset by email is not set up yet. Please try again later.",
  send: "We could not send the email. Please try again in a moment.",
};

export default async function ForgotPage({
  searchParams,
}: {
  searchParams: Promise<{ sent?: string; error?: string }>;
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
        <h1 className="auth-title">Forgot your password?</h1>
        <p className="auth-sub">
          Enter the email address of your QuoteDeck account. We will send you a
          link to set a new password.
        </p>

        {sp.sent === "1" ? (
          <div className="banner banner-success">
            If an account exists for that email, we sent a reset link. Check
            your inbox and spam folder. The link works for 30 minutes.
          </div>
        ) : null}
        {error ? <div className="banner banner-error">{error}</div> : null}

        <form action={requestPasswordReset} className="auth-form">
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
          <button type="submit" className="btn btn-primary auth-btn">
            Send reset link
          </button>
        </form>

        <p className="auth-alt">
          Remembered it? <Link href="/signin">Sign in</Link>
        </p>
      </div>
    </div>
  );
}
