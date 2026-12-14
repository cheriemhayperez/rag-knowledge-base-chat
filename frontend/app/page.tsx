import { redirect } from "next/navigation";

/**
 * `/auth/after-login`. This is a backup redirect.
 */
export default function HomePage() {
  redirect("/documents");
}
