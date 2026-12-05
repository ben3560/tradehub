
"use client";

import { useState } from "react";
import Link from "next/link";
import { createClient } from "../lib/supabase";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function handleResetRequest(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    setMessage("");
    setError("");
    setLoading(true);

    try {
      const supabase = createClient();

      const { error: resetError } =
        await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/auth/callback?next=/reset-password`,
        });

      if (resetError) {
        setError(resetError.message);
      } else {
        setMessage(
          "If an account exists with that email address, a password-reset link will be sent."
        );
        setEmail("");
      }
    } catch {
      setError("Unable to process your request. Please try again.");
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
          <h2 className="text-2xl font-semibold">Reset your password</h2>

          <p className="mt-2 mb-6 text-sm text-gray-400">
            Enter your registered email address and we'll send you a password
            reset link.
          </p>

          <form onSubmit={handleResetRequest} className="space-y-4">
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
                placeholder="Enter your registered email"
                className="w-full rounded-lg border border-white/10 bg-[#080d18] px-4 py-3 outline-none focus:border-[#00D68F]"
              />
            </div>

            {error && (
              <div className="rounded-lg border border-red-500/20 bg-red-500/10 p-3 text-sm text-red-300">
                {error}
              </div>
            )}

            {message && (
              <div className="rounded-lg border border-[#00D68F]/20 bg-[#00D68F]/10 p-3 text-sm text-[#00D68F]">
                {message}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-lg bg-[#00D68F] py-3 font-semibold text-[#080d18] transition hover:bg-[#00bd7e] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? "Sending..." : "Send reset link"}
            </button>
          </form>

          <p className="mt-6 text-center text-sm text-gray-400">
            Remember your password?{" "}
            <Link
              href="/login"
              className="font-medium text-[#00D68F] hover:underline"
            >
              Sign in
            </Link>
          </p>
        </div>
      </div>
    </main>
  );
}
