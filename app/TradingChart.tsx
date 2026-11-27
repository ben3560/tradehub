
"use client";

import { useEffect, useRef } from "react";
import {
  createChart,
  ColorType,
  CandlestickSeries,
} from "lightweight-charts";

export default function TradingChart() {
  const chartContainer = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!chartContainer.current) return;

    const chart = createChart(chartContainer.current, {
      width: chartContainer.current.clientWidth,
      height: 400,
      layout: {
        background: { type: ColorType.Solid, color: "#0b1220" },
        textColor: "#d1d5db",
      },
      grid: {
        vertLines: { color: "#1f2937" },
        horzLines: { color: "#1f2937" },
      },
      rightPriceScale: {
        borderColor: "#374151",
      },
      timeScale: {
        borderColor: "#374151",
        timeVisible: true,
      },
    });

    const candles = chart.addSeries(CandlestickSeries, {
      upColor: "#22c55e",
      downColor: "#ef4444",
      borderUpColor: "#22c55e",
      borderDownColor: "#ef4444",
      wickUpColor: "#22c55e",
      wickDownColor: "#ef4444",
    });

    candles.setData([
      { time: "2026-11-20", open: 100, high: 110, low: 95, close: 107 },
      { time: "2026-11-21", open: 107, high: 115, low: 103, close: 111 },
      { time: "2026-11-22", open: 111, high: 113, low: 98, close: 101 },
      { time: "2026-11-23", open: 101, high: 108, low: 97, close: 105 },
      { time: "2026-11-24", open: 105, high: 120, low: 103, close: 117 },
      { time: "2026-11-25", open: 117, high: 122, low: 110, close: 114 },
      { time: "2026-11-26", open: 114, high: 119, low: 108, close: 118 },
      { time: "2026-11-27", open: 118, high: 125, low: 115, close: 123 },
    ]);

    chart.timeScale().fitContent();

    const handleResize = () => {
      if (chartContainer.current) {
        chart.applyOptions({
          width: chartContainer.current.clientWidth,
        });
      }
    };

    window.addEventListener("resize", handleResize);

    return () => {
      window.removeEventListener("resize", handleResize);
      chart.remove();
    };
  }, []);

  return (
    <div
      ref={chartContainer}
      className="w-full overflow-hidden rounded-lg"
    />
  );
}
