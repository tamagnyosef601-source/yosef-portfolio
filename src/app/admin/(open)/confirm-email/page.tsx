import Link from "next/link";
import { ConfirmEmailForm } from "@/components/admin/auth-forms";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };
export default async function Page({ searchParams }: Props) {
  const p = await searchParams;
  const token = typeof p.token_hash === "string" ? p.token_hash : "";

  return (
    <>
      <h1 className="text-4xl">Confirm your new email</h1>
      {token ? <ConfirmEmailForm token={token} /> : (
        <p className="text-soft">This link is incomplete or has expired. <Link className="font-semibold text-text underline underline-offset-4" href="/admin/account">Ask for a new one</Link>.</p>
      )}
    </>
  );
}
