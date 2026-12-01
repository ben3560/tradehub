

"use client";

import { useEffect, useState } from "react";
import TradingChart from "./TradingChart";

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

export default function Home() {
  const [activePage, setActivePage] = useState("Dashboard");
  const [balance, setBalance] = useState<string | null>(null);
  const [currency, setCurrency] = useState("USD");
  const [accountStatus, setAccountStatus] = useState("Checking connection...");
  const [activeTrades, setActiveTrades] = useState<number | null>(null);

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
      try {
        const response = await fetch("/api/deriv/portfolio", {
          cache: "no-store",
        });

        if (!response.ok) {
          setActiveTrades(null);
          return;
        }

        const result = await response.json();
        const contracts = result.portfolio?.contracts;

        if (Array.isArray(contracts)) {
          setActiveTrades(contracts.length);
        } else {
          setActiveTrades(null);
        }
      } catch {
        setActiveTrades(null);
      }
    }

    loadAccount();
    loadActiveTrades();
  }, []);

  const formattedBalance =
    balance !== null
      ? new Intl.NumberFormat("en-US", {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        }).format(Number(balance))
      : "—";

  return (
    <main className="flex min-h-screen bg-[#080d18] text-white">
      <aside className="w-64 shrink-0 border-r border-gray-800 bg-[#0b1220] p-5">
        <div className="mb-10">
          <h1 className="text-2xl font-bold tracking-wide">
            <span className="text-[#00D68F]">F4FX</span>{" "}
            <span className="text-white font-medium">MARKETS</span>
          </h1>

          <p className="mt-2 text-sm font-medium text-[#00D68F]">
            Beyond the Trade.
          </p>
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

            <div className="mt-6 rounded-xl border border-gray-800 bg-[#111827] p-6">
              <h3 className="mb-4 text-lg font-semibold">
                Trading Overview
              </h3>
              <TradingChart />
            </div>
          </>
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
