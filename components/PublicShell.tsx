import Link from "next/link";
import type { ReactNode } from "react";
import { BrandMark } from "./BrandMark";
import { FuturisticBackground } from "./FuturisticBackground";
import { getAuth } from "@/lib/auth";
import { SITE_NAME } from "@/lib/site";

/**
 * Page frame for public pages: brand header, content, legal footer links.
 * Set hideAccountNav to hide the Sign in and Create workspace buttons
 * (for example on a client's invoice page).
 */
export async function PublicShell({
  children,
  hideAccountNav = false,
}: {
  children: ReactNode;
  hideAccountNav?: boolean;
}) {
  const auth = hideAccountNav ? null : await getAuth();

  return (
    <div className="public">
      <FuturisticBackground />
      <header className="public-head">
        <div className="public-head-inner">
          <Link href="/" className="public-brand">
            <BrandMark />
            <span>{SITE_NAME}</span>
          </Link>
          {hideAccountNav ? null : (
            <nav className="public-nav" aria-label="Account">
              {auth ? (
                <Link className="btn btn-primary btn-sm" href="/">
                  Open workspace
                </Link>
              ) : (
                <>
                  <Link className="btn btn-ghost btn-sm" href="/signin">
                    Sign in
                  </Link>
                  <Link className="btn btn-primary btn-sm" href="/signup">
                    Create workspace
                  </Link>
                </>
              )}
            </nav>
          )}
        </div>
      </header>

      <main className="public-main">{children}</main>

      <footer className="public-foot">
        <div className="public-foot-inner">
          <span>
            © {new Date().getFullYear()} {SITE_NAME}
          </span>
          <nav className="public-foot-links" aria-label="Legal">
            <Link href="/terms">Terms</Link>
            <Link href="/privacy">Privacy Policy</Link>
            <Link href="/refunds">Refund Policy</Link>
            <Link href="/contact">Contact</Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
