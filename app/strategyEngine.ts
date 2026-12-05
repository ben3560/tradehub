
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

export type CustomStrategyConfig = {
  name: string;
  indicator: string;
  condition: string;
};

function movingAverage(
  prices: number[],
  period: number
): number | null {
  if (prices.length < period) return null;

  const recentPrices = prices.slice(-period);

  return recentPrices.reduce((sum, price) => sum + price, 0) / period;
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
  if (gains === 0) return 0;

  const averageGain = gains / period;
  const averageLoss = losses / period;
  const rs = averageGain / averageLoss;

  return 100 - 100 / (1 + rs);
}

function calculateEMA(
  prices: number[],
  period: number
): number[] {
  if (prices.length === 0) return [];

  const multiplier = 2 / (period + 1);
  const result = [prices[0]];

  for (let i = 1; i < prices.length; i++) {
    const ema =
      prices[i] * multiplier +
      result[i - 1] * (1 - multiplier);

    result.push(ema);
  }

  return result;
}

function calculateMACD(prices: number[]) {
  if (prices.length < 35) return null;

  const fastEMA = calculateEMA(prices, 12);
  const slowEMA = calculateEMA(prices, 26);

  const macdLine = prices.map(
    (_, index) => fastEMA[index] - slowEMA[index]
  );

  const signalLine = calculateEMA(macdLine, 9);

  const last = prices.length - 1;
  const previous = last - 1;

  return {
    previousMACD: macdLine[previous],
    currentMACD: macdLine[last],
    previousSignal: signalLine[previous],
    currentSignal: signalLine[last],
  };
}

function calculateBollingerBands(prices: number[]) {
  const period = 20;

  if (prices.length < period) return null;

  const recent = prices.slice(-period);
  const average = movingAverage(prices, period);

  if (average === null) return null;

  const variance =
    recent.reduce(
      (sum, price) => sum + Math.pow(price - average, 2),
      0
    ) / period;

  const standardDeviation = Math.sqrt(variance);

  return {
    middle: average,
    upper: average + standardDeviation * 2,
    lower: average - standardDeviation * 2,
  };
}

function result(
  strategy: string,
  signal: TradeSignal,
  reason: string
): StrategyResult {
  return { strategy, signal, reason };
}

function validPrices(candles: MarketCandle[]): boolean {
  return (
    candles.length > 0 &&
    candles.every(
      (candle) =>
        Number.isFinite(candle.close) && candle.close > 0
    )
  );
}

export function analyseCustomStrategy(
  candles: MarketCandle[],
  config: CustomStrategyConfig
): StrategyResult {
  const strategy = config.name || "Custom Strategy";

  if (!validPrices(candles)) {
    return result(strategy, "NONE", "Invalid market data.");
  }

  const prices = candles.map((candle) => candle.close);
  const latestPrice = prices[prices.length - 1];
  const previousPrice = prices[prices.length - 2];

  if (config.indicator === "Moving Average") {
    if (prices.length < 22) {
      return result(strategy, "NONE", "Waiting for enough market data.");
    }

    const previousPrices = prices.slice(0, -1);

    const previousShort = movingAverage(previousPrices, 9);
    const previousLong = movingAverage(previousPrices, 21);
    const currentShort = movingAverage(prices, 9);
    const currentLong = movingAverage(prices, 21);

    if (
      previousShort === null ||
      previousLong === null ||
      currentShort === null ||
      currentLong === null
    ) {
      return result(strategy, "NONE", "Waiting for moving average data.");
    }

    const bullish =
      previousShort <= previousLong &&
      currentShort > currentLong;

    const bearish =
      previousShort >= previousLong &&
      currentShort < currentLong;

    if (
      (config.condition === "Crossover" ||
        config.condition === "Cross Above") &&
      bullish
    ) {
      return result(strategy, "CALL", "Bullish moving average crossover detected.");
    }

    if (
      (config.condition === "Crossover" ||
        config.condition === "Cross Below") &&
      bearish
    ) {
      return result(strategy, "PUT", "Bearish moving average crossover detected.");
    }

    return result(strategy, "NONE", "No qualifying moving average crossover.");
  }

  if (config.indicator === "RSI") {
    const rsi = calculateRSI(prices);

    if (rsi === null) {
      return result(strategy, "NONE", "Waiting for RSI data.");
    }

    if (
      (config.condition === "Oversold" ||
        config.condition === "Crossover") &&
      rsi < 30
    ) {
      return result(strategy, "CALL", `RSI ${rsi.toFixed(2)}: oversold condition.`);
    }

    if (
      (config.condition === "Overbought" ||
        config.condition === "Crossover") &&
      rsi > 70
    ) {
      return result(strategy, "PUT", `RSI ${rsi.toFixed(2)}: overbought condition.`);
    }

    return result(strategy, "NONE", `RSI ${rsi.toFixed(2)}: no qualifying condition.`);
  }

  if (config.indicator === "MACD") {
    const macd = calculateMACD(prices);

    if (!macd) {
      return result(strategy, "NONE", "Waiting for MACD data.");
    }

    const bullish =
      macd.previousMACD <= macd.previousSignal &&
      macd.currentMACD > macd.currentSignal;

    const bearish =
      macd.previousMACD >= macd.previousSignal &&
      macd.currentMACD < macd.currentSignal;

    if (
      (config.condition === "Crossover" ||
        config.condition === "Cross Above") &&
      bullish
    ) {
      return result(strategy, "CALL", "Bullish MACD crossover detected.");
    }

    if (
      (config.condition === "Crossover" ||
        config.condition === "Cross Below") &&
      bearish
    ) {
      return result(strategy, "PUT", "Bearish MACD crossover detected.");
    }

    return result(strategy, "NONE", "No qualifying MACD crossover.");
  }

  if (config.indicator === "Bollinger Bands") {
    const bands = calculateBollingerBands(prices);

    if (!bands || previousPrice === undefined) {
      return result(strategy, "NONE", "Waiting for Bollinger Bands data.");
    }

    const crossedAbove =
      previousPrice <= bands.upper && latestPrice > bands.upper;

    const crossedBelow =
      previousPrice >= bands.lower && latestPrice < bands.lower;

    if (
      (config.condition === "Cross Above" ||
        config.condition === "Crossover") &&
      crossedAbove
    ) {
      return result(strategy, "CALL", "Price crossed above the upper Bollinger Band.");
    }

    if (
      (config.condition === "Cross Below" ||
        config.condition === "Crossover") &&
      crossedBelow
    ) {
      return result(strategy, "PUT", "Price crossed below the lower Bollinger Band.");
    }

    if (
      config.condition === "Overbought" &&
      latestPrice > bands.upper
    ) {
      return result(strategy, "PUT", "Price is above the upper Bollinger Band.");
    }

    if (
      config.condition === "Oversold" &&
      latestPrice < bands.lower
    ) {
      return result(strategy, "CALL", "Price is below the lower Bollinger Band.");
    }

    return result(strategy, "NONE", "Price is within the qualifying Bollinger Band conditions.");
  }

  return result(strategy, "NONE", "Unsupported indicator.");
}

export function analyseMarket(
  candles: MarketCandle[],
  strategy: string
): StrategyResult {
  if (!validPrices(candles)) {
    return result(strategy, "NONE", "Invalid market data.");
  }

  const prices = candles.map((candle) => candle.close);

  if (strategy === "Moving Average Crossover") {
    return analyseCustomStrategy(candles, {
      name: strategy,
      indicator: "Moving Average",
      condition: "Crossover",
    });
  }

  if (strategy === "RSI Reversal") {
    return analyseCustomStrategy(candles, {
      name: strategy,
      indicator: "RSI",
      condition: "Crossover",
    });
  }

  if (strategy === "Trend Following") {
    if (prices.length < 21) {
      return result(strategy, "NONE", "Waiting for enough market data.");
    }

    const shortMA = movingAverage(prices, 9);
    const longMA = movingAverage(prices, 21);
    const latestPrice = prices[prices.length - 1];

    if (shortMA === null || longMA === null) {
      return result(strategy, "NONE", "Waiting for moving average data.");
    }

    if (shortMA > longMA && latestPrice > shortMA) {
      return result(strategy, "CALL", "Price is above the moving averages.");
    }

    if (shortMA < longMA && latestPrice < shortMA) {
      return result(strategy, "PUT", "Price is below the moving averages.");
    }

    return result(strategy, "NONE", "No qualifying trend detected.");
  }

  if (strategy === "Breakout Strategy") {
    if (prices.length < 21) {
      return result(strategy, "NONE", "Waiting for enough market data.");
    }

    const previousPrices = prices.slice(-21, -1);
    const previousHigh = Math.max(...previousPrices);
    const previousLow = Math.min(...previousPrices);
    const latestPrice = prices[prices.length - 1];

    if (latestPrice > previousHigh) {
      return result(strategy, "CALL", "Price has broken above the previous range.");
    }

    if (latestPrice < previousLow) {
      return result(strategy, "PUT", "Price has broken below the previous range.");
    }

    return result(strategy, "NONE", "No breakout detected.");
  }

  return result(strategy, "NONE", "Unsupported strategy.");
}

export type IndicatorSnapshot = {
  movingAverage9: number | null;
  movingAverage21: number | null;
  rsi: number | null;
  macdLine: number | null;
  macdSignal: number | null;
  bollingerUpper: number | null;
  bollingerMiddle: number | null;
  bollingerLower: number | null;
};

export function calculateIndicatorSnapshot(
  candles: MarketCandle[]
): IndicatorSnapshot {
  if (!validPrices(candles)) {
    return {
      movingAverage9: null,
      movingAverage21: null,
      rsi: null,
      macdLine: null,
      macdSignal: null,
      bollingerUpper: null,
      bollingerMiddle: null,
      bollingerLower: null,
    };
  }

  const prices = candles.map((candle) => candle.close);
  const macd = calculateMACD(prices);
  const bands = calculateBollingerBands(prices);

  return {
    movingAverage9: movingAverage(prices, 9),
    movingAverage21: movingAverage(prices, 21),
    rsi: calculateRSI(prices),
    macdLine: macd?.currentMACD ?? null,
    macdSignal: macd?.currentSignal ?? null,
    bollingerUpper: bands?.upper ?? null,
    bollingerMiddle: bands?.middle ?? null,
    bollingerLower: bands?.lower ?? null,
  };
}
