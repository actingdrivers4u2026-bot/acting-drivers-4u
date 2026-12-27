import type { NextConfig } from "next";

const config: NextConfig = {
  reactStrictMode: true,
  // Lets a phone on the same Wi-Fi open the development server. Has no effect on the live site.
  allowedDevOrigins: ["192.168.*.*"],
};

export default config;
