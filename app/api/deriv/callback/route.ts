
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "../../../lib/supabase-server";
import { encryptDerivSession } from "../../../lib/deriv-session";

export async function GET(request: NextRequest) {
  const appId = process.env.DERIV_APP_ID;
  const redirectUri = process.env.DERIV_REDIRECT_URI;
  const baseUrl = request.nextUrl.origin;

  const responseError = (message: string, status: number) =>
    NextResponse.json({ error: message }, { status });

  const clearOAuthCookies = (response: NextResponse) => {
    response.cookies.delete("deriv_oauth_state");
    response.cookies.delete("deriv_code_verifier");
    return response;
  };

  if (!appId || !redirectUri || !process.env.TOKEN_ENCRYPTION_KEY) {
    return responseError("Deriv configuration is incomplete.", 500);
  }

  const supabase = await createClient();

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return clearOAuthCookies(
      NextResponse.redirect(new URL("/login?error=authentication_required", baseUrl))
    );
  }

  const authorizationError = request.nextUrl.searchParams.get("error");

  if (authorizationError) {
    return clearOAuthCookies(
      NextResponse.redirect(new URL("/?deriv=cancelled", baseUrl))
    );
  }

  const code = request.nextUrl.searchParams.get("code");
  const returnedState = request.nextUrl.searchParams.get("state");
  const savedState = request.cookies.get("deriv_oauth_state")?.value;
  const verifier = request.cookies.get("deriv_code_verifier")?.value;

  if (
    !code ||
    !returnedState ||
    !savedState ||
    returnedState !== savedState ||
    !verifier
  ) {
    return clearOAuthCookies(
      responseError("Deriv authorization could not be verified.", 400)
    );
  }

  try {
    const tokenResponse = await fetch(
      "https://auth.deriv.com/oauth2/token",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: new URLSearchParams({
          grant_type: "authorization_code",
          client_id: appId,
          code,
          code_verifier: verifier,
          redirect_uri: redirectUri,
        }),
        cache: "no-store",
      }
    );

    if (!tokenResponse.ok) {
      return clearOAuthCookies(
        responseError("Deriv token exchange failed. Please try again.", 502)
      );
    }

    const tokenData = await tokenResponse.json();

    if (
      typeof tokenData.access_token !== "string" ||
      !tokenData.access_token ||
      typeof tokenData.expires_in !== "number" ||
      !Number.isFinite(tokenData.expires_in) ||
      tokenData.expires_in <= 0
    ) {
      return clearOAuthCookies(
        responseError("Deriv returned an invalid token response.", 502)
      );
    }

    const encryptedSession = encryptDerivSession(
      tokenData.access_token,
      user.id
    );

    const response = NextResponse.redirect(
      new URL("/?deriv=connected", baseUrl)
    );

    response.cookies.set("deriv_session", encryptedSession, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/api/deriv",
      maxAge: Math.min(
        Math.floor(tokenData.expires_in),
        2592000
      ),
    });

    return clearOAuthCookies(response);
  } catch {
    return clearOAuthCookies(
      responseError("Unable to complete Deriv authorization.", 500)
    );
  }
}
