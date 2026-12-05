
"use client";

import { useState } from "react";
import MarketVolatility from "./MarketVolatility";
import MarketComparison from "./MarketComparison";

type RiskManagementProps = {
  balance: string | null;
  currency: string;
  accountStatus: string;
};

type DerivQuote = {
  proposalId: string;
  market: string;
  contractType: string;
  duration: number;
  currency: string;
  stake: number;
  payout: number;
  potentialProfit: number;
  quoteTime: string;
  accountType: string;
};

export default function RiskManagement({
  balance,
  currency,
  accountStatus,
}: RiskManagementProps) {
  const [stake, setStake] = useState("1");
  const [market, setMarket] = useState("R_75");
  const [direction, setDirection] = useState("CALL");
  const [duration, setDuration] = useState("1");

  const [quote, setQuote] = useState<DerivQuote | null>(null);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [quoteError, setQuoteError] = useState("");

  const accountBalance = Number(balance ?? 0);
  const stakeAmount = Number(stake);

  const validStake =
    Number.isFinite(stakeAmount) &&
    stakeAmount >= 0.35 &&
    stakeAmount <= 10000;

  const stakePercentage =
    accountBalance > 0 && validStake
      ? (stakeAmount / accountBalance) * 100
      : 0;

  const money = (value: number, code = currency) =>
    new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: code || "USD",
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(value);

  async function requestQuote() {
    setQuote(null);
    setQuoteError("");

    if (!validStake) {
      setQuoteError("Enter a stake between $0.35 and $10,000.");
      return;
    }

    setQuoteLoading(true);

    try {
      const response = await fetch("/api/deriv/quote", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        cache: "no-store",
        body: JSON.stringify({
          amount: stakeAmount,
          symbol: market,
          contractType: direction,
          duration: Number(duration),
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.error || "Unable to retrieve a Deriv quote."
        );
      }

      if (!result.quote) {
        throw new Error("Deriv did not return a valid quote.");
      }

      setQuote(result.quote);
    } catch (error) {
      setQuoteError(
        error instanceof Error
          ? error.message
          : "Something went wrong while requesting the quote."
      );
    } finally {
      setQuoteLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-2xl font-bold">
          Risk Analysis Centre
        </h3>
        <p className="mt-2 text-gray-400">
          Analyse your potential trading exposure before entering
          the market.
        </p>
      </div>

      <div className="grid gap-5 md:grid-cols-3">
        <div className="rounded-xl border border-gray-800 bg-[#111827] p-5">
          <p className="text-sm text-gray-400">
            Connected Account Balance
          </p>
          <h3 className="mt-3 text-2xl font-bold">
            {balance !== null ? money(accountBalance) : "—"}
          </h3>
          <p className="mt-2 text-xs text-gray-500">
            {accountStatus}
          </p>
        </div>

        <div className="rounded-xl border border-gray-800 bg-[#111827] p-5">
          <p className="text-sm text-gray-400">
            Stake as % of Balance
          </p>
          <h3 className="mt-3 text-2xl font-bold text-emerald-400">
            {balance !== null && accountBalance > 0 && validStake
              ? `${stakePercentage.toFixed(2)}%`
              : "—"}
          </h3>
        </div>

        <div className="rounded-xl border border-gray-800 bg-[#111827] p-5">
          <p className="text-sm text-gray-400">
            Potential Loss
          </p>
          <h3 className="mt-3 text-2xl font-bold text-red-400">
            {validStake ? money(stakeAmount) : "—"}
          </h3>
          <p className="mt-2 text-xs text-gray-500">
            Assumes the full stake is lost.
          </p>
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <div className="rounded-xl border border-gray-800 bg-[#111827] p-6">
          <h4 className="text-lg font-semibold">
            Stake & Risk Calculator
          </h4>

          <label className="mt-6 block text-sm text-gray-400">
            Market
          </label>
          <select
            value={market}
            onChange={(event) => {
              setMarket(event.target.value);
              setQuote(null);
              setQuoteError("");
            }}
            className="mt-2 w-full rounded-lg border border-gray-700 bg-[#080d18] p-3 text-white"
          >
            <option value="R_75">Volatility 75 Index</option>
            <option value="R_100">Volatility 100 Index</option>
            <option value="BOOM500">Boom 500 Index</option>
            <option value="CRASH500">Crash 500 Index</option>
          </select>

          <label className="mt-5 block text-sm text-gray-400">
            Trade Direction
          </label>
          <select
            value={direction}
            onChange={(event) => {
              setDirection(event.target.value);
              setQuote(null);
              setQuoteError("");
            }}
            className="mt-2 w-full rounded-lg border border-gray-700 bg-[#080d18] p-3 text-white"
          >
            <option value="CALL">CALL</option>
            <option value="PUT">PUT</option>
          </select>

          <label className="mt-5 block text-sm text-gray-400">
            Duration
          </label>
          <select
            value={duration}
            onChange={(event) => {
              setDuration(event.target.value);
              setQuote(null);
              setQuoteError("");
            }}
            className="mt-2 w-full rounded-lg border border-gray-700 bg-[#080d18] p-3 text-white"
          >
            <option value="1">1 minute</option>
            <option value="2">2 minutes</option>
            <option value="5">5 minutes</option>
            <option value="10">10 minutes</option>
            <option value="15">15 minutes</option>
          </select>

          <label className="mt-5 block text-sm text-gray-400">
            Proposed Stake ({currency})
          </label>
          <input
            type="number"
            min="0.35"
            max="10000"
            step="0.01"
            value={stake}
            onChange={(event) => {
              setStake(event.target.value);
              setQuote(null);
              setQuoteError("");
            }}
            className="mt-2 w-full rounded-lg border border-gray-700 bg-[#080d18] p-3 text-white outline-none focus:border-emerald-500"
          />

          <div className="mt-6">
            <p className="text-sm text-gray-400">
              Stake percentage of account balance
            </p>
            <div className="mt-3 h-3 overflow-hidden rounded-full bg-gray-800">
              <div
                className="h-full rounded-full bg-emerald-500"
                style={{
                  width: `${Math.min(stakePercentage, 100)}%`,
                }}
              />
            </div>
            <p className="mt-2 text-sm text-gray-400">
              {balance !== null && accountBalance > 0 && validStake
                ? `${stakePercentage.toFixed(2)}% of your balance`
                : "Connect an account to calculate your balance percentage."}
            </p>
          </div>

          <button
            onClick={requestQuote}
            disabled={quoteLoading || !validStake}
            className="mt-6 w-full rounded-lg bg-emerald-500 py-3 font-semibold text-black transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {quoteLoading ? "Requesting live quote..." : "Get Live Deriv Quote"}
          </button>

          {quoteError && (
            <p className="mt-4 text-sm text-red-400">
              {quoteError}
            </p>
          )}
        </div>

        <div className="rounded-xl border border-gray-800 bg-[#111827] p-6">
          <h4 className="text-lg font-semibold">
            Live Risk-to-Reward Analysis
          </h4>

          {!quote ? (
            <div className="mt-8 rounded-lg border border-dashed border-gray-700 p-6 text-center">
              <p className="font-medium text-gray-300">
                No live quote yet
              </p>
              <p className="mt-2 text-sm text-gray-500">
                Select your market, direction, duration and stake,
                then request a quote from Deriv.
              </p>
            </div>
          ) : (
            <div className="mt-6 space-y-5">
              <div>
                <p className="text-sm text-gray-400">
                  Quoted stake
                </p>
                <h3 className="mt-1 text-2xl font-bold">
                  {money(quote.stake, quote.currency)}
                </h3>
              </div>

              <div>
                <p className="text-sm text-gray-400">
                  Actual potential total payout
                </p>
                <h3 className="mt-1 text-2xl font-bold">
                  {money(quote.payout, quote.currency)}
                </h3>
              </div>

              <div>
                <p className="text-sm text-gray-400">
                  Potential profit
                </p>
                <h3 className="mt-1 text-2xl font-bold text-emerald-400">
                  {money(quote.potentialProfit, quote.currency)}
                </h3>
              </div>

              <div className="rounded-lg bg-[#080d18] p-4 text-sm">
                <p className="text-gray-400">
                  {quote.market} · {quote.contractType} · {quote.duration} minute(s)
                </p>
                <p className="mt-2 text-xs text-gray-500">
                  Quote received: {new Date(quote.quoteTime).toLocaleString()}
                </p>
                <p className="mt-2 text-xs text-gray-500">
                  Demo account quote. This is an estimate, not a trade.
                  Quotes can change or expire.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>

      <MarketVolatility />
      <MarketComparison />
      <div className="rounded-xl border border-gray-800 bg-[#111827] p-5">
        <h4 className="font-semibold">
          Your Trading. Your Decisions.
        </h4>
        <p className="mt-2 text-sm text-gray-400">
          F4FX MARKETS provides analytical tools and risk
          information. Traders remain responsible for their
          trading decisions.
        </p>
      </div>
    </div>
  );
}
