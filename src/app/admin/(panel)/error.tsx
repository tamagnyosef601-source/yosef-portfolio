"use client";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return <><h1 className="text-3xl">This page did not load</h1><p className="mt-3 text-soft">The database did not answer. Nothing you saved is lost.</p><button type="button" className="btn btn-main mt-6" onClick={reset}>Try again</button></>;
}
