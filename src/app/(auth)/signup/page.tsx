import { AuthForm } from "@/components/auth-form";
import { googleEnabled } from "@/lib/auth";

export const metadata = { title: "Sign up" };

export default function SignupPage() {
  return <AuthForm mode="signup" googleEnabled={googleEnabled()} />;
}
