import { ChangeEmailForm, ChangePasswordForm } from "@/components/admin/auth-forms";
import { requireAdmin } from "@/lib/auth";

export default async function AccountPage() {
  const { user } = await requireAdmin();
  return (
    <>
      <h1 className="text-3xl sm:text-4xl">Account</h1>
      <div className="mt-6 grid items-start gap-5 lg:grid-cols-2">
        <section className="panel"><h2 className="mb-5 text-xl">Password</h2><ChangePasswordForm /></section>
        <section className="panel">
          <h2 className="text-xl">Email</h2>
          <p className="mb-5 mt-1 text-soft">You log in as <strong className="text-text [overflow-wrap:anywhere]">{user.email}</strong></p>
          {user.new_email && <p className="mb-5 font-semibold">Waiting for you to confirm {user.new_email}. Open the links in both inboxes.</p>}
          <ChangeEmailForm />
        </section>
      </div>
    </>
  );
}
