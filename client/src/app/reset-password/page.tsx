
"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

export default function ResetPassword() {
  const router = useRouter();

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [checking, setChecking] = useState(true);
  const [validSession, setValidSession] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let mounted = true;

    async function checkSession() {
      const { data, error } = await supabase.auth.getSession();

      if (!mounted) return;

      if (error || !data.session) {
        setMessage(
          "Your reset link is invalid or expired. Please request a new one."
        );
        setValidSession(false);
      } else {
        setValidSession(true);
      }

      setChecking(false);
    }

    checkSession();

    return () => {
      mounted = false;
    };
  }, []);

  async function handleUpdate(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (password !== confirmPassword) {
      setMessage("Passwords do not match.");
      return;
    }

    if (password.length < 6) {
      setMessage("Password must contain at least 6 characters.");
      return;
    }

    setLoading(true);
    setMessage("");

    const { error } = await supabase.auth.updateUser({
      password,
    });

    if (error) {
      setMessage(error.message);
      setLoading(false);
      return;
    }

    await supabase.auth.signOut();

    setMessage("Password updated successfully! Redirecting to login...");

    setTimeout(() => {
      router.replace("/");
    }, 2000);
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-950 px-4 text-white">
      <div className="w-full max-w-md rounded-2xl border border-slate-700 bg-slate-900 p-8">
        <h1 className="text-2xl font-bold">
          Reset Your Password
        </h1>

        {checking ? (
          <p className="mt-5 text-slate-400">
            Verifying your reset link...
          </p>
        ) : validSession ? (
          <>
            <p className="my-4 text-sm text-slate-400">
              Enter your new password below.
            </p>

            <form onSubmit={handleUpdate} className="space-y-4">
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="New password"
                className="w-full rounded-lg border border-slate-700 bg-slate-800 p-3 outline-none"
              />

              <input
                type="password"
                required
                minLength={6}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Confirm new password"
                className="w-full rounded-lg border border-slate-700 bg-slate-800 p-3 outline-none"
              />

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-lg bg-blue-600 p-3 font-semibold hover:bg-blue-700 disabled:opacity-50"
              >
                {loading ? "Updating..." : "Update Password"}
              </button>
            </form>
          </>
        ) : null}

        {message && (
          <p className="mt-5 rounded-lg bg-slate-800 p-3 text-sm text-blue-300">
            {message}
          </p>
        )}
      </div>
    </main>
  );
}
