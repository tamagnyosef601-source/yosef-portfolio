"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { env } from "@/lib/env";
import { underRateLimit } from "@/lib/rate-limit";
import { fail, type Result } from "@/lib/result";
import { publicClient } from "@/lib/supabase/public";
import { sessionClient, type SessionClient } from "@/lib/supabase/server";

type State = Result<{ message?: string }> | null;
const text = (f: FormData, name: string) => String(f.get(name) ?? "").trim();
const TOO_MANY = "Too many tries. Wait 10 minutes, then try again.";

function passwordProblem(password: string, repeat: string): string | null {
  if (password.length < 10) return "Use at least 10 characters.";
  if (password.length > 72) return "Use 72 characters or fewer.";
  if (password !== repeat) return "The two passwords are different.";
  return null;
}
async function isAdmin(db: SessionClient) {
  const { data } = await db.rpc("is_admin");
  return data === true;
}

export async function login(_: State, form: FormData): Promise<State> {
  const email = text(form, "email");
  const password = String(form.get("password") ?? "");
  if (!email || !password) return fail("Enter your email and password.");
  if (!(await underRateLimit("login", 8, 600))) return fail(TOO_MANY);
  const db = await sessionClient();
  const { error } = await db.auth.signInWithPassword({ email, password });
  // The same message either way, so nobody can find out which emails exist.
  if (error || !(await isAdmin(db))) {
    if (!error) await db.auth.signOut({ scope: "local" });
    if (error && error.status !== 400) console.error("login failed", error.message);
    return fail("The email or password is wrong.");
  }
  redirect("/admin");
}

export async function logout() {
  await (await sessionClient()).auth.signOut({ scope: "local" });
  redirect("/admin/login");
}

export async function sendReset(_: State, form: FormData): Promise<State> {
  const email = z.email().safeParse(text(form, "email"));
  if (!email.success) return fail("Enter the email you log in with.");
  if (!(await underRateLimit("reset", 4, 3600))) return fail("Too many requests. Try again in an hour.");
  const { error } = await (await sessionClient()).auth.resetPasswordForEmail(email.data, { redirectTo: `${env.siteUrl}/admin/reset` });
  if (error) {
    console.error("reset email failed", error.message);
    if (error.status === 429) return fail("An email was sent a moment ago. Wait a minute before asking for another.");
  }
  return { ok: true, message: "If that is the admin email, a link is on its way. It works for one hour." };
}

/** Finishes a reset. The link is only used up here, when you press the button, not when an email app previews it. */
export async function resetPassword(_: State, form: FormData): Promise<State> {
  const password = String(form.get("password") ?? "");
  const problem = passwordProblem(password, String(form.get("repeat") ?? ""));
  if (problem) return fail(problem);
  if (!(await underRateLimit("reset-finish", 10, 600))) return fail(TOO_MANY);

  const db = await sessionClient();
  const token = text(form, "token_hash");
  const code = text(form, "code");
  const { error: linkError } = token
    ? await db.auth.verifyOtp({ type: "recovery", token_hash: token })
    : code ? await db.auth.exchangeCodeForSession(code) : { error: new Error("no link") };
  if (linkError) {
    // Second try after a refused password: the link is spent, but it did log this browser in.
    const { data } = await db.auth.getClaims();
    const methods = (data?.claims.amr ?? []) as (string | { method: string })[];
    const viaLink = methods.some((m) => ["otp", "recovery"].includes(typeof m === "string" ? m : m.method));
    if (!viaLink) return fail("This link has expired or was already used. Ask for a new one.");
  }
  if (!(await isAdmin(db))) {
    await db.auth.signOut({ scope: "local" });
    return fail("This account cannot open the admin.");
  }
  const { error } = await db.auth.updateUser({ password });
  if (error && error.code !== "same_password") return fail(error.message);
  await db.auth.signOut({ scope: "others" });
  redirect("/admin");
}

async function currentPasswordOk(email: string, password: string) {
  const { error } = await publicClient().auth.signInWithPassword({ email, password });
  return !error;
}

export async function changePassword(_: State, form: FormData): Promise<State> {
  const { db, user } = await requireAdmin();
  const password = String(form.get("password") ?? "");
  const problem = passwordProblem(password, String(form.get("repeat") ?? ""));
  if (problem) return fail(problem);
  if (!(await underRateLimit("account", 8, 600))) return fail(TOO_MANY);
  if (!(await currentPasswordOk(user.email!, String(form.get("current") ?? "")))) return fail("Your current password is wrong.");
  const { error } = await db.auth.updateUser({ password });
  if (error) return fail(error.code === "same_password" ? "That is already your password." : error.message);
  await db.auth.signOut({ scope: "others" });
  return { ok: true, message: "Password changed. Other devices were logged out." };
}

export async function changeEmail(_: State, form: FormData): Promise<State> {
  const { db, user } = await requireAdmin();
  const email = z.email().safeParse(text(form, "email"));
  if (!email.success) return fail("This email address does not look right.");
  if (email.data.toLowerCase() === user.email?.toLowerCase()) return fail("That is already your email.");
  if (!(await underRateLimit("account", 8, 600))) return fail(TOO_MANY);
  if (!(await currentPasswordOk(user.email!, String(form.get("current") ?? "")))) return fail("Your current password is wrong.");
  const { error } = await db.auth.updateUser({ email: email.data }, { emailRedirectTo: `${env.siteUrl}/admin/account` });
  if (error) return fail(error.message);
  return { ok: true, message: `Check both inboxes. Open the link sent to ${user.email} and the one sent to ${email.data}. Your email changes after both.` };
}

export async function confirmEmail(_: State, form: FormData): Promise<State> {
  if (!(await underRateLimit("confirm-email", 10, 600))) return fail(TOO_MANY);
  const db = await sessionClient();
  const { data, error } = await db.auth.verifyOtp({ type: "email_change", token_hash: text(form, "token_hash") });
  if (error) return fail("This link has expired or was already used. Start the change again from Account.");
  return {
    ok: true,
    message: data.user && !data.user.new_email
      ? "Done. Use your new email the next time you log in."
      : "Confirmed. Now open the link in your other inbox to finish.",
  };
}
