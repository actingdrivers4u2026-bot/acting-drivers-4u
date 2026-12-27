import type { CapacitorConfig } from "@capacitor/cli";

// The app loads the deployed Next.js site, so API routes and server rendering keep working.
// Set CAP_SERVER_URL to your https URL (for example the Vercel deployment) before `npx cap sync`.
const url = process.env.CAP_SERVER_URL;

const config: CapacitorConfig = {
  appId: "in.actingdrivers4u.app",
  appName: "ActingDrivers4U",
  webDir: "public",
  plugins: { PushNotifications: { presentationOptions: ["badge", "sound", "alert"] } },
  server: url ? { url, cleartext: url.startsWith("http://") /* only for testing against a computer on the same Wi-Fi */ } : undefined,
};

export default config;
