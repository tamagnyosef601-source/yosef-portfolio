import Link from "next/link";
import { ResetForm } from "@/components/admin/auth-forms";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };
export default async function Page({ searchParams }: Props) {
  const p = await searchParams;
  const token = typeof p.token_hash === "string" ? p.token_hash : "";
  const code = typeof p.code === "string" ? p.code : "";
  return (
    <>
      <h1 className="text-4xl">Set a new password</h1>
      {token || code ? <ResetForm token={token} code={code} /> : (
        <p className="text-soft">This link is incomplete or has expired. <Link className="font-semibold text-text underline underline-offset-4" href="/admin/forgot">Ask for a new one</Link>.</p>
      )}
    </>
  );
}
