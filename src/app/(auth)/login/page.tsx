import { AuthForm } from "@/components/auth-form";
import { googleEnabled } from "@/lib/auth";

export const metadata = { title: "Log in" };

const OAUTH_ERRORS: Record<string, string> = {
  google: "Google sign-in failed. Please try again.",
};

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { error } = await searchParams;
  return (
    <AuthForm
      mode="login"
      googleEnabled={googleEnabled()}
      oauthError={typeof error === "string" ? OAUTH_ERRORS[error] : undefined}
    />
  );
}
