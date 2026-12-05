
import { NextResponse } from "next/server";
import { createClient } from "../../../lib/supabase-server";

export async function POST() {
  const supabase = await createClient();

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    return NextResponse.json(
      { error: "Please sign in first." },
      { status: 401 }
    );
  }

  const response = NextResponse.json({
    success: true,
    message: "Deriv session disconnected.",
  });

  const cookieOptions = {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/api/deriv",
    maxAge: 0,
    expires: new Date(0),
  };

  response.cookies.set("deriv_session", "", cookieOptions);
  response.cookies.set("deriv_oauth_state", "", cookieOptions);
  response.cookies.set("deriv_code_verifier", "", cookieOptions);

  return response;
}
