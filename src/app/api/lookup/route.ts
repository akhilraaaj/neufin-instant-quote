// Screen 1a: find the connection in the (mock) IES registry and send an OTP.
// No connection details are revealed until the OTP is checked.
import { ies } from "@/lib/ies-adapter";
import { fail, ok } from "@/lib/http";

export async function POST(req: Request) {
  const { consumerNo, email } = await req.json();
  if (!consumerNo || !email) return fail(400, "Enter your consumer number and work email");

  const conn = ies.lookupConnection(String(consumerNo));
  if (!conn) return fail(404, "We couldn't find that Tata Power consumer number");

  return ok({ otpSentTo: conn.registeredMobile, demoOtp: "123456" });
}
