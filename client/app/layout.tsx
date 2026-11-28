import { Geist, Geist_Mono, Roboto, Noto_Sans } from "next/font/google"
import type { Metadata } from "next"
import { ClerkProvider } from "@clerk/nextjs";
import { AppShell } from "@/components/app-shell";
import { ConvexClientProvider } from "@/components/convex-client-provider";
import { StoreUserOnSignIn } from "@/components/store-user-on-sign-in";
import { Toaster } from "@/components/ui/sonner";

import "./globals.css"
import { ThemeProvider } from "@/components/theme-provider"
import { cn } from "@/lib/utils";

const notoSansHeading = Noto_Sans({ subsets: [ 'latin' ], variable: '--font-heading' });

const roboto = Roboto({ subsets: [ 'latin' ], variable: '--font-sans' })

const fontMono = Geist_Mono({
  subsets: [ "latin" ],
  variable: "--font-mono",
})

export const metadata: Metadata = {
  title: "LendLoop",
  description: "A neighborhood tool-lending board.",
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={cn("antialiased", fontMono.variable, "font-sans", roboto.variable, notoSansHeading.variable)}
    >
      <body>
        <ThemeProvider>
          <ClerkProvider>
            <ConvexClientProvider>
              <StoreUserOnSignIn />
              <AppShell>{children}</AppShell>
              <Toaster richColors position="top-center" />
            </ConvexClientProvider>
          </ClerkProvider>
        </ThemeProvider>
      </body>
    </html>
  )
}
