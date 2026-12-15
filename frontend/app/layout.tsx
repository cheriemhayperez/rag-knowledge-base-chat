import type { Metadata } from "next";
import { Inter } from "next/font/google";
import { Auth0Provider } from "@auth0/nextjs-auth0/client";
import { AppAccessGate, MembershipProvider } from "@/features/auth";
import { APP_NAME } from "@/lib/config";
import { auth0 } from "@/lib/auth0";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  title: APP_NAME,
  description:
    "Upload documentation and chat with an AI assistant grounded in your knowledge base.",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const session = await auth0.getSession();

  return (
    <html lang="en">
      <body className={`${inter.variable} ${inter.className}`}>
        <Auth0Provider user={session?.user}>
          <MembershipProvider>
            <AppAccessGate>{children}</AppAccessGate>
          </MembershipProvider>
        </Auth0Provider>
      </body>
    </html>
  );
}
