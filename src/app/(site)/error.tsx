"use client";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <div className="shell py-20">
      <h1 className="text-4xl">This page did not load</h1>
      <p className="mt-4 text-lg text-soft">The connection to the video library dropped. Try once more.</p>
      <button type="button" className="btn btn-main mt-6" onClick={reset}>Try again</button>
    </div>
  );
}
