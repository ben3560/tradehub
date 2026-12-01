
import {
  createDecipheriv,
} from "crypto";
import { NextRequest, NextResponse } from "next/server";

export async function GET(request: NextRequest) {
  const encryptionKey = process.env.TOKEN_ENCRYPTION_KEY;
  const encryptedSession =
    request.cookies.get("deriv_session")?.value;

  if (!encryptionKey || !encryptedSession) {
    return NextResponse.json(
      { error: "Deriv is not connected. Please connect your account." },
      { status: 401 }
    );
  }

  try {
    const key = Buffer.from(encryptionKey, "base64");

    if (key.length !== 32) {
      throw new Error("Invalid encryption key.");
    }

    const [ivEncoded, tagEncoded, encryptedEncoded] =
      encryptedSession.split(".");

    if (!ivEncoded || !tagEncoded || !encryptedEncoded) {
      throw new Error("Invalid session format.");
    }

    const decipher = createDecipheriv(
      "aes-256-gcm",
      key,
      Buffer.from(ivEncoded, "base64url")
    );

    decipher.setAuthTag(Buffer.from(tagEncoded, "base64url"));

    const accessToken = Buffer.concat([
      decipher.update(
        Buffer.from(encryptedEncoded, "base64url")
      ),
      decipher.final(),
    ]).toString("utf8");

    const accountResponse = await fetch(
      "https://api.derivws.com/trading/v1/options/accounts",
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
        cache: "no-store",
      }
    );

    const accountData = await accountResponse.json();

    if (!accountResponse.ok) {
      return NextResponse.json(
        {
          error: "Unable to retrieve Deriv accounts.",
          status: accountResponse.status,
        },
        { status: accountResponse.status }
      );
    }

    return NextResponse.json(accountData, {
      headers: {
        "Cache-Control": "no-store",
      },
    });
  } catch {
    return NextResponse.json(
      { error: "Unable to verify the Deriv session." },
      { status: 401 }
    );
  }
}
