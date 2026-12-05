
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "../lib/supabase";

export default function LoginPage() {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleLogin(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    setError("");
    setLoading(true);

    try {
      const supabase = createClient();

      const { error: loginError } =
        await supabase.auth.signInWithPassword({
          email,
          password,
        });

      if (loginError) {
        setError(loginError.message);
        return;
      }

      router.replace("/");
      router.refresh();
    } catch {
      setError("Unable to sign in. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#080d18] flex items-center justify-center px-4 py-10 text-white">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <h1 className="text-3xl font-bold tracking-tight">
            <span className="text-[#00D68F]">F4FX</span> MARKETS
          </h1>
          <p className="mt-2 text-gray-400">Beyond the Trade</p>
        </div>

        <div className="rounded-2xl border border-white/10 bg-[#101827] p-7 shadow-xl">
          <h2 className="text-2xl font-semibold">Welcome back</h2>

          <p className="mt-2 mb-6 text-sm text-gray-400">
            Sign in to access your F4FX MARKETS workspace.
          </p>

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="mb-2 block text-sm text-gray-300">
                Email address
              </label>

              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Enter your email"
                className="w-full rounded-lg border border-white/10 bg-[#080d18] px-4 py-3 outline-none focus:border-[#00D68F]"
              />
            </div>

            <div>
              <label className="mb-2 block text-sm text-gray-300">
                Password
              </label>

              <input
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="w-full rounded-lg border border-white/10 bg-[#080d18] px-4 py-3 outline-none focus:border-[#00D68F]"
              />
            </div>

            {error && (
              <div className="rounded-lg border border-red-500/20 bg-red-500/10 p-3 text-sm text-red-300">
                {error}
              </div>
            )}

            <div className="text-right">
              <a
                href="/forgot-password"
                className="text-sm text-[#00D68F] hover:underline"
              >
                Forgot password?
              </a>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-lg bg-[#00D68F] py-3 font-semibold text-[#080d18] transition hover:bg-[#00bd7e] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? "Signing in..." : "Sign in"}
            </button>
          </form>

          <p className="mt-6 text-center text-sm text-gray-400">
            Don't have an account?{" "}
            <a
              href="/register"
              className="font-medium text-[#00D68F] hover:underline"
            >
              Create an account
            </a>
          </p>
        </div>

        <p className="mt-6 text-center text-xs text-gray-500">
          Keep your account credentials private and secure.
        </p>
      </div>
    </main>
  );
}
