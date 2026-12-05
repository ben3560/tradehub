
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
    const duration = Number(body.duration);
    const symbol = body.symbol;
    const contractType = body.contractType;

    if (
      !Number.isFinite(amount) ||
      amount < 0.35 ||
      amount > 10000 ||
      !ALLOWED_DURATIONS.includes(duration) ||
      !ALLOWED_MARKETS.includes(symbol) ||
      !["CALL", "PUT"].includes(contractType)
    ) {
      return NextResponse.json(
        { error: "Invalid quote parameters." },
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
        { error: "Unable to authenticate the demo connection." },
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

    const quote = await new Promise((resolve, reject) => {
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
          reject(new Error("Deriv quote request timed out."))
        );
      }, 20000);

      ws.addEventListener("open", () => {
        ws.send(
          JSON.stringify({
            proposal: 1,
            amount,
            basis: "stake",
            contract_type: contractType,
            currency: demoAccount.currency,
            duration,
            duration_unit: "m",
            underlying_symbol: symbol,
            req_id: 601,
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
                  message.error.message || "Deriv rejected the quote."
                )
              )
            );
            return;
          }

          if (message.req_id !== 601) return;

          const proposal = message.proposal;

          if (
            !proposal?.id ||
            !Number.isFinite(Number(proposal.ask_price)) ||
            !Number.isFinite(Number(proposal.payout))
          ) {
            finish(() =>
              reject(new Error("Deriv returned an invalid quote."))
            );
            return;
          }

          const stake = Number(proposal.ask_price);
          const payout = Number(proposal.payout);

          finish(() =>
            resolve({
              proposalId: proposal.id,
              market: symbol,
              contractType,
              duration,
              currency: demoAccount.currency,
              stake,
              payout,
              potentialProfit: payout - stake,
              quoteTime: new Date().toISOString(),
              accountType: "demo",
            })
          );
        } catch {
          finish(() =>
            reject(new Error("Unable to process Deriv's quote."))
          );
        }
      });

      ws.addEventListener("error", () => {
        finish(() =>
          reject(new Error("Demo quote connection failed."))
        );
      });

      ws.addEventListener("close", () => {
        if (!settled) {
          finish(() =>
            reject(
              new Error("Demo quote connection closed unexpectedly.")
            )
          );
        }
      });
    });

    return NextResponse.json(
      {
        success: true,
        quote,
      },
      {
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  } catch (error) {
    console.error(
      "Deriv quote error:",
      error instanceof Error ? error.message : "Unknown error"
    );

    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Unable to retrieve Deriv quote.",
      },
      { status: 500 }
    );
  }
}
