
"use client";

import { FormEvent, useState } from "react";
import { supabase } from "@/lib/supabase";

const API_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";

type Source = {
  number: number;
  title: string;
  filename: string;
  page: number | null;
  chunkId: string;
};

type Message = {
  role: "user" | "assistant";
  content: string;
  sources?: Source[];
};

export default function ChatPanel() {
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const currentQuestion = question.trim();

    if (!currentQuestion || sending) return;

    setError("");
    setQuestion("");
    setMessages((previous) => [
      ...previous,
      { role: "user", content: currentQuestion },
    ]);
    setSending(true);

    try {
      const { data, error: sessionError } =
        await supabase.auth.getSession();

      if (sessionError || !data.session) {
        throw new Error("Your session has expired. Please log in again.");
      }

      const response = await fetch(`${API_URL}/api/chat`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${data.session.access_token}`,
        },
        body: JSON.stringify({ question: currentQuestion }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || "Unable to get an answer.");
      }

      setMessages((previous) => [
        ...previous,
        {
          role: "assistant",
          content: result.answer,
          sources: result.sources || [],
        },
      ]);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Something went wrong."
      );
    } finally {
      setSending(false);
    }
  }

  return (
    <section className="mt-10 rounded-xl border border-slate-700 bg-slate-900 p-6">
      <h3 className="text-xl font-semibold">Chat with your documents</h3>

      <p className="mt-2 text-sm text-slate-400">
        Ask questions about your uploaded PDFs. Answers are generated
        using relevant document content and include source references.
      </p>

      <div className="mt-6 max-h-[500px] space-y-4 overflow-y-auto">
        {messages.length === 0 && (
          <div className="rounded-lg border border-dashed border-slate-700 p-6 text-center">
            <p className="font-medium text-slate-300">
              Start a conversation
            </p>
            <p className="mt-2 text-sm text-slate-500">
              Example: What are the key skills mentioned in my resume?
            </p>
          </div>
        )}

        {messages.map((message, index) => (
          <div
            key={index}
            className={`rounded-lg p-4 ${
              message.role === "user"
                ? "ml-8 bg-blue-950"
                : "mr-8 border border-slate-700 bg-slate-800"
            }`}
          >
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
              {message.role === "user" ? "You" : "DocuMind AI"}
            </p>

            <p className="whitespace-pre-wrap text-sm leading-7 text-slate-200">
              {message.content}
            </p>

            {message.sources && message.sources.length > 0 && (
              <div className="mt-4 border-t border-slate-700 pt-3">
                <p className="mb-2 text-xs font-semibold text-slate-400">
                  Sources
                </p>

                <div className="space-y-2">
                  {message.sources.map((source) => (
                    <div
                      key={source.chunkId}
                      className="rounded-md bg-slate-900 p-2 text-xs text-slate-400"
                    >
                      <p>
                        [{source.number}] {source.filename}
                      </p>
                      <p className="mt-1">
                        Page: {source.page ?? "Not available"}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ))}

        {sending && (
          <div className="mr-8 rounded-lg border border-slate-700 bg-slate-800 p-4 text-sm text-slate-400">
            Searching your documents and generating an answer...
          </div>
        )}
      </div>

      {error && (
        <div className="mt-4 rounded-lg border border-red-800 bg-red-950 p-3 text-sm text-red-300">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="mt-5 flex flex-col gap-3 sm:flex-row">
        <input
          type="text"
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
          placeholder="Ask something about your PDFs..."
          maxLength={2000}
          disabled={sending}
          className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-950 px-4 py-3 text-sm text-white outline-none focus:border-blue-500 disabled:opacity-50"
        />

        <button
          type="submit"
          disabled={sending || !question.trim()}
          className="rounded-lg bg-blue-600 px-6 py-3 font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {sending ? "Thinking..." : "Send"}
        </button>
      </form>
    </section>
  );
}
