"use client";
import Link from "next/link";
import { useActionState, useEffect, useRef, type ReactNode } from "react";
import type { Result } from "@/lib/result";
import { changeEmail, changePassword, confirmEmail, login, resetPassword, sendReset } from "@/app/admin/actions/auth";
import { Field, SubmitButton } from "./ui";

type State = Result<{ message?: string }> | null;
const Message = ({ state }: { state: State }) =>
  state && (state.ok ? state.message && <p role="status" className="font-semibold text-good">{state.message}</p>
    : <p role="alert" className="field-error">{state.error}</p>);

function Form({ action, children, clearOnSuccess }: { action: (s: State, f: FormData) => Promise<State>; children: ReactNode; clearOnSuccess?: boolean }) {
  const [state, run] = useActionState(action, null);
  const ref = useRef<HTMLFormElement>(null);
  const typed = useRef<[string, string][]>([]);
  // React empties a form after it is sent. After an error, put back what was typed.
  useEffect(() => {
    if (!state || (state.ok && clearOnSuccess)) return;
    for (const [k, v] of typed.current) {
      const el = ref.current?.elements.namedItem(k);
      if (el instanceof HTMLInputElement && el.type !== "hidden") el.value = v;
    }
  }, [state, clearOnSuccess]);
  return (
    <form ref={ref} action={(f) => { typed.current = [...f.entries()].filter((e): e is [string, string] => typeof e[1] === "string"); return run(f); }} className="grid gap-5">
      {children}
      <Message state={state} />
    </form>
  );
}
const Password = ({ id, label, name, auto, hint }: { id: string; label: string; name: string; auto: string; hint?: string }) => (
  <Field id={id} label={label} hint={hint}><input id={id} name={name} type="password" autoComplete={auto} required className="input" aria-describedby={hint ? `${id}-hint` : undefined} /></Field>
);
const Email = ({ id, label }: { id: string; label: string }) => (
  <Field id={id} label={label}><input id={id} name="email" type="email" autoComplete="username" inputMode="email" required className="input" /></Field>
);

export const LoginForm = () => (
  <Form action={login}>
    <Email id="email" label="Email" />
    <Password id="password" label="Password" name="password" auto="current-password" />
    <SubmitButton busy="Logging in">Log in</SubmitButton>
    <Link href="/admin/forgot" className="justify-self-start font-semibold underline underline-offset-4">Forgot your password?</Link>
  </Form>
);
export const ForgotForm = () => (
  <Form action={sendReset}>
    <Email id="email" label="Your admin email" />
    <SubmitButton busy="Sending">Send reset link</SubmitButton>
    <Link href="/admin/login" className="justify-self-start font-semibold underline underline-offset-4">Back to log in</Link>
  </Form>
);
export const ResetForm = ({ token, code }: { token: string; code: string }) => (
  <Form action={resetPassword}>
    <input type="hidden" name="token_hash" value={token} />
    <input type="hidden" name="code" value={code} />
    <Password id="password" label="New password" name="password" auto="new-password" hint="At least 10 characters." />
    <Password id="repeat" label="New password again" name="repeat" auto="new-password" />
    <SubmitButton busy="Saving">Save password and log in</SubmitButton>
  </Form>
);
export const ConfirmEmailForm = ({ token }: { token: string }) => (
  <Form action={confirmEmail}>
    <input type="hidden" name="token_hash" value={token} />
    <SubmitButton busy="Confirming">Confirm email change</SubmitButton>
    <Link href="/admin" className="justify-self-start font-semibold underline underline-offset-4">Go to the admin</Link>
  </Form>
);
export const ChangePasswordForm = () => (
  <Form action={changePassword} clearOnSuccess>
    <Password id="pw-current" label="Current password" name="current" auto="current-password" />
    <Password id="pw-new" label="New password" name="password" auto="new-password" hint="At least 10 characters." />
    <Password id="pw-repeat" label="New password again" name="repeat" auto="new-password" />
    <SubmitButton busy="Changing" className="justify-self-start">Change password</SubmitButton>
  </Form>
);
export const ChangeEmailForm = () => (
  <Form action={changeEmail} clearOnSuccess>
    <Email id="em-new" label="New email" />
    <Password id="em-current" label="Current password" name="current" auto="current-password" />
    <SubmitButton busy="Sending" className="justify-self-start">Send confirmation links</SubmitButton>
  </Form>
);
