import type { CapacitorConfig } from "@capacitor/cli";

// The app loads the deployed Next.js site, so API routes and server rendering keep working.
// Set CAP_SERVER_URL to your https URL (for example the Vercel deployment) before `npx cap sync`.
const url = process.env.CAP_SERVER_URL;

const config: CapacitorConfig = {
  appId: "in.actingdrivers4u.app",
  appName: "Acting Drivers 4U",
  webDir: "public",
  // shown while the page is still loading: the same colour as the opening screen
  backgroundColor: "#0f4c43",
  plugins: { PushNotifications: { presentationOptions: ["badge", "sound", "alert"] } },
  server: url ? { url, cleartext: url.startsWith("http://") /* only for testing against a computer on the same Wi-Fi */ } : undefined,
};

export default config;
