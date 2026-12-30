import type { Metadata, Viewport } from "next";
import "./globals.css";
import type { ReactNode } from "react";
import { getAppConfig } from "@/lib/config";
import { AppProvider } from "@/components/AppProvider";
import Splash from "@/components/Splash";
import { SPLASH_SCRIPT } from "@/lib/splash";

export const metadata: Metadata = {
  title: "Acting Drivers 4U",
  description: "Hire a driver for your own car. Your car in safe hands.",
  manifest: "/manifest.webmanifest",
  icons: { icon: "/icon.svg" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0f4c43",
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const { pricing, dicts, languages, places, districts, cars } = await getAppConfig();
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <script dangerouslySetInnerHTML={{ __html: SPLASH_SCRIPT }} />
        <AppProvider cfg={pricing} dicts={dicts} languages={languages} places={places} districts={districts} cars={cars}>
          <Splash />
          {children}
        </AppProvider>
      </body>
    </html>
  );
}
