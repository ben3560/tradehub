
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
      { error: "Deriv is not connected." },
      { status: 401 }
    );
  }

  try {
    const accessToken = decryptDerivSession(
      encryptedSession,
      user.id
    );

    const accountsResponse = await fetch(
      "https://api.derivws.com/trading/v1/options/accounts",
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
        cache: "no-store",
      }
    );

    if (!accountsResponse.ok) {
      throw new Error("Unable to retrieve Deriv accounts.");
    }

    const accountsResult = await accountsResponse.json();

    const demoAccount = accountsResult.data?.find(
      (account: { account_id: string; account_type: string }) =>
        account.account_type === "demo"
    );

    if (!demoAccount) {
      throw new Error("No demo account found.");
    }

    const otpResponse = await fetch(
      `https://api.derivws.com/trading/v1/options/accounts/${encodeURIComponent(
        demoAccount.account_id
      )}/otp`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
        cache: "no-store",
      }
    );

    if (!otpResponse.ok) {
      throw new Error("Unable to authenticate history connection.");
    }

    const otpResult = await otpResponse.json();
    const wsUrl = otpResult.data?.url;

    if (
      typeof wsUrl !== "string" ||
      !wsUrl.startsWith(
        "wss://api.derivws.com/trading/v1/options/ws/demo?"
      )
    ) {
      throw new Error("Invalid demo WebSocket URL.");
    }

    const history = await new Promise((resolve, reject) => {
      const ws = new WebSocket(wsUrl);
      let settled = false;

      const finish = (callback: () => void) => {
        if (settled) return;

        settled = true;
        clearTimeout(timeout);
        callback();

        if (ws.readyState === WebSocket.OPEN) {
          ws.close();
        }
      };

      const timeout = setTimeout(() => {
        finish(() =>
          reject(new Error("History request timed out."))
        );
      }, 12000);

      ws.addEventListener("open", () => {
        ws.send(
          JSON.stringify({
            profit_table: 1,
            description: 1,
            limit: 50,
            sort: "DESC",
            req_id: 1,
          })
        );
      });

      ws.addEventListener("message", (event) => {
        try {
          const message = JSON.parse(String(event.data));

          if (message.error) {
            finish(() =>
              reject(new Error("Deriv history request failed."))
            );
            return;
          }

          if (message.msg_type === "profit_table") {
            finish(() => resolve(message.profit_table));
          }
        } catch {
          finish(() =>
            reject(new Error("Invalid history response."))
          );
        }
      });

      ws.addEventListener("error", () => {
        finish(() =>
          reject(new Error("History connection failed."))
        );
      });

      ws.addEventListener("close", () => {
        if (!settled) {
          finish(() =>
            reject(new Error("History connection closed unexpectedly."))
          );
        }
      });
    });

    return NextResponse.json(
      {
        account_type: "demo",
        history,
      },
      {
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  } catch (error) {
    console.error(
      "Deriv history error:",
      error instanceof Error ? error.message : "Unknown error"
    );

    return NextResponse.json(
      { error: "Unable to retrieve trading history." },
      { status: 500 }
    );
  }
}
