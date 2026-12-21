import { NextResponse } from "next/server";
import { getAuth } from "@/lib/auth";
import { getOrigin, getStripe } from "@/lib/billing";

export async function POST() {
  const origin = await getOrigin();
  const auth = await getAuth();
  if (!auth) return NextResponse.redirect(new URL("/signin", origin), 303);

  const billing = new URL("/billing", origin);
  if (!auth.workspace.stripeCustomerId) {
    billing.searchParams.set("error", "nocustomer");
    return NextResponse.redirect(billing, 303);
  }

  const stripe = getStripe();
  if (!stripe) {
    billing.searchParams.set("error", "stripe");
    return NextResponse.redirect(billing, 303);
  }

  try {
    const session = await stripe.billingPortal.sessions.create({
      customer: auth.workspace.stripeCustomerId,
      return_url: `${origin}/billing`,
    });
    return NextResponse.redirect(session.url, 303);
  } catch (err) {
    console.error("Stripe portal error:", (err as Error).message);
  }

  billing.searchParams.set("error", "portal");
  return NextResponse.redirect(billing, 303);
}
