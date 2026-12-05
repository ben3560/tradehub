
import { createHash, randomBytes } from "crypto";
import { NextResponse } from "next/server";
import { createClient } from "../../../lib/supabase-server";

export async function GET() {
  const supabase = await createClient();

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json(
      { error: "Please sign in to F4FX MARKETS before connecting Deriv." },
      { status: 401 }
    );
  }

  const appId = process.env.DERIV_APP_ID;
  const redirectUri = process.env.DERIV_REDIRECT_URI;

  if (!appId || !redirectUri) {
    return NextResponse.json(
      { error: "Deriv configuration is missing." },
      { status: 500 }
    );
  }

  const state = randomBytes(32).toString("hex");
  const verifier = randomBytes(32).toString("base64url");

  const challenge = createHash("sha256")
    .update(verifier)
    .digest("base64url");

  const params = new URLSearchParams({
    response_type: "code",
    client_id: appId,
    redirect_uri: redirectUri,
    scope: "trade account_manage",
    state,
    code_challenge: challenge,
    code_challenge_method: "S256",
  });

  const response = NextResponse.redirect(
    `https://auth.deriv.com/oauth2/auth?${params.toString()}`
  );

  response.cookies.set("deriv_oauth_state", state, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/api/deriv",
    maxAge: 600,
  });

  response.cookies.set("deriv_code_verifier", verifier, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/api/deriv",
    maxAge: 600,
  });

  return response;
}
