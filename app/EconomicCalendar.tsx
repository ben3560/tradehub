
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

type Impact = "low" | "medium" | "high";

type CalendarEvent = {
  id: string;
  eventId?: string;
  time: string;
  period?: string | null;
  countryCode: string;
  currency: string;
  name: string;
  importance: Impact;
  type: "event" | "indicator" | "holiday" | string;
  sector?: string | null;
  unit?: string | null;
  multiplier?: string | null;
  digits?: number | null;
  actual: number | null;
  forecast: number | null;
  previous: number | null;
  revisedPrevious?: number | null;
  timeMode: "exact" | "date" | "notime" | "tentative" | string;
  source?: string;
  sourceUrl?: string | null;
};

type CalendarCountry = {
  code: string;
  name: string;
  currency: string;
};

const API_BASE = "https://biquote.io/api";

function getLocalDateString(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function getDateOffset(days: number) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return getLocalDateString(date);
}

function getApiDate(date: string, endOfDay = false) {
  const parsed = new Date(
    `${date}T${endOfDay ? "23:59:59" : "00:00:00"}`
  );

  return parsed.toISOString();
}

function formatNumber(value: number | null, event: CalendarEvent) {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "—";
  }

  const digits = Math.min(
    8,
    Math.max(0, Number(event.digits ?? 2))
  );

  const formatted = new Intl.NumberFormat(undefined, {
    minimumFractionDigits: 0,
    maximumFractionDigits: digits,
  }).format(value);

  const multiplier = event.multiplier?.toLowerCase();

  let suffix = "";

  if (multiplier === "thousands") suffix = "K";
  if (multiplier === "millions") suffix = "M";
  if (multiplier === "billions") suffix = "B";
  if (multiplier === "trillions") suffix = "T";

  if (event.unit === "percent") suffix += "%";
  else if (event.unit && !suffix) suffix = ` ${event.unit}`;

  return `${formatted}${suffix}`;
}

function formatEventDate(value: string, mode: string) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "Date unavailable";

  const datePart = date.toLocaleDateString(undefined, {
    weekday: "short",
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

  if (mode !== "exact") return datePart;

  return `${datePart} · ${date.toLocaleTimeString(undefined, {
    hour: "2-digit",
    minute: "2-digit",
  })}`;
}

function getCountdown(value: string, now: number) {
  const timestamp = new Date(value).getTime();

  if (!Number.isFinite(timestamp)) return "Time unavailable";

  const difference = timestamp - now;

  if (difference <= 0) return "Release time passed";

  const totalMinutes = Math.floor(difference / 60000);
  const days = Math.floor(totalMinutes / 1440);
  const hours = Math.floor((totalMinutes % 1440) / 60);
  const minutes = totalMinutes % 60;

  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${minutes}m`;

  return `${minutes}m`;
}

function getImpactStyles(impact: string) {
  switch (impact) {
    case "high":
      return {
        label: "HIGH",
        className: "border-red-500/30 bg-red-500/10 text-red-400",
        dot: "bg-red-400",
      };

    case "medium":
      return {
        label: "MEDIUM",
        className:
          "border-amber-500/30 bg-amber-500/10 text-amber-400",
        dot: "bg-amber-400",
      };

    default:
      return {
        label: "LOW",
        className:
          "border-slate-500/30 bg-slate-500/10 text-slate-400",
        dot: "bg-slate-400",
      };
  }
}

function getReleaseStatus(event: CalendarEvent, now: number) {
  const timestamp = new Date(event.time).getTime();

  if (event.actual !== null && event.actual !== undefined) {
    return {
      label: "Released",
      className: "text-emerald-400",
    };
  }

  if (Number.isFinite(timestamp) && timestamp < now) {
    return {
      label: "Awaiting data",
      className: "text-amber-400",
    };
  }

  return {
    label: "Upcoming",
    className: "text-blue-400",
  };
}

export default function EconomicCalendar() {
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [countries, setCountries] = useState<CalendarCountry[]>([]);

  const [fromDate, setFromDate] = useState(() => getDateOffset(0));
  const [toDate, setToDate] = useState(() => getDateOffset(7));

  const [countryFilter, setCountryFilter] = useState("all");
  const [impactFilter, setImpactFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");
  const [search, setSearch] = useState("");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [currentTime, setCurrentTime] = useState(Date.now());

  const [showOnlyUpcoming, setShowOnlyUpcoming] = useState(false);

  const fetchCalendar = useCallback(
    async (signal?: AbortSignal) => {
      try {
        setError("");

        const params = new URLSearchParams({
          from: getApiDate(fromDate),
          to: getApiDate(toDate, true),
          limit: "500",
        });

        const response = await fetch(
          `${API_BASE}/calendar?${params.toString()}`,
          {
            method: "GET",
            signal,
            cache: "no-store",
          }
        );

        if (!response.ok) {
          throw new Error(
            `Calendar service returned an error (${response.status}).`
          );
        }

        const data = await response.json();

        if (!Array.isArray(data)) {
          throw new Error("The calendar returned an unexpected response.");
        }

        const validEvents = data.filter(
          (event: CalendarEvent) =>
            event &&
            typeof event.id === "string" &&
            typeof event.name === "string" &&
            typeof event.time === "string"
        );

        setEvents(validEvents);
        setLastUpdated(new Date());
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") return;

        setError(
          err instanceof Error
            ? err.message
            : "Unable to load economic calendar."
        );
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [fromDate, toDate]
  );

  useEffect(() => {
    const controller = new AbortController();

    setLoading(true);
    fetchCalendar(controller.signal);

    const refreshInterval = setInterval(() => {
      fetchCalendar(controller.signal);
    }, 5 * 60 * 1000);

    return () => {
      controller.abort();
      clearInterval(refreshInterval);
    };
  }, [fetchCalendar]);

  useEffect(() => {
    const controller = new AbortController();

    async function fetchCountries() {
      try {
        const response = await fetch(`${API_BASE}/calendar/countries`, {
          signal: controller.signal,
          cache: "no-store",
        });

        if (!response.ok) return;

        const data = await response.json();

        if (Array.isArray(data)) {
          setCountries(data);
        }
      } catch {
        // Country names are optional; event data remains usable.
      }
    }

    fetchCountries();

    return () => controller.abort();
  }, []);

  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(Date.now());
    }, 30000);

    return () => clearInterval(timer);
  }, []);

  const filteredEvents = useMemo(() => {
    return events
      .filter((event) => {
        if (
          countryFilter !== "all" &&
          event.countryCode !== countryFilter
        ) {
          return false;
        }

        if (
          impactFilter !== "all" &&
          event.importance !== impactFilter
        ) {
          return false;
        }

        if (
          typeFilter !== "all" &&
          event.type !== typeFilter
        ) {
          return false;
        }

        if (
          showOnlyUpcoming &&
          new Date(event.time).getTime() < currentTime
        ) {
          return false;
        }

        const searchText =
          `${event.name} ${event.countryCode} ${event.currency} ${event.sector ?? ""}`
            .toLowerCase();

        if (!searchText.includes(search.toLowerCase())) {
          return false;
        }

        return true;
      })
      .sort(
        (a, b) =>
          new Date(a.time).getTime() - new Date(b.time).getTime()
      );
  }, [
    events,
    countryFilter,
    impactFilter,
    typeFilter,
    search,
    showOnlyUpcoming,
    currentTime,
  ]);

  const highImpactCount = filteredEvents.filter(
    (event) => event.importance === "high"
  ).length;

  const upcomingCount = filteredEvents.filter(
    (event) => new Date(event.time).getTime() >= currentTime
  ).length;

  const releasedCount = filteredEvents.filter(
    (event) => event.actual !== null && event.actual !== undefined
  ).length;

  const resetFilters = () => {
    setCountryFilter("all");
    setImpactFilter("all");
    setTypeFilter("all");
    setSearch("");
    setShowOnlyUpcoming(false);
  };

  return (
    <div className="space-y-6 pb-10 text-white">
      {/* Header */}
      <div className="relative overflow-hidden rounded-3xl border border-[#263247] bg-gradient-to-br from-[#14243b] via-[#101a2b] to-[#0b1220] p-6 sm:p-8">
        <div className="pointer-events-none absolute -right-16 -top-24 h-72 w-72 rounded-full bg-blue-500/10 blur-3xl" />

        <div className="relative z-10 flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
          <div>
            <div className="mb-3 flex items-center gap-2">
              <span className="rounded-full border border-blue-400/20 bg-blue-400/10 px-3 py-1 text-[10px] font-bold tracking-[0.2em] text-blue-300">
                F4FX MARKETS
              </span>
              <span className="text-xs text-gray-500">
                Market intelligence
              </span>
            </div>

            <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
              Economic <span className="text-blue-400">Calendar</span>
            </h1>

            <p className="mt-3 max-w-2xl text-sm leading-6 text-gray-400">
              Stay ahead of important global economic releases.
              Track central bank decisions, inflation, employment
              data and other market-moving events.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="rounded-xl border border-white/10 bg-black/20 px-4 py-3">
              <p className="text-[10px] uppercase tracking-wider text-gray-500">
                Your local time
              </p>
              <p className="mt-1 text-sm font-semibold">
                {new Date(currentTime).toLocaleTimeString(undefined, {
                  hour: "2-digit",
                  minute: "2-digit",
                  second: "2-digit",
                })}
              </p>
            </div>

            <button
              onClick={() => fetchCalendar()}
              disabled={loading}
              className="rounded-xl border border-blue-400/30 bg-blue-500/10 px-4 py-3 text-sm font-semibold text-blue-300 transition hover:bg-blue-500/20 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {loading ? "Refreshing..." : "↻ Refresh data"}
            </button>
          </div>
        </div>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-[#263247] bg-[#111827] p-5 transition hover:border-blue-500/30">
          <p className="text-xs font-medium text-gray-500">
            Events in selected period
          </p>
          <div className="mt-3 flex items-end justify-between">
            <p className="text-3xl font-bold tabular-nums">
              {filteredEvents.length}
            </p>
            <span className="text-xs text-blue-400">Total events</span>
          </div>
        </div>

        <div className="rounded-2xl border border-[#263247] bg-[#111827] p-5 transition hover:border-red-500/30">
          <p className="text-xs font-medium text-gray-500">
            High-impact events
          </p>
          <div className="mt-3 flex items-end justify-between">
            <p className="text-3xl font-bold tabular-nums text-red-400">
              {highImpactCount}
            </p>
            <span className="text-xs text-red-400">Major releases</span>
          </div>
        </div>

        <div className="rounded-2xl border border-[#263247] bg-[#111827] p-5 transition hover:border-emerald-500/30">
          <p className="text-xs font-medium text-gray-500">
            Upcoming / released
          </p>
          <div className="mt-3 flex items-end justify-between">
            <p className="text-3xl font-bold tabular-nums text-emerald-400">
              {upcomingCount}
              <span className="mx-2 text-gray-600">/</span>
              <span className="text-gray-400">{releasedCount}</span>
            </p>
            <span className="text-xs text-gray-500">Filtered events</span>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="rounded-2xl border border-[#263247] bg-[#111827] p-5">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold">Calendar filters</h2>
            <p className="mt-1 text-xs text-gray-500">
              Narrow events by date, country, impact and category.
            </p>
          </div>

          <button
            onClick={resetFilters}
            className="text-xs font-semibold text-blue-400 transition hover:text-blue-300"
          >
            Reset filters
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
          <label className="block">
            <span className="mb-2 block text-xs text-gray-500">
              From date
            </span>
            <input
              type="date"
              value={fromDate}
              max={toDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="w-full rounded-xl border border-[#2b3a50] bg-[#0b1220] px-3 py-3 text-sm text-white outline-none transition focus:border-blue-500"
            />
          </label>

          <label className="block">
            <span className="mb-2 block text-xs text-gray-500">
              To date
            </span>
            <input
              type="date"
              value={toDate}
              min={fromDate}
              onChange={(e) => setToDate(e.target.value)}
              className="w-full rounded-xl border border-[#2b3a50] bg-[#0b1220] px-3 py-3 text-sm text-white outline-none transition focus:border-blue-500"
            />
          </label>

          <label className="block">
            <span className="mb-2 block text-xs text-gray-500">
              Country / region
            </span>
            <select
              value={countryFilter}
              onChange={(e) => setCountryFilter(e.target.value)}
              className="w-full rounded-xl border border-[#2b3a50] bg-[#0b1220] px-3 py-3 text-sm text-white outline-none focus:border-blue-500"
            >
              <option value="all">All countries</option>
              {countries.map((country) => (
                <option key={country.code} value={country.code}>
                  {country.name} ({country.currency})
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="mb-2 block text-xs text-gray-500">
              Impact level
            </span>
            <select
              value={impactFilter}
              onChange={(e) => setImpactFilter(e.target.value)}
              className="w-full rounded-xl border border-[#2b3a50] bg-[#0b1220] px-3 py-3 text-sm text-white outline-none focus:border-blue-500"
            >
              <option value="all">All impact levels</option>
              <option value="high">High impact</option>
              <option value="medium">Medium impact</option>
              <option value="low">Low impact</option>
            </select>
          </label>

          <label className="block">
            <span className="mb-2 block text-xs text-gray-500">
              Event category
            </span>
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="w-full rounded-xl border border-[#2b3a50] bg-[#0b1220] px-3 py-3 text-sm text-white outline-none focus:border-blue-500"
            >
              <option value="all">All categories</option>
              <option value="indicator">Economic indicators</option>
              <option value="event">Events</option>
              <option value="holiday">Holidays</option>
            </select>
          </label>
        </div>

        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full sm:max-w-md">
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-500">
              ⌕
            </span>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search events, currencies or countries..."
              className="w-full rounded-xl border border-[#2b3a50] bg-[#0b1220] py-3 pl-9 pr-4 text-sm text-white outline-none placeholder:text-gray-600 focus:border-blue-500"
            />
          </div>

          <label className="flex cursor-pointer items-center gap-2 text-xs text-gray-400">
            <input
              type="checkbox"
              checked={showOnlyUpcoming}
              onChange={(e) => setShowOnlyUpcoming(e.target.checked)}
              className="h-4 w-4 accent-blue-500"
            />
            Show upcoming events only
          </label>
        </div>
      </div>

      {/* Data source and status */}
      <div className="flex flex-col justify-between gap-2 text-xs sm:flex-row sm:items-center">
        <div className="flex flex-wrap items-center gap-2 text-gray-500">
          <span className="flex items-center gap-2 text-emerald-400">
            <span className="h-2 w-2 rounded-full bg-emerald-400" />
            Calendar feed
          </span>
          <span>·</span>
          <span>Source: BiQuote</span>
          <span>·</span>
          <span>Times shown in your local timezone</span>
        </div>

        <span className="text-gray-500">
          {lastUpdated
            ? `Last updated ${lastUpdated.toLocaleTimeString(undefined, {
                hour: "2-digit",
                minute: "2-digit",
              })}`
            : "Waiting for calendar data"}
        </span>
      </div>

      {/* Error */}
      {error && (
        <div className="rounded-2xl border border-red-500/20 bg-red-500/5 p-4">
          <p className="text-sm font-semibold text-red-400">
            Unable to refresh calendar data
          </p>
          <p className="mt-1 text-xs text-gray-400">{error}</p>
          <button
            onClick={() => fetchCalendar()}
            className="mt-3 text-xs font-semibold text-red-300 underline"
          >
            Try again
          </button>
        </div>
      )}

      {/* Event list */}
      <div className="overflow-hidden rounded-2xl border border-[#263247] bg-[#111827]">
        <div className="flex flex-col justify-between gap-2 border-b border-[#263247] px-5 py-4 sm:flex-row sm:items-center">
          <div>
            <h2 className="font-semibold">Economic releases</h2>
            <p className="mt-1 text-xs text-gray-500">
              {filteredEvents.length} matching events
            </p>
          </div>

          <div className="flex items-center gap-2 text-[10px] text-gray-500">
            <span className="h-2 w-2 rounded-full bg-red-400" />
            High
            <span className="ml-2 h-2 w-2 rounded-full bg-amber-400" />
            Medium
            <span className="ml-2 h-2 w-2 rounded-full bg-slate-400" />
            Low
          </div>
        </div>

        {loading && events.length === 0 ? (
          <div className="space-y-3 p-5">
            {[1, 2, 3, 4].map((item) => (
              <div
                key={item}
                className="h-24 animate-pulse rounded-xl bg-[#1a2638]"
              />
            ))}
          </div>
        ) : filteredEvents.length === 0 ? (
          <div className="px-5 py-16 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-[#2b3a50] bg-[#172235] text-2xl text-gray-500">
              ◷
            </div>
            <h3 className="mt-4 font-semibold">No matching events</h3>
            <p className="mt-2 text-sm text-gray-500">
              Try changing your filters or selecting a different date range.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#263247]">
            {filteredEvents.map((event) => {
              const impact = getImpactStyles(event.importance);
              const status = getReleaseStatus(event, currentTime);

              const eventTimestamp = new Date(event.time).getTime();
              const isUpcoming =
                Number.isFinite(eventTimestamp) &&
                eventTimestamp > currentTime;

              return (
                <div
                  key={event.id}
                  className="group px-4 py-5 transition hover:bg-[#172235]/60 sm:px-5"
                >
                  <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_auto] lg:items-center">
                    {/* Event name and details */}
                    <div className="min-w-0">
                      <div className="mb-2 flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-[9px] font-bold tracking-wider ${impact.className}`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${impact.dot}`}
                          />
                          {impact.label}
                        </span>

                        <span className="rounded-md border border-[#2b3a50] bg-[#0b1220] px-2 py-1 text-[9px] font-semibold uppercase text-gray-400">
                          {event.currency || event.countryCode}
                        </span>

                        <span className="text-[10px] capitalize text-gray-500">
                          {event.type}
                        </span>
                      </div>

                      <h3 className="text-sm font-semibold leading-5 text-gray-100 transition group-hover:text-blue-300">
                        {event.name}
                      </h3>

                      <p className="mt-1 text-xs text-gray-500">
                        {event.countryCode}
                        {event.sector ? ` · ${event.sector}` : ""}
                      </p>

                      <p className="mt-2 text-[11px] text-gray-400">
                        {formatEventDate(event.time, event.timeMode)}
                        {event.timeMode !== "exact" && (
                          <span className="ml-2 text-amber-400">
                            {event.timeMode === "tentative"
                              ? "Tentative time"
                              : "Time not confirmed"}
                          </span>
                        )}
                      </p>
                    </div>

                    {/* Financial figures */}
                    <div className="grid grid-cols-3 gap-2">
                      <div className="rounded-lg bg-[#0b1220] p-2.5">
                        <p className="text-[9px] uppercase tracking-wider text-gray-600">
                          Previous
                        </p>
                        <p className="mt-1 text-xs font-semibold text-gray-300">
                          {formatNumber(event.previous, event)}
                        </p>

                        {event.revisedPrevious !== null &&
                          event.revisedPrevious !== undefined && (
                            <p className="mt-1 text-[9px] text-amber-400">
                              Revised:{" "}
                              {formatNumber(event.revisedPrevious, event)}
                            </p>
                          )}
                      </div>

                      <div className="rounded-lg bg-[#0b1220] p-2.5">
                        <p className="text-[9px] uppercase tracking-wider text-gray-600">
                          Forecast
                        </p>
                        <p className="mt-1 text-xs font-semibold text-blue-300">
                          {formatNumber(event.forecast, event)}
                        </p>
                      </div>

                      <div className="rounded-lg bg-[#0b1220] p-2.5">
                        <p className="text-[9px] uppercase tracking-wider text-gray-600">
                          Actual
                        </p>
                        <p
                          className={`mt-1 text-xs font-semibold ${
                            event.actual !== null
                              ? "text-emerald-400"
                              : "text-gray-500"
                          }`}
                        >
                          {formatNumber(event.actual, event)}
                        </p>
                      </div>
                    </div>

                    {/* Status and countdown */}
                    <div className="flex items-center justify-between gap-4 lg:min-w-[145px] lg:flex-col lg:items-end lg:justify-center">
                      <div className={`text-xs font-semibold ${status.className}`}>
                        {status.label}
                      </div>

                      {event.timeMode === "exact" && isUpcoming ? (
                        <div className="text-right">
                          <p className="text-[9px] uppercase tracking-wider text-gray-600">
                            Time to release
                          </p>
                          <p className="mt-1 text-sm font-bold tabular-nums text-blue-300">
                            {getCountdown(event.time, currentTime)}
                          </p>
                        </div>
                      ) : (
                        <span className="text-[10px] text-gray-600">
                          {event.timeMode === "exact"
                            ? "Release time passed"
                            : "No exact countdown"}
                        </span>
                      )}
                    </div>
                  </div>

                  {event.sourceUrl && (
                    <div className="mt-3 text-right">
                      <a
                        href={event.sourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[10px] text-gray-500 transition hover:text-blue-400"
                      >
                        Original release source ↗
                      </a>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        <div className="border-t border-[#263247] px-5 py-3 text-center text-[10px] text-gray-600">
          Calendar information is provided by BiQuote and may be delayed,
          revised or unavailable. Always verify important releases with
          the original publishing institution.
        </div>
      </div>

      {/* Educational notice */}
      <div className="rounded-2xl border border-amber-500/15 bg-amber-500/5 p-4 sm:p-5">
        <div className="flex gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500/10 text-amber-400">
            !
          </div>
          <div>
            <h3 className="text-sm font-semibold text-amber-300">
              Trading around economic news
            </h3>
            <p className="mt-1 text-xs leading-5 text-gray-400">
              Economic announcements can cause rapid price movements,
              wider spreads and increased volatility. Impact classifications
              describe the event category, not a guaranteed market reaction.
              This calendar is informational and does not provide trading
              instructions or guarantee outcomes.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
