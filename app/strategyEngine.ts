export type TradeSignal = "CALL" | "PUT" | "NONE";

export type MarketCandle = {
  open: number;
  high: number;
  low: number;
  close: number;
  epoch?: number;
};

export type StrategyResult = {
  signal: TradeSignal;
  strategy: string;
  reason: string;
};

function movingAverage(
  prices: number[],
  period: number
): number | null {
  if (prices.length < period) return null;

  const recentPrices = prices.slice(-period);

  return (
    recentPrices.reduce((total, price) => total + price, 0) /
    period
  );
}

function calculateRSI(
  prices: number[],
  period = 14
): number | null {
  if (prices.length <= period) return null;

  let gains = 0;
  let losses = 0;

  for (let i = prices.length - period; i < prices.length; i++) {
    const change = prices[i] - prices[i - 1];

    if (change > 0) gains += change;
    else losses += Math.abs(change);
  }

  if (losses === 0) return 100;

  const averageGain = gains / period;
  const averageLoss = losses / period;

  const rs = averageGain / averageLoss;

  return 100 - 100 / (1 + rs);
}

export function analyseMarket(
  candles: MarketCandle[],
  strategy: string
): StrategyResult {
      if (candles.length < 22) {
    return {
      signal: "NONE",
      strategy,
      reason: "Waiting for enough market data to confirm a signal.",
    };
  }
  const prices = candles.map((candle) => candle.close);

  if (prices.some((price) => !Number.isFinite(price) || price <= 0)) {
    return {
      signal: "NONE",
      strategy,
      reason: "Invalid market data.",
    };
  }

  if (strategy === "Moving Average Crossover") {
  if (prices.length < 22) {
    return {
      signal: "NONE",
      strategy,
      reason: "Waiting for enough market data.",
    };
  }

  const previousPrices = prices.slice(0, -1);

  const previousShortMA = movingAverage(previousPrices, 9);
  const previousLongMA = movingAverage(previousPrices, 21);

  const currentShortMA = movingAverage(prices, 9);
  const currentLongMA = movingAverage(prices, 21);

  if (
    previousShortMA === null ||
    previousLongMA === null ||
    currentShortMA === null ||
    currentLongMA === null
  ) {
    return {
      signal: "NONE",
      strategy,
      reason: "Waiting for enough market data.",
    };
  }

  if (
    previousShortMA <= previousLongMA &&
    currentShortMA > currentLongMA
  ) {
    return {
      signal: "CALL",
      strategy,
      reason: "Bullish moving average crossover detected.",
    };
  }

  if (
    previousShortMA >= previousLongMA &&
    currentShortMA < currentLongMA
  ) {
    return {
      signal: "PUT",
      strategy,
      reason: "Bearish moving average crossover detected.",
    };
  }

  return {
    signal: "NONE",
    strategy,
    reason: "No new moving average crossover detected. Waiting.",
  };
}
  

  if (strategy === "RSI Reversal") {
    const rsi = calculateRSI(prices);

    if (rsi === null) {
      return {
        signal: "NONE",
        strategy,
        reason: "Waiting for enough market data.",
      };
    }

    if (rsi < 30) {
      return {
        signal: "CALL",
        strategy,
        reason: `RSI is ${rsi.toFixed(2)}: oversold condition.`,
      };
    }

    if (rsi > 70) {
      return {
        signal: "PUT",
        strategy,
        reason: `RSI is ${rsi.toFixed(2)}: overbought condition.`,
      };
    }
  }

  if (strategy === "Trend Following") {
    const shortMA = movingAverage(prices, 9);
    const longMA = movingAverage(prices, 21);

    if (shortMA === null || longMA === null) {
      return {
        signal: "NONE",
        strategy,
        reason: "Waiting for enough market data.",
      };
    }

    if (shortMA > longMA && prices[prices.length - 1] > shortMA) {
      return {
        signal: "CALL",
        strategy,
        reason: "Price is above the moving averages.",
      };
    }

    if (shortMA < longMA && prices[prices.length - 1] < shortMA) {
      return {
        signal: "PUT",
        strategy,
        reason: "Price is below the moving averages.",
      };
    }
  }

  if (strategy === "Breakout Strategy") {
    if (prices.length < 21) {
      return {
        signal: "NONE",
        strategy,
        reason: "Waiting for enough market data.",
      };
    }

    const previousPrices = prices.slice(-21, -1);
    const previousHigh = Math.max(...previousPrices);
    const previousLow = Math.min(...previousPrices);
    const latestPrice = prices[prices.length - 1];

    if (latestPrice > previousHigh) {
      return {
        signal: "CALL",
        strategy,
        reason: "Price has broken above the previous range.",
      };
    }

    if (latestPrice < previousLow) {
      return {
        signal: "PUT",
        strategy,
        reason: "Price has broken below the previous range.",
      };
    }
  }

  return {
    signal: "NONE",
    strategy,
    reason: "No qualifying trading signal.",
  };
}