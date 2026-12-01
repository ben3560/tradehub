
import { createDecipheriv } from "crypto";
import { NextRequest, NextResponse } from "next/server";

export async function GET(request: NextRequest) {
  const encryptionKey = process.env.TOKEN_ENCRYPTION_KEY;
  const encryptedSession =
    request.cookies.get("deriv_session")?.value;

  if (!encryptionKey || !encryptedSession) {
    return NextResponse.json(
      { error: "Deriv is not connected." },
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

    if (!wsUrl) {
      throw new Error("No WebSocket URL returned.");
    }

    const history = await new Promise((resolve, reject) => {
      const ws = new WebSocket(wsUrl);
      let settled = false;

      const timeout = setTimeout(() => {
        if (!settled) {
          settled = true;
          ws.close();
          reject(new Error("History request timed out."));
        }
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
            if (!settled) {
              settled = true;
              clearTimeout(timeout);
              ws.close();
              reject(new Error("Deriv history request failed."));
            }
            return;
          }

          if (message.msg_type === "profit_table") {
            if (!settled) {
              settled = true;
              clearTimeout(timeout);
              ws.close();
              resolve(message.profit_table);
            }
          }
        } catch {
          if (!settled) {
            settled = true;
            clearTimeout(timeout);
            ws.close();
            reject(new Error("Invalid history response."));
          }
        }
      });

      ws.addEventListener("error", () => {
        if (!settled) {
          settled = true;
          clearTimeout(timeout);
          ws.close();
          reject(new Error("History connection failed."));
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
