import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import { BrandMark } from "@/components/BrandMark";
import { Nav } from "@/components/Nav";
import { getAuth } from "@/lib/auth";
import { signOut } from "@/lib/auth-actions";
import { SITE_NAME, SITE_URL } from "@/lib/site";

export const dynamic = "force-dynamic";

const TITLE = "QuoteDeck — Quotes & invoices";
const DESCRIPTION =
  "Create quotes, turn them into invoices, and get paid. Built for service businesses.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: TITLE,
  description: DESCRIPTION,
  applicationName: SITE_NAME,
  openGraph: {
    type: "website",
    siteName: SITE_NAME,
    title: TITLE,
    description: DESCRIPTION,
    url: SITE_URL,
  },
  twitter: {
    card: "summary_large_image",
    title: TITLE,
    description: DESCRIPTION,
  },
};

export default async function RootLayout({
  children,
}: {
  children: ReactNode;
}) {
  const auth = await getAuth();

  if (!auth) {
    return (
      <html lang="en">
        <body>{children}</body>
      </html>
    );
  }

  const { user, workspace } = auth;

  return (
    <html lang="en">
      <body>
        <div className="app">
          <aside className="sidebar no-print">
            <div className="brand">
              <BrandMark />
              <span className="brand-name">QuoteDeck</span>
            </div>
            <Nav />
            <div className="sidebar-foot">
              <span className="sidebar-foot-label">Workspace</span>
              <span className="sidebar-foot-name">
                {workspace.settings.businessName}
              </span>
              <span className="sidebar-foot-user">{user.email}</span>
              <form action={signOut} className="sidebar-signout-form">
                <button type="submit" className="sidebar-signout">
                  Sign out
                </button>
              </form>
            </div>
          </aside>
          <main className="main">{children}</main>
        </div>
      </body>
    </html>
  );
}
