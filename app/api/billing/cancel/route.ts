import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { getAuth } from "@/lib/auth";
import { applySubscription, getOrigin, getStripe } from "@/lib/billing";

export async function POST() {
  const origin = await getOrigin();
  const auth = await getAuth();
  if (!auth) return NextResponse.redirect(new URL("/signin", origin), 303);

  const billing = new URL("/billing", origin);
  const stripe = getStripe();
  if (!stripe) {
    billing.searchParams.set("error", "stripe");
    return NextResponse.redirect(billing, 303);
  }
  if (!auth.workspace.stripeSubscriptionId) {
    billing.searchParams.set("error", "nosub");
    return NextResponse.redirect(billing, 303);
  }

  try {
    // The plan stays active until the end of the paid month.
    const sub = await stripe.subscriptions.update(
      auth.workspace.stripeSubscriptionId,
      { cancel_at_period_end: true }
    );
    await applySubscription(auth.workspace.id, sub);
    revalidatePath("/", "layout");
    const done = new URL("/billing", origin);
    done.searchParams.set("canceled", "sub");
    return NextResponse.redirect(done, 303);
  } catch (err) {
    console.error("Stripe cancel error:", (err as Error).message);
  }

  billing.searchParams.set("error", "cancel");
  return NextResponse.redirect(billing, 303);
}
