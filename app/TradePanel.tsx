
"use client";

import { useState } from "react";

const MARKETS = [
  { label: "Volatility 75", symbol: "R_75" },
  { label: "Volatility 100", symbol: "R_100" },
  { label: "Boom 500", symbol: "BOOM500" },
  { label: "Crash 500", symbol: "CRASH500" },
];

type Quote = {
  id: string;
  ask_price: number;
  payout: number;
};

type TradeReceipt = {
  contract_id?: string | number;
  transaction_id?: string | number;
  buy_price?: number;
  longcode?: string;
};

export default function TradePanel() {
  const [stake, setStake] = useState("10");
  const [duration, setDuration] = useState("5");
  const [symbol, setSymbol] = useState("R_75");
  const [direction, setDirection] = useState<"CALL" | "PUT" | null>(null);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [loading, setLoading] = useState(false);
  const [placingTrade, setPlacingTrade] = useState(false);
  const [confirmPurchase, setConfirmPurchase] = useState(false);
  const [tradeReceipt, setTradeReceipt] = useState<TradeReceipt | null>(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  function resetQuote() {
    setQuote(null);
    setConfirmPurchase(false);
    setTradeReceipt(null);
    setError("");
    setSuccess("");
  }

  async function getQuote() {
    const amount = Number(stake);

    if (!Number.isFinite(amount) || amount <= 0) {
      setError("Enter a valid trade amount.");
      return;
    }

    if (!direction) {
      setError("Please select Rise or Fall.");
      return;
    }

    setLoading(true);
    setError("");
    setSuccess("");
    setQuote(null);
    setConfirmPurchase(false);
    setTradeReceipt(null);

    let ws: WebSocket | null = null;
    let timeout: ReturnType<typeof setTimeout> | undefined;

    try {
      const result = await new Promise<Quote>((resolve, reject) => {
        ws = new WebSocket(
          "wss://api.derivws.com/trading/v1/options/ws/public"
        );

        let settled = false;

        const finish = (callback: () => void) => {
          if (settled) return;
          settled = true;
          if (timeout) clearTimeout(timeout);
          callback();
          ws?.close();
        };

        timeout = setTimeout(() => {
          finish(() => reject(new Error("Quote request timed out. Try again.")));
        }, 12000);

        ws.onopen = () => {
          ws?.send(
            JSON.stringify({
              proposal: 1,
              amount,
              basis: "stake",
              contract_type: direction,
              currency: "USD",
              duration: Number(duration),
              duration_unit: "m",
              underlying_symbol: symbol,
              req_id: 101,
            })
          );
        };

        ws.onmessage = (event) => {
          try {
            const message = JSON.parse(String(event.data));

            if (message.req_id !== 101) return;

            if (message.error) {
              finish(() =>
                reject(new Error(message.error.message || "Deriv rejected the quote."))
              );
              return;
            }

            if (message.proposal) {
              const proposal = message.proposal;

              if (
                !proposal.id ||
                !Number.isFinite(Number(proposal.ask_price)) ||
                !Number.isFinite(Number(proposal.payout))
              ) {
                finish(() => reject(new Error("Deriv returned an incomplete quote.")));
                return;
              }

              finish(() =>
                resolve({
                  id: String(proposal.id),
                  ask_price: Number(proposal.ask_price),
                  payout: Number(proposal.payout),
                })
              );
            }
          } catch {
            finish(() => reject(new Error("Unable to read Deriv's response.")));
          }
        };

        ws.onerror = () => {
          finish(() => reject(new Error("Could not connect to Deriv. Try again.")));
        };

        ws.onclose = () => {
          if (!settled) {
            finish(() => reject(new Error("Deriv connection closed unexpectedly.")));
          }
        };
      });

      setQuote(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to get quote.");
    } finally {
      setLoading(false);
    }
  }

  async function placeDemoTrade() {
    if (!quote || placingTrade) return;

    if (!confirmPurchase) {
      setConfirmPurchase(true);
      return;
    }

    setPlacingTrade(true);
    setError("");
    setSuccess("");

    try {
      const response = await fetch("/api/deriv/trade", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
  amount: Number(stake),
  maxPrice: quote.ask_price,
  duration: Number(duration),
  symbol,
  contractType: direction,
}),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.error || "Unable to place demo trade.");
      }

      setTradeReceipt(result.trade);
      setSuccess("Your demo trade was successfully placed.");
      setConfirmPurchase(false);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to place demo trade."
      );
    } finally {
      setPlacingTrade(false);
    }
  }

  const potentialProfit = quote
    ? quote.payout - quote.ask_price
    : null;

  return (
    <div className="rounded-xl border border-gray-800 bg-[#111827] p-5">
      <div className="mb-5 flex items-center justify-between">
        <div>
          <h3 className="text-lg font-semibold text-white">
            Trade Controls
          </h3>
          <p className="mt-1 text-xs text-gray-400">
            Live Deriv price proposals
          </p>
        </div>

        <span className="rounded-md bg-[#00D68F]/10 px-3 py-1 text-xs font-bold text-[#00D68F]">
          DEMO
        </span>
      </div>

      <div className="mb-5">
        <label className="mb-2 block text-sm text-gray-400">
          Market
        </label>

        <select
          value={symbol}
          onChange={(e) => {
            setSymbol(e.target.value);
            resetQuote();
          }}
          className="w-full rounded-lg border border-gray-700 bg-[#0b1220] p-3 text-white outline-none"
        >
          {MARKETS.map((market) => (
            <option key={market.symbol} value={market.symbol}>
              {market.label}
            </option>
          ))}
        </select>
      </div>

      <div className="mb-5">
        <label className="mb-2 block text-sm text-gray-400">
          Trade Amount (USD)
        </label>

        <div className="flex items-center rounded-lg border border-gray-700 bg-[#0b1220] px-3">
          <span className="text-gray-400">$</span>
          <input
            type="number"
            min="0.35"
            step="0.01"
            value={stake}
            onChange={(e) => {
              setStake(e.target.value);
              resetQuote();
            }}
            className="w-full bg-transparent p-3 text-white outline-none"
          />
        </div>
      </div>

      <div className="mb-5">
        <label className="mb-2 block text-sm text-gray-400">
          Contract Duration
        </label>

        <select
          value={duration}
          onChange={(e) => {
            setDuration(e.target.value);
            resetQuote();
          }}
          className="w-full rounded-lg border border-gray-700 bg-[#0b1220] p-3 text-white outline-none"
        >
          <option value="1">1 minute</option>
          <option value="2">2 minutes</option>
          <option value="5">5 minutes</option>
          <option value="10">10 minutes</option>
          <option value="15">15 minutes</option>
        </select>
      </div>

      <div className="mb-5">
        <label className="mb-2 block text-sm text-gray-400">
          Trade Direction
        </label>

        <div className="grid grid-cols-2 gap-3">
          <button
            onClick={() => {
              setDirection("CALL");
              resetQuote();
            }}
            className={`rounded-lg border p-4 font-bold transition ${
              direction === "CALL"
                ? "border-[#00D68F] bg-[#00D68F]/15 text-[#00D68F]"
                : "border-gray-700 bg-[#0b1220] text-gray-300 hover:border-[#00D68F]"
            }`}
          >
            <span className="block text-xl">↑</span>
            RISE
          </button>

          <button
            onClick={() => {
              setDirection("PUT");
              resetQuote();
            }}
            className={`rounded-lg border p-4 font-bold transition ${
              direction === "PUT"
                ? "border-red-500 bg-red-500/10 text-red-400"
                : "border-gray-700 bg-[#0b1220] text-gray-300 hover:border-red-500"
            }`}
          >
            <span className="block text-xl">↓</span>
            FALL
          </button>
        </div>
      </div>

      <button
        onClick={getQuote}
        disabled={loading || placingTrade}
        className="w-full rounded-lg bg-[#00D68F] p-4 font-bold text-[#06111b] transition hover:bg-[#00bd7d] disabled:cursor-not-allowed disabled:opacity-50"
      >
        {loading ? "Getting Deriv Quote..." : "Get Live Quote"}
      </button>

      {error && (
        <p className="mt-4 rounded-lg bg-red-500/10 p-3 text-sm text-red-400">
          {error}
        </p>
      )}

      {quote && (
        <div className="mt-5 rounded-lg border border-[#00D68F]/30 bg-[#0b1220] p-4">
          <p className="mb-4 font-semibold text-[#00D68F]">
            Deriv Quote Received
          </p>

          <div className="flex justify-between text-sm">
            <span className="text-gray-400">Stake</span>
            <span className="text-white">
              ${quote.ask_price.toFixed(2)}
            </span>
          </div>

          <div className="mt-3 flex justify-between text-sm">
            <span className="text-gray-400">Potential Payout</span>
            <span className="font-semibold text-white">
              ${quote.payout.toFixed(2)}
            </span>
          </div>

          <div className="mt-3 flex justify-between text-sm">
            <span className="text-gray-400">Potential Profit</span>
            <span className="font-semibold text-[#00D68F]">
              ${potentialProfit!.toFixed(2)}
            </span>
          </div>

          <p className="mt-4 text-xs text-gray-500">
            This is a price proposal, not a placed trade. Payouts are
            not guaranteed.
          </p>

          {!tradeReceipt && (
            <div className="mt-5">
              {confirmPurchase && (
                <p className="mb-3 rounded-lg border border-yellow-500/30 bg-yellow-500/10 p-3 text-sm text-yellow-300">
                  Confirm that you want to place this demo trade for $
                  {quote.ask_price.toFixed(2)}. This will submit an actual
                  purchase to your Deriv demo account.
                </p>
              )}

              <button
                onClick={placeDemoTrade}
                disabled={placingTrade}
                className="w-full rounded-lg bg-[#00D68F] p-4 font-bold text-[#06111b] transition hover:bg-[#00bd7d] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {placingTrade
                  ? "Submitting Demo Trade..."
                  : confirmPurchase
                    ? `Confirm Demo Purchase — $${quote.ask_price.toFixed(2)}`
                    : "Place Demo Trade"}
              </button>

              {confirmPurchase && (
                <button
                  onClick={() => setConfirmPurchase(false)}
                  disabled={placingTrade}
                  className="mt-2 w-full rounded-lg border border-gray-700 p-3 text-sm text-gray-300 hover:bg-gray-800"
                >
                  Cancel
                </button>
              )}
            </div>
          )}

          {success && (
            <div className="mt-4 rounded-lg border border-[#00D68F]/30 bg-[#00D68F]/10 p-3 text-sm text-[#00D68F]">
              <p className="font-semibold">{success}</p>

              {tradeReceipt?.contract_id && (
                <p className="mt-2">
                  Contract ID: {tradeReceipt.contract_id}
                </p>
              )}

              {tradeReceipt?.transaction_id && (
                <p className="mt-1">
                  Transaction ID: {tradeReceipt.transaction_id}
                </p>
              )}

              {typeof tradeReceipt?.buy_price === "number" && (
                <p className="mt-1">
                  Purchase price: ${tradeReceipt.buy_price.toFixed(2)}
                </p>
              )}
            </div>
          )}
        </div>
      )}

      <p className="mt-4 text-center text-xs text-gray-500">
        Demo account only · Every purchase requires confirmation
      </p>
    </div>
  );
}
