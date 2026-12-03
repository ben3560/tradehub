
import { createDecipheriv } from "crypto";
import { NextRequest, NextResponse } from "next/server";


export async function POST(request: NextRequest) {
  const encryptionKey = process.env.TOKEN_ENCRYPTION_KEY;
  const encryptedSession = request.cookies.get("deriv_session")?.value;

  if (!encryptionKey || !encryptedSession) {
    return NextResponse.json(
      { error: "Connect your Deriv account first." },
      { status: 401 }
    );
  }

  try {
    const body = await request.json();

    const proposalId = body.proposalId;
    const maxPrice = Number(body.maxPrice);

    if (
      typeof proposalId !== "string" ||
      !/^[\w-]{32,128}$/.test(proposalId) ||
      !Number.isFinite(maxPrice) ||
      maxPrice <= 0 ||
      maxPrice > 10000
    ) {
      return NextResponse.json(
        { error: "Invalid proposal or purchase price." },
        { status: 400 }
      );
    }

    const key = Buffer.from(encryptionKey, "base64");

    if (key.length !== 32) {
      throw new Error("Invalid encryption configuration.");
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

    // Retrieve the user's Deriv accounts.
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
      return NextResponse.json(
        { error: "Unable to retrieve Deriv accounts." },
        { status: accountsResponse.status }
      );
    }

    const accountsResult = await accountsResponse.json();

    // This route deliberately selects demo accounts only.
    const demoAccounts = accountsResult.data?.filter(
      (account: { account_id: string; account_type: string }) =>
        account.account_type === "demo"
    );

    if (!demoAccounts || demoAccounts.length === 0) {
      return NextResponse.json(
        { error: "No Deriv demo account is available." },
        { status: 403 }
      );
    }

    // Use the first available demo account for this initial version.
    const demoAccount = demoAccounts[0];

    // Request a fresh authenticated WebSocket URL.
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
      return NextResponse.json(
        { error: "Unable to authenticate the demo trading connection." },
        { status: otpResponse.status }
      );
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

    // Connect to the authenticated demo WebSocket.
    const tradeResult = await new Promise((resolve, reject) => {
      const ws = new WebSocket(wsUrl);
      let settled = false;

      const finish = (
        callback: () => void
      ) => {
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
          reject(new Error("Demo purchase request timed out."))
        );
      }, 15000);

      ws.addEventListener("open", () => {
        ws.send(
          JSON.stringify({
            buy: proposalId,
            price: maxPrice,
            req_id: 501,
          })
        );
      });

      ws.addEventListener("message", (event) => {
        try {
          const message = JSON.parse(String(event.data));

          if (message.req_id !== 501) return;

          if (message.error) {
            finish(() =>
              reject(
                new Error(
                  message.error.message || "Deriv rejected the purchase."
                )
              )
            );
            return;
          }

          if (message.buy) {
            finish(() => resolve(message.buy));
          }
        } catch {
          finish(() =>
            reject(new Error("Invalid Deriv purchase response."))
          );
        }
      });

      ws.addEventListener("error", () => {
        finish(() =>
          reject(new Error("Demo trading connection failed."))
        );
      });

      ws.addEventListener("close", () => {
        if (!settled) {
          finish(() =>
            reject(new Error("Demo trading connection closed unexpectedly."))
          );
        }
      });
    });

    return NextResponse.json(
      {
        success: true,
        account_type: "demo",
        trade: tradeResult,
      },
      {
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  } catch (error) {
    console.error(
      "Deriv demo trade error:",
      error instanceof Error ? error.message : "Unknown error"
    );

    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Unable to execute demo trade.",
      },
      { status: 500 }
    );
  }
}
