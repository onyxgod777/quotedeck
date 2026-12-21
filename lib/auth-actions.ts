"use server";

import crypto from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { endSession, startSession } from "./auth";
import {
  createUserWithWorkspace,
  defaultSettings,
  findUserByEmail,
} from "./db";
import type { User, Workspace } from "./db";
import { hashPassword, verifyPassword } from "./password";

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
