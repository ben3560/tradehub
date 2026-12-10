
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
import SmartMarketScanner from "./SmartMarketScanner";
import EconomicCalendar from "./EconomicCalendar";

const menuItems = [
  "Dashboard",
  "Smart Market Scanner",
   "Economic Calendar",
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
  const [activePage, setActivePage] = useState("Dashboard");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Keeps the selected market in sync between the scanner and terminal.
  const [terminalSymbol, setTerminalSymbol] = useState("R_75");

  const [balance, setBalance] = useState<string | null>(null);
  const [currency, setCurrency] = useState("USD");
  const [accountStatus, setAccountStatus] = useState(
    "Checking connection..."
  );
  const [accountLoading, setAccountLoading] = useState(true);

  const [activeTrades, setActiveTrades] = useState<number | null>(null);
  const [activeTradesLoading, setActiveTradesLoading] = useState(true);

  const [botCount, setBotCount] = useState(0);
  const [dashboardHistory, setDashboardHistory] = useState<Transaction[]>([]);

  const [portfolio, setPortfolio] = useState<any[]>([]);
  const [portfolioLoading, setPortfolioLoading] = useState(false);
  const [portfolioError, setPortfolioError] = useState("");

  useEffect(() => {
    const interval = setInterval(() => {
      setTaglineIndex((current) => (current + 1) % taglines.length);
    }, 3500);

    return () => clearInterval(interval);
  }, []);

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

  const dashboardTradeResults = dashboardHistory.map((trade) =>
    getTradeProfit(trade)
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

  function navigateTo(item: string) {
    setActivePage(item);
    setMobileMenuOpen(false);
  }

  function SidebarContent() {
    return (
      <>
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

        <p className="mb-4 text-xs uppercase tracking-[0.2em] text-gray-500">
          Main Menu
        </p>

        <nav className="space-y-2">
          {menuItems.map((item) => {
            const active = activePage === item;

            return (
              <button
                key={item}
                onClick={() => navigateTo(item)}
                className={`group flex w-full items-center justify-between rounded-xl px-4 py-3 text-left text-sm transition-all duration-300 ${
                  active
                    ? "bg-[#00D68F] font-semibold text-[#06111B] shadow-lg shadow-[#00D68F]/10"
                    : "text-gray-400 hover:translate-x-1 hover:bg-[#172033] hover:text-white"
                }`}
              >
                <span>{item}</span>
                {active && (
                  <span className="h-1.5 w-1.5 rounded-full bg-[#06111B]" />
                )}
              </button>
            );
          })}
        </nav>

        <div className="mt-10 rounded-2xl border border-[#263247] bg-[#111B2B] p-4">
          <div className="flex items-center justify-between">
            <p className="text-sm font-semibold text-white">
              Deriv Account
            </p>
            <span
              className={`h-2 w-2 rounded-full ${
                accountStatus.startsWith("Connected")
                  ? "bg-[#00D68F]"
                  : "bg-yellow-400"
              }`}
            />
          </div>

          <p className="mt-2 text-xs leading-relaxed text-gray-400">
            {accountStatus}
          </p>

          <button
            onClick={() => {
              window.location.href = "/api/deriv/login";
            }}
            className="mt-4 w-full rounded-xl bg-[#00D68F] py-2.5 text-sm font-bold text-[#06111B] transition-all duration-300 hover:-translate-y-0.5 hover:bg-[#00E99A] hover:shadow-lg hover:shadow-[#00D68F]/20"
          >
            Connect Deriv
          </button>
        </div>

        <div className="mt-8 border-t border-[#263247] pt-5">
          <p className="text-xs text-gray-600">
            F4FX MARKETS
          </p>
          <p className="mt-1 text-xs text-gray-500">
            Beyond the Trade.
          </p>
        </div>
      </>
    );
  }

  return (
    <main className="flex min-h-screen overflow-x-hidden bg-[#080D18] text-white">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 border-r border-[#1E293B] bg-[#0B1220] p-5 lg:sticky lg:top-0 lg:flex lg:h-screen lg:flex-col lg:overflow-y-auto">
        <SidebarContent />
      </aside>

      {/* Mobile Navigation Overlay */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            aria-label="Close navigation"
            onClick={() => setMobileMenuOpen(false)}
            className="absolute inset-0 bg-black/70 backdrop-blur-sm"
          />

          <aside className="absolute inset-y-0 left-0 w-[min(82vw,320px)] animate-in slide-in-from-left duration-300 overflow-y-auto border-r border-[#263247] bg-[#0B1220] p-5 shadow-2xl">
            <div className="mb-6 flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-widest text-gray-500">
                Navigation
              </span>
              <button
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close menu"
                className="rounded-lg bg-[#172033] px-3 py-2 text-gray-300 transition hover:bg-[#263247] hover:text-white"
              >
                ✕
              </button>
            </div>
            <SidebarContent />
          </aside>
        </div>
      )}

      {/* Main Workspace */}
      <section className="min-w-0 flex-1">
        {/* Mobile Top Bar */}
        <div className="sticky top-0 z-30 flex items-center justify-between border-b border-[#1E293B] bg-[#0B1220]/95 px-4 py-3 backdrop-blur-xl lg:hidden">
          <button
            onClick={() => setMobileMenuOpen(true)}
            aria-label="Open navigation"
            className="rounded-xl border border-[#263247] bg-[#111B2B] px-3 py-2 text-lg text-white transition hover:border-[#00D68F]/50"
          >
            ☰
          </button>

          <h1 className="text-lg font-bold tracking-wide">
            <span className="text-[#00D68F]">F4FX</span>{" "}
            <span className="text-white">MARKETS</span>
          </h1>

          <span className="rounded-lg border border-[#263247] px-2 py-1 text-[10px] font-semibold text-gray-400">
            DEMO
          </span>
        </div>

        <div className="mx-auto w-full max-w-[1800px] p-4 sm:p-6 lg:p-8">
          <header className="mb-7 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-[0.2em] text-[#00D68F]">
                F4FX Trading Workspace
              </p>
              <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
                {activePage}
              </h2>
              <p className="mt-2 text-sm text-gray-400">
                Your trading workspace, all in one place.
              </p>
            </div>

            <div className="flex w-fit items-center gap-2 rounded-xl border border-[#263247] bg-[#111B2B] px-4 py-2.5 text-xs font-medium text-gray-300 shadow-lg shadow-black/10">
              <span className="h-2 w-2 animate-pulse rounded-full bg-[#00D68F]" />
              Demo workspace
            </div>
          </header>

          {activePage === "Dashboard" ? (
            <>
              {/* Account Overview */}
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                <div className="group rounded-2xl border border-[#263247] bg-gradient-to-br from-[#142638] to-[#111827] p-5 transition-all duration-300 hover:-translate-y-1 hover:border-[#00D68F]/40 hover:shadow-xl hover:shadow-[#00D68F]/5">
                  <p className="text-sm text-gray-400">
                    Demo Account Balance
                  </p>
                  <h3 className="mt-3 break-words text-2xl font-bold tracking-tight text-white sm:text-3xl">
                    {balanceDisplay}
                  </h3>
                  <p className="mt-3 text-xs text-gray-500">
                    {accountStatus}
                  </p>
                </div>

                <div className="group rounded-2xl border border-[#263247] bg-gradient-to-br from-[#142638] to-[#111827] p-5 transition-all duration-300 hover:-translate-y-1 hover:border-blue-400/40 hover:shadow-xl hover:shadow-blue-500/5">
                  <p className="text-sm text-gray-400">
                    Active Trades
                  </p>
                  <h3 className="mt-3 text-3xl font-bold tracking-tight text-white">
                    {activeTradesDisplay}
                  </h3>
                  <p className="mt-3 text-xs text-gray-500">
                    Currently open positions
                  </p>
                </div>

                <div className="group rounded-2xl border border-[#263247] bg-gradient-to-br from-[#142638] to-[#111827] p-5 transition-all duration-300 hover:-translate-y-1 hover:border-purple-400/40 hover:shadow-xl hover:shadow-purple-500/5 sm:col-span-2 xl:col-span-1">
                  <p className="text-sm text-gray-400">
                    Trading Bots
                  </p>
                  <h3 className="mt-3 text-3xl font-bold tracking-tight text-white">
                    {botCount}
                  </h3>
                  <p className="mt-3 text-xs text-gray-500">
                    Your configured trading bots
                  </p>
                </div>
              </div>

              {/* Trading Statistics */}
              <div className="mt-4 grid grid-cols-2 gap-3 xl:grid-cols-4">
                <div className="rounded-2xl border border-[#263247] bg-[#111827] p-4 transition-all duration-300 hover:-translate-y-1 hover:border-[#475569] sm:p-5">
                  <p className="text-xs text-gray-400 sm:text-sm">
                    Completed Trades
                  </p>
                  <h3 className="mt-3 text-2xl font-bold text-white sm:text-3xl">
                    {dashboardTotalTrades}
                  </h3>
                </div>

                <div className="rounded-2xl border border-[#263247] bg-[#111827] p-4 transition-all duration-300 hover:-translate-y-1 hover:border-[#00D68F]/40 sm:p-5">
                  <p className="text-xs text-gray-400 sm:text-sm">
                    Winning Trades
                  </p>
                  <h3 className="mt-3 text-2xl font-bold text-[#00D68F] sm:text-3xl">
                    {dashboardWins}
                  </h3>
                </div>

                <div className="rounded-2xl border border-[#263247] bg-[#111827] p-4 transition-all duration-300 hover:-translate-y-1 hover:border-red-400/40 sm:p-5">
                  <p className="text-xs text-gray-400 sm:text-sm">
                    Losing Trades
                  </p>
                  <h3 className="mt-3 text-2xl font-bold text-red-400 sm:text-3xl">
                    {dashboardLosses}
                  </h3>
                </div>

                <div className="col-span-2 rounded-2xl border border-[#263247] bg-[#111827] p-4 transition-all duration-300 hover:-translate-y-1 hover:border-[#00D68F]/40 sm:p-5 xl:col-span-1">
                  <p className="text-xs text-gray-400 sm:text-sm">
                    Net Profit / Loss
                  </p>
                  <h3
                    className={`mt-3 break-words text-xl font-bold sm:text-2xl ${
                      dashboardNetProfit >= 0
                        ? "text-[#00D68F]"
                        : "text-red-400"
                    }`}
                  >
                    {money(dashboardNetProfit, currency)}
                  </h3>
                </div>
              </div>

              {/* Live Market Ticker */}
              <div className="mt-7">
                <LiveMarketTicker />
              </div>

              {/* Advanced Trading Terminal */}
              <div className="mt-7 overflow-hidden rounded-2xl border border-[#263247] bg-[#0B1220] shadow-2xl shadow-black/20">
                <div className="border-b border-[#263247] bg-gradient-to-r from-[#111D2E] to-[#0B1220] px-4 py-5 sm:px-6">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-lg font-bold tracking-tight text-white sm:text-xl">
                          Advanced Trading Terminal
                        </h3>
                        <span className="rounded-full border border-[#00D68F]/20 bg-[#00D68F]/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-[#00D68F]">
                          Professional
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-gray-400 sm:text-sm">
                        Live markets, chart analysis and trading tools.
                      </p>
                    </div>

                    <div className="flex w-fit items-center gap-2 rounded-lg border border-[#263247] bg-[#080D18] px-3 py-2 text-xs font-semibold text-gray-300">
                      <span className="h-2 w-2 animate-pulse rounded-full bg-[#00D68F]" />
                      DEMO WORKSPACE
                    </div>
                  </div>
                </div>

               
<div className="grid min-w-0 grid-cols-1 gap-4 p-3 sm:gap-5 sm:p-5 xl:grid-cols-[minmax(0,1fr)_340px]">
  <div className="min-w-0">
    <TradingChart
      selectedMarketSymbol={terminalSymbol}
      onSelectedMarketChange={setTerminalSymbol}
    />
  </div>

  <div className="min-w-0">
    <TradePanel
      selectedMarketSymbol={terminalSymbol}
      onSelectedMarketChange={setTerminalSymbol}
    />
  </div>
</div>
              </div>

              {/* Trading Performance */}
              <div className="mt-7">
                <div className="mb-4">
                  <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#00D68F]">
                    Account Analytics
                  </p>
                  <h3 className="mt-1 text-xl font-bold text-white">
                    Trading Performance
                  </h3>
                  <p className="mt-1 text-sm text-gray-400">
                    Monitor your trading results and historical performance.
                  </p>
                </div>

                <DashboardPerformanceChart
                  trades={dashboardHistory}
                  currency={currency}
                />

                <p className="mt-3 text-xs leading-relaxed text-gray-500">
                  Performance statistics are based on the latest available
                  completed trades returned by Deriv, not necessarily your
                  entire account history.
                </p>
              </div>
            </>
                  ) : activePage === "Smart Market Scanner" ? (
            <SmartMarketScanner
              onSelectMarket={(symbol) => {
                setTerminalSymbol(symbol);
                setActivePage("Dashboard");
                setMobileMenuOpen(false);
              }}
            />
          ) : activePage === "Economic Calendar" ? (
            <EconomicCalendar />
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
            <div className="rounded-2xl border border-[#263247] bg-[#111827] p-6 sm:p-8">
              <h3 className="text-xl font-semibold">{activePage}</h3>
              <p className="mt-3 text-sm text-gray-400">
                This section is ready for development. We will build its
                functionality step by step.
              </p>
            </div>
          )}
        </div>
      </section>
    </main>
  );
}
