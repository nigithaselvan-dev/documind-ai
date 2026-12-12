
"use client";

import { FormEvent, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

const API_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";

type Source = {
  number: number;
  title: string;
  filename: string;
  page: number | null;
  chunkId?: string;
};

type Message = {
  id?: string;
  role: "user" | "assistant";
  content: string;
  sources?: Source[];
};

type Conversation = {
  id: string;
  title: string;
  updated_at: string;
};

export default function ChatPanel() {
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    loadConversations();
  }, []);

  async function getSession() {
    const { data, error } = await supabase.auth.getSession();

    if (error || !data.session) {
      throw new Error("Your session has expired. Please log in again.");
    }

    return data.session;
  }

  async function loadConversations() {
    setLoadingHistory(true);

    try {
      const { data, error } = await supabase
        .from("conversations")
        .select("id, title, updated_at")
        .order("updated_at", { ascending: false });

      if (error) throw error;

      setConversations(data || []);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load chat history."
      );
    } finally {
      setLoadingHistory(false);
    }
  }

  async function openConversation(conversationId: string) {
    if (sending) return;

    setError("");

    try {
      const { data, error } = await supabase
        .from("messages")
        .select("id, role, content, sources")
        .eq("conversation_id", conversationId)
        .order("created_at", { ascending: true });

      if (error) throw error;

      setActiveConversationId(conversationId);
      setMessages(
        (data || []).map((message) => ({
          id: message.id,
          role: message.role as "user" | "assistant",
          content: message.content,
          sources: (message.sources || []) as Source[],
        }))
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to open conversation."
      );
    }
  }

  function startNewChat() {
    if (sending) return;

    setActiveConversationId(null);
    setMessages([]);
    setQuestion("");
    setError("");
  }

  async function deleteConversation(conversationId: string) {
    if (sending) return;

    const confirmed = window.confirm(
      "Delete this conversation permanently?"
    );

    if (!confirmed) return;

    setError("");

    try {
      const { error } = await supabase
        .from("conversations")
        .delete()
        .eq("id", conversationId);

      if (error) throw error;

      setConversations((previous) =>
        previous.filter((item) => item.id !== conversationId)
      );

      if (activeConversationId === conversationId) {
        setActiveConversationId(null);
        setMessages([]);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to delete conversation."
      );
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const currentQuestion = question.trim();

    if (!currentQuestion || sending) return;

    setError("");
    setQuestion("");
    setSending(true);

    let conversationId = activeConversationId;

    try {
      const session = await getSession();

      // Create a conversation when starting a new chat.
      if (!conversationId) {
        const { data: conversation, error: conversationError } =
          await supabase
            .from("conversations")
            .insert({
              user_id: session.user.id,
              title: currentQuestion.slice(0, 60),
            })
            .select("id, title, updated_at")
            .single();

        if (conversationError) throw conversationError;

        conversationId = conversation.id;
        setActiveConversationId(conversationId);

        setConversations((previous) => [
          conversation,
          ...previous,
        ]);
      }

      // Save the user's question.
      const { data: userMessage, error: userMessageError } =
        await supabase
          .from("messages")
          .insert({
            conversation_id: conversationId,
            user_id: session.user.id,
            role: "user",
            content: currentQuestion,
          })
          .select("id, role, content")
          .single();

      if (userMessageError) throw userMessageError;

      setMessages((previous) => [
        ...previous,
        {
          id: userMessage.id,
          role: "user",
          content: currentQuestion,
        },
      ]);

      const response = await fetch(`${API_URL}/api/chat`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({ question: currentQuestion }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || "Unable to get an answer.");
      }

      const answer = result.answer as string;
      const sources = (result.sources || []) as Source[];

      // Save the AI answer and its citations.
      const { data: assistantMessage, error: assistantMessageError } =
        await supabase
          .from("messages")
          .insert({
            conversation_id: conversationId,
            user_id: session.user.id,
            role: "assistant",
            content: answer,
            sources,
          })
          .select("id, role, content, sources")
          .single();

      if (assistantMessageError) throw assistantMessageError;

      setMessages((previous) => [
        ...previous,
        {
          id: assistantMessage.id,
          role: "assistant",
          content: answer,
          sources,
        },
      ]);

      await supabase
        .from("conversations")
        .update({ updated_at: new Date().toISOString() })
        .eq("id", conversationId);

      await loadConversations();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Something went wrong."
      );
    } finally {
      setSending(false);
    }
  }

  return (
    <section className="mt-10 grid gap-5 md:grid-cols-[240px_1fr]">

      {/* Chat history sidebar */}
      <aside className="rounded-xl border border-slate-700 bg-slate-900 p-4">
        <button
          onClick={startNewChat}
          disabled={sending}
          className="w-full rounded-lg bg-blue-600 px-4 py-3 font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
        >
          + New Chat
        </button>

        <h3 className="mb-3 mt-6 text-sm font-semibold text-slate-300">
          Chat History
        </h3>

        {loadingHistory ? (
          <p className="text-sm text-slate-500">Loading chats...</p>
        ) : conversations.length === 0 ? (
          <p className="text-sm text-slate-500">
            No saved conversations yet.
          </p>
        ) : (
          <div className="max-h-[450px] space-y-2 overflow-y-auto">
            {conversations.map((conversation) => (
              <div
                key={conversation.id}
                className={`flex items-center gap-2 rounded-lg p-2 ${
                  activeConversationId === conversation.id
                    ? "bg-slate-700"
                    : "bg-slate-800 hover:bg-slate-700"
                }`}
              >
                <button
                  onClick={() => openConversation(conversation.id)}
                  disabled={sending}
                  className="min-w-0 flex-1 truncate text-left text-sm text-slate-200"
                  title={conversation.title}
                >
                  {conversation.title}
                </button>

                <button
                  onClick={() => deleteConversation(conversation.id)}
                  disabled={sending}
                  title="Delete conversation"
                  className="rounded px-2 py-1 text-sm text-red-400 hover:bg-red-950"
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        )}
      </aside>

      {/* Main chat area */}
      <div className="min-w-0 rounded-xl border border-slate-700 bg-slate-900 p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-xl font-semibold">
            Chat with your documents
          </h3>

          <button
            onClick={startNewChat}
            disabled={sending}
            className="rounded-lg border border-slate-600 px-3 py-2 text-sm text-slate-300 hover:bg-slate-800"
          >
            Clear Chat
          </button>
        </div>

        <p className="mt-2 text-sm text-slate-400">
          Ask questions about your uploaded PDFs. Answers include source references.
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
              key={message.id || index}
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
                    {message.sources.map((source, sourceIndex) => (
                      <div
                        key={`${source.chunkId || source.filename}-${sourceIndex}`}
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

        <form
          onSubmit={handleSubmit}
          className="mt-5 flex flex-col gap-3 sm:flex-row"
        >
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
      </div>
    </section>
  );
}
