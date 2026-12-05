
"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "./lib/supabase";

type SettingsSection =
  | "Account Preferences"
  | "Appearance"
  | "Trading Preferences"
  | "Notifications"
  | "Security & Privacy"
  | "Connected Brokers";

const sections: {
  name: SettingsSection;
  icon: string;
  description: string;
}[] = [
  { name: "Account Preferences", icon: "⚙", description: "Manage your personal workspace preferences." },
  { name: "Appearance", icon: "◐", description: "Customise the look and feel of F4FX MARKETS." },
  { name: "Trading Preferences", icon: "▤", description: "Configure your preferred trading environment." },
  { name: "Notifications", icon: "◉", description: "Control alerts and platform notifications." },
  { name: "Security & Privacy", icon: "◆", description: "Manage your security and privacy preferences." },
  { name: "Connected Brokers", icon: "↔", description: "Manage your connected trading providers." },
];

export default function Settings() {
  const router = useRouter();

  const [activeSection, setActiveSection] =
    useState<SettingsSection>("Account Preferences");

  const [language, setLanguage] = useState("English");
  const [timezone, setTimezone] = useState("Africa/Nairobi");
  const [preferencesLoaded, setPreferencesLoaded] = useState(false);

  const [theme, setTheme] = useState("Dark");
  const [defaultMarket, setDefaultMarket] = useState("R_75");
  const [timeframe, setTimeframe] = useState("1m");
  const [tradeAlerts, setTradeAlerts] = useState(true);
  const [botAlerts, setBotAlerts] = useState(true);
  const [platformUpdates, setPlatformUpdates] = useState(false);

  const [userEmail, setUserEmail] = useState("");
  const [signingOut, setSigningOut] = useState(false);
  const [logoutError, setLogoutError] = useState("");

  useEffect(() => {
    const loadUser = async () => {
      const supabase = createClient();
      const { data } = await supabase.auth.getUser();
      setUserEmail(data.user?.email ?? "");
    };

    loadUser();
  }, []);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("f4fx-account-preferences");

      if (saved) {
        const preferences = JSON.parse(saved) as {
          language?: string;
          timezone?: string;
        };

        const supportedLanguages = ["English", "French", "Swahili"];
        const supportedTimezones = [
          "Africa/Nairobi",
          "Europe/London",
          "UTC",
        ];

        if (
          preferences.language &&
          supportedLanguages.includes(preferences.language)
        ) {
          setLanguage(preferences.language);
        }

        if (
          preferences.timezone &&
          supportedTimezones.includes(preferences.timezone)
        ) {
          setTimezone(preferences.timezone);
        }
      }
    } catch {
      console.error("Unable to load F4FX account preferences.");
    } finally {
      setPreferencesLoaded(true);
    }
  }, []);

  useEffect(() => {
    if (!preferencesLoaded) return;

    try {
      localStorage.setItem(
        "f4fx-account-preferences",
        JSON.stringify({ language, timezone })
      );
    } catch {
      console.error("Unable to save F4FX account preferences.");
    }
  }, [language, timezone, preferencesLoaded]);

  const handleSignOut = async () => {
    if (signingOut) return;

    setSigningOut(true);
    setLogoutError("");

    try {
      const disconnectResponse = await fetch(
        "/api/deriv/disconnect",
        {
          method: "POST",
          credentials: "same-origin",
          cache: "no-store",
        }
      );

      if (!disconnectResponse.ok) {
        throw new Error("Unable to securely disconnect the broker session.");
      }

      const supabase = createClient();
      const { error } = await supabase.auth.signOut();

      if (error) {
        throw new Error("Unable to sign out. Please try again.");
      }

      router.replace("/login");
      router.refresh();
    } catch (error) {
      setLogoutError(
        error instanceof Error
          ? error.message
          : "Sign out failed. Please try again."
      );
      setSigningOut(false);
    }
  };

  const selectClass =
    "w-full rounded-lg border border-white/10 bg-[#0b1220] px-3 py-3 text-sm text-white outline-none focus:border-emerald-400";

  const labelClass = "mb-2 block text-sm font-medium text-gray-300";

  const toggle = (
    label: string,
    description: string,
    checked: boolean,
    onChange: (value: boolean) => void
  ) => (
    <div className="flex items-center justify-between gap-4 border-b border-white/5 py-4 last:border-0">
      <div>
        <p className="text-sm font-medium text-white">{label}</p>
        <p className="mt-1 text-xs text-gray-500">{description}</p>
      </div>
      <button
        type="button"
        onClick={() => onChange(!checked)}
        aria-pressed={checked}
        className={`relative h-6 w-11 shrink-0 rounded-full transition ${
          checked ? "bg-emerald-400" : "bg-gray-700"
        }`}
      >
        <span
          className={`absolute top-1 h-4 w-4 rounded-full bg-white transition ${
            checked ? "left-6" : "left-1"
          }`}
        />
      </button>
    </div>
  );

  const renderSection = () => {
    switch (activeSection) {
      case "Account Preferences":
        return (
          <div className="space-y-6">
            <div>
              <h3 className="text-lg font-semibold text-white">Account Preferences</h3>
              <p className="mt-1 text-sm text-gray-500">
                Configure your personal workspace preferences.
              </p>
            </div>

            <div className="rounded-xl border border-white/10 bg-[#0b1220] p-4">
              <p className="text-xs text-gray-500">Signed-in account</p>
              <p className="mt-2 break-all text-sm font-medium text-white">
                {userEmail || "Loading account..."}
              </p>
              <p className="mt-2 text-xs text-emerald-400">
                F4FX MARKETS account
              </p>
            </div>

            <div className="grid gap-5 md:grid-cols-2">
              <div>
                <label className={labelClass}>Language</label>
                <select
                  className={selectClass}
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                >
                  <option>English</option>
                  <option>French</option>
                  <option>Swahili</option>
                </select>
              </div>

              <div>
                <label className={labelClass}>Timezone</label>
                <select
                  className={selectClass}
                  value={timezone}
                  onChange={(e) => setTimezone(e.target.value)}
                >
                  <option value="Africa/Nairobi">East Africa Time (EAT)</option>
                  <option value="Europe/London">London (GMT)</option>
                  <option value="UTC">UTC</option>
                </select>
              </div>
            </div>

            <div className="rounded-xl border border-white/10 bg-[#0b1220] p-4">
              <p className="text-sm font-medium text-white">Workspace status</p>
              <p className="mt-2 text-sm text-emerald-400">Demo workspace</p>
              <p className="mt-2 text-xs text-gray-500">
                Your language and timezone preferences are saved automatically
                on this browser.
              </p>
              <p className="mt-2 text-xs text-emerald-400">
                {preferencesLoaded
                  ? "Preferences loaded successfully"
                  : "Loading saved preferences..."}
              </p>
            </div>
          </div>
        );

      case "Appearance":
        return (
          <div className="space-y-6">
            <div>
              <h3 className="text-lg font-semibold text-white">Appearance</h3>
              <p className="mt-1 text-sm text-gray-500">
                Personalise your trading workspace.
              </p>
            </div>

            <div>
              <label className={labelClass}>Colour theme</label>
              <div className="grid grid-cols-2 gap-3">
                {["Dark", "Light"].map((option) => (
                  <button
                    key={option}
                    type="button"
                    onClick={() => setTheme(option)}
                    className={`rounded-xl border p-4 text-left transition ${
                      theme === option
                        ? "border-emerald-400 bg-emerald-400/10"
                        : "border-white/10 bg-[#0b1220]"
                    }`}
                  >
                    <span className="block text-sm font-semibold text-white">
                      {option}
                    </span>
                    <span className="mt-1 block text-xs text-gray-500">
                      {option === "Dark"
                        ? "Dark workspace appearance"
                        : "Light workspace appearance"}
                    </span>
                  </button>
                ))}
              </div>
              <p className="mt-3 text-xs text-gray-500">
                Selection preview only. Applying the theme across the platform
                will be implemented later.
              </p>
            </div>
          </div>
        );

      case "Trading Preferences":
        return (
          <div className="space-y-6">
            <div>
              <h3 className="text-lg font-semibold text-white">Trading Preferences</h3>
              <p className="mt-1 text-sm text-gray-500">
                Set your preferred markets and chart configuration.
              </p>
            </div>

            <div className="grid gap-5 md:grid-cols-2">
              <div>
                <label className={labelClass}>Default market</label>
                <select
                  className={selectClass}
                  value={defaultMarket}
                  onChange={(e) => setDefaultMarket(e.target.value)}
                >
                  <option value="R_75">Volatility 75 Index</option>
                  <option value="R_100">Volatility 100 Index</option>
                  <option value="BOOM500">Boom 500 Index</option>
                  <option value="CRASH500">Crash 500 Index</option>
                </select>
              </div>

              <div>
                <label className={labelClass}>Default chart timeframe</label>
                <select
                  className={selectClass}
                  value={timeframe}
                  onChange={(e) => setTimeframe(e.target.value)}
                >
                  <option value="1m">1 minute</option>
                  <option value="5m">5 minutes</option>
                  <option value="15m">15 minutes</option>
                  <option value="1h">1 hour</option>
                </select>
              </div>
            </div>

            <div className="rounded-xl border border-white/10 bg-[#0b1220] p-4">
              <p className="text-sm font-medium text-white">Trading environment</p>
              <p className="mt-1 text-xs text-gray-500">
                Automated trading remains in demo mode during development.
                These preferences do not execute trades.
              </p>
            </div>
          </div>
        );

      case "Notifications":
        return (
          <div className="space-y-5">
            <div>
              <h3 className="text-lg font-semibold text-white">Notifications</h3>
              <p className="mt-1 text-sm text-gray-500">
                Choose which platform notifications you want to receive.
              </p>
            </div>

            <div className="rounded-xl border border-white/10 bg-[#0b1220] px-4">
              {toggle("Trade notifications", "Receive alerts about trade activity.", tradeAlerts, setTradeAlerts)}
              {toggle("Trading bot notifications", "Receive updates about bot activity.", botAlerts, setBotAlerts)}
              {toggle("Platform updates", "Receive information about new features and improvements.", platformUpdates, setPlatformUpdates)}
            </div>
          </div>
        );

      case "Security & Privacy":
        return (
          <div className="space-y-5">
            <div>
              <h3 className="text-lg font-semibold text-white">Security & Privacy</h3>
              <p className="mt-1 text-sm text-gray-500">
                Manage your account security and active session.
              </p>
            </div>

            <div className="rounded-xl border border-white/10 bg-[#0b1220] p-4">
              <p className="text-sm font-medium text-white">Account security</p>
              <p className="mt-2 break-all text-sm text-gray-400">
                {userEmail || "Loading account..."}
              </p>
              <p className="mt-2 text-xs text-gray-500">
                Your account is authenticated through Supabase.
              </p>
            </div>

            <div className="rounded-xl border border-white/10 bg-[#0b1220] p-4">
              <p className="text-sm font-medium text-white">Sign out</p>
              <p className="mt-1 text-xs text-gray-500">
                Disconnect your Deriv browser session and sign out of F4FX MARKETS.
              </p>

              {logoutError && (
                <p role="alert" className="mt-3 text-sm text-red-400">
                  {logoutError}
                </p>
              )}

              <button
                type="button"
                onClick={handleSignOut}
                disabled={signingOut}
                className="mt-4 rounded-lg border border-red-500/30 bg-red-500/10 px-5 py-3 text-sm font-semibold text-red-400 transition hover:bg-red-500/20 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {signingOut ? "Signing out..." : "Sign Out"}
              </button>
            </div>
          </div>
        );

      case "Connected Brokers":
        return (
          <div className="space-y-5">
            <div>
              <h3 className="text-lg font-semibold text-white">Connected Brokers</h3>
              <p className="mt-1 text-sm text-gray-500">
                Manage the external trading providers connected to F4FX MARKETS.
              </p>
            </div>

            <div className="flex items-center justify-between gap-4 rounded-xl border border-white/10 bg-[#0b1220] p-4">
              <div>
                <p className="font-semibold text-white">Deriv</p>
                <p className="mt-1 text-xs text-gray-500">Broker integration</p>
              </div>
              <span className="rounded-full bg-emerald-400/10 px-3 py-1 text-xs text-emerald-400">
                Integration available
              </span>
            </div>

            <div className="rounded-xl border border-dashed border-white/10 p-5 text-center">
              <p className="text-sm font-medium text-white">More broker integrations</p>
              <p className="mt-2 text-xs text-gray-500">
                Additional providers can be introduced as the F4FX broker
                integration system expands.
              </p>
            </div>
          </div>
        );
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">Settings</h1>
        <p className="mt-2 text-sm text-gray-400">
          Manage your F4FX MARKETS trading workspace and preferences.
        </p>
      </div>

      <div className="grid gap-5 lg:grid-cols-[250px_minmax(0,1fr)]">
        <aside className="h-fit rounded-2xl border border-white/10 bg-[#101827] p-3">
          <p className="px-3 pb-3 pt-2 text-xs font-semibold uppercase tracking-wider text-gray-500">
            Settings menu
          </p>

          <nav className="space-y-1">
            {sections.map((section) => (
              <button
                key={section.name}
                type="button"
                onClick={() => setActiveSection(section.name)}
                className={`flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left transition ${
                  activeSection === section.name
                    ? "bg-emerald-400/10 text-emerald-400"
                    : "text-gray-400 hover:bg-white/5 hover:text-white"
                }`}
              >
                <span className="w-5 text-center text-lg">{section.icon}</span>
                <span className="text-sm font-medium">{section.name}</span>
              </button>
            ))}
          </nav>
        </aside>

        <section className="min-w-0 rounded-2xl border border-white/10 bg-[#101827] p-5 md:p-7">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-5">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-emerald-400">
                F4FX MARKETS
              </p>
              <h2 className="mt-1 text-xl font-bold text-white">
                {activeSection}
              </h2>
            </div>
            <span className="rounded-full border border-white/10 bg-[#0b1220] px-3 py-1.5 text-xs text-gray-400">
              Demo workspace
            </span>
          </div>

          {renderSection()}

          <div className="mt-8 border-t border-white/10 pt-4">
            <p className="text-xs text-gray-500">
              Account language and timezone preferences are saved locally.
              Other settings are currently previews and will be developed further.
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}
