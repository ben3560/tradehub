
import {
  createCipheriv,
  randomBytes,
} from "crypto";
import { NextRequest, NextResponse } from "next/server";

export async function GET(request: NextRequest) {
  const appId = process.env.DERIV_APP_ID;
  const redirectUri = process.env.DERIV_REDIRECT_URI;
  const encryptionKey = process.env.TOKEN_ENCRYPTION_KEY;

  const baseUrl = request.nextUrl.origin;

  if (!appId || !redirectUri || !encryptionKey) {
    return NextResponse.json(
      { error: "Deriv configuration is incomplete." },
      { status: 500 }
    );
  }

  const key = Buffer.from(encryptionKey, "base64");

  if (key.length !== 32) {
    return NextResponse.json(
      { error: "Invalid encryption configuration." },
      { status: 500 }
    );
  }

  const error = request.nextUrl.searchParams.get("error");

  if (error) {
    const response = NextResponse.redirect(
      new URL("/?deriv=cancelled", baseUrl)
    );

    response.cookies.delete("deriv_oauth_state");
    response.cookies.delete("deriv_code_verifier");

    return response;
  }

  const code = request.nextUrl.searchParams.get("code");
  const returnedState = request.nextUrl.searchParams.get("state");

  const savedState =
    request.cookies.get("deriv_oauth_state")?.value;

  const verifier =
    request.cookies.get("deriv_code_verifier")?.value;

  if (
    !code ||
    !returnedState ||
    !savedState ||
    returnedState !== savedState ||
    !verifier
  ) {
    return NextResponse.json(
      { error: "Deriv authorization could not be verified." },
      { status: 400 }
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
      return NextResponse.json(
        { error: "Deriv token exchange failed. Please try again." },
        { status: 502 }
      );
    }

    const tokenData = await tokenResponse.json();

    if (
      typeof tokenData.access_token !== "string" ||
      typeof tokenData.expires_in !== "number"
    ) {
      return NextResponse.json(
        { error: "Deriv returned an invalid token response." },
        { status: 502 }
      );
    }

    // Encrypt the access token with AES-256-GCM.
    const iv = randomBytes(12);

    const cipher = createCipheriv(
      "aes-256-gcm",
      key,
      iv
    );

    const encrypted = Buffer.concat([
      cipher.update(tokenData.access_token, "utf8"),
      cipher.final(),
    ]);

    const tag = cipher.getAuthTag();

    const encryptedSession = [
      iv.toString("base64url"),
      tag.toString("base64url"),
      encrypted.toString("base64url"),
    ].join(".");

    const response = NextResponse.redirect(
      new URL("/?deriv=connected", baseUrl)
    );

    response.cookies.set("deriv_session", encryptedSession, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/api/deriv",
      maxAge: Math.min(tokenData.expires_in, 2592000),
    });

    response.cookies.delete("deriv_oauth_state");
    response.cookies.delete("deriv_code_verifier");

    return response;
  } catch {
    return NextResponse.json(
      { error: "Unable to complete Deriv authorization." },
      { status: 500 }
    );
  }
}
