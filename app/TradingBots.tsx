
"use client";

import { useEffect, useRef, useState } from "react";
import { createClient } from "./lib/supabase";
import { analyseMarket, type TradeSignal } from "./strategyEngine";
import { createMarketFeed, type MarketFeedStatus } from "./marketFeed";

type Bot = {
  id: string;
  name: string;
  market: string;
  strategy: string;
  direction: "Both" | "CALL" | "PUT";
  stake: number;
  duration: number;
  maxTrades: number;
  tradesExecuted: number;
  status: "Stopped" | "Running" | "Paused";
  createdAt: string;
};

type DatabaseBot = {
  id: string;
  name: string;
  market: string;
  strategy: string;
  direction: "Both" | "CALL" | "PUT";
  stake: number | string;
  duration: number;
  max_trades: number;
  trades_executed: number;
  status: "Stopped" | "Running" | "Paused";
  created_at: string;
};

type DemoQuote = {
  proposalId: string;
  market: string;
  contractType: TradeSignal;
  duration: number;
  currency: string;
  stake: number;
  payout: number;
  potentialProfit: number;
  quoteTime: string;
  accountType: "demo";
};

type PendingApproval = {
  id: number;
  botId: string;
  botName: string;
  market: string;
  strategy: string;
  signal: "CALL" | "PUT";
  reason: string;
  stake: number;
  duration: number;
  createdAt: string;
  quote?: DemoQuote;
  error?: string;
};

const markets = [
  { label: "Volatility 75", value: "R_75" },
  { label: "Volatility 100", value: "R_100" },
  { label: "Boom 500", value: "BOOM500" },
  { label: "Crash 500", value: "CRASH500" },
];

const strategies = [
  "Moving Average Crossover",
  "RSI Reversal",
  "Trend Following",
  "Breakout Strategy",
  "Manual Signals",
];

function mapDatabaseBot(row: DatabaseBot): Bot {
  return {
    id: row.id,
    name: row.name,
    market: row.market,
    strategy: row.strategy,
    direction: row.direction,
    stake: Number(row.stake),
    duration: Number(row.duration),
    maxTrades: Number(row.max_trades),
    tradesExecuted: Number(row.trades_executed),
    // Never restart a bot automatically after a reload.
    status: "Stopped",
    createdAt: row.created_at,
  };
}

export default function TradingBots({
  onBotCountChange,
}: {
  onBotCountChange?: (count: number) => void;
}) {
  const [supabase] = useState(() => createClient());

  const [bots, setBots] = useState<Bot[]>([]);
  const [loadingBots, setLoadingBots] = useState(true);
  const [saving, setSaving] = useState(false);
  const [databaseError, setDatabaseError] = useState("");

  const [pendingApprovals, setPendingApprovals] = useState<
    PendingApproval[]
  >([]);

  const [showForm, setShowForm] = useState(false);

  const [name, setName] = useState("");
  const [market, setMarket] = useState("R_75");
  const [strategy, setStrategy] = useState(strategies[0]);
  const [direction, setDirection] = useState<"Both" | "CALL" | "PUT">(
    "Both"
  );
  const [stake, setStake] = useState("1");
  const [duration, setDuration] = useState("5");
  const [maxTrades, setMaxTrades] = useState("10");

  const [logs, setLogs] = useState<string[]>([
    "Bot Center initialized. Manual approval mode is active.",
    "Supabase storage is being connected.",
  ]);

  const [botSignals, setBotSignals] = useState<
    Record<
      string,
      {
        signal: TradeSignal;
        reason: string;
        status: MarketFeedStatus;
      }
    >
  >({});

  const [quoteLoading, setQuoteLoading] = useState<
    Record<number, boolean>
  >({});

  const [tradeLoading, setTradeLoading] = useState<
    Record<number, boolean>
  >({});

  const lastProcessedSignals = useRef<Record<string, string>>({});
  const pendingBotIds = useRef<Record<string, boolean>>({});
  const tradesInProgress = useRef<Record<string, boolean>>({});

  const addLog = (message: string) => {
    setLogs((previous) =>
      [
        `${new Date().toLocaleTimeString()} — ${message}`,
        ...previous,
      ].slice(0, 40)
    );
  };

  useEffect(() => {
    onBotCountChange?.(bots.length);
  }, [bots.length, onBotCountChange]);

  // Load this authenticated user's bots from Supabase.
  useEffect(() => {
    let mounted = true;

    async function loadBots() {
      setLoadingBots(true);
      setDatabaseError("");

      try {
        const { data, error } = await supabase
          .from("trading_bots")
          .select("*")
          .order("created_at", { ascending: false });

        if (error) {
          throw error;
        }

        if (!mounted) return;

        const rows = (data ?? []) as DatabaseBot[];
        const savedBots = rows.map(mapDatabaseBot);

        setBots(savedBots);

        // Reset previously running or paused bots in the database.
        // A page refresh must never restart market monitoring.
        const { error: resetError } = await supabase
          .from("trading_bots")
          .update({
            status: "Stopped",
            is_active: false,
            updated_at: new Date().toISOString(),
          })
          .neq("status", "Stopped");

        if (resetError) {
          addLog(
            `Warning: saved bot statuses could not be reset: ${resetError.message}`
          );
        }

        addLog(
          `${savedBots.length} saved bot(s) loaded from your account. All bots are stopped until you start them.`
        );
      } catch (error) {
        const message =
          error instanceof Error
            ? error.message
            : "Unable to load saved bots.";

        if (mounted) {
          setDatabaseError(message);
          addLog(`Database loading failed: ${message}`);
        }
      } finally {
        if (mounted) {
          setLoadingBots(false);
        }
      }
    }

    loadBots();

    return () => {
      mounted = false;
    };
  }, [supabase]);

  // Market feeds analyse completed candles only.
  // A detected signal creates an approval, never an automatic trade.
  useEffect(() => {
    const activeBots = bots.filter(
      (bot) =>
        bot.status === "Running" &&
        bot.tradesExecuted < bot.maxTrades
    );

    const feeds = activeBots.map((bot) => {
      setBotSignals((previous) => ({
        ...previous,
        [bot.id]: {
          signal: "NONE",
          reason: "Connecting to market...",
          status: "Connecting",
        },
      }));

      return createMarketFeed(bot.market, 60, {
        onCandles: (candles) => {
          const result = analyseMarket(candles, bot.strategy);
          const latestCandle = candles[candles.length - 1];

          setBotSignals((previous) => ({
            ...previous,
            [bot.id]: {
              signal: result.signal,
              reason: result.reason,
              status: previous[bot.id]?.status ?? "Connected",
            },
          }));

          if (
            result.signal === "NONE" ||
            !latestCandle?.epoch
          ) {
            return;
          }

          if (
            bot.direction !== "Both" &&
            bot.direction !== result.signal
          ) {
            return;
          }

          if (
            bot.tradesExecuted >= bot.maxTrades ||
            pendingBotIds.current[bot.id] ||
            tradesInProgress.current[bot.id]
          ) {
            return;
          }

          const signalKey = `${latestCandle.epoch}:${result.signal}`;

          if (
            lastProcessedSignals.current[bot.id] === signalKey
          ) {
            return;
          }

          lastProcessedSignals.current[bot.id] = signalKey;
          pendingBotIds.current[bot.id] = true;

          const approval: PendingApproval = {
            id: Date.now(),
            botId: bot.id,
            botName: bot.name,
            market: bot.market,
            strategy: bot.strategy,
            signal: result.signal,
            reason: result.reason,
            stake: bot.stake,
            duration: bot.duration,
            createdAt: new Date().toLocaleString(),
          };

          setPendingApprovals((previous) => [
            approval,
            ...previous,
          ]);

          addLog(
            `Bot "${bot.name}" detected ${result.signal}. Awaiting your approval.`
          );
        },

        onStatus: (status) => {
          setBotSignals((previous) => ({
            ...previous,
            [bot.id]: {
              signal: previous[bot.id]?.signal ?? "NONE",
              reason:
                previous[bot.id]?.reason ??
                "Waiting for market data.",
              status,
            },
          }));
        },

        onError: (message) => {
          setBotSignals((previous) => ({
            ...previous,
            [bot.id]: {
              signal: "NONE",
              reason: message,
              status: "Error",
            },
          }));
        },
      });
    });

    return () => {
      feeds.forEach((feed) => feed.disconnect());
    };
  }, [bots]);

  // Create and save a bot in Supabase.
  const createBot = async (
    event: React.FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();

    const stakeValue = Number(stake);
    const maxTradesValue = Number(maxTrades);
    const durationValue = Number(duration);

    if (
      !name.trim() ||
      !Number.isFinite(stakeValue) ||
      stakeValue < 0.35 ||
      stakeValue > 10000 ||
      !Number.isInteger(maxTradesValue) ||
      maxTradesValue < 1 ||
      maxTradesValue > 1000 ||
      ![1, 2, 5, 10, 15].includes(durationValue)
    ) {
      addLog("Bot creation failed: check the configuration values.");
      return;
    }

    setSaving(true);
    setDatabaseError("");

    try {
      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();

      if (userError || !user) {
        throw new Error(
          "Your session could not be verified. Please sign in again."
        );
      }

      const { data, error } = await supabase
        .from("trading_bots")
        .insert({
          user_id: user.id,
          name: name.trim(),
          market,
          strategy,
          direction,
          stake: stakeValue,
          duration: durationValue,
          max_trades: maxTradesValue,
          trades_executed: 0,
          status: "Stopped",
          is_active: false,
        })
        .select("*")
        .single();

      if (error) {
        throw error;
      }

      const newBot = mapDatabaseBot(data as DatabaseBot);

      setBots((previous) => [newBot, ...previous]);

      addLog(
        `Bot "${newBot.name}" saved successfully to your Supabase account.`
      );

      setName("");
      setStake("1");
      setMaxTrades("10");
      setShowForm(false);
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Unable to save the bot.";

      setDatabaseError(message);
      addLog(`Bot creation failed: ${message}`);
    } finally {
      setSaving(false);
    }
  };

  // Update bot status in Supabase before changing the interface.
  const updateBot = async (
    id: string,
    status: Bot["status"]
  ) => {
    const bot = bots.find((item) => item.id === id);

    if (!bot) return;

    if (
      status === "Running" &&
      bot.tradesExecuted >= bot.maxTrades
    ) {
      addLog("This bot has reached its maximum trade limit.");
      return;
    }

    try {
      const { error } = await supabase
        .from("trading_bots")
        .update({
          status,
          is_active: status === "Running",
          updated_at: new Date().toISOString(),
        })
        .eq("id", id);

      if (error) throw error;

      setBots((previous) =>
        previous.map((item) =>
          item.id === id ? { ...item, status } : item
        )
      );

      if (status !== "Running") {
        setPendingApprovals((previous) =>
          previous.filter((item) => item.botId !== id)
        );

        delete pendingBotIds.current[id];
      }

      addLog(`Bot "${bot.name}" changed to ${status}.`);
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Unable to update this bot.";

      setDatabaseError(message);
      addLog(`Bot status update failed: ${message}`);
    }
  };

  // Delete the saved bot and its pending signals.
  const deleteBot = async (id: string) => {
    const bot = bots.find((item) => item.id === id);

    if (!bot) return;

    if (
      tradesInProgress.current[id]
    ) {
      addLog(
        `Cannot delete "${bot.name}" while a demo trade is being submitted.`
      );
      return;
    }

    try {
      const { error } = await supabase
        .from("trading_bots")
        .delete()
        .eq("id", id);

      if (error) throw error;

      setBots((previous) =>
        previous.filter((item) => item.id !== id)
      );

      setPendingApprovals((previous) =>
        previous.filter((item) => item.botId !== id)
      );

      delete pendingBotIds.current[id];
      delete lastProcessedSignals.current[id];

      addLog(
        `Bot "${bot.name}" deleted from your account. Its pending signals were removed.`
      );
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Unable to delete this bot.";

      setDatabaseError(message);
      addLog(`Bot deletion failed: ${message}`);
    }
  };

  // First approval stage: retrieve a fresh demo quote.
  const requestQuote = async (approval: PendingApproval) => {
    if (
      quoteLoading[approval.id] ||
      tradeLoading[approval.id]
    ) {
      return;
    }

    setQuoteLoading((previous) => ({
      ...previous,
      [approval.id]: true,
    }));

    setPendingApprovals((previous) =>
      previous.map((item) =>
        item.id === approval.id
          ? { ...item, error: undefined, quote: undefined }
          : item
      )
    );

    try {
      const response = await fetch("/api/deriv/quote", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          amount: approval.stake,
          duration: approval.duration,
          symbol: approval.market,
          contractType: approval.signal,
        }),
      });

      const result = await response.json();

      if (!response.ok || !result.success || !result.quote) {
        throw new Error(
          result.error || "Unable to retrieve demo quote."
        );
      }

      const quote = result.quote as DemoQuote;

      setPendingApprovals((previous) =>
        previous.map((item) =>
          item.id === approval.id
            ? { ...item, quote, error: undefined }
            : item
        )
      );

      addLog(
        `Fresh demo quote received for "${approval.botName}". Review it before confirming.`
      );
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Unknown quote error.";

      setPendingApprovals((previous) =>
        previous.map((item) =>
          item.id === approval.id
            ? { ...item, error: message, quote: undefined }
            : item
        )
      );

      addLog(`Quote request failed: ${message}`);
    } finally {
      setQuoteLoading((previous) => ({
        ...previous,
        [approval.id]: false,
      }));
    }
  };

  // Second approval stage: only explicit confirmation submits a demo trade.
  const confirmDemoTrade = async (
    approval: PendingApproval
  ) => {
    if (
      !approval.quote ||
      tradeLoading[approval.id] ||
      tradesInProgress.current[approval.botId]
    ) {
      return;
    }

    const quoteAge =
      Date.now() -
      new Date(approval.quote.quoteTime).getTime();

    if (
      !Number.isFinite(quoteAge) ||
      quoteAge < 0 ||
      quoteAge > 30000
    ) {
      setPendingApprovals((previous) =>
        previous.map((item) =>
          item.id === approval.id
            ? {
                ...item,
                quote: undefined,
                error:
                  "This quote has expired. Request a fresh quote before confirming.",
              }
            : item
        )
      );

      return;
    }

    const confirmed = window.confirm(
      `CONFIRM DEMO TRADE\n\n` +
        `Bot: ${approval.botName}\n` +
        `Market: ${approval.market}\n` +
        `Direction: ${approval.signal}\n` +
        `Stake: ${approval.quote.currency} ${approval.quote.stake.toFixed(2)}\n` +
        `Potential payout: ${approval.quote.currency} ${approval.quote.payout.toFixed(2)}\n\n` +
        `This will submit a trade to your Deriv DEMO account. Continue?`
    );

    if (!confirmed) return;

    tradesInProgress.current[approval.botId] = true;

    setTradeLoading((previous) => ({
      ...previous,
      [approval.id]: true,
    }));

    try {
      const response = await fetch("/api/deriv/trade", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          amount: approval.stake,
          maxPrice: approval.quote.stake,
          duration: approval.duration,
          symbol: approval.market,
          contractType: approval.signal,
        }),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(
          result.error || "Demo trade could not be confirmed."
        );
      }

      const trade = result.trade ?? {};
      const bot = bots.find(
        (item) => item.id === approval.botId
      );

      if (!bot) {
        throw new Error(
          "The trade was submitted, but its bot record could not be found."
        );
      }

      const nextCount = bot.tradesExecuted + 1;
      const reachedLimit = nextCount >= bot.maxTrades;
      const nextStatus = reachedLimit ? "Stopped" : bot.status;

      // The trade has already been confirmed by Deriv.
      // Update local state even if saving the counter fails.
      setBots((previous) =>
        previous.map((item) =>
          item.id === approval.botId
            ? {
                ...item,
                tradesExecuted: nextCount,
                status: nextStatus,
              }
            : item
        )
      );

      const { error: saveError } = await supabase
        .from("trading_bots")
        .update({
          trades_executed: nextCount,
          status: nextStatus,
          is_active: nextStatus === "Running",
          updated_at: new Date().toISOString(),
        })
        .eq("id", approval.botId);

      if (saveError) {
        addLog(
          `Warning: trade confirmed, but its updated counter could not be saved: ${saveError.message}`
        );
      }

      setPendingApprovals((previous) =>
        previous.filter((item) => item.id !== approval.id)
      );

      delete pendingBotIds.current[approval.botId];

      addLog(
        `DEMO trade confirmed for "${approval.botName}". ${approval.signal} on ${approval.market}. Contract: ${trade.contract_id ?? "confirmed"}.`
      );

      if (reachedLimit) {
        addLog(
          `Bot "${approval.botName}" reached its maximum trade limit and was stopped.`
        );
      }
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Unknown execution error.";

      setPendingApprovals((previous) =>
        previous.map((item) =>
          item.id === approval.id
            ? {
                ...item,
                quote: undefined,
                error: message,
              }
            : item
        )
      );

      addLog(`Demo trade was not confirmed: ${message}`);
    } finally {
      tradesInProgress.current[approval.botId] = false;

      setTradeLoading((previous) => ({
        ...previous,
        [approval.id]: false,
      }));
    }
  };

  const rejectApproval = (approval: PendingApproval) => {
    setPendingApprovals((previous) =>
      previous.filter((item) => item.id !== approval.id)
    );

    delete pendingBotIds.current[approval.botId];

    addLog(
      `Signal rejected for "${approval.botName}". No trade was placed.`
    );
  };

  const runningBots = bots.filter(
    (bot) => bot.status === "Running"
  ).length;

  const pausedBots = bots.filter(
    (bot) => bot.status === "Paused"
  ).length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-white">
            Bot Management
          </h2>
          <p className="mt-1 text-sm text-gray-400">
            Create, configure and manage your trading bots.
          </p>
        </div>

        <button
          onClick={() => setShowForm(!showForm)}
          disabled={loadingBots}
          className="rounded-lg bg-green-500 px-5 py-3 text-sm font-bold text-black transition hover:bg-green-400 disabled:opacity-50"
        >
          {showForm ? "Close Form" : "+ Create New Bot"}
        </button>
      </div>

      {/* Database status */}
      <div className="rounded-xl border border-gray-800 bg-[#111827] p-4">
        <p className="text-sm font-semibold text-white">
          Bot Storage
        </p>
        <p className="mt-1 text-sm text-gray-400">
          {loadingBots
            ? "Loading your saved bots..."
            : databaseError
            ? "There is a problem communicating with your database."
            : "Your bot configurations are connected to your Supabase account."}
        </p>

        {databaseError && (
          <p className="mt-3 break-words text-sm text-red-400">
            {databaseError}
          </p>
        )}
      </div>

      {/* Manual approval notice */}
      <div className="rounded-xl border border-green-500/30 bg-green-500/10 p-4">
        <p className="text-sm font-semibold text-green-400">
          Manual Approval Mode Active
        </p>
        <p className="mt-1 text-sm text-gray-300">
          Bots analyse demo market data and generate recommendations.
          No trade is submitted until you review the quote and explicitly
          confirm the demo trade.
        </p>
      </div>

      {/* Statistics */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: "Total Bots", value: bots.length },
          { label: "Running Bots", value: runningBots },
          { label: "Paused Bots", value: pausedBots },
          {
            label: "Pending Approvals",
            value: pendingApprovals.length,
          },
        ].map((item) => (
          <div
            key={item.label}
            className="rounded-xl border border-gray-800 bg-[#111827] p-5"
          >
            <p className="text-sm text-gray-400">{item.label}</p>
            <h3 className="mt-3 text-3xl font-bold text-white">
              {item.value}
            </h3>
          </div>
        ))}
      </div>

      {/* Create Bot Form */}
      {showForm && (
        <form
          onSubmit={createBot}
          className="space-y-5 rounded-xl border border-gray-800 bg-[#111827] p-6"
        >
          <div>
            <h3 className="text-lg font-bold text-white">
              Configure New Bot
            </h3>
            <p className="mt-1 text-sm text-gray-400">
              Configure the bot's analysis and trade preferences.
            </p>
          </div>

          <div className="grid gap-5 md:grid-cols-2">
            <div>
              <label className="mb-2 block text-sm text-gray-300">
                Bot Name
              </label>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Volatility Hunter"
                className="w-full rounded-lg border border-gray-700 bg-[#080d18] p-3 text-white outline-none focus:border-green-500"
              />
            </div>

            <div>
              <label className="mb-2 block text-sm text-gray-300">
                Market
              </label>
              <select
                value={market}
                onChange={(e) => setMarket(e.target.value)}
                className="w-full rounded-lg border border-gray-700 bg-[#080d18] p-3 text-white outline-none focus:border-green-500"
              >
                {markets.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-2 block text-sm text-gray-300">
                Trading Strategy
              </label>
              <select
                value={strategy}
                onChange={(e) => setStrategy(e.target.value)}
                className="w-full rounded-lg border border-gray-700 bg-[#080d18] p-3 text-white outline-none focus:border-green-500"
              >
                {strategies.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-2 block text-sm text-gray-300">
                Signal Direction
              </label>
              <select
                value={direction}
                onChange={(e) =>
                  setDirection(
                    e.target.value as "Both" | "CALL" | "PUT"
                  )
                }
                className="w-full rounded-lg border border-gray-700 bg-[#080d18] p-3 text-white outline-none focus:border-green-500"
              >
                <option value="Both">Both CALL and PUT</option>
                <option value="CALL">CALL only</option>
                <option value="PUT">PUT only</option>
              </select>
            </div>

            <div>
              <label className="mb-2 block text-sm text-gray-300">
                Stake (USD)
              </label>
              <input
                type="number"
                min="0.35"
                max="10000"
                step="0.01"
                required
                value={stake}
                onChange={(e) => setStake(e.target.value)}
                className="w-full rounded-lg border border-gray-700 bg-[#080d18] p-3 text-white outline-none focus:border-green-500"
              />
            </div>

            <div>
              <label className="mb-2 block text-sm text-gray-300">
                Maximum Trades
              </label>
              <input
                type="number"
                min="1"
                max="1000"
                step="1"
                required
                value={maxTrades}
                onChange={(e) => setMaxTrades(e.target.value)}
                className="w-full rounded-lg border border-gray-700 bg-[#080d18] p-3 text-white outline-none focus:border-green-500"
              />
            </div>

            <div>
              <label className="mb-2 block text-sm text-gray-300">
                Contract Duration
              </label>
              <select
                value={duration}
                onChange={(e) => setDuration(e.target.value)}
                className="w-full rounded-lg border border-gray-700 bg-[#080d18] p-3 text-white outline-none focus:border-green-500"
              >
                {[1, 2, 5, 10, 15].map((value) => (
                  <option key={value} value={value}>
                    {value} minute{value > 1 ? "s" : ""}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              type="submit"
              disabled={saving || loadingBots}
              className="rounded-lg bg-green-500 px-6 py-3 font-bold text-black hover:bg-green-400 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saving ? "Saving Bot..." : "Create Bot"}
            </button>

            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="rounded-lg border border-gray-700 px-6 py-3 text-gray-300 hover:bg-gray-800"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Pending Approvals */}
      <div className="overflow-hidden rounded-xl border border-yellow-500/30 bg-[#111827]">
        <div className="border-b border-gray-800 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-lg font-bold text-white">
                Pending Trade Approvals
              </h3>
              <p className="mt-1 text-sm text-gray-400">
                Review each signal. A quote alone does not place a trade.
              </p>
            </div>

            <span className="rounded-full bg-yellow-500/10 px-3 py-1 text-xs font-semibold text-yellow-400">
              {pendingApprovals.length} awaiting review
            </span>
          </div>
        </div>

        {pendingApprovals.length === 0 ? (
          <div className="p-8 text-center">
            <div className="text-3xl">◷</div>
            <p className="mt-3 font-semibold text-white">
              No pending signals
            </p>
            <p className="mt-1 text-sm text-gray-400">
              Signals from running bots will appear here for your review.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-gray-800">
            {pendingApprovals.map((approval) => (
              <div key={approval.id} className="space-y-4 p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h4 className="font-bold text-white">
                      {approval.botName}
                    </h4>
                    <p className="mt-1 text-xs text-gray-400">
                      Detected: {approval.createdAt}
                    </p>
                  </div>

                  <span
                    className={`rounded-full px-3 py-1 text-xs font-bold ${
                      approval.signal === "CALL"
                        ? "bg-green-500/15 text-green-400"
                        : "bg-red-500/15 text-red-400"
                    }`}
                  >
                    {approval.signal}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3 text-sm md:grid-cols-4">
                  <div>
                    <p className="text-gray-500">Market</p>
                    <p className="mt-1 text-white">{approval.market}</p>
                  </div>

                  <div>
                    <p className="text-gray-500">Stake</p>
                    <p className="mt-1 text-white">
                      ${approval.stake.toFixed(2)}
                    </p>
                  </div>

                  <div>
                    <p className="text-gray-500">Duration</p>
                    <p className="mt-1 text-white">
                      {approval.duration} minute(s)
                    </p>
                  </div>

                  <div>
                    <p className="text-gray-500">Strategy</p>
                    <p className="mt-1 text-white">
                      {approval.strategy}
                    </p>
                  </div>
                </div>

                <div className="rounded-lg border border-gray-700 bg-[#080d18] p-3">
                  <p className="text-xs font-semibold text-gray-300">
                    Strategy explanation
                  </p>
                  <p className="mt-1 text-sm text-gray-400">
                    {approval.reason}
                  </p>
                </div>

                {approval.quote && (
                  <div className="rounded-lg border border-green-500/30 bg-green-500/5 p-4">
                    <p className="text-sm font-semibold text-green-400">
                      Fresh Deriv demo quote
                    </p>

                    <div className="mt-3 grid grid-cols-2 gap-3 text-sm md:grid-cols-3">
                      <div>
                        <p className="text-gray-500">Stake</p>
                        <p className="mt-1 font-semibold text-white">
                          {approval.quote.currency}{" "}
                          {approval.quote.stake.toFixed(2)}
                        </p>
                      </div>

                      <div>
                        <p className="text-gray-500">Potential payout</p>
                        <p className="mt-1 font-semibold text-white">
                          {approval.quote.currency}{" "}
                          {approval.quote.payout.toFixed(2)}
                        </p>
                      </div>

                      <div>
                        <p className="text-gray-500">Potential profit</p>
                        <p className="mt-1 font-semibold text-white">
                          {approval.quote.currency}{" "}
                          {approval.quote.potentialProfit.toFixed(2)}
                        </p>
                      </div>
                    </div>

                    <p className="mt-3 text-xs text-gray-500">
                      Quote received at{" "}
                      {new Date(
                        approval.quote.quoteTime
                      ).toLocaleTimeString()}.
                      It expires after 30 seconds.
                    </p>
                  </div>
                )}

                {approval.error && (
                  <p className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-400">
                    {approval.error}
                  </p>
                )}

                <div className="flex flex-wrap gap-2">
                  {!approval.quote ? (
                    <button
                      onClick={() => requestQuote(approval)}
                      disabled={
                        quoteLoading[approval.id] ||
                        tradeLoading[approval.id]
                      }
                      className="rounded-lg bg-green-500 px-4 py-2 text-sm font-bold text-black hover:bg-green-400 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {quoteLoading[approval.id]
                        ? "Getting Quote..."
                        : "Get Quote"}
                    </button>
                  ) : (
                    <>
                      <button
                        onClick={() => confirmDemoTrade(approval)}
                        disabled={tradeLoading[approval.id]}
                        className="rounded-lg bg-green-500 px-4 py-2 text-sm font-bold text-black hover:bg-green-400 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {tradeLoading[approval.id]
                          ? "Submitting Demo Trade..."
                          : "Confirm Demo Trade"}
                      </button>

                      <button
                        onClick={() => requestQuote(approval)}
                        disabled={
                          quoteLoading[approval.id] ||
                          tradeLoading[approval.id]
                        }
                        className="rounded-lg border border-gray-600 px-4 py-2 text-sm text-gray-300 hover:bg-gray-800 disabled:opacity-50"
                      >
                        Refresh Quote
                      </button>
                    </>
                  )}

                  <button
                    onClick={() => rejectApproval(approval)}
                    disabled={
                      quoteLoading[approval.id] ||
                      tradeLoading[approval.id]
                    }
                    className="rounded-lg border border-red-500/40 px-4 py-2 text-sm text-red-400 hover:bg-red-500/10 disabled:opacity-50"
                  >
                    Reject Signal
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Bot List */}
      <div className="overflow-hidden rounded-xl border border-gray-800 bg-[#111827]">
        <div className="border-b border-gray-800 p-5">
          <h3 className="text-lg font-bold text-white">
            Your Trading Bots
          </h3>
          <p className="mt-1 text-sm text-gray-400">
            Manage your saved trading strategies.
          </p>
        </div>

        {loadingBots ? (
          <div className="p-12 text-center text-gray-400">
            Loading your saved bots...
          </div>
        ) : bots.length === 0 ? (
          <div className="p-12 text-center">
            <div className="text-4xl">🤖</div>
            <h3 className="mt-4 text-lg font-semibold text-white">
              No bots created yet
            </h3>
            <p className="mt-2 text-sm text-gray-400">
              Create your first bot to get started.
            </p>

            <button
              onClick={() => setShowForm(true)}
              className="mt-5 rounded-lg bg-green-500 px-5 py-3 font-bold text-black"
            >
              Create Your First Bot
            </button>
          </div>
        ) : (
          <div className="divide-y divide-gray-800">
            {bots.map((bot) => (
              <div
                key={bot.id}
                className="flex flex-col gap-5 p-5 xl:flex-row xl:items-center xl:justify-between"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-3">
                    <h4 className="font-bold text-white">
                      {bot.name}
                    </h4>

                    <span
                      className={`rounded-full px-3 py-1 text-xs font-semibold ${
                        bot.status === "Running"
                          ? "bg-green-500/15 text-green-400"
                          : bot.status === "Paused"
                          ? "bg-yellow-500/15 text-yellow-400"
                          : "bg-gray-700 text-gray-300"
                      }`}
                    >
                      {bot.status}
                    </span>
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-3 text-sm text-gray-400 md:grid-cols-3">
                    <p>
                      Market:{" "}
                      <span className="text-white">{bot.market}</span>
                    </p>

                    <p>
                      Strategy:{" "}
                      <span className="text-white">{bot.strategy}</span>
                    </p>

                    <p>
                      Direction:{" "}
                      <span className="text-white">{bot.direction}</span>
                    </p>

                    <p>
                      Stake:{" "}
                      <span className="text-white">
                        ${bot.stake.toFixed(2)}
                      </span>
                    </p>

                    <p>
                      Duration:{" "}
                      <span className="text-white">
                        {bot.duration} min
                      </span>
                    </p>

                    <p>
                      Trades:{" "}
                      <span className="text-white">
                        {bot.tradesExecuted}/{bot.maxTrades}
                      </span>
                    </p>
                  </div>

                  <div className="mt-4 rounded-lg border border-gray-700 bg-[#080d18] p-4">
                    <p className="text-sm font-semibold text-white">
                      Live Strategy Analysis
                    </p>

                    <div className="mt-3 flex flex-wrap items-center gap-3">
                      <span className="text-xs text-gray-400">
                        Connection:
                      </span>

                      <span className="text-xs text-green-400">
                        {botSignals[bot.id]?.status ?? "Disconnected"}
                      </span>

                      <span className="text-xs text-gray-400">
                        Signal:
                      </span>

                      <span
                        className={`text-xs font-bold ${
                          botSignals[bot.id]?.signal === "CALL"
                            ? "text-green-400"
                            : botSignals[bot.id]?.signal === "PUT"
                            ? "text-red-400"
                            : "text-yellow-400"
                        }`}
                      >
                        {botSignals[bot.id]?.signal ?? "WAIT"}
                      </span>
                    </div>

                    <p className="mt-2 text-xs text-gray-400">
                      {botSignals[bot.id]?.reason ??
                        "Start this bot to begin market analysis."}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  {bot.status !== "Running" &&
                    bot.tradesExecuted < bot.maxTrades && (
                      <button
                        onClick={() => updateBot(bot.id, "Running")}
                        className="rounded-lg bg-green-500 px-4 py-2 text-sm font-bold text-black hover:bg-green-400"
                      >
                        Start
                      </button>
                    )}

                  {bot.status === "Running" && (
                    <button
                      onClick={() => updateBot(bot.id, "Paused")}
                      className="rounded-lg bg-yellow-500 px-4 py-2 text-sm font-bold text-black hover:bg-yellow-400"
                    >
                      Pause
                    </button>
                  )}

                  {bot.status !== "Stopped" && (
                    <button
                      onClick={() => updateBot(bot.id, "Stopped")}
                      className="rounded-lg border border-gray-600 px-4 py-2 text-sm text-gray-300 hover:bg-gray-800"
                    >
                      Stop
                    </button>
                  )}

                  <button
                    onClick={() => deleteBot(bot.id)}
                    className="rounded-lg border border-red-500/40 px-4 py-2 text-sm text-red-400 hover:bg-red-500/10"
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Activity Logs */}
      <div className="rounded-xl border border-gray-800 bg-[#111827]">
        <div className="border-b border-gray-800 p-5">
          <h3 className="font-bold text-white">Bot Activity</h3>
          <p className="mt-1 text-sm text-gray-400">
            Recent bot management and approval events.
          </p>
        </div>

        <div className="max-h-64 space-y-3 overflow-y-auto p-5">
          {logs.map((log, index) => (
            <div
              key={`${index}-${log}`}
              className="border-b border-gray-800 pb-3 text-sm text-gray-400 last:border-0"
            >
              {log}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
