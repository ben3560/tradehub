
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "../../../lib/supabase-server";
import { decryptDerivSession } from "../../../lib/deriv-session";

function validDate(value: string) {
  if (/^\d{1,10}$/.test(value)) {
    return Number(value) > 0;
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const date = new Date(`${value}T00:00:00.000Z`);

  return (
    !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value
  );
}

function dateValue(value: string) {
  if (/^\d{1,10}$/.test(value)) {
    return Number(value);
  }

  return Math.floor(
    new Date(`${value}T00:00:00.000Z`).getTime() / 1000
  );
}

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

  const encryptedSession =
    request.cookies.get("deriv_session")?.value;

  if (!encryptedSession) {
    return NextResponse.json(
      { error: "Deriv is not connected." },
      { status: 401 }
    );
  }

  const params = request.nextUrl.searchParams;

  const requestedLimit = Number(params.get("limit") ?? 50);
  const requestedOffset = Number(params.get("offset") ?? 0);

  if (
    !Number.isInteger(requestedLimit) ||
    requestedLimit < 1 ||
    requestedLimit > 500 ||
    !Number.isInteger(requestedOffset) ||
    requestedOffset < 0
  ) {
    return NextResponse.json(
      { error: "Invalid history pagination parameters." },
      { status: 400 }
    );
  }

  const dateFrom = params.get("date_from");
  const dateTo = params.get("date_to");

  if (
    (dateFrom && !validDate(dateFrom)) ||
    (dateTo && !validDate(dateTo))
  ) {
    return NextResponse.json(
      { error: "Invalid history date filter." },
      { status: 400 }
    );
  }

  if (
    dateFrom &&
    dateTo &&
    dateValue(dateFrom) > dateValue(dateTo) + (
      /^\d{4}-\d{2}-\d{2}$/.test(dateTo) ? 86399 : 0
    )
  ) {
    return NextResponse.json(
      { error: "The start date must not be after the end date." },
      { status: 400 }
    );
  }

  const requestedContractType =
    params.get("contract_type");

  if (
    requestedContractType &&
    !["CALL", "PUT"].includes(requestedContractType)
  ) {
    return NextResponse.json(
      { error: "Invalid contract type filter." },
      { status: 400 }
    );
  }

  const sort = params.get("sort") ?? "DESC";

  if (sort !== "ASC" && sort !== "DESC") {
    return NextResponse.json(
      { error: "Invalid history sort direction." },
      { status: 400 }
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
      (account: {
        account_id: string;
        account_type: string;
      }) => account.account_type === "demo"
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
      throw new Error(
        "Unable to authenticate history connection."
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

    const history = await new Promise<any>((resolve, reject) => {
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
          reject(new Error("History request timed out."))
        );
      }, 15000);

      ws.addEventListener("open", () => {
        const historyRequest: Record<string, unknown> = {
          profit_table: 1,
          description: 1,
          limit: requestedLimit,
          offset: requestedOffset,
          sort,
          req_id: 1,
        };

        if (dateFrom) {
          historyRequest.date_from = dateFrom;
        }

        if (dateTo) {
          historyRequest.date_to = dateTo;
        }

        if (requestedContractType) {
          historyRequest.contract_type = [
            requestedContractType,
          ];
        }

        ws.send(JSON.stringify(historyRequest));
      });

      ws.addEventListener("message", (event) => {
        try {
          const message = JSON.parse(String(event.data));

          if (message.error) {
            finish(() =>
              reject(
                new Error("Deriv history request failed.")
              )
            );
            return;
          }

          if (message.msg_type === "profit_table") {
            finish(() =>
              resolve(message.profit_table)
            );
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
            reject(
              new Error(
                "History connection closed unexpectedly."
              )
            )
          );
        }
      });
    });

    const transactions = Array.isArray(history?.transactions)
      ? history.transactions
      : [];

    return NextResponse.json(
      {
        account_type: "demo",
        history,
        pagination: {
          limit: requestedLimit,
          offset: requestedOffset,
          returned: transactions.length,
          hasMore: transactions.length === requestedLimit,
        },
        filters: {
          date_from: dateFrom,
          date_to: dateTo,
          contract_type: requestedContractType,
          sort,
        },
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
      error instanceof Error
        ? error.message
        : "Unknown error"
    );

    return NextResponse.json(
      {
        error: "Unable to retrieve trading history.",
      },
      { status: 500 }
    );
  }
}
