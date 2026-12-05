
"use client";

import { useEffect, useState } from "react";
import TradingChart from "./TradingChart";
import LiveMarketTicker from "./LiveMarketTicker";
import TradePanel from "./TradePanel";
import TradingBots from "./TradingBots";
import StrategyBuilder from "./StrategyBuilder";
import RiskManagement from "./RiskManagement";
import CopyTrading from "./CopyTrading";
import Settings from "./Settings";

const menuItems = [
  "Dashboard",
  "Trading Bots",
  "Strategy Builder",
  "Copy Trading",
  "Risk Management",
  "Trading History",
  "Settings",
];

type DerivAccount = {
  account_id: string;
  balance: string;
  currency: string;
  account_type: string;
  status: string;
};

type Transaction = {
  transaction_id?: number | string;
  contract_id?: number | string;
  shortcode?: string;
  longcode?: string;
  buy_price?: number | string;
  sell_price?: number | string;
  payout?: number | string;
  profit?: number | string;
  purchase_time?: number;
  sell_time?: number;
  transaction_time?: number;
  [key: string]: unknown;
};

function money(value: number | string | undefined, currency: string) {
  const amount = Number(value ?? 0);

  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(amount) ? amount : 0);
}

function dateTime(timestamp: number | undefined) {
  if (!timestamp) return "—";

  return new Date(timestamp * 1000).toLocaleString();
}

export default function Home() {
  const taglines = [
    "A B4BEN COMPANY.",
    "Your Markets. Your Strategy.",
  ];

  const [taglineIndex, setTaglineIndex] = useState(0);

  useEffect(() => {
    const interval = setInterval(() => {
      setTaglineIndex((current) => (current + 1) % taglines.length);
    }, 3500);

    return () => clearInterval(interval);
  }, []);

  const [activePage, setActivePage] = useState("Dashboard");
  const [balance, setBalance] = useState<string | null>(null);
  const [currency, setCurrency] = useState("USD");
  const [accountStatus, setAccountStatus] = useState("Checking connection...");
  const [activeTrades, setActiveTrades] = useState<number | null>(null);
  const [dashboardHistory, setDashboardHistory] = useState<Transaction[]>([]);
  const [portfolio, setPortfolio] = useState<any[]>([]);
  const [portfolioLoading, setPortfolioLoading] = useState(false);
  const [portfolioError, setPortfolioError] = useState("");

  const [history, setHistory] = useState<Transaction[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState("");

  async function loadHistory() {
    setHistoryLoading(true);
    setHistoryError("");

    try {
      const response = await fetch("/api/deriv/history", {
        cache: "no-store",
      });

      if (!response.ok) {
        throw new Error("Unable to load trading history.");
      }

      const result = await response.json();
      const transactions = result.history?.transactions;

      if (!Array.isArray(transactions)) {
        throw new Error("Unexpected trading history response.");
      }

      setHistory(transactions);
    } catch (error) {
      setHistoryError(
        error instanceof Error
          ? error.message
          : "Something went wrong."
      );
    } finally {
      setHistoryLoading(false);
    }
  }

  async function loadDashboardHistory() {
    try {
      const response = await fetch("/api/deriv/history", {
        cache: "no-store",
      });

      if (!response.ok) return;

      const result = await response.json();
      const transactions = result.history?.transactions;

      if (Array.isArray(transactions)) {
        setDashboardHistory(transactions);
      }
    } catch {
      console.error("Unable to refresh dashboard performance.");
    }
  }

  useEffect(() => {
    if (activePage !== "Dashboard") return;

    loadDashboardHistory();

    const interval = setInterval(() => {
      loadDashboardHistory();
    }, 10000);

    return () => clearInterval(interval);
  }, [activePage]);

  useEffect(() => {
    async function loadAccount() {
      try {
        const response = await fetch("/api/deriv/account", {
          cache: "no-store",
        });

        if (!response.ok) {
          setAccountStatus("Not connected");
          return;
        }

        const result = await response.json();

        const demoAccount = result.data?.find(
          (account: DerivAccount) =>
            account.account_type === "demo"
        );

        if (demoAccount) {
          setBalance(demoAccount.balance);
          setCurrency(demoAccount.currency);
          setAccountStatus("Connected · Demo account");
        } else {
          setAccountStatus("No demo account found");
        }
      } catch {
        setAccountStatus("Connection error");
      }
    }

    async function loadActiveTrades() {
      setPortfolioLoading(true);
      setPortfolioError("");

      try {
        const response = await fetch("/api/deriv/portfolio", {
          cache: "no-store",
        });

        if (!response.ok) {
          throw new Error("Unable to load open trades.");
        }

        const result = await response.json();
        const contracts = result.portfolio?.contracts;

        if (!Array.isArray(contracts)) {
          throw new Error("Unexpected portfolio response.");
        }

        setPortfolio(contracts);
        setActiveTrades(contracts.length);
      } catch (error) {
        setActiveTrades(null);
        setPortfolio([]);
        setPortfolioError(
          error instanceof Error
            ? error.message
            : "Something went wrong."
        );
      } finally {
        setPortfolioLoading(false);
      }
    }

    loadAccount();
    loadActiveTrades();

    const portfolioInterval = setInterval(() => {
      loadActiveTrades();
    }, 5000);

    return () => clearInterval(portfolioInterval);
  }, []);

  useEffect(() => {
    if (activePage !== "Trading History") return;

    loadHistory();

    const historyInterval = setInterval(() => {
      loadHistory();
    }, 10000);

    return () => clearInterval(historyInterval);
  }, [activePage]);

  const formattedBalance =
    balance !== null
      ? new Intl.NumberFormat("en-US", {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        }).format(Number(balance))
      : "—";

  const wins = history.filter(
    (trade) =>
      Number(trade.sell_price ?? 0) - Number(trade.buy_price ?? 0) > 0
  ).length;

  const losses = history.filter(
    (trade) =>
      Number(trade.sell_price ?? 0) - Number(trade.buy_price ?? 0) < 0
  ).length;

  const netProfit = history.reduce(
    (total, trade) =>
      total +
      (Number(trade.sell_price ?? 0) - Number(trade.buy_price ?? 0)),
    0
  );

  // Dashboard performance calculations
  const dashboardTradeResults = dashboardHistory.map((trade) =>
    Number(
      trade.profit ??
      (Number(trade.sell_price ?? 0) - Number(trade.buy_price ?? 0))
    )
  );

  const dashboardTotalTrades = dashboardTradeResults.length;

  const dashboardWins = dashboardTradeResults.filter(
    (profit) => profit > 0
  ).length;

  const dashboardLosses = dashboardTradeResults.filter(
    (profit) => profit < 0
  ).length;

  const dashboardNetProfit = dashboardTradeResults.reduce(
    (total, profit) => total + profit,
    0
  );

  return (
    <main className="flex min-h-screen bg-[#080d18] text-white">
      <aside className="w-64 shrink-0 border-r border-gray-800 bg-[#0b1220] p-5">
        <div className="mb-10">
          <h1 className="text-2xl font-bold tracking-wide">
            <span className="text-[#00D68F]">F4FX</span>{" "}
            <span className="font-medium text-white">MARKETS</span>
          </h1>

          <div className="mt-2 h-6 overflow-hidden">
            <p
              key={taglineIndex}
              className="text-sm font-medium text-[#00D68F] animate-tagline-slide"
            >
              {taglines[taglineIndex]}
            </p>
          </div>
        </div>

        <p className="mb-4 text-xs uppercase tracking-widest text-gray-500">
          Main Menu
        </p>

        <nav className="space-y-2">
          {menuItems.map((item) => (
            <button
              key={item}
              onClick={() => setActivePage(item)}
              className={`w-full rounded-lg px-4 py-3 text-left text-sm transition ${
                activePage === item
                  ? "bg-green-500 font-semibold text-black"
                  : "text-gray-400 hover:bg-gray-800 hover:text-white"
              }`}
            >
              {item}
            </button>
          ))}
        </nav>

        <div className="mt-12 rounded-xl border border-gray-800 p-4">
          <p className="text-sm font-semibold">Deriv Account</p>

          <p className="mt-2 text-xs text-green-400">
            {accountStatus}
          </p>

          <button
            onClick={() => {
              window.location.href = "/api/deriv/login";
            }}
            className="mt-4 w-full rounded-lg bg-green-500 py-2 text-sm font-semibold text-black"
          >
            Connect Deriv
          </button>
        </div>
      </aside>

      <section className="min-w-0 flex-1 p-8">
        <header className="mb-8 flex items-center justify-between">
          <div>
            <h2 className="text-3xl font-bold">{activePage}</h2>
            <p className="mt-2 text-gray-400">
              Your trading workspace, all in one place.
            </p>
          </div>

          <div className="rounded-lg border border-gray-700 px-4 py-2 text-sm text-gray-400">
            Demo workspace
          </div>
        </header>

        {activePage === "Dashboard" ? (
          <>
            <div className="grid gap-4 md:grid-cols-3">
              <div className="rounded-xl border border-gray-800 bg-[#111827] p-5">
                <p className="text-gray-400">Demo Account Balance</p>
                <h3 className="mt-3 text-2xl font-bold">
                  {balance !== null
                    ? `${currency} ${formattedBalance}`
                    : "Loading..."}
                </h3>
              </div>

              <div className="rounded-xl border border-gray-800 bg-[#111827] p-5">
                <p className="text-gray-400">Active Trades</p>
                <h3 className="mt-3 text-2xl font-bold">
                  {activeTrades !== null ? activeTrades : "Loading..."}
                </h3>
              </div>

              <div className="rounded-xl border border-gray-800 bg-[#111827] p-5">
                <p className="text-gray-400">Trading Bots</p>
                <h3 className="mt-3 text-2xl font-bold">0</h3>
              </div>
            </div>

            {/* Dashboard performance cards */}
            <div className="mt-4 grid gap-4 md:grid-cols-4">
              <div className="rounded-xl border border-gray-800 bg-[#111827] p-5">
                <p className="text-sm text-gray-400">Completed Trades</p>
                <h3 className="mt-3 text-2xl font-bold">
                  {dashboardTotalTrades}
                </h3>
              </div>

              <div className="rounded-xl border border-gray-800 bg-[#111827] p-5">
                <p className="text-sm text-gray-400">Winning Trades</p>
                <h3 className="mt-3 text-2xl font-bold text-green-400">
                  {dashboardWins}
                </h3>
              </div>

              <div className="rounded-xl border border-gray-800 bg-[#111827] p-5">
                <p className="text-sm text-gray-400">Losing Trades</p>
                <h3 className="mt-3 text-2xl font-bold text-red-400">
                  {dashboardLosses}
                </h3>
              </div>

              <div className="rounded-xl border border-gray-800 bg-[#111827] p-5">
                <p className="text-sm text-gray-400">Net Profit / Loss</p>
                <h3 className={`mt-3 text-2xl font-bold ${
                  dashboardNetProfit >= 0
                    ? "text-green-400"
                    : "text-red-400"
                }`}>
                  {money(dashboardNetProfit, currency)}
                </h3>
              </div>
            </div>

            <LiveMarketTicker />

            <div className="mt-6">
              <h3 className="mb-4 text-lg font-semibold">
                Trading Terminal
              </h3>

              <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
                <div className="min-w-0 xl:col-span-2">
                  <TradingChart />
                </div>

                <div className="min-w-0">
                  <TradePanel />
                </div>
              </div>
            </div>
                    </>
               ) : activePage === "Trading Bots" ? (
          <TradingBots />
        ) : activePage === "Strategy Builder" ? (
          <StrategyBuilder />
        ) : activePage === "Risk Management" ? (
          <RiskManagement
            balance={balance}
            currency={currency}
            accountStatus={accountStatus}
          />
) : activePage === "Copy Trading" ? (
  <CopyTrading />
) : activePage === "Trading History" ? (
          <>
            <div className="mb-6 grid gap-4 md:grid-cols-4">
              <div className="rounded-xl border border-gray-800 bg-[#111827] p-5">
                <p className="text-sm text-gray-400">Total Trades</p>
                <h3 className="mt-3 text-2xl font-bold">
                  {history.length}
                </h3>
              </div>

              <div className="rounded-xl border border-gray-800 bg-[#111827] p-5">
                <p className="text-sm text-gray-400">Winning Trades</p>
                <h3 className="mt-3 text-2xl font-bold text-green-400">
                  {wins}
                </h3>
              </div>

              <div className="rounded-xl border border-gray-800 bg-[#111827] p-5">
                <p className="text-sm text-gray-400">Losing Trades</p>
                <h3 className="mt-3 text-2xl font-bold text-red-400">
                  {losses}
                </h3>
              </div>

              <div className="rounded-xl border border-gray-800 bg-[#111827] p-5">
                <p className="text-sm text-gray-400">Net Profit / Loss</p>
                <h3 className={`mt-3 text-2xl font-bold ${
                  netProfit >= 0 ? "text-green-400" : "text-red-400"
                }`}>
                  {money(netProfit, currency)}
                </h3>
              </div>
            </div>

            <div className="overflow-hidden rounded-xl border border-gray-800 bg-[#111827]">
              <div className="flex items-center justify-between border-b border-gray-800 p-5">
                <div>
                  <h3 className="text-lg font-semibold">
                    Completed Trades
                  </h3>
                  <p className="mt-1 text-sm text-gray-400">
                    Your latest Deriv demo transactions
                  </p>
                </div>

                <button
                  onClick={loadHistory}
                  disabled={historyLoading}
                  className="rounded-lg bg-green-500 px-4 py-2 text-sm font-semibold text-black disabled:opacity-50"
                >
                  {historyLoading ? "Refreshing..." : "Refresh"}
                </button>
              </div>

              {historyError ? (
                <p className="p-8 text-center text-red-400">
                  {historyError}
                </p>
              ) : historyLoading ? (
                <p className="p-8 text-center text-gray-400">
                  Loading trading history...
                </p>
              ) : history.length === 0 ? (
                <div className="p-12 text-center">
                  <h3 className="text-lg font-semibold">
                    No completed trades yet
                  </h3>
                  <p className="mt-2 text-sm text-gray-400">
                    Your completed demo trades will appear here when
                    Deriv reports them.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-[#0b1220] text-gray-400">
                      <tr>
                        <th className="p-4">Contract</th>
                        <th className="p-4">Buy Price</th>
                        <th className="p-4">Sell Price</th>
                        <th className="p-4">Profit / Loss</th>
                        <th className="p-4">Date</th>
                        <th className="p-4">Result</th>
                      </tr>
                    </thead>

                    <tbody>
                      {history.map((trade, index) => {
                        const profit =
                          Number(trade.sell_price ?? 0) -
                          Number(trade.buy_price ?? 0);

                        return (
                          <tr
                            key={String(
                              trade.transaction_id ??
                              trade.contract_id ??
                              index
                            )}
                            className="border-t border-gray-800"
                          >
                            <td className="p-4">
                              {trade.shortcode ??
                                trade.longcode ??
                                "Contract"}
                            </td>

                            <td className="p-4">
                              {money(trade.buy_price, currency)}
                            </td>

                            <td className="p-4">
                              {money(trade.sell_price, currency)}
                            </td>

                            <td className={`p-4 font-semibold ${
                              profit >= 0
                                ? "text-green-400"
                                : "text-red-400"
                            }`}>
                              {money(profit, currency)}
                            </td>

                            <td className="p-4 text-gray-400">
                              {dateTime(
                                trade.sell_time ??
                                trade.transaction_time ??
                                trade.purchase_time
                              )}
                            </td>

                            <td className="p-4">
                              <span className={
                                profit > 0
                                  ? "text-green-400"
                                  : profit < 0
                                  ? "text-red-400"
                                  : "text-gray-400"
                              }>
                                {profit > 0
                                  ? "Win"
                                  : profit < 0
                                  ? "Loss"
                                  : "Break-even"}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
                       </div>
          </>
        ) : activePage === "Settings" ? (
          <Settings />
        ) : activePage === "Risk Management" ? (
          <div className="space-y-6">
            <div>
              <h3 className="text-2xl font-bold text-white">
                Risk Analysis Centre
              </h3>
              <p className="mt-2 text-gray-400">
                Understand your trading exposure and analyse potential risk
                before entering the market.
              </p>
            </div>

            <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
              <div className="rounded-xl border border-gray-800 bg-[#111827] p-5">
                <div className="mb-3 flex items-center gap-3">
                  <span className="text-emerald-400 text-xl">◎</span>
                  <h4 className="font-semibold text-white">
                    Stake & Risk Calculator
                  </h4>
                </div>
                <p className="text-sm text-gray-400">
                  Calculate your stake as a percentage of your account balance
                  and understand the amount exposed to a trade.
                </p>
                <span className="mt-4 inline-block text-xs text-emerald-400">
                  Coming next
                </span>
              </div>

              <div className="rounded-xl border border-gray-800 bg-[#111827] p-5">
                <div className="mb-3 flex items-center gap-3">
                  <span className="text-emerald-400 text-xl">↗</span>
                  <h4 className="font-semibold text-white">
                    Risk-to-Reward Analysis
                  </h4>
                </div>
                <p className="text-sm text-gray-400">
                  Compare potential returns against the amount you could lose
                  before making a trading decision.
                </p>
                <span className="mt-4 inline-block text-xs text-emerald-400">
                  Coming next
                </span>
              </div>

              <div className="rounded-xl border border-gray-800 bg-[#111827] p-5">
                <div className="mb-3 flex items-center gap-3">
                  <span className="text-emerald-400 text-xl">⌁</span>
                  <h4 className="font-semibold text-white">
                    Market Volatility
                  </h4>
                </div>
                <p className="text-sm text-gray-400">
                  Study recent market price movements and volatility conditions.
                </p>
                <span className="mt-4 inline-block text-xs text-emerald-400">
                  Coming next
                </span>
              </div>

              <div className="rounded-xl border border-gray-800 bg-[#111827] p-5">
                <div className="mb-3 flex items-center gap-3">
                  <span className="text-emerald-400 text-xl">▤</span>
                  <h4 className="font-semibold text-white">
                    Trading Performance
                  </h4>
                </div>
                <p className="text-sm text-gray-400">
                  Review wins, losses, profitability and historical trading
                  performance.
                </p>
                <span className="mt-4 inline-block text-xs text-emerald-400">
                  Coming next
                </span>
              </div>

              <div className="rounded-xl border border-gray-800 bg-[#111827] p-5">
                <div className="mb-3 flex items-center gap-3">
                  <span className="text-emerald-400 text-xl">◉</span>
                  <h4 className="font-semibold text-white">
                    Risk Alerts
                  </h4>
                </div>
                <p className="text-sm text-gray-400">
                  Configure optional notifications about market conditions and
                  your trading exposure.
                </p>
                <span className="mt-4 inline-block text-xs text-emerald-400">
                  Coming next
                </span>
              </div>
            </div>

            <div className="rounded-xl border border-emerald-500/20 bg-[#111827] p-5">
              <h4 className="font-semibold text-white">
                Your Trading. Your Decisions.
              </h4>
              <p className="mt-2 text-sm text-gray-400">
                F4FX MARKETS provides analytical tools and risk information.
                Traders remain in control of their own trading decisions.
              </p>
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-gray-800 bg-[#111827] p-8">
            <h3 className="text-xl font-semibold">{activePage}</h3>
            <p className="mt-3 text-gray-400">
              This section is ready for development. We will build its
              functionality step by step.
            </p>
          </div>
        )}
      </section>
    </main>
  );
}
