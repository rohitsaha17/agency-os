import { redirect } from "next/navigation";
import { SetPasswordForm } from "@/components/auth/SetPasswordForm";

/**
 * Landing page for the link in a forgot-password email. The token is not
 * checked here (that would let this page probe token validity); POST
 * /api/auth/reset-password validates and consumes it on submit.
 */
export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;
  if (!token) redirect("/forgot-password");
  return <SetPasswordForm token={token} mode="reset" />;
}
