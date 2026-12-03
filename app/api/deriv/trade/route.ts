
import { createDecipheriv } from "crypto";
import { NextRequest, NextResponse } from "next/server";

const ALLOWED_MARKETS = [
  "R_75",
  "R_100",
  "BOOM500",
  "CRASH500",
];

const ALLOWED_DURATIONS = [1, 2, 5, 10, 15];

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

    const amount = Number(body.amount);
    const maxPrice = Number(body.maxPrice);
    const duration = Number(body.duration);
    const symbol = body.symbol;
    const contractType = body.contractType;

    if (
      !Number.isFinite(amount) ||
      amount < 0.35 ||
      amount > 10000 ||
      !Number.isFinite(maxPrice) ||
      maxPrice <= 0 ||
      maxPrice > 10000 ||
      !ALLOWED_DURATIONS.includes(duration) ||
      !ALLOWED_MARKETS.includes(symbol) ||
      !["CALL", "PUT"].includes(contractType)
    ) {
      return NextResponse.json(
        { error: "Invalid demo trade parameters." },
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
      decipher.update(Buffer.from(encryptedEncoded, "base64url")),
      decipher.final(),
    ]).toString("utf8");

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

    const demoAccounts = accountsResult.data?.filter(
      (account: { account_id: string; account_type: string }) =>
        account.account_type === "demo"
    );

    if (!demoAccounts?.length) {
      return NextResponse.json(
        { error: "No Deriv demo account is available." },
        { status: 403 }
      );
    }

    const demoAccount = demoAccounts[0];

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

    const tradeResult = await new Promise((resolve, reject) => {
      const ws = new WebSocket(wsUrl);

      let settled = false;
      let phase: "proposal" | "buy" = "proposal";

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
          reject(new Error("Demo trading request timed out."))
        );
      }, 20000);

      ws.addEventListener("open", () => {
        ws.send(
          JSON.stringify({
            proposal: 1,
            amount,
            basis: "stake",
            contract_type: contractType,
            currency: "USD",
            duration,
            duration_unit: "m",
            underlying_symbol: symbol,
            req_id: 501,
          })
        );
      });

      ws.addEventListener("message", (event) => {
        try {
          const message = JSON.parse(String(event.data));

          if (message.error) {
            finish(() =>
              reject(
                new Error(
                  message.error.message || "Deriv rejected the request."
                )
              )
            );
            return;
          }

          if (phase === "proposal" && message.req_id === 501) {
            const proposal = message.proposal;

            if (
              !proposal?.id ||
              !Number.isFinite(Number(proposal.ask_price))
            ) {
              finish(() =>
                reject(new Error("Deriv returned an invalid proposal."))
              );
              return;
            }

            const currentPrice = Number(proposal.ask_price);

            if (currentPrice > maxPrice) {
              finish(() =>
                reject(
                  new Error(
                    `The price has changed. New price: $${currentPrice.toFixed(2)}. Please request a fresh quote.`
                  )
                )
              );
              return;
            }

            phase = "buy";

            ws.send(
              JSON.stringify({
                buy: String(proposal.id),
                price: maxPrice,
                req_id: 502,
              })
            );

            return;
          }

          if (phase === "buy" && message.req_id === 502) {
            if (!message.buy) {
              finish(() =>
                reject(new Error("Deriv did not confirm the purchase."))
              );
              return;
            }

            finish(() => resolve(message.buy));
          }
        } catch {
          finish(() =>
            reject(new Error("Unable to process Deriv's response."))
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
