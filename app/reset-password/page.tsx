
"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { createClient } from "../lib/supabase";

export default function ResetPasswordPage() {
  const router = useRouter();

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);
  const [validSession, setValidSession] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    async function checkRecoverySession() {
      try {
        const supabase = createClient();
        const { data, error } = await supabase.auth.getUser();

        if (error || !data.user) {
          setValidSession(false);
          setError(
            "Your password reset link is invalid or has expired. Please request a new one."
          );
        } else {
          setValidSession(true);
        }
      } catch {
        setValidSession(false);
        setError("Unable to verify your reset session. Please try again.");
      } finally {
        setCheckingSession(false);
      }
    }

    checkRecoverySession();
  }, []);

  async function handlePasswordUpdate(
    e: React.FormEvent<HTMLFormElement>
  ) {
    e.preventDefault();

    setError("");
    setMessage("");

    if (password.length < 8) {
      setError("Your password must be at least 8 characters long.");
      return;
    }

    if (password !== confirmPassword) {
      setError("Your passwords do not match.");
      return;
    }

    setLoading(true);

    try {
      const supabase = createClient();

      const { error: updateError } = await supabase.auth.updateUser({
        password,
      });

      if (updateError) {
        setError(updateError.message);
        return;
      }

      await supabase.auth.signOut();

      setMessage("Your password has been updated successfully.");

      setPassword("");
      setConfirmPassword("");

      setTimeout(() => {
        router.replace("/login");
        router.refresh();
      }, 2000);
    } catch {
      setError("Unable to update your password. Please try again.");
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
          <h2 className="text-2xl font-semibold">Create a new password</h2>

          <p className="mt-2 mb-6 text-sm text-gray-400">
            Choose a new password for your F4FX MARKETS account.
          </p>

          {checkingSession ? (
            <p className="text-sm text-gray-400">
              Verifying your password reset link...
            </p>
          ) : validSession ? (
            <form onSubmit={handlePasswordUpdate} className="space-y-4">
              <div>
                <label className="mb-2 block text-sm text-gray-300">
                  New password
                </label>

                <input
                  type="password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your new password"
                  className="w-full rounded-lg border border-white/10 bg-[#080d18] px-4 py-3 outline-none focus:border-[#00D68F]"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm text-gray-300">
                  Confirm new password
                </label>

                <input
                  type="password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Confirm your new password"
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
                {loading ? "Updating password..." : "Update password"}
              </button>
            </form>
          ) : (
            <div className="space-y-4">
              {error && (
                <div className="rounded-lg border border-red-500/20 bg-red-500/10 p-3 text-sm text-red-300">
                  {error}
                </div>
              )}

              <Link
                href="/forgot-password"
                className="block w-full rounded-lg bg-[#00D68F] py-3 text-center font-semibold text-[#080d18] transition hover:bg-[#00bd7e]"
              >
                Request another reset link
              </Link>
            </div>
          )}

          <p className="mt-6 text-center text-sm text-gray-400">
            <Link
              href="/login"
              className="font-medium text-[#00D68F] hover:underline"
            >
              Back to sign in
            </Link>
          </p>
        </div>
      </div>
    </main>
  );
}
