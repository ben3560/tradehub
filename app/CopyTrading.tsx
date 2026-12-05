
"use client";

import { useState } from "react";

type CopyTab =
  | "Discover Traders"
  | "My Copies"
  | "Copy Activity"
  | "My Trader Profile"
  | "Settings";

const TABS: CopyTab[] = [
  "Discover Traders",
  "My Copies",
  "Copy Activity",
  "My Trader Profile",
  "Settings",
];

const AVAILABLE_MARKETS = [
  "R_75",
  "R_100",
  "BOOM500",
  "CRASH500",
];

export default function CopyTrading() {
  const [activeTab, setActiveTab] =
    useState<CopyTab>("Discover Traders");

  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState("Performance");

  const [traderName, setTraderName] = useState("");
  const [traderBio, setTraderBio] = useState("");
  const [traderExperience, setTraderExperience] =
  useState("Intermediate");

const [tradingStyle, setTradingStyle] =
  useState("Day Trading");

const [riskApproach, setRiskApproach] =
  useState("Moderate");

const [tradingDescription, setTradingDescription] =
  useState("");
  const [traderPhoto, setTraderPhoto] = useState("");
  const [traderMarkets, setTraderMarkets] = useState<string[]>([
    "R_75",
  ]);
  const [profilePublished, setProfilePublished] = useState(false);

  function toggleMarket(market: string) {
    setTraderMarkets((previous) =>
      previous.includes(market)
        ? previous.filter((item) => item !== market)
        : [...previous, market]
    );

    setProfilePublished(false);
  }

  function handlePublish(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!traderName.trim() || !traderBio.trim()) {
      return;
    }

    if (traderMarkets.length === 0) {
      return;
    }

    setProfilePublished(true);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold">Copy Trading</h2>
          <p className="mt-2 text-sm text-gray-400">
            Discover traders, follow their activity and manage your
            copied trading portfolio.
          </p>
        </div>

        <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-400">
          Demo workspace
        </span>
      </div>

      {/* Overview */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: "Traders Following", value: "—" },
          { label: "Active Copies", value: "—" },
          { label: "Copied Trades", value: "—" },
          { label: "Copy Portfolio P/L", value: "—" },
        ].map((item) => (
          <div
            key={item.label}
            className="rounded-xl border border-gray-800 bg-[#111827] p-5"
          >
            <p className="text-sm text-gray-400">{item.label}</p>
            <p className="mt-3 text-2xl font-bold text-white">
              {item.value}
            </p>
            <p className="mt-2 text-xs text-gray-500">
              Awaiting connected copy-trading data
            </p>
          </div>
        ))}
      </div>

      {/* Navigation */}
      <div className="flex gap-2 overflow-x-auto border-b border-gray-800 pb-3">
        {TABS.map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`whitespace-nowrap rounded-lg px-4 py-2.5 text-sm font-medium transition ${
              activeTab === tab
                ? "bg-emerald-500 text-black"
                : "bg-[#111827] text-gray-400 hover:text-white"
            }`}
          >
            {tab}
          </button>
        ))}
      </div>

      {/* Discover Traders */}
      {activeTab === "Discover Traders" && (
        <div className="space-y-5">
          <div>
            <h3 className="text-xl font-semibold">
              Discover Traders
            </h3>
            <p className="mt-1 text-sm text-gray-400">
              Find F4FX members whose trading activity you may want
              to follow.
            </p>
          </div>

          <div className="grid gap-3 md:grid-cols-[1fr_220px]">
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search traders by username..."
              className="w-full rounded-lg border border-gray-700 bg-[#080d18] p-3 text-sm text-white outline-none focus:border-emerald-500"
            />

            <select
              value={sortBy}
              onChange={(event) => setSortBy(event.target.value)}
              className="rounded-lg border border-gray-700 bg-[#080d18] p-3 text-sm text-white"
            >
              <option value="Performance">Sort by performance</option>
              <option value="Followers">Most followed</option>
              <option value="Experience">Trading experience</option>
              <option value="Newest">Newest members</option>
            </select>
          </div>

          <div className="rounded-xl border border-dashed border-gray-700 bg-[#111827] px-6 py-12 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-gray-800">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="26"
                height="26"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="text-emerald-400"
              >
                <path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                <circle cx="10" cy="7" r="4" />
                <path d="M20 21v-2a4 4 0 0 0-3-3.87" />
                <path d="M17 3.13a4 4 0 0 1 0 7.75" />
              </svg>
            </div>

            <h4 className="mt-5 text-lg font-semibold">
              Trader directory coming soon
            </h4>

            <p className="mx-auto mt-2 max-w-lg text-sm leading-6 text-gray-400">
              {search
                ? `There are no connected trader profiles to search for "${search}" yet.`
                : "F4FX trader profiles will appear here once member registration and the trader directory are connected."}
            </p>

            <p className="mt-4 text-xs text-gray-500">
              No sample performance figures or unverified trader
              profiles are displayed.
            </p>
          </div>
        </div>
      )}

      {/* My Copies */}
      {activeTab === "My Copies" && (
        <div className="rounded-xl border border-gray-800 bg-[#111827] p-8 text-center">
          <h3 className="text-lg font-semibold">My Copy Portfolio</h3>
          <p className="mt-2 text-sm text-gray-400">
            Traders you follow and their copy allocation details
            will appear here.
          </p>
          <p className="mt-3 text-xs text-gray-500">
            No copy relationships have been created.
          </p>
        </div>
      )}

      {/* Copy Activity */}
      {activeTab === "Copy Activity" && (
        <div className="rounded-xl border border-gray-800 bg-[#111827] p-8 text-center">
          <h3 className="text-lg font-semibold">
            Copy Trading Activity
          </h3>
          <p className="mt-2 text-sm text-gray-400">
            Your mirrored trades, execution status and results will
            be recorded here.
          </p>
          <p className="mt-3 text-xs text-gray-500">
            No copied trades are available yet.
          </p>
        </div>
      )}

      {/* My Trader Profile */}
      {activeTab === "My Trader Profile" && (
        <div className="grid gap-6 xl:grid-cols-2">
          <div className="rounded-xl border border-gray-800 bg-[#111827] p-6">
            <div className="mb-6">
              <h3 className="text-xl font-semibold">
                Create Your Trader Profile
              </h3>
              <p className="mt-2 text-sm text-gray-400">
                Introduce yourself to the F4FX trading community.
              </p>
            </div>

            <form onSubmit={handlePublish} className="space-y-5">
              <div>
                <label className="mb-2 block text-sm font-medium text-gray-300">
                  Trader username
                </label>
                <input
                  type="text"
                  value={traderName}
                  onChange={(event) => {
                    setTraderName(event.target.value);
                    setProfilePublished(false);
                  }}
                  maxLength={30}
                  required
                  placeholder="Choose your trader username"
                  className="w-full rounded-lg border border-gray-700 bg-[#080d18] p-3 text-sm text-white outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium text-gray-300">
                  Profile photo URL
                </label>
                <input
                  type="url"
                  value={traderPhoto}
                  onChange={(event) => {
                    setTraderPhoto(event.target.value);
                    setProfilePublished(false);
                  }}
                  placeholder="https://example.com/photo.jpg"
                  className="w-full rounded-lg border border-gray-700 bg-[#080d18] p-3 text-sm text-white outline-none focus:border-emerald-500"
                />
                <p className="mt-2 text-xs text-gray-500">
                  Photo uploads will be added when we build member accounts.
                </p>
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium text-gray-300">
                  Trading biography
                </label>
                <textarea
                  value={traderBio}
                  onChange={(event) => {
                    setTraderBio(event.target.value);
                    setProfilePublished(false);
                  }}
                  required
                  maxLength={500}
                  rows={5}
                  placeholder="Tell other members about your trading approach, experience and interests..."
                  className="w-full resize-y rounded-lg border border-gray-700 bg-[#080d18] p-3 text-sm text-white outline-none focus:border-emerald-500"
                />
                <p className="mt-1 text-right text-xs text-gray-500">
                  {traderBio.length}/500 characters
                </p>
              </div>

              <div>
                <label className="mb-3 block text-sm font-medium text-gray-300">
                  Markets you trade
                </label>

                <div className="grid grid-cols-2 gap-3">
                  {AVAILABLE_MARKETS.map((market) => (
                    <label
                      key={market}
                      className="flex cursor-pointer items-center gap-3 rounded-lg border border-gray-700 bg-[#080d18] p-3 text-sm text-white hover:border-emerald-500/50"
                    >
                      <input
                        type="checkbox"
                        checked={traderMarkets.includes(market)}
                        onChange={() => toggleMarket(market)}
                        className="h-4 w-4 accent-emerald-500"
                      />
                      {market}
                    </label>
                  ))}

<div>
  <label className="mb-2 block text-sm font-medium text-gray-300">
    Trading experience
  </label>
  <select
    value={traderExperience}
    onChange={(event) => {
      setTraderExperience(event.target.value);
      setProfilePublished(false);
    }}
    className="w-full rounded-lg border border-gray-700 bg-[#080d18] p-3 text-sm text-white"
  >
    <option value="Beginner">Beginner</option>
    <option value="Intermediate">Intermediate</option>
    <option value="Advanced">Advanced</option>
    <option value="Professional">Professional</option>
  </select>
</div>

<div>
  <label className="mb-2 block text-sm font-medium text-gray-300">
    Trading style
  </label>
  <select
    value={tradingStyle}
    onChange={(event) => {
      setTradingStyle(event.target.value);
      setProfilePublished(false);
    }}
    className="w-full rounded-lg border border-gray-700 bg-[#080d18] p-3 text-sm text-white"
  >
    <option value="Scalping">Scalping</option>
    <option value="Day Trading">Day Trading</option>
    <option value="Swing Trading">Swing Trading</option>
    <option value="Position Trading">Position Trading</option>
  </select>
</div>

<div>
  <label className="mb-2 block text-sm font-medium text-gray-300">
    Risk approach
  </label>
  <select
    value={riskApproach}
    onChange={(event) => {
      setRiskApproach(event.target.value);
      setProfilePublished(false);
    }}
    className="w-full rounded-lg border border-gray-700 bg-[#080d18] p-3 text-sm text-white"
  >
    <option value="Conservative">Conservative</option>
    <option value="Moderate">Moderate</option>
    <option value="Aggressive">Aggressive</option>
  </select>
</div>

<div>
  <label className="mb-2 block text-sm font-medium text-gray-300">
    Trading approach
  </label>
  <textarea
    value={tradingDescription}
    onChange={(event) => {
      setTradingDescription(event.target.value);
      setProfilePublished(false);
    }}
    maxLength={500}
    rows={4}
    placeholder="Describe your market analysis and trading approach..."
    className="w-full resize-y rounded-lg border border-gray-700 bg-[#080d18] p-3 text-sm text-white outline-none focus:border-emerald-500"
  />
  <p className="mt-1 text-right text-xs text-gray-500">
    {tradingDescription.length}/500 characters
  </p>
</div>

                </div>

                <p className="mt-2 text-xs text-gray-500">
                  Select at least one market.
                </p>
              </div>

              <button
                type="submit"
                disabled={
                  !traderName.trim() ||
                  !traderBio.trim() ||
                  traderMarkets.length === 0
                }
                className="w-full rounded-lg bg-emerald-500 px-5 py-3 font-semibold text-black transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {profilePublished ? "Update Profile Preview" : "Publish Profile Preview"}
              </button>

              {profilePublished && (
                <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-emerald-400">
                  Your profile preview is published locally. It is
                  not yet visible to other F4FX members.
                </div>
              )}
            </form>
          </div>

          {/* Profile Preview */}
          <div className="rounded-xl border border-gray-800 bg-[#111827] p-6">
            <h3 className="text-xl font-semibold">
              Profile Preview
            </h3>
            <p className="mt-2 text-sm text-gray-400">
              This is how your trader profile may appear to other members.
            </p>

            <div className="mt-6 rounded-xl border border-gray-700 bg-[#080d18] p-6">
              <div className="flex items-center gap-4">
                {traderPhoto ? (
                  <img
                    src={traderPhoto}
                    alt="Trader profile preview"
                    className="h-16 w-16 rounded-full border border-gray-700 object-cover"
                  />
                ) : (
                  <div className="flex h-16 w-16 items-center justify-center rounded-full bg-gray-800 text-2xl font-bold text-emerald-400">
                    {traderName.trim().charAt(0).toUpperCase() || "?"}
                  </div>
                )}

                <div className="min-w-0">
                  <h4 className="truncate text-lg font-semibold text-white">
                    {traderName.trim() || "Your trader username"}
                  </h4>
                  <p className="text-xs text-gray-500">
                    F4FX Trader Profile
                  </p>
                </div>
              </div>

              <div className="mt-6">
                <h5 className="text-sm font-semibold text-gray-300">
                  About this trader
                </h5>
                <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-gray-400">
                  {traderBio || "Your trading biography will appear here."}
                </p>
              </div>

<div className="mt-6 grid grid-cols-2 gap-4">
  <div>
    <p className="text-xs text-gray-500">Experience</p>
    <p className="mt-1 text-sm font-medium text-white">
      {traderExperience}
    </p>
  </div>

  <div>
    <p className="text-xs text-gray-500">Trading style</p>
    <p className="mt-1 text-sm font-medium text-white">
      {tradingStyle}
    </p>
  </div>

  <div>
    <p className="text-xs text-gray-500">Risk approach</p>
    <p className="mt-1 text-sm font-medium text-white">
      {riskApproach}
    </p>
  </div>
</div>

<div className="mt-5">
  <p className="text-xs text-gray-500">Trading approach</p>
  <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-gray-400">
    {tradingDescription || "No trading approach added yet."}
  </p>
</div>

              <div className="mt-6">
                <h5 className="text-sm font-semibold text-gray-300">
                  Markets traded
                </h5>

                <div className="mt-3 flex flex-wrap gap-2">
                  {traderMarkets.length > 0 ? (
                    traderMarkets.map((market) => (
                      <span
                        key={market}
                        className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs text-emerald-400"
                      >
                        {market}
                      </span>
                    ))
                  ) : (
                    <span className="text-xs text-gray-500">
                      No markets selected
                    </span>
                  )}
                </div>
              </div>

              <div className="mt-6 border-t border-gray-800 pt-4">
                <p className="text-xs text-gray-500">
                  Performance statistics will only appear when verified
                  trading records are connected.
                </p>
              </div>
            </div>

            <div className="mt-4 rounded-lg bg-[#080d18] p-4">
              <p className="text-sm font-medium text-white">
                Profile visibility
              </p>
              <p className="mt-2 text-sm text-gray-400">
                {profilePublished
                  ? "Local preview published. Public visibility will be available after account and database integration."
                  : "Your profile is currently an unpublished local draft."}
              </p>

              {profilePublished && (
                <button
                  type="button"
                  onClick={() => setProfilePublished(false)}
                  className="mt-3 text-sm font-medium text-red-400 hover:text-red-300"
                >
                  Unpublish preview
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Settings */}
      {activeTab === "Settings" && (
        <div className="space-y-5 rounded-xl border border-gray-800 bg-[#111827] p-6">
          <div>
            <h3 className="text-lg font-semibold">
              Copy Trading Settings
            </h3>
            <p className="mt-2 text-sm text-gray-400">
              Manage how your account will participate in copy trading.
            </p>
          </div>

          <div className="rounded-lg bg-[#080d18] p-4">
            <p className="font-medium text-white">Demo execution</p>
            <p className="mt-2 text-sm text-gray-400">
              All copy-trading execution will remain in demo mode
              during development.
            </p>
          </div>

          <div className="rounded-lg bg-[#080d18] p-4">
            <p className="font-medium text-white">Copy allocation</p>
            <p className="mt-2 text-sm text-gray-400">
              Followers will be able to configure their own
              allocation and copying preferences.
            </p>
          </div>

          <div className="rounded-lg bg-[#080d18] p-4">
            <p className="font-medium text-white">Copy control</p>
            <p className="mt-2 text-sm text-gray-400">
              Followers will be able to pause or stop copying
              independently of the lead trader.
            </p>
          </div>
        </div>
      )}

      <div className="rounded-xl border border-gray-800 bg-[#111827] p-5">
        <h4 className="font-semibold">Your Trading. Your Control.</h4>
        <p className="mt-2 text-sm leading-6 text-gray-400">
          Following another trader does not guarantee similar
          results. Followers will retain control over their own
          copy settings and demo account.
        </p>
      </div>
    </div>
  );
}
