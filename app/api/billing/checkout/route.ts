import { NextResponse } from "next/server";
import { getAuth } from "@/lib/auth";
import { getOrigin, getStripe } from "@/lib/billing";
import { getPlan } from "@/lib/db";

export async function POST(request: Request) {
  const origin = await getOrigin();
  const auth = await getAuth();
  if (!auth) return NextResponse.redirect(new URL("/signin", origin), 303);

  const billing = new URL("/billing", origin);
  const form = await request.formData().catch(() => null);
  const slug = String(form?.get("plan") ?? "");
  const plan = await getPlan(slug);

  if (!plan || plan.priceCents <= 0) {
    billing.searchParams.set("error", "plan");
    return NextResponse.redirect(billing, 303);
  }

  // Paid workspaces change plans in the billing portal, not with a second checkout.
  if (auth.workspace.planId !== "starter" && auth.workspace.stripeSubscriptionId) {
    billing.searchParams.set("error", "active");
    return NextResponse.redirect(billing, 303);
  }

  const stripe = getStripe();
  if (!stripe) {
    billing.searchParams.set("error", "stripe");
    return NextResponse.redirect(billing, 303);
  }
  if (!plan.stripePriceId) {
    billing.searchParams.set("error", "price");
    return NextResponse.redirect(billing, 303);
  }

  try {
    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      line_items: [{ price: plan.stripePriceId, quantity: 1 }],
      success_url: `${origin}/billing?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/billing?canceled=checkout`,
      client_reference_id: auth.workspace.id,
      ...(auth.workspace.stripeCustomerId
        ? { customer: auth.workspace.stripeCustomerId }
        : { customer_email: auth.user.email }),
      metadata: { workspaceId: auth.workspace.id, planId: plan.slug },
      subscription_data: {
        metadata: { workspaceId: auth.workspace.id, planId: plan.slug },
      },
    });
    if (session.url) return NextResponse.redirect(session.url, 303);
  } catch (err) {
    console.error("Stripe checkout error:", (err as Error).message);
  }

  billing.searchParams.set("error", "checkout");
  return NextResponse.redirect(billing, 303);
}
