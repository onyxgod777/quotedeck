import Link from "next/link";
import { redirect } from "next/navigation";
import { BrandMark } from "@/components/BrandMark";
import { FuturisticBackground } from "@/components/FuturisticBackground";
import { getAuth } from "@/lib/auth";
import { resetPassword } from "@/lib/auth-actions";
import { findPasswordReset } from "@/lib/db";
import { hashResetToken } from "@/lib/password";

const ERRORS: Record<string, string> = {
  short: "Use at least 8 characters for your password.",
  match: "The two passwords do not match.",
  invalid: "This reset link is not valid or has expired.",
};

export default async function ResetPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string; error?: string }>;
}) {
  const sp = await searchParams;
  if (await getAuth()) redirect("/");

  const token = typeof sp.token === "string" ? sp.token : "";
  const reset = token ? await findPasswordReset(hashResetToken(token)) : null;
  const valid = Boolean(
    reset && !reset.usedAt && Date.parse(reset.expiresAt) > Date.now()
  );
  const error = sp.error ? ERRORS[sp.error] ?? null : null;

  if (!valid) {
    return (
      <div className="auth-shell">
        <FuturisticBackground />
        <div className="auth-card">
          <div className="auth-brand">
            <BrandMark />
            <span className="auth-brand-name">QuoteDeck</span>
          </div>
          <h1 className="auth-title">Reset link not valid</h1>
          <p className="auth-sub">
            This reset link is not valid or has expired. Reset links work for
            30 minutes and can be used once.
          </p>
          <p className="auth-alt">
            <Link href="/forgot">Request a new reset link</Link>
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="auth-shell">
      <FuturisticBackground />
      <div className="auth-card">
        <div className="auth-brand">
          <BrandMark />
          <span className="auth-brand-name">QuoteDeck</span>
        </div>
        <h1 className="auth-title">Set a new password</h1>
        <p className="auth-sub">
          Choose a new password for your QuoteDeck account.
        </p>

        {error ? <div className="banner banner-error">{error}</div> : null}

        <form action={resetPassword} className="auth-form">
          <input type="hidden" name="token" value={token} />
          <label className="field">
            <span>New password</span>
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
          <label className="field">
            <span>Repeat new password</span>
            <input
              className="input"
              type="password"
              name="confirm"
              required
              minLength={8}
              autoComplete="new-password"
            />
          </label>
          <button type="submit" className="btn btn-primary auth-btn">
            Save new password
          </button>
        </form>

        <p className="auth-alt">
          <Link href="/signin">Back to sign in</Link>
        </p>
      </div>
    </div>
  );
}
