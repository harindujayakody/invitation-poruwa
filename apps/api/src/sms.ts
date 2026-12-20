// Sends the sign-in code. Until an SMS provider is chosen, codes go to the API log.
// shortcut: console only; plug in the provider (Notify.lk, Dialog, Twilio...) before the beta.
export async function sendOtp(phoneNumber: string, code: string) {
  if (process.env.NODE_ENV === 'production' && !process.env.ALLOW_CONSOLE_OTP) {
    throw new Error('No SMS provider configured');
  }
  console.log(`[otp] ${phoneNumber} -> ${code}`);
}
