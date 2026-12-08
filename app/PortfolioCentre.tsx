
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

type DerivAccount = {
  account_id?: string;
  balance?: string | number;
  currency?: string;
  account_type?: string;
};

type Contract = {
  contract_id?: number | string;
  buy_price?: number | string;
  bid_price?: number | string;
  payout?: number | string;
  profit?: number | string;
  shortcode?: string;
  longcode?: string;
  underlying?: string;
  underlying_symbol?: string;
  symbol?: string;
  contract_type?: string;
  purchase_time?: number;
  date_start?: number;
  expiry_time?: number;
  [key: string]: unknown;
};

type Props = {
  currency: string;
};

function numberValue(value: unknown): number {
  const number = Number(value ?? 0);
  return Number.isFinite(number) ? number : 0;
}

function formatMoney(value: number, currency: string) {
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(value);
  } catch {
    return `${currency} ${value.toFixed(2)}`;
  }
}

function formatDate(timestamp?: number) {
  if (!timestamp) return "—";
  return new Date(timestamp * 1000).toLocaleString();
}

function getContractProfit(contract: Contract) {
  if (contract.profit !== undefined && contract.profit !== null) {
    return numberValue(contract.profit);
  }

  if (contract.bid_price !== undefined) {
    return numberValue(contract.bid_price) -
      numberValue(contract.buy_price);
  }

  return 0;
}

function getMarket(contract: Contract) {
  return (
    contract.underlying_symbol ??
    contract.underlying ??
    contract.symbol ??
    "Unknown market"
  );
}

function getContractName(contract: Contract) {
  return (
    contract.shortcode ??
    contract.longcode ??
    contract.contract_type ??
    "Open contract"
  );
}

export default function PortfolioCentre({ currency }: Props) {
  const [balance, setBalance] = useState<number | null>(null);
  const [accountCurrency, setAccountCurrency] = useState(currency);
  const [accountStatus, setAccountStatus] = useState("Checking connection...");
  const [contracts, setContracts] = useState<Contract[]>([]);
  const [accountError, setAccountError] = useState("");
  const [portfolioError, setPortfolioError] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  const loadData = useCallback(async () => {
    setRefreshing(true);

    try {
      const [accountResponse, portfolioResponse] = await Promise.all([
        fetch("/api/deriv/account", { cache: "no-store" }),
        fetch("/api/deriv/portfolio", { cache: "no-store" }),
      ]);

      if (!accountResponse.ok) {
        setBalance(null);
        setAccountStatus(
          accountResponse.status === 401
            ? "Not connected"
            : "Unable to load account"
        );
        setAccountError(
          accountResponse.status === 401
            ? "Connect your Deriv demo account to view your portfolio."
            : "Your account information could not be loaded."
        );
      } else {
        const accountResult = await accountResponse.json();
        const demoAccount = accountResult.data?.find(
          (account: DerivAccount) => account.account_type === "demo"
        );

        if (demoAccount) {
          setBalance(numberValue(demoAccount.balance));
          setAccountCurrency(demoAccount.currency || currency);
          setAccountStatus("Connected · Demo account");
          setAccountError("");
        } else {
          setBalance(null);
          setAccountStatus("No demo account found");
          setAccountError("No Deriv demo account was found.");
        }
      }

      if (!portfolioResponse.ok) {
        setContracts([]);
        setPortfolioError(
          portfolioResponse.status === 401
            ? "Connect your Deriv demo account to view open positions."
            : "Open positions could not be loaded."
        );
      } else {
        const portfolioResult = await portfolioResponse.json();
        const openContracts = portfolioResult.portfolio?.contracts;

        if (!Array.isArray(openContracts)) {
          throw new Error("Unexpected portfolio response.");
        }

        setContracts(openContracts);
        setPortfolioError("");
      }

      setLastUpdated(new Date());
    } catch {
      setPortfolioError(
        "Unable to retrieve portfolio information. Please try again."
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [currency]);

  useEffect(() => {
    loadData();

    const interval = setInterval(loadData, 15000);

    return () => clearInterval(interval);
  }, [loadData]);

  const totalInvested = useMemo(
    () =>
      contracts.reduce(
        (total, contract) => total + numberValue(contract.buy_price),
        0
      ),
    [contracts]
  );

  const floatingProfit = useMemo(
    () =>
      contracts.reduce(
        (total, contract) => total + getContractProfit(contract),
        0
      ),
    [contracts]
  );

  const allSellValuesAvailable = contracts.every(
    (contract) => contract.bid_price !== undefined
  );

  const estimatedSellValue = useMemo(
    () =>
      contracts.reduce(
        (total, contract) =>
          total + numberValue(contract.bid_price),
        0
      ),
    [contracts]
  );

  const estimatedEquity =
    balance !== null && allSellValuesAvailable
      ? balance + estimatedSellValue
      : null;

  const accountConnected = balance !== null;
  const analyticsAvailable = accountConnected && !portfolioError;

  const marketAllocation = useMemo(() => {
    const grouped = new Map<string, number>();

    contracts.forEach((contract) => {
      const market = getMarket(contract);
      const invested = numberValue(contract.buy_price);

      grouped.set(market, (grouped.get(market) ?? 0) + invested);
    });

    return Array.from(grouped.entries())
      .map(([market, amount]) => ({
        market,
        amount,
        percentage:
          totalInvested > 0 ? (amount / totalInvested) * 100 : 0,
      }))
      .sort((a, b) => b.amount - a.amount);
  }, [contracts, totalInvested]);

  const winCount = contracts.filter(
    (contract) => getContractProfit(contract) > 0
  ).length;

  const lossCount = contracts.filter(
    (contract) => getContractProfit(contract) < 0
  ).length;

  const breakEvenCount = contracts.length - winCount - lossCount;

  const exposurePercentage =
    balance !== null && balance > 0
      ? (totalInvested / balance) * 100
      : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="text-xl font-semibold">Portfolio Overview</h3>
          <p className="mt-1 text-sm text-gray-400">
            Monitor your Deriv demo account, positions and portfolio exposure.
          </p>
        </div>

        <button
          onClick={loadData}
          disabled={refreshing}
          className="rounded-lg border border-gray-700 px-4 py-2 text-sm font-medium text-white transition hover:border-[#00D68F] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {refreshing ? "Refreshing..." : "Refresh Portfolio"}
        </button>
      </div>

      <div className="rounded-xl border border-gray-800 bg-[#111827] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm text-gray-400">Account connection</p>
            <p className="mt-1 font-semibold">{accountStatus}</p>
          </div>

          <span
            className={`rounded-full px-3 py-1 text-xs font-semibold ${
              accountConnected
                ? "bg-green-500/10 text-green-400"
                : "bg-yellow-500/10 text-yellow-400"
            }`}
          >
            {accountConnected ? "Demo connected" : "Not connected"}
          </span>
        </div>

        {accountError && (
          <p className="mt-3 text-sm text-yellow-400">{accountError}</p>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-gray-800 bg-[#111827] p-5">
          <p className="text-sm text-gray-400">Account Balance</p>
          <h4 className="mt-3 text-2xl font-bold">
            {loading
              ? "Loading..."
              : balance !== null
              ? formatMoney(balance, accountCurrency)
              : "—"}
          </h4>
          <p className="mt-2 text-xs text-gray-500">
            Reported by Deriv
          </p>
        </div>

        <div className="rounded-xl border border-gray-800 bg-[#111827] p-5">
          <p className="text-sm text-gray-400">Open Contracts</p>
          <h4 className="mt-3 text-2xl font-bold">
            {loading || !accountConnected ? "—" : contracts.length}
          </h4>
          <p className="mt-2 text-xs text-gray-500">
            Current open positions
          </p>
        </div>

        <div className="rounded-xl border border-gray-800 bg-[#111827] p-5">
          <p className="text-sm text-gray-400">Total Invested</p>
          <h4 className="mt-3 text-2xl font-bold">
            {loading || !accountConnected
              ? "—"
              : formatMoney(totalInvested, accountCurrency)}
          </h4>
          <p className="mt-2 text-xs text-gray-500">
            Purchase value of open contracts
          </p>
        </div>

        <div className="rounded-xl border border-gray-800 bg-[#111827] p-5">
          <p className="text-sm text-gray-400">Floating Profit / Loss</p>
          <h4
            className={`mt-3 text-2xl font-bold ${
              floatingProfit >= 0 ? "text-green-400" : "text-red-400"
            }`}
          >
            {loading || !accountConnected
              ? "—"
              : formatMoney(floatingProfit, accountCurrency)}
          </h4>
          <p className="mt-2 text-xs text-gray-500">
            Based on available contract values
          </p>
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <div className="rounded-xl border border-gray-800 bg-[#111827] p-5">
          <h3 className="text-lg font-semibold">Account Equity Overview</h3>
          <p className="mt-1 text-sm text-gray-400">
            Balance and estimated value of currently open positions.
          </p>

          {loading ? (
            <p className="mt-8 text-sm text-gray-400">Loading equity...</p>
          ) : !accountConnected ? (
            <p className="mt-8 text-sm text-gray-500">
              Connect Deriv to view account equity.
            </p>
          ) : (
            <div className="mt-6 space-y-5">
              <div>
                <p className="text-xs text-gray-500">Account balance</p>
                <p className="mt-1 text-xl font-semibold">
                  {formatMoney(balance, accountCurrency)}
                </p>
              </div>

              <div>
                <p className="text-xs text-gray-500">
                  Estimated open-position value
                </p>
                <p className="mt-1 text-xl font-semibold">
                  {allSellValuesAvailable
                    ? formatMoney(estimatedSellValue, accountCurrency)
                    : "Unavailable"}
                </p>
              </div>

              <div className="border-t border-gray-800 pt-4">
                <p className="text-xs text-gray-500">Estimated account equity</p>
                <p className="mt-1 text-2xl font-bold text-[#00D68F]">
                  {estimatedEquity !== null
                    ? formatMoney(estimatedEquity, accountCurrency)
                    : "Unavailable"}
                </p>
                <p className="mt-2 text-xs text-gray-500">
                  Calculated as account balance plus available open-position
                  bid values. This is an estimate, not an official Deriv
                  equity figure.
                </p>
              </div>
            </div>
          )}
        </div>

        <div className="rounded-xl border border-gray-800 bg-[#111827] p-5">
          <h3 className="text-lg font-semibold">Position Exposure</h3>
          <p className="mt-1 text-sm text-gray-400">
            How much of your reported account balance is invested in open
            contracts.
          </p>

          {loading ? (
            <p className="mt-8 text-sm text-gray-400">Calculating exposure...</p>
          ) : !analyticsAvailable ? (
            <p className="mt-8 text-sm text-gray-500">
              Portfolio exposure is unavailable.
            </p>
          ) : (
            <div className="mt-8">
              <div className="flex items-end justify-between gap-3">
                <div>
                  <p className="text-xs text-gray-500">Invested amount</p>
                  <p className="mt-1 text-2xl font-bold">
                    {formatMoney(totalInvested, accountCurrency)}
                  </p>
                </div>

                <p className="text-xl font-semibold text-[#00D68F]">
                  {exposurePercentage !== null
                    ? `${exposurePercentage.toFixed(1)}%`
                    : "—"}
                </p>
              </div>

              <div className="mt-5 h-3 overflow-hidden rounded-full bg-gray-800">
                <div
                  className="h-full rounded-full bg-[#00D68F] transition-all"
                  style={{
                    width: `${Math.min(exposurePercentage ?? 0, 100)}%`,
                  }}
                />
              </div>

              <div className="mt-3 flex justify-between text-xs text-gray-500">
                <span>0%</span>
                <span>100% of balance</span>
              </div>

              {exposurePercentage !== null && exposurePercentage > 100 && (
                <p className="mt-3 text-xs text-yellow-400">
                  Invested value exceeds the reported account balance.
                </p>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <div className="rounded-xl border border-gray-800 bg-[#111827] p-5">
          <h3 className="text-lg font-semibold">Portfolio Allocation</h3>
          <p className="mt-1 text-sm text-gray-400">
            Distribution of invested capital across markets.
          </p>

          {loading ? (
            <p className="mt-8 text-sm text-gray-400">Loading allocation...</p>
          ) : !analyticsAvailable ? (
            <p className="mt-8 text-sm text-gray-500">
              Allocation data is unavailable.
            </p>
          ) : marketAllocation.length === 0 ? (
            <p className="mt-8 text-sm text-gray-500">
              No open positions to analyse yet.
            </p>
          ) : (
            <div className="mt-6 space-y-5">
              {marketAllocation.map((item) => (
                <div key={item.market}>
                  <div className="mb-2 flex items-center justify-between gap-3 text-sm">
                    <span className="font-medium text-gray-200">
                      {item.market}
                    </span>
                    <span className="text-gray-400">
                      {item.percentage.toFixed(1)}%
                    </span>
                  </div>

                  <div className="h-2.5 overflow-hidden rounded-full bg-gray-800">
                    <div
                      className="h-full rounded-full bg-[#00D68F]"
                      style={{ width: `${item.percentage}%` }}
                    />
                  </div>

                  <p className="mt-1 text-xs text-gray-500">
                    {formatMoney(item.amount, accountCurrency)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-gray-800 bg-[#111827] p-5">
          <h3 className="text-lg font-semibold">Open Position Results</h3>
          <p className="mt-1 text-sm text-gray-400">
            Current profit and loss classification of open contracts.
          </p>

          {loading ? (
            <p className="mt-8 text-sm text-gray-400">Analysing positions...</p>
          ) : !analyticsAvailable ? (
            <p className="mt-8 text-sm text-gray-500">
              Position results are unavailable.
            </p>
          ) : contracts.length === 0 ? (
            <p className="mt-8 text-sm text-gray-500">
              No open contracts to classify.
            </p>
          ) : (
            <div className="mt-6 space-y-5">
              <div className="grid grid-cols-3 gap-3">
                <div className="rounded-lg bg-green-500/10 p-3">
                  <p className="text-xs text-gray-400">Positive</p>
                  <p className="mt-2 text-2xl font-bold text-green-400">
                    {winCount}
                  </p>
                </div>

                <div className="rounded-lg bg-red-500/10 p-3">
                  <p className="text-xs text-gray-400">Negative</p>
                  <p className="mt-2 text-2xl font-bold text-red-400">
                    {lossCount}
                  </p>
                </div>

                <div className="rounded-lg bg-gray-700/40 p-3">
                  <p className="text-xs text-gray-400">Unchanged</p>
                  <p className="mt-2 text-2xl font-bold text-gray-300">
                    {breakEvenCount}
                  </p>
                </div>
              </div>

              <div className="flex h-4 overflow-hidden rounded-full bg-gray-800">
                <div
                  className="bg-green-400"
                  style={{
                    width: `${(winCount / contracts.length) * 100}%`,
                  }}
                />
                <div
                  className="bg-red-400"
                  style={{
                    width: `${(lossCount / contracts.length) * 100}%`,
                  }}
                />
                <div
                  className="bg-gray-500"
                  style={{
                    width: `${(breakEvenCount / contracts.length) * 100}%`,
                  }}
                />
              </div>

              <p className="text-xs text-gray-500">
                These are current open-contract valuations, not completed
                trade win and loss statistics.
              </p>
            </div>
          )}
        </div>
      </div>

      <div className="rounded-xl border border-gray-800 bg-[#111827] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-lg font-semibold">Open Positions</h3>
            <p className="mt-1 text-sm text-gray-400">
              Live contracts currently held in your demo account.
            </p>
          </div>

          <div className="text-sm text-gray-400">
            {accountConnected ? contracts.length : "—"} positions
          </div>
        </div>

        {loading ? (
          <div className="py-12 text-center text-sm text-gray-400">
            Loading portfolio...
          </div>
        ) : portfolioError ? (
          <div className="mt-5 rounded-lg border border-yellow-500/20 bg-yellow-500/5 p-5 text-sm text-yellow-300">
            {portfolioError}
          </div>
        ) : !accountConnected ? (
          <div className="py-12 text-center">
            <p className="font-medium text-gray-300">
              Your portfolio is waiting for a Deriv connection.
            </p>
            <p className="mt-2 text-sm text-gray-500">
              Connect your demo account to see your open positions here.
            </p>
          </div>
        ) : contracts.length === 0 ? (
          <div className="py-12 text-center">
            <p className="font-medium text-gray-300">No open positions</p>
            <p className="mt-2 text-sm text-gray-500">
              When you have open demo contracts, they will appear here.
            </p>
          </div>
        ) : (
          <div className="mt-5 overflow-x-auto">
            <table className="w-full min-w-[850px] text-left text-sm">
              <thead className="border-b border-gray-800 text-xs uppercase text-gray-500">
                <tr>
                  <th className="px-3 py-3">Market</th>
                  <th className="px-3 py-3">Contract</th>
                  <th className="px-3 py-3">Contract ID</th>
                  <th className="px-3 py-3">Purchase Time</th>
                  <th className="px-3 py-3">Invested</th>
                  <th className="px-3 py-3">Current Value</th>
                  <th className="px-3 py-3">Profit / Loss</th>
                </tr>
              </thead>

              <tbody>
                {contracts.map((contract, index) => {
                  const profit = getContractProfit(contract);
                  const key =
                    contract.contract_id ?? `${getMarket(contract)}-${index}`;

                  return (
                    <tr
                      key={key}
                      className="border-b border-gray-800/70 last:border-0"
                    >
                      <td className="px-3 py-4 font-medium text-white">
                        {getMarket(contract)}
                      </td>
                      <td className="max-w-[240px] truncate px-3 py-4 text-gray-300">
                        {getContractName(contract)}
                      </td>
                      <td className="px-3 py-4 text-gray-400">
                        {contract.contract_id ?? "—"}
                      </td>
                      <td className="px-3 py-4 text-gray-400">
                        {formatDate(
                          contract.purchase_time ?? contract.date_start
                        )}
                      </td>
                      <td className="px-3 py-4 text-gray-300">
                        {formatMoney(
                          numberValue(contract.buy_price),
                          accountCurrency
                        )}
                      </td>
                      <td className="px-3 py-4 text-gray-300">
                        {contract.bid_price !== undefined
                          ? formatMoney(
                              numberValue(contract.bid_price),
                              accountCurrency
                            )
                          : "—"}
                      </td>
                      <td
                        className={`px-3 py-4 font-semibold ${
                          profit >= 0 ? "text-green-400" : "text-red-400"
                        }`}
                      >
                        {formatMoney(profit, accountCurrency)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-gray-500">
        <p>
          Portfolio values are retrieved from Deriv demo accounts. Estimated
          values are not guaranteed payouts.
        </p>

        <p>
          {lastUpdated
            ? `Last updated: ${lastUpdated.toLocaleTimeString()}`
            : "Waiting for first update"}
        </p>
      </div>
    </div>
  );
}
