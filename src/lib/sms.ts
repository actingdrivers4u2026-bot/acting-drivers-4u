// THE ONLY FILE TO EDIT when the SMS provider is ready.
// Send `text` to the 10-digit Indian `mobile` and throw an Error if the provider says it failed.
// Keep the provider key in an environment variable (see .env.example), never in the code.
//
// Example shape for a provider with a simple HTTPS API (names differ per provider):
//   const res = await fetch("https://PROVIDER/api/send", {
//     method: "POST",
//     headers: { authkey: process.env.SMS_API_KEY!, "Content-Type": "application/json" },
//     body: JSON.stringify({ template_id: process.env.SMS_TEMPLATE_ID, mobile: "91" + mobile, otp: ... }),
//   });
//   if (!res.ok) throw new Error("SMS failed " + res.status);
// India needs a DLT-approved template, and the OTP text must match it exactly.

export async function sendSms(_mobile: string, _text: string): Promise<void> {
  throw new Error("SMS_NOT_CONFIGURED");
}
