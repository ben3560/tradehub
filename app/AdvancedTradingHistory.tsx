
"use client";

import { useEffect, useMemo, useState } from "react";

type Transaction = {
  transaction_id?: number | string;
  contract_id?: number | string;
  shortcode?: string;
  longcode?: string;
  underlying_symbol?: string;
  symbol?: string;
  contract_type?: string;
  buy_price?: number | string;
  sell_price?: number | string;
  payout?: number | string;
  profit?: number | string;
  purchase_time?: number;
  sell_time?: number;
  transaction_time?: number;
  [key: string]: unknown;
};

type Props = {
  currency: string;
};

const PAGE_SIZE = 25;
const API_LIMIT = 500;

function getProfit(trade: Transaction) {
  const value =
    trade.profit !== undefined && trade.profit !== null
      ? Number(trade.profit)
      : Number(trade.sell_price ?? 0) -
        Number(trade.buy_price ?? 0);

  return Number.isFinite(value) ? value : 0;
}

function money(value: number | string | undefined, currency: string) {
  const amount = Number(value ?? 0);

  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(amount) ? amount : 0);
}

function tradeDate(trade: Transaction) {
  const timestamp =
    trade.sell_time ??
    trade.transaction_time ??
    trade.purchase_time;

  if (!timestamp) return "—";

  return new Date(timestamp * 1000).toLocaleString();
}

function marketName(trade: Transaction) {
  return (
    trade.underlying_symbol ??
    trade.symbol ??
    "Unknown market"
  );
}

function contractName(trade: Transaction) {
  return (
    trade.shortcode ??
    trade.longcode ??
    trade.contract_type ??
    "Contract"
  );
}

function resultName(profit: number) {
  if (profit > 0) return "Win";
  if (profit < 0) return "Loss";
  return "Break-even";
}

export default function AdvancedTradingHistory({ currency }: Props) {
  const [trades, setTrades] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");

  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [direction, setDirection] = useState("ALL");
  const [sort, setSort] = useState("DESC");

  const [marketFilter, setMarketFilter] = useState("ALL");
  const [resultFilter, setResultFilter] = useState("ALL");
  const [search, setSearch] = useState("");

  const [offset, setOffset] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [page, setPage] = useState(1);
  const [expandedTrade, setExpandedTrade] = useState<string | null>(null);

  async function fetchHistory(reset: boolean) {
    if (reset) {
      setLoading(true);
      setError("");
    } else {
      setLoadingMore(true);
      setError("");
    }

    const requestOffset = reset ? 0 : offset;

    try {
      const params = new URLSearchParams({
        limit: String(API_LIMIT),
        offset: String(requestOffset),
        sort,
      });

      if (dateFrom) params.set("date_from", dateFrom);
      if (dateTo) params.set("date_to", dateTo);
      if (direction !== "ALL") {
        params.set("contract_type", direction);
      }

      const response = await fetch(
        `/api/deriv/history?${params.toString()}`,
        { cache: "no-store" }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.error ?? "Unable to load trading history."
        );
      }

      const transactions = data.history?.transactions;

      if (!Array.isArray(transactions)) {
        throw new Error("Unexpected trading history response.");
      }

      setTrades((current) =>
        reset ? transactions : [...current, ...transactions]
      );

      setOffset(requestOffset + transactions.length);
      setHasMore(
        Boolean(data.pagination?.hasMore) &&
        transactions.length > 0
      );

      if (reset) {
        setPage(1);
        setMarketFilter("ALL");
        setResultFilter("ALL");
        setSearch("");
        setExpandedTrade(null);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong."
      );
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }

  useEffect(() => {
    fetchHistory(true);
    // Reload when the server-side filters change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dateFrom, dateTo, direction, sort]);

  const markets = useMemo(() => {
    return Array.from(
      new Set(trades.map(marketName).filter(Boolean))
    ).sort();
  }, [trades]);

  const filteredTrades = useMemo(() => {
    const query = search.trim().toLowerCase();

    return trades.filter((trade) => {
      const profit = getProfit(trade);

      const matchesMarket =
        marketFilter === "ALL" ||
        marketName(trade) === marketFilter;

      const matchesResult =
        resultFilter === "ALL" ||
        resultName(profit) === resultFilter;

      const matchesSearch =
        !query ||
        marketName(trade).toLowerCase().includes(query) ||
        contractName(trade).toLowerCase().includes(query) ||
        String(trade.contract_id ?? "").includes(query) ||
        String(trade.transaction_id ?? "").includes(query);

      return (
        matchesMarket &&
        matchesResult &&
        matchesSearch
      );
    });
  }, [trades, marketFilter, resultFilter, search]);

  const totalTrades = filteredTrades.length;

  const wins = filteredTrades.filter(
    (trade) => getProfit(trade) > 0
  ).length;

  const losses = filteredTrades.filter(
    (trade) => getProfit(trade) < 0
  ).length;

  const breakEven = filteredTrades.filter(
    (trade) => getProfit(trade) === 0
  ).length;

  const netProfit = filteredTrades.reduce(
    (total, trade) => total + getProfit(trade),
    0
  );

  const totalStaked = filteredTrades.reduce(
    (total, trade) => total + Number(trade.buy_price ?? 0),
    0
  );

  const winRate =
    totalTrades > 0
      ? (wins / totalTrades) * 100
      : 0;

  const totalPages = Math.max(
    1,
    Math.ceil(totalTrades / PAGE_SIZE)
  );

  const safePage = Math.min(page, totalPages);

  const visibleTrades = filteredTrades.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  );

  function changePage(nextPage: number) {
    setPage(Math.max(1, Math.min(nextPage, totalPages)));
    setExpandedTrade(null);
  }

  function resetFilters() {
    setDateFrom("");
    setDateTo("");
    setDirection("ALL");
    setSort("DESC");
    setMarketFilter("ALL");
    setResultFilter("ALL");
    setSearch("");
    setPage(1);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="text-xl font-bold">
            Advanced Trading History
          </h3>
          <p className="mt-1 text-sm text-gray-400">
            Analyse your completed Deriv demo trades.
          </p>
        </div>

        <button
          onClick={() => fetchHistory(true)}
          disabled={loading || loadingMore}
          className="rounded-lg bg-green-500 px-5 py-2.5 text-sm font-semibold text-black transition hover:bg-green-400 disabled:opacity-50"
        >
          {loading ? "Refreshing..." : "Refresh History"}
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300">
          {error}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <div className="rounded-xl border border-gray-800 bg-[#111827] p-5">
          <p className="text-sm text-gray-400">Loaded Trades</p>
          <h3 className="mt-3 text-2xl font-bold">
            {totalTrades}
          </h3>
        </div>

        <div className="rounded-xl border border-gray-800 bg-[#111827] p-5">
          <p className="text-sm text-gray-400">Wins</p>
          <h3 className="mt-3 text-2xl font-bold text-green-400">
            {wins}
          </h3>
        </div>

        <div className="rounded-xl border border-gray-800 bg-[#111827] p-5">
          <p className="text-sm text-gray-400">Losses</p>
          <h3 className="mt-3 text-2xl font-bold text-red-400">
            {losses}
          </h3>
        </div>

        <div className="rounded-xl border border-gray-800 bg-[#111827] p-5">
          <p className="text-sm text-gray-400">Win Rate</p>
          <h3 className="mt-3 text-2xl font-bold">
            {winRate.toFixed(1)}%
          </h3>
        </div>

        <div className="rounded-xl border border-gray-800 bg-[#111827] p-5">
          <p className="text-sm text-gray-400">Net Profit / Loss</p>
          <h3
            className={`mt-3 text-2xl font-bold ${
              netProfit >= 0
                ? "text-green-400"
                : "text-red-400"
            }`}
          >
            {money(netProfit, currency)}
          </h3>
        </div>
      </div>

      <div className="rounded-xl border border-gray-800 bg-[#111827] p-5">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-semibold">History Filters</h3>
            <p className="mt-1 text-xs text-gray-500">
              Date and direction filters are requested from Deriv.
              Other filters apply to the trades currently loaded.
            </p>
          </div>

          <button
            onClick={resetFilters}
            className="text-sm text-[#00D68F] hover:text-green-300"
          >
            Clear filters
          </button>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <label className="block">
            <span className="mb-2 block text-xs text-gray-400">
              From date
            </span>
            <input
              type="date"
              value={dateFrom}
              max={dateTo || undefined}
              onChange={(event) => setDateFrom(event.target.value)}
              className="w-full rounded-lg border border-gray-700 bg-[#080d18] px-3 py-3 text-sm text-white outline-none focus:border-green-500"
            />
          </label>

          <label className="block">
            <span className="mb-2 block text-xs text-gray-400">
              To date
            </span>
            <input
              type="date"
              value={dateTo}
              min={dateFrom || undefined}
              onChange={(event) => setDateTo(event.target.value)}
              className="w-full rounded-lg border border-gray-700 bg-[#080d18] px-3 py-3 text-sm text-white outline-none focus:border-green-500"
            />
          </label>

          <label className="block">
            <span className="mb-2 block text-xs text-gray-400">
              Trade direction
            </span>
            <select
              value={direction}
              onChange={(event) => setDirection(event.target.value)}
              className="w-full rounded-lg border border-gray-700 bg-[#080d18] px-3 py-3 text-sm text-white outline-none focus:border-green-500"
            >
              <option value="ALL">All directions</option>
              <option value="CALL">CALL</option>
              <option value="PUT">PUT</option>
            </select>
          </label>

          <label className="block">
            <span className="mb-2 block text-xs text-gray-400">
              Order
            </span>
            <select
              value={sort}
              onChange={(event) => setSort(event.target.value)}
              className="w-full rounded-lg border border-gray-700 bg-[#080d18] px-3 py-3 text-sm text-white outline-none focus:border-green-500"
            >
              <option value="DESC">Newest first</option>
              <option value="ASC">Oldest first</option>
            </select>
          </label>

          <label className="block">
            <span className="mb-2 block text-xs text-gray-400">
              Market
            </span>
            <select
              value={marketFilter}
              onChange={(event) => {
                setMarketFilter(event.target.value);
                setPage(1);
              }}
              className="w-full rounded-lg border border-gray-700 bg-[#080d18] px-3 py-3 text-sm text-white outline-none focus:border-green-500"
            >
              <option value="ALL">All markets</option>
              {markets.map((market) => (
                <option key={market} value={market}>
                  {market}
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="mb-2 block text-xs text-gray-400">
              Trade result
            </span>
            <select
              value={resultFilter}
              onChange={(event) => {
                setResultFilter(event.target.value);
                setPage(1);
              }}
              className="w-full rounded-lg border border-gray-700 bg-[#080d18] px-3 py-3 text-sm text-white outline-none focus:border-green-500"
            >
              <option value="ALL">All results</option>
              <option value="Win">Wins</option>
              <option value="Loss">Losses</option>
              <option value="Break-even">Break-even</option>
            </select>
          </label>

          <label className="block">
            <span className="mb-2 block text-xs text-gray-400">
              Search trades
            </span>
            <input
              type="search"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
              placeholder="Market, contract ID..."
              className="w-full rounded-lg border border-gray-700 bg-[#080d18] px-3 py-3 text-sm text-white outline-none placeholder:text-gray-600 focus:border-green-500"
            />
          </label>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <div className="rounded-xl border border-gray-800 bg-[#111827] p-5">
          <p className="text-sm text-gray-400">Break-even Trades</p>
          <h3 className="mt-2 text-xl font-bold">
            {breakEven}
          </h3>
        </div>

        <div className="rounded-xl border border-gray-800 bg-[#111827] p-5">
          <p className="text-sm text-gray-400">Total Amount Staked</p>
          <h3 className="mt-2 text-xl font-bold">
            {money(totalStaked, currency)}
          </h3>
        </div>

        <div className="rounded-xl border border-gray-800 bg-[#111827] p-5">
          <p className="text-sm text-gray-400">Trades Loaded From Deriv</p>
          <h3 className="mt-2 text-xl font-bold">
            {trades.length}
          </h3>
          <p className="mt-1 text-xs text-gray-500">
            Performance figures reflect the filtered loaded records.
          </p>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-gray-800 bg-[#111827]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-800 p-5">
          <div>
            <h3 className="font-semibold">Completed Transactions</h3>
            <p className="mt-1 text-xs text-gray-500">
              Select a trade to inspect its details.
            </p>
          </div>

          <p className="text-sm text-gray-400">
            Showing {totalTrades === 0 ? 0 : (safePage - 1) * PAGE_SIZE + 1}
            {" – "}
            {Math.min(safePage * PAGE_SIZE, totalTrades)} of {totalTrades}
          </p>
        </div>

        {loading ? (
          <div className="p-12 text-center text-gray-400">
            Loading your trading history...
          </div>
        ) : visibleTrades.length === 0 ? (
          <div className="p-12 text-center">
            <h3 className="font-semibold">No matching trades</h3>
            <p className="mt-2 text-sm text-gray-400">
              Try changing your filters or refreshing your history.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[850px] text-left text-sm">
              <thead className="bg-[#0b1220] text-xs uppercase tracking-wide text-gray-400">
                <tr>
                  <th className="p-4">Market</th>
                  <th className="p-4">Contract</th>
                  <th className="p-4">Stake</th>
                  <th className="p-4">Payout</th>
                  <th className="p-4">Profit / Loss</th>
                  <th className="p-4">Date</th>
                  <th className="p-4">Result</th>
                  <th className="p-4">Details</th>
                </tr>
              </thead>

              <tbody>
                {visibleTrades.map((trade, index) => {
                  const profit = getProfit(trade);
                  const key = String(
                    trade.contract_id ??
                    trade.transaction_id ??
                    `${safePage}-${index}`
                  );
                  const expanded = expandedTrade === key;

                  return (
                    <>
                      <tr
                        key={key}
                        className="border-t border-gray-800 transition hover:bg-white/[0.02]"
                      >
                        <td className="p-4 font-semibold">
                          {marketName(trade)}
                        </td>

                        <td className="max-w-[220px] truncate p-4 text-gray-300">
                          {contractName(trade)}
                        </td>

                        <td className="p-4">
                          {money(trade.buy_price, currency)}
                        </td>

                        <td className="p-4">
                          {money(trade.payout, currency)}
                        </td>

                        <td
                          className={`p-4 font-semibold ${
                            profit >= 0
                              ? "text-green-400"
                              : "text-red-400"
                          }`}
                        >
                          {money(profit, currency)}
                        </td>

                        <td className="whitespace-nowrap p-4 text-gray-400">
                          {tradeDate(trade)}
                        </td>

                        <td className="p-4">
                          <span
                            className={
                              profit > 0
                                ? "text-green-400"
                                : profit < 0
                                ? "text-red-400"
                                : "text-gray-400"
                            }
                          >
                            {resultName(profit)}
                          </span>
                        </td>

                        <td className="p-4">
                          <button
                            onClick={() =>
                              setExpandedTrade(
                                expanded ? null : key
                              )
                            }
                            className="text-[#00D68F] hover:text-green-300"
                          >
                            {expanded ? "Close" : "View"}
                          </button>
                        </td>
                      </tr>

                      {expanded && (
                        <tr
                          key={`${key}-details`}
                          className="border-t border-gray-800 bg-[#0b1220]"
                        >
                          <td colSpan={8} className="p-5">
                            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                              <div>
                                <p className="text-xs text-gray-500">
                                  Contract ID
                                </p>
                                <p className="mt-1 break-all text-sm">
                                  {String(trade.contract_id ?? "—")}
                                </p>
                              </div>

                              <div>
                                <p className="text-xs text-gray-500">
                                  Transaction ID
                                </p>
                                <p className="mt-1 break-all text-sm">
                                  {String(trade.transaction_id ?? "—")}
                                </p>
                              </div>

                              <div>
                                <p className="text-xs text-gray-500">
                                  Buy Price
                                </p>
                                <p className="mt-1 text-sm">
                                  {money(trade.buy_price, currency)}
                                </p>
                              </div>

                              <div>
                                <p className="text-xs text-gray-500">
                                  Sell Price
                                </p>
                                <p className="mt-1 text-sm">
                                  {money(trade.sell_price, currency)}
                                </p>
                              </div>

                              <div>
                                <p className="text-xs text-gray-500">
                                  Purchase Time
                                </p>
                                <p className="mt-1 text-sm">
                                  {trade.purchase_time
                                    ? new Date(
                                        trade.purchase_time * 1000
                                      ).toLocaleString()
                                    : "—"}
                                </p>
                              </div>

                              <div>
                                <p className="text-xs text-gray-500">
                                  Sell Time
                                </p>
                                <p className="mt-1 text-sm">
                                  {trade.sell_time
                                    ? new Date(
                                        trade.sell_time * 1000
                                      ).toLocaleString()
                                    : "—"}
                                </p>
                              </div>

                              <div>
                                <p className="text-xs text-gray-500">
                                  Direction
                                </p>
                                <p className="mt-1 text-sm">
                                  {trade.contract_type ?? "—"}
                                </p>
                              </div>

                              <div>
                                <p className="text-xs text-gray-500">
                                  Final Result
                                </p>
                                <p
                                  className={`mt-1 text-sm font-semibold ${
                                    profit >= 0
                                      ? "text-green-400"
                                      : "text-red-400"
                                  }`}
                                >
                                  {money(profit, currency)}
                                </p>
                              </div>
                            </div>

                            {trade.longcode && (
                              <div className="mt-5 border-t border-gray-800 pt-4">
                                <p className="text-xs text-gray-500">
                                  Contract Description
                                </p>
                                <p className="mt-2 text-sm text-gray-300">
                                  {trade.longcode}
                                </p>
                              </div>
                            )}
                          </td>
                        </tr>
                      )}
                    </>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-800 p-5">
          <div className="flex items-center gap-2">
            <button
              onClick={() => changePage(page - 1)}
              disabled={safePage <= 1 || loading}
              className="rounded-lg border border-gray-700 px-4 py-2 text-sm text-gray-300 hover:bg-gray-800 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Previous
            </button>

            <span className="px-2 text-sm text-gray-400">
              Page {safePage} of {totalPages}
            </span>

            <button
              onClick={() => changePage(page + 1)}
              disabled={safePage >= totalPages || loading}
              className="rounded-lg border border-gray-700 px-4 py-2 text-sm text-gray-300 hover:bg-gray-800 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Next
            </button>
          </div>

          {hasMore && (
            <button
              onClick={() => fetchHistory(false)}
              disabled={loadingMore || loading}
              className="rounded-lg bg-green-500 px-4 py-2 text-sm font-semibold text-black hover:bg-green-400 disabled:opacity-50"
            >
              {loadingMore
                ? "Loading older trades..."
                : "Load Older Trades"}
            </button>
          )}
        </div>
      </div>

      <p className="text-xs text-gray-500">
        This workspace displays demo-account history. Results and
        performance statistics are calculated from the trades currently
        loaded and filtered here; they are not a guarantee of future
        trading performance.
      </p>
    </div>
  );
}
