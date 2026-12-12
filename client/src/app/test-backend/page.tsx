
"use client";

import { useState } from "react";
import { supabase } from "@/lib/supabase";

export default function TestBackend() {
  const [result, setResult] = useState("");
  const [loading, setLoading] = useState(false);

  async function testConnection() {
    setLoading(true);
    setResult("");

    try {
      const { data: sessionData, error: sessionError } =
        await supabase.auth.getSession();

      if (sessionError || !sessionData.session) {
        setResult("Please log in first.");
        return;
      }

      const token = sessionData.session.access_token;

      const response = await fetch(
        "http://localhost:5000/api/protected",
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      const data = await response.json();

      setResult(JSON.stringify(data, null, 2));
    } catch (error) {
      setResult(
        error instanceof Error ? error.message : "Connection failed."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen bg-slate-950 p-8 text-white">
      <div className="mx-auto max-w-xl rounded-xl border border-slate-700 bg-slate-900 p-6">
        <h1 className="text-2xl font-bold">
          DocuMind AI - Backend Test
        </h1>

        <p className="my-4 text-slate-400">
          Test your frontend login session with the Express backend.
        </p>

        <button
          onClick={testConnection}
          disabled={loading}
          className="rounded-lg bg-blue-600 px-5 py-3 font-semibold disabled:opacity-50"
        >
          {loading ? "Testing..." : "Test Backend Authentication"}
        </button>

        {result && (
          <pre className="mt-5 overflow-auto rounded-lg bg-slate-800 p-4 text-sm">
            {result}
          </pre>
        )}
      </div>
    </main>
  );
}
