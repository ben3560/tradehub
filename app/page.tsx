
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
import DashboardPerformanceChart from "./DashboardPerformanceChart";
import AdvancedTradingHistory from "./AdvancedTradingHistory";
import PortfolioCentre from "./PortfolioCentre";
import NotificationsCentre from "./NotificationsCentre";

const menuItems = [
  "Dashboard",
  "Trading Bots",
  "Strategy Builder",
  "Copy Trading",
  "Risk Management",
  "Portfolio Centre",
  "Trading History",
  "Notifications Centre",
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

function getTradeProfit(trade: Transaction) {
  const profit =
    trade.profit !== undefined && trade.profit !== null
      ? Number(trade.profit)
      : Number(trade.sell_price ?? 0) -
        Number(trade.buy_price ?? 0);

  return Number.isFinite(profit) ? profit : 0;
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
  const [accountLoading, setAccountLoading] = useState(true);

  const [activeTrades, setActiveTrades] = useState<number | null>(null);
  const [activeTradesLoading, setActiveTradesLoading] = useState(true);

  const [botCount, setBotCount] = useState(0);

  const [dashboardHistory, setDashboardHistory] = useState<Transaction[]>([]);

  const [portfolio, setPortfolio] = useState<any[]>([]);
  const [portfolioLoading, setPortfolioLoading] = useState(false);
  const [portfolioError, setPortfolioError] = useState("");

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
    let mounted = true;

    async function loadAccount() {
      setAccountLoading(true);

      try {
        const response = await fetch("/api/deriv/account", {
          cache: "no-store",
        });

        if (!response.ok) {
          if (mounted) {
            setBalance(null);
            setAccountStatus("Not connected");
          }
          return;
        }

        const result = await response.json();

        const demoAccount = result.data?.find(
          (account: DerivAccount) =>
            account.account_type === "demo"
        );

        if (!mounted) return;

        if (demoAccount) {
          setBalance(demoAccount.balance);
          setCurrency(demoAccount.currency);
          setAccountStatus("Connected · Demo account");
        } else {
          setBalance(null);
          setAccountStatus("No demo account found");
        }
      } catch {
        if (mounted) {
          setBalance(null);
          setAccountStatus("Connection error");
        }
      } finally {
        if (mounted) {
          setAccountLoading(false);
        }
      }
    }

    async function loadActiveTrades() {
      if (mounted) {
        setActiveTradesLoading(true);
        setPortfolioError("");
      }

      try {
        const response = await fetch("/api/deriv/portfolio", {
          cache: "no-store",
        });

        if (!response.ok) {
          if (mounted) {
            setActiveTrades(null);
            setPortfolio([]);
            setPortfolioError(
              response.status === 401
                ? "Not connected"
                : "Unable to load open trades."
            );
          }
          return;
        }

        const result = await response.json();
        const contracts = result.portfolio?.contracts;

        if (!Array.isArray(contracts)) {
          throw new Error("Unexpected portfolio response.");
        }

        if (mounted) {
          setPortfolio(contracts);
          setActiveTrades(contracts.length);
        }
      } catch (error) {
        if (mounted) {
          setActiveTrades(null);
          setPortfolio([]);

          setPortfolioError(
            error instanceof Error
              ? error.message
              : "Something went wrong."
          );
        }
      } finally {
        if (mounted) {
          setActiveTradesLoading(false);
        }
      }
    }

    loadAccount();
    loadActiveTrades();

    const portfolioInterval = setInterval(() => {
      loadActiveTrades();
    }, 5000);

    return () => {
      mounted = false;
      clearInterval(portfolioInterval);
    };
  }, []);

  const formattedBalance =
    balance !== null
      ? new Intl.NumberFormat("en-US", {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        }).format(Number(balance))
      : "—";

  const dashboardTradeResults = dashboardHistory.map(
    (trade) => getTradeProfit(trade)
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

  const balanceDisplay = accountLoading
    ? "Loading..."
    : balance !== null
    ? `${currency} ${formattedBalance}`
    : accountStatus;

  const activeTradesDisplay = activeTradesLoading
    ? "Loading..."
    : activeTrades !== null
    ? String(activeTrades)
    : accountStatus === "Not connected"
    ? "Not connected"
    : "Unavailable";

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

          <p className="mt-2 text-xs text-gray-300">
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
                  {balanceDisplay}
                </h3>
              </div>

              <div className="rounded-xl border border-gray-800 bg-[#111827] p-5">
                <p className="text-gray-400">Active Trades</p>
                <h3 className="mt-3 text-2xl font-bold">
                  {activeTradesDisplay}
                </h3>
              </div>

              <div className="rounded-xl border border-gray-800 bg-[#111827] p-5">
                <p className="text-gray-400">Trading Bots</p>
                <h3 className="mt-3 text-2xl font-bold">
                  {botCount}
                </h3>
              </div>
            </div>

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
                <h3
                  className={`mt-3 text-2xl font-bold ${
                    dashboardNetProfit >= 0
                      ? "text-green-400"
                      : "text-red-400"
                  }`}
                >
                  {money(dashboardNetProfit, currency)}
                </h3>
              </div>
            </div>

            <div className="mt-6">
              <DashboardPerformanceChart
                trades={dashboardHistory}
                currency={currency}
              />
              <p className="mt-2 text-xs text-gray-500">
                Performance statistics are based on the latest available
                completed trades returned by Deriv, not necessarily your
                entire account history.
              </p>
            </div>

            <div className="mt-6">
              <LiveMarketTicker />
            </div>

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
          <TradingBots onBotCountChange={setBotCount} />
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
        ) : activePage === "Portfolio Centre" ? (
          <PortfolioCentre currency={currency} />
        ) : activePage === "Trading History" ? (
          <AdvancedTradingHistory currency={currency} />
        ) : activePage === "Notifications Centre" ? (
          <NotificationsCentre />
        ) : activePage === "Settings" ? (
          <Settings />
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
