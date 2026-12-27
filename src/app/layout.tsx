import type { Metadata, Viewport } from "next";
import "./globals.css";
import type { ReactNode } from "react";
import { getAppConfig } from "@/lib/config";
import { AppProvider } from "@/components/AppProvider";

export const metadata: Metadata = {
  title: "ActingDrivers4U",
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
  const { pricing, dicts, languages, places, districts, cars, areas } = await getAppConfig();
  return (
    <html lang="en">
      <body>
        <AppProvider cfg={pricing} dicts={dicts} languages={languages} places={places} districts={districts} cars={cars} areas={areas}>
          {children}
        </AppProvider>
      </body>
    </html>
  );
}
