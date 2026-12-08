
type Trade = {
  profit?: number | string;
  buy_price?: number | string;
  sell_price?: number | string;
  purchase_time?: number;
  sell_time?: number;
  transaction_time?: number;
};

type Props = {
  trades: Trade[];
  currency: string;
};

function getProfit(trade: Trade) {
  const profit =
    trade.profit !== undefined && trade.profit !== null
      ? Number(trade.profit)
      : Number(trade.sell_price ?? 0) -
        Number(trade.buy_price ?? 0);

  return Number.isFinite(profit) ? profit : 0;
}

function formatMoney(value: number, currency: string) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  }).format(value);
}

export default function DashboardPerformanceChart({
  trades,
  currency,
}: Props) {
  const chronologicalTrades = [...trades].sort((a, b) => {
    const timeA =
      a.sell_time ?? a.transaction_time ?? a.purchase_time ?? 0;

    const timeB =
      b.sell_time ?? b.transaction_time ?? b.purchase_time ?? 0;

    return timeA - timeB;
  });

  let runningProfit = 0;

  const values = chronologicalTrades.map((trade) => {
    runningProfit += getProfit(trade);
    return runningProfit;
  });

  if (values.length === 0) {
    return (
      <div className="rounded-xl border border-gray-800 bg-[#111827] p-6">
        <h3 className="text-lg font-semibold">
          Trading Performance
        </h3>
        <p className="mt-2 text-sm text-gray-400">
          Cumulative profit and loss from your completed trades.
        </p>
        <div className="flex h-64 items-center justify-center text-sm text-gray-500">
          No completed trade data available yet.
        </div>
      </div>
    );
  }

  const width = 800;
  const height = 260;
  const padding = 30;

  const minValue = Math.min(0, ...values);
  const maxValue = Math.max(0, ...values);
  const range = Math.max(maxValue - minValue, 1);

  const points = values.map((value, index) => {
    const x =
      padding +
      (index / Math.max(values.length - 1, 1)) *
        (width - padding * 2);

    const y =
      height -
      padding -
      ((value - minValue) / range) *
        (height - padding * 2);

    return { x, y };
  });

  const linePath = points
    .map(
      (point, index) =>
        `${index === 0 ? "M" : "L"} ${point.x} ${point.y}`
    )
    .join(" ");

  const zeroY =
    height -
    padding -
    ((0 - minValue) / range) *
      (height - padding * 2);

  const finalProfit = values[values.length - 1];

  return (
    <div className="rounded-xl border border-gray-800 bg-[#111827] p-6">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-lg font-semibold">
            Trading Performance
          </h3>
          <p className="mt-1 text-sm text-gray-400">
            Cumulative profit / loss
          </p>
        </div>

        <div>
          <p className="text-xs text-gray-500">
            Cumulative result
          </p>
          <p
            className={`mt-1 text-xl font-bold ${
              finalProfit >= 0
                ? "text-emerald-400"
                : "text-red-400"
            }`}
          >
            {formatMoney(finalProfit, currency)}
          </p>
        </div>
      </div>

      <div className="w-full overflow-hidden">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label="Cumulative trading profit and loss chart"
          className="h-auto w-full"
        >
          <line
            x1={padding}
            y1={zeroY}
            x2={width - padding}
            y2={zeroY}
            stroke="#475569"
            strokeDasharray="5 5"
            strokeWidth="1"
          />

          <path
            d={linePath}
            fill="none"
            stroke="#00D68F"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {points.length > 0 && (
            <circle
              cx={points[points.length - 1].x}
              cy={points[points.length - 1].y}
              r="5"
              fill="#00D68F"
            />
          )}
        </svg>
      </div>

      <div className="mt-3 flex justify-between text-xs text-gray-500">
        <span>Earliest recorded trade</span>
        <span>Latest recorded trade</span>
      </div>

      <p className="mt-4 text-xs text-gray-500">
        Based on {trades.length} available completed trades.
        This chart does not represent account balance or
        unrealised profit and loss.
      </p>
    </div>
  );
}
