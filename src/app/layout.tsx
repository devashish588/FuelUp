import type { Metadata, Viewport } from "next";
import { ClerkProvider } from "@clerk/nextjs";
import "@fontsource-variable/archivo/standard.css";
import { LocalSessionBootstrap } from "@/components/session/local-session-bootstrap";
import { SwRegister } from "@/components/pwa/sw-register";
import { PwaUpdateBanner } from "@/components/pwa/pwa-update-banner";
import { ACCOUNTS_ENABLED } from "@/lib/auth/enabled";
import { THEME_SCRIPT } from "@/lib/theme-script";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "FuelUp: food and training in one place", template: "%s · FuelUp" },
  description: "Log food by barcode, search or a quick pour. Train with a plan. See what your body has done.",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, statusBarStyle: "default", title: "FuelUp" },
  icons: {
    icon: [
      { url: "/favicon.svg", type: "image/svg+xml" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
  themeColor: "#efe9ec",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const app = (
    <>
      <LocalSessionBootstrap />
      <SwRegister />
      <PwaUpdateBanner />
      {children}
    </>
  );
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body>
        {ACCOUNTS_ENABLED ? <Accounts>{app}</Accounts> : app}
      </body>
    </html>
  );
}

function Accounts({ children }: { children: React.ReactNode }) {
  return (
    <ClerkProvider
      appearance={{
        variables: {
          colorPrimary: "var(--brand)",
          colorBackground: "var(--panel)",
          colorForeground: "var(--ink)",
          colorMutedForeground: "var(--ink-2)",
          colorInput: "var(--panel)",
          colorInputForeground: "var(--ink)",
          colorNeutral: "var(--ink)",
          colorDanger: "var(--flare)",
          borderRadius: "12px",
          fontFamily: "var(--font-sans)",
        },
        elements: {
          rootBox: "!w-full",
          cardBox: "!w-full !shadow-none !border-0",
          card: "!bg-transparent !shadow-none !px-0",
          footer: "!bg-transparent",
          formButtonPrimary: "btn !text-[1rem] !normal-case",
          socialButtonsBlockButton: "!min-h-[48px]",
          formFieldInput: "!min-h-[48px] !text-[1rem]",
        },
      }}
    >
      {children}
    </ClerkProvider>
  );
}
