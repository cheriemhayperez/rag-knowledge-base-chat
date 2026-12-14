import { redirect } from "next/navigation";

/** Auth0 Universal Login is `/auth/login`. */
export default function LegacySignInRedirectPage() {
  redirect("/auth/login");
}
