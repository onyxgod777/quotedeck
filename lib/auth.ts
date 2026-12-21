import crypto from "node:crypto";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { reconcileWorkspacePlan } from "./billing";
import {
  createSessionRow,
  deleteSessionRow,
  findAuthBySession,
  getWorkspaceData,
} from "./db";
import type {
  Client,
  Invoice,
  Quote,
  Settings,
  User,
  Workspace,
} from "./db";

export const SESSION_COOKIE = "qd_session";
const SESSION_DAYS = 30;

function hashToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export async function startSession(userId: string): Promise<void> {
  const now = Date.now();
  const token = crypto.randomBytes(32).toString("hex");
  await createSessionRow({
    id: hashToken(token),
    userId,
    createdAt: new Date(now).toISOString(),
    expiresAt: new Date(now + SESSION_DAYS * 86400000).toISOString(),
  });

  const store = await cookies();
  const h = await headers();
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_DAYS * 24 * 60 * 60,
    secure: h.get("x-forwarded-proto") === "https",
  });
}

export async function endSession(): Promise<void> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (token) await deleteSessionRow(hashToken(token));
  store.delete(SESSION_COOKIE);
}

export interface AuthContext {
  user: User;
  workspace: Workspace;
}

export async function getAuth(): Promise<AuthContext | null> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const auth = await findAuthBySession(hashToken(token));
  if (!auth) return null;
  // Drop a paid plan back to Starter when its paid month has ended.
  const workspace = await reconcileWorkspacePlan(auth.workspace);
  return { user: auth.user, workspace };
}

export async function requireAuth(): Promise<AuthContext> {
  const auth = await getAuth();
  if (!auth) redirect("/signin");
  return auth;
}

export interface WorkspaceData {
  user: User;
  workspace: Workspace;
  settings: Settings;
  clients: Client[];
  quotes: Quote[];
  invoices: Invoice[];
}

/** Returns only the data of the signed-in user's workspace. */
export async function requireData(): Promise<WorkspaceData> {
  const { user, workspace } = await requireAuth();
  const data = await getWorkspaceData(workspace.id);
  return { user, workspace, ...data };
}
