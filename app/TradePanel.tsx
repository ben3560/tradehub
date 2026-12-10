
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

type TradePanelProps = {
  selectedMarketSymbol?: string;
  onSelectedMarketChange?: (symbol: string) => void;
};

export default function TradePanel({
  selectedMarketSymbol,
  onSelectedMarketChange,
}: TradePanelProps) {
  const [localSymbol, setLocalSymbol] = useState("R_75");

  const symbol = selectedMarketSymbol ?? localSymbol;

  function changeSymbol(value: string) {
    setLocalSymbol(value);
    onSelectedMarketChange?.(value);
    resetQuote();
  }

  const [stake, setStake] = useState("10");
  const [duration, setDuration] = useState("5");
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

    if (!Number.isFinite(amount) || amount < 0.35) {
      setError("Enter a valid trade amount. Minimum stake is $0.35.");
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
          finish(() =>
            reject(new Error("Quote request timed out. Try again."))
          );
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
                reject(
                  new Error(
                    message.error.message || "Deriv rejected the quote."
                  )
                )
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
                finish(() =>
                  reject(new Error("Deriv returned an incomplete quote."))
                );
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
            finish(() =>
              reject(new Error("Unable to read Deriv's response."))
            );
          }
        };

        ws.onerror = () => {
          finish(() =>
            reject(new Error("Could not connect to Deriv. Try again."))
          );
        };

        ws.onclose = () => {
          if (!settled) {
            finish(() =>
              reject(new Error("Deriv connection closed unexpectedly."))
            );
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

  const selectedMarket = MARKETS.find(
    (market) => market.symbol === symbol
  );

  return (
    <section className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#101722] shadow-2xl shadow-black/20">
      <div className="border-b border-white/[0.07] bg-gradient-to-r from-[#172331] to-[#101722] p-5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-[#00D68F] shadow-[0_0_10px_#00D68F]" />
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-gray-400">
                Execution terminal
              </p>
            </div>

            <h3 className="mt-2 text-xl font-bold tracking-tight text-white">
              Trade Ticket
            </h3>

            <p className="mt-1 text-xs text-gray-400">
              Configure and execute your trade
            </p>
          </div>

          <span className="rounded-lg border border-[#00D68F]/20 bg-[#00D68F]/10 px-3 py-2 text-[10px] font-extrabold tracking-widest text-[#00D68F]">
            DEMO
          </span>
        </div>
      </div>

      <div className="space-y-5 p-5">
        <div>
          <div className="mb-2 flex items-center justify-between">
            <label className="text-xs font-semibold text-gray-400">
              Trading market
            </label>
            <span className="text-[10px] uppercase tracking-wider text-gray-600">
              Deriv
            </span>
          </div>

          <select
            value={symbol}
            onChange={(e) => changeSymbol(e.target.value)}
            className="w-full rounded-xl border border-white/[0.09] bg-[#0a111b] px-4 py-3.5 text-sm font-semibold text-white outline-none transition focus:border-[#00D68F]/60"
          >
            {MARKETS.map((market) => (
              <option key={market.symbol} value={market.symbol}>
                {market.label}
              </option>
            ))}
          </select>

          <p className="mt-2 text-[10px] text-gray-500">
            {selectedMarket?.symbol ?? symbol} · Synthetic market
          </p>
        </div>

        <div>
          <label className="mb-2 block text-xs font-semibold text-gray-400">
            Investment amount
          </label>

          <div className="flex items-center rounded-xl border border-white/[0.09] bg-[#0a111b] px-4 transition focus-within:border-[#00D68F]/60">
            <span className="text-sm font-semibold text-gray-500">$</span>
            <input
              type="number"
              min="0.35"
              step="0.01"
              value={stake}
              onChange={(e) => {
                setStake(e.target.value);
                resetQuote();
              }}
              className="w-full bg-transparent px-3 py-4 text-lg font-bold text-white outline-none"
              placeholder="10.00"
            />
            <span className="text-[10px] font-bold tracking-wider text-gray-600">
              USD
            </span>
          </div>

          <div className="mt-2 flex gap-2">
            {["1", "5", "10", "25"].map((amount) => (
              <button
                key={amount}
                type="button"
                onClick={() => {
                  setStake(amount);
                  resetQuote();
                }}
                className={`flex-1 rounded-lg border py-2 text-xs font-semibold transition ${
                  stake === amount
                    ? "border-[#00D68F]/40 bg-[#00D68F]/10 text-[#00D68F]"
                    : "border-white/[0.07] bg-white/[0.02] text-gray-400 hover:border-white/20 hover:text-white"
                }`}
              >
                ${amount}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="mb-2 block text-xs font-semibold text-gray-400">
            Contract duration
          </label>

          <select
            value={duration}
            onChange={(e) => {
              setDuration(e.target.value);
              resetQuote();
            }}
            className="w-full rounded-xl border border-white/[0.09] bg-[#0a111b] px-4 py-3.5 text-sm font-semibold text-white outline-none transition focus:border-[#00D68F]/60"
          >
            <option value="1">1 minute</option>
            <option value="2">2 minutes</option>
            <option value="5">5 minutes</option>
            <option value="10">10 minutes</option>
            <option value="15">15 minutes</option>
          </select>
        </div>

        <div>
          <div className="mb-2 flex items-center justify-between">
            <label className="text-xs font-semibold text-gray-400">
              Market direction
            </label>
            <span className="text-[10px] text-gray-600">
              Select one
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => {
                setDirection("CALL");
                resetQuote();
              }}
              className={`group rounded-xl border p-4 text-left transition ${
                direction === "CALL"
                  ? "border-[#00D68F]/60 bg-[#00D68F]/10 shadow-[0_0_20px_rgba(0,214,143,0.06)]"
                  : "border-white/[0.08] bg-[#0a111b] hover:border-[#00D68F]/40"
              }`}
            >
              <span className="flex items-center justify-between">
                <span className="text-2xl font-bold text-[#00D68F]">↑</span>
                {direction === "CALL" && (
                  <span className="h-2 w-2 rounded-full bg-[#00D68F]" />
                )}
              </span>
              <span className="mt-2 block text-sm font-extrabold tracking-wider text-[#00D68F]">
                RISE
              </span>
              <span className="mt-1 block text-[10px] text-gray-500">
                Price goes up
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setDirection("PUT");
                resetQuote();
              }}
              className={`group rounded-xl border p-4 text-left transition ${
                direction === "PUT"
                  ? "border-red-500/60 bg-red-500/10 shadow-[0_0_20px_rgba(239,68,68,0.06)]"
                  : "border-white/[0.08] bg-[#0a111b] hover:border-red-500/40"
              }`}
            >
              <span className="flex items-center justify-between">
                <span className="text-2xl font-bold text-red-400">↓</span>
                {direction === "PUT" && (
                  <span className="h-2 w-2 rounded-full bg-red-400" />
                )}
              </span>
              <span className="mt-2 block text-sm font-extrabold tracking-wider text-red-400">
                FALL
              </span>
              <span className="mt-1 block text-[10px] text-gray-500">
                Price goes down
              </span>
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={getQuote}
          disabled={loading || placingTrade}
          className="w-full rounded-xl bg-gradient-to-r from-[#00D68F] to-[#00B97D] p-4 text-sm font-extrabold tracking-wide text-[#04130e] shadow-lg shadow-[#00D68F]/10 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {loading ? "Connecting to Deriv..." : "Get Live Trade Quote"}
        </button>

        {error && (
          <div className="rounded-xl border border-red-500/20 bg-red-500/[0.07] p-3 text-sm text-red-400">
            {error}
          </div>
        )}

        {quote && (
          <div className="overflow-hidden rounded-xl border border-[#00D68F]/20 bg-[#0a111b]">
            <div className="border-b border-white/[0.07] px-4 py-3">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold uppercase tracking-wider text-[#00D68F]">
                  Deriv proposal
                </p>
                <span className="rounded-md bg-[#00D68F]/10 px-2 py-1 text-[9px] font-bold text-[#00D68F]">
                  LIVE QUOTE
                </span>
              </div>
            </div>

            <div className="space-y-3 p-4">
              <div className="flex items-center justify-between text-sm">
                <span className="text-gray-400">Purchase price</span>
                <span className="font-bold tabular-nums text-white">
                  ${quote.ask_price.toFixed(2)}
                </span>
              </div>

              <div className="flex items-center justify-between text-sm">
                <span className="text-gray-400">Potential payout</span>
                <span className="font-bold tabular-nums text-white">
                  ${quote.payout.toFixed(2)}
                </span>
              </div>

              <div className="my-2 border-t border-white/[0.07]" />

              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-gray-300">
                  Potential profit
                </span>
                <span className="text-lg font-extrabold tabular-nums text-[#00D68F]">
                  ${potentialProfit!.toFixed(2)}
                </span>
              </div>

              <p className="pt-1 text-[10px] leading-relaxed text-gray-500">
                This is a price proposal, not a placed trade. Payouts are not
                guaranteed and the final purchase price may be subject to
                market conditions.
              </p>
            </div>

            {!tradeReceipt && (
              <div className="border-t border-white/[0.07] p-4">
                {confirmPurchase && (
                  <div className="mb-3 rounded-lg border border-yellow-500/20 bg-yellow-500/[0.07] p-3 text-xs leading-relaxed text-yellow-300">
                    Please confirm: you are about to purchase this demo
                    contract for ${quote.ask_price.toFixed(2)}. This submits
                    an actual trade to your Deriv demo account.
                  </div>
                )}

                <button
                  type="button"
                  onClick={placeDemoTrade}
                  disabled={placingTrade}
                  className="w-full rounded-xl bg-[#00D68F] p-4 text-sm font-extrabold text-[#04130e] transition hover:bg-[#00bd7d] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {placingTrade
                    ? "Submitting demo trade..."
                    : confirmPurchase
                      ? `Confirm Demo Purchase · $${quote.ask_price.toFixed(2)}`
                      : "Place Demo Trade"}
                </button>

                {confirmPurchase && (
                  <button
                    type="button"
                    onClick={() => setConfirmPurchase(false)}
                    disabled={placingTrade}
                    className="mt-2 w-full rounded-xl border border-white/[0.09] p-3 text-xs font-semibold text-gray-400 transition hover:bg-white/[0.04] hover:text-white"
                  >
                    Cancel purchase
                  </button>
                )}
              </div>
            )}

            {success && (
              <div className="border-t border-[#00D68F]/20 bg-[#00D68F]/[0.06] p-4 text-sm text-[#00D68F]">
                <p className="font-bold">{success}</p>

                {tradeReceipt?.contract_id && (
                  <p className="mt-2 text-xs">
                    Contract ID: {tradeReceipt.contract_id}
                  </p>
                )}

                {tradeReceipt?.transaction_id && (
                  <p className="mt-1 text-xs">
                    Transaction ID: {tradeReceipt.transaction_id}
                  </p>
                )}

                {typeof tradeReceipt?.buy_price === "number" && (
                  <p className="mt-1 text-xs">
                    Purchase price: ${tradeReceipt.buy_price.toFixed(2)}
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        <div className="flex items-center justify-center gap-2 border-t border-white/[0.06] pt-4">
          <span className="h-1.5 w-1.5 rounded-full bg-[#00D68F]" />
          <p className="text-[10px] text-gray-500">
            Demo account only · Purchase confirmation required
          </p>
        </div>
      </div>
    </section>
  );
}
