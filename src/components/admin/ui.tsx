"use client";
import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { Close } from "../icons";

type Ask = { title: string; body: string; confirm: string };
type Ui = { toast: (message: string, bad?: boolean) => void; ask: (a: Ask) => Promise<boolean> };
const Ctx = createContext<Ui | null>(null);
export const useUi = () => useContext(Ctx)!;

/** Saved messages and "are you sure" questions, shared by the whole admin. */
export function UiProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<{ id: number; message: string; bad?: boolean }[]>([]);
  const [question, setQuestion] = useState<Ask | null>(null);
  const answer = useRef<(yes: boolean) => void>(undefined);
  const dialog = useRef<HTMLDialogElement>(null);
  const next = useRef(1);

  const drop = useCallback((id: number) => setToasts((t) => t.filter((x) => x.id !== id)), []);
  const toast = useCallback((message: string, bad?: boolean) => {
    const id = next.current++;
    setToasts((t) => [...t.filter((x) => x.bad && bad).slice(-1), { id, message, bad }]);
    setTimeout(() => drop(id), bad ? 9000 : 3500);
  }, [drop]);
  const ask = useCallback((a: Ask) => new Promise<boolean>((resolve) => {
    answer.current = resolve;
    setQuestion(a);
    dialog.current?.showModal();
  }), []);
  const close = (yes: boolean) => { answer.current?.(yes); answer.current = undefined; dialog.current?.close(); };

  return (
    <Ctx.Provider value={{ toast, ask }}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-3 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-50 grid justify-items-center gap-2 md:bottom-5">
        {toasts.map((t) => (
          <div key={t.id} role={t.bad ? "alert" : undefined}
            className="pointer-events-auto flex max-w-lg items-center gap-2 rounded-2xl bg-text py-2 pl-5 pr-2 font-semibold text-page">
            <span>{t.message}</span>
            <button type="button" aria-label="Dismiss" onClick={() => drop(t.id)} className="grid size-9 place-items-center rounded-full"><Close width={16} height={16} /></button>
          </div>
        ))}
      </div>
      <dialog ref={dialog} onCancel={(e) => { e.preventDefault(); close(false); }} aria-labelledby="ask-title"
        className="m-auto w-[min(28rem,calc(100vw-2rem))] rounded-2xl bg-raised p-6 text-text backdrop:bg-black/70">
        {question && (
          <>
            <h2 id="ask-title" className="text-xl">{question.title}</h2>
            <p className="mt-2 text-soft">{question.body}</p>
            <div className="mt-6 flex flex-wrap justify-end gap-3">
              <button type="button" className="btn" autoFocus onClick={() => close(false)}>Cancel</button>
              <button type="button" className="btn border-bad text-bad" onClick={() => close(true)}>{question.confirm}</button>
            </div>
          </>
        )}
      </dialog>
    </Ctx.Provider>
  );
}

export function SubmitButton({ children, busy, className = "" }: { children: ReactNode; busy: string; className?: string }) {
  const { pending } = useFormStatus();
  return <button type="submit" disabled={pending} className={`btn btn-main ${className}`}>{pending ? busy : children}</button>;
}

export function Field({ id, label, hint, error, children }: { id: string; label: string; hint?: string; error?: string; children: ReactNode }) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {children}
      {hint && <p id={`${id}-hint`} className="field-hint">{hint}</p>}
      {error && <p id={`${id}-error`} className="field-error" role="alert">{error}</p>}
    </div>
  );
}
