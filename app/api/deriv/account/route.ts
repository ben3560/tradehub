
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "../../../lib/supabase-server";
import { decryptDerivSession } from "../../../lib/deriv-session";

export async function GET(request: NextRequest) {
  const supabase = await createClient();

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json(
      { error: "Please sign in to F4FX MARKETS." },
      { status: 401 }
    );
  }

  const encryptedSession = request.cookies.get("deriv_session")?.value;

  if (!encryptedSession) {
    return NextResponse.json(
      { error: "Deriv is not connected. Please connect your account." },
      { status: 401 }
    );
  }

  try {
    const accessToken = decryptDerivSession(
      encryptedSession,
      user.id
    );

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
      {
        error: "Unable to verify the Deriv session. Please reconnect your account.",
      },
      { status: 401 }
    );
  }
}
