"use server";

import crypto from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { endSession, startSession } from "./auth";
import { getOrigin } from "./billing";
import {
  consumePasswordReset,
  createPasswordReset,
  createUserWithWorkspace,
  defaultSettings,
  findUserByEmail,
} from "./db";
import type { User, Workspace } from "./db";
import { isEmailConfigured, sendEmail } from "./email";
import { buildPasswordResetEmail } from "./email-templates";
import {
  hashPassword,
  hashResetToken,
  verifyPassword,
} from "./password";

function str(fd: FormData, key: string): string {
  return String(fd.get(key) ?? "").trim();
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function signIn(formData: FormData): Promise<void> {
  const email = str(formData, "email").toLowerCase();
  const password = String(formData.get("password") ?? "");
  if (!email || !password) redirect("/signin?error=missing");

  const user = await findUserByEmail(email);
  if (!user || !verifyPassword(password, user.passwordHash)) {
    redirect("/signin?error=invalid");
  }

  await startSession(user.id);
  revalidatePath("/", "layout");
  redirect("/");
}

export async function signUp(formData: FormData): Promise<void> {
  const businessName = str(formData, "businessName").slice(0, 120);
  const name = str(formData, "name").slice(0, 120);
  const email = str(formData, "email").toLowerCase().slice(0, 160);
  const password = String(formData.get("password") ?? "");

  if (!businessName) redirect("/signup?error=business");
  if (!name) redirect("/signup?error=name");
  if (!EMAIL_RE.test(email)) redirect("/signup?error=email");
  if (password.length < 8) redirect("/signup?error=password");

  if (await findUserByEmail(email)) redirect("/signup?error=exists");

  const now = new Date().toISOString();
  const userId = crypto.randomUUID();
  const user: User = {
    id: userId,
    name,
    email,
    passwordHash: hashPassword(password),
    createdAt: now,
  };
  const workspace: Workspace = {
    id: crypto.randomUUID(),
    ownerId: userId,
    name: businessName,
    settings: defaultSettings(businessName, email),
    planId: "starter",
    subscriptionStatus: "active",
    stripeCustomerId: null,
    stripeSubscriptionId: null,
    currentPeriodEnd: null,
    cancelAtPeriodEnd: false,
    createdAt: now,
  };

  try {
    await createUserWithWorkspace(user, workspace);
  } catch (err) {
    // Another sign-up with the same email won the race.
    if ((err as { code?: string }).code === "23505") {
      redirect("/signup?error=exists");
    }
    throw err;
  }

  await startSession(user.id);
  revalidatePath("/", "layout");
  redirect("/");
}

export async function signOut(): Promise<void> {
  await endSession();
  revalidatePath("/", "layout");
  redirect("/signin");
}

/* ------------------------------ Password reset ------------------------------ */

const RESET_MINUTES = 30;

/** Emails a one-time reset link. Always answers the same way for any email. */
export async function requestPasswordReset(formData: FormData): Promise<void> {
  const email = str(formData, "email").toLowerCase().slice(0, 160);
  if (!EMAIL_RE.test(email)) redirect("/forgot?error=email");
  if (!isEmailConfigured()) redirect("/forgot?error=config");

  const user = await findUserByEmail(email);
  if (user) {
    const token = crypto.randomBytes(32).toString("hex");
    const now = Date.now();
    await createPasswordReset({
      id: hashResetToken(token),
      userId: user.id,
      createdAt: new Date(now).toISOString(),
      expiresAt: new Date(now + RESET_MINUTES * 60000).toISOString(),
    });

    const origin = await getOrigin();
    const resetUrl = `${origin}/reset?token=${token}`;
    const message = buildPasswordResetEmail({
      name: user.name,
      email: user.email,
      resetUrl,
    });
    const sent = await sendEmail({
      to: user.email,
      subject: message.subject,
      text: message.text,
      html: message.html,
    });
    if (!sent.ok) redirect("/forgot?error=send");
  }

  redirect("/forgot?sent=1");
}

export async function resetPassword(formData: FormData): Promise<void> {
  const token = str(formData, "token");
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");
  const tokenParam = `token=${encodeURIComponent(token)}`;

  if (!token) redirect("/reset?error=invalid");
  if (password.length < 8) redirect(`/reset?${tokenParam}&error=short`);
  if (password !== confirm) redirect(`/reset?${tokenParam}&error=match`);

  const ok = await consumePasswordReset(
    hashResetToken(token),
    hashPassword(password)
  );
  if (!ok) redirect("/reset?error=invalid");

  redirect("/signin?reset=1");
}
