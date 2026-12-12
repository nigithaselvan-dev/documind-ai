
"use client";
import ChatPanel from "@/components/ChatPanel";
import { useEffect, useState, ChangeEvent } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

const API_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";

type Document = {
  id: string;
  title: string;
  original_filename: string;
  file_size: number;
  status: string;
  version: number;
  created_at: string;
};

export default function Dashboard() {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(true);
  const [documents, setDocuments] = useState<Document[]>([]);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let mounted = true;

    async function initialize() {
      const { data, error } = await supabase.auth.getSession();

      if (!mounted) return;

      if (error || !data.session) {
        router.replace("/");
        return;
      }

      setEmail(data.session.user.email ?? "");
      await loadDocuments(data.session.access_token);
      if (mounted) setLoading(false);
    }

    initialize();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session) {
        router.replace("/");
      } else {
        setEmail(session.user.email ?? "");
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [router]);

  async function getToken() {
    const { data, error } = await supabase.auth.getSession();

    if (error || !data.session) {
      router.replace("/");
      throw new Error("Please log in again.");
    }

    return data.session.access_token;
  }

  async function loadDocuments(token?: string) {
    try {
      const accessToken = token || (await getToken());

      const response = await fetch(`${API_URL}/api/documents`, {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || "Unable to load documents.");
      }

      setDocuments(result.documents || []);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load documents."
      );
    }
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    setError("");
    setMessage("");

    const file = event.target.files?.[0];

    if (!file) {
      setSelectedFile(null);
      return;
    }

    if (!file.name.toLowerCase().endsWith(".pdf")) {
      setError("Please select a PDF file.");
      setSelectedFile(null);
      event.target.value = "";
      return;
    }

    if (file.size > 25 * 1024 * 1024) {
      setError("PDF must be 25 MB or smaller.");
      setSelectedFile(null);
      event.target.value = "";
      return;
    }

    setSelectedFile(file);
  }

  async function handleUpload() {
    if (!selectedFile) {
      setError("Please select a PDF first.");
      return;
    }

    setUploading(true);
    setError("");
    setMessage("");

    try {
      const token = await getToken();
      const formData = new FormData();
      formData.append("file", selectedFile);

      const response = await fetch(`${API_URL}/api/documents/upload`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
        },
        body: formData,
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || "Upload failed.");
      }

      setMessage(
        `Upload successful! ${result.document.pages} pages and ${result.document.chunks} text chunks processed.`
      );

      setSelectedFile(null);

      await loadDocuments(token);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setUploading(false);
    }
  }

  async function handleDelete(documentId: string) {
    const confirmed = window.confirm(
      "Are you sure you want to permanently delete this document?"
    );

    if (!confirmed) return;

    setError("");
    setMessage("");

    try {
      const token = await getToken();

      const response = await fetch(
        `${API_URL}/api/documents/${documentId}`,
        {
          method: "DELETE",
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || "Delete failed.");
      }

      setMessage("Document deleted successfully.");
      await loadDocuments(token);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed.");
    }
  }

  async function handleLogout() {
    const { error } = await supabase.auth.signOut();

    if (error) {
      setError(error.message);
      return;
    }

    router.replace("/");
  }

  function formatSize(bytes: number) {
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-950 text-white">
        Loading your workspace...
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-slate-950 p-6 text-white">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-5">
        <h1 className="text-2xl font-bold">DocuMind AI</h1>

        <div className="flex items-center gap-4">
          <span className="text-sm text-slate-400">{email}</span>
          <button
            onClick={handleLogout}
            className="rounded-lg bg-red-600 px-5 py-2 hover:bg-red-700"
          >
            Logout
          </button>
        </div>
      </header>

      <section className="mx-auto mt-12 max-w-4xl">
        <h2 className="text-3xl font-bold">
          Your document workspace
        </h2>

        <p className="mt-2 text-slate-400">
          Upload your PDFs and prepare them for AI-powered conversations.
        </p>

        <div className="mt-8 rounded-xl border border-slate-700 bg-slate-900 p-6">
          <h3 className="text-xl font-semibold">Upload a PDF</h3>

          <p className="mt-2 text-sm text-slate-400">
            PDF files only. Maximum size: 25 MB.
          </p>

          <input
            type="file"
            accept="application/pdf,.pdf"
            onChange={handleFileChange}
            disabled={uploading}
            className="mt-5 block w-full text-sm text-slate-300 file:mr-4 file:rounded-lg file:border-0 file:bg-blue-600 file:px-4 file:py-2 file:text-white"
          />

          {selectedFile && (
            <p className="mt-3 text-sm text-slate-300">
              Selected: {selectedFile.name} ({formatSize(selectedFile.size)})
            </p>
          )}

          <button
            onClick={handleUpload}
            disabled={!selectedFile || uploading}
            className="mt-5 rounded-lg bg-blue-600 px-6 py-3 font-semibold hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {uploading ? "Uploading and processing..." : "Upload PDF"}
          </button>
        </div>

        {message && (
          <div className="mt-5 rounded-lg border border-green-800 bg-green-950 p-4 text-green-300">
            {message}
          </div>
        )}

        {error && (
          <div className="mt-5 rounded-lg border border-red-800 bg-red-950 p-4 text-red-300">
            {error}
          </div>
        )}

        <div className="mt-10 rounded-xl border border-slate-700 bg-slate-900 p-6">
          <div className="flex items-center justify-between">
            <h3 className="text-xl font-semibold">Your Documents</h3>

            <button
              onClick={() => loadDocuments()}
              className="rounded-lg border border-slate-600 px-3 py-2 text-sm hover:bg-slate-800"
            >
              Refresh
            </button>
          </div>

          {documents.length === 0 ? (
            <p className="mt-5 text-slate-400">
              No documents uploaded yet.
            </p>
          ) : (
            <div className="mt-5 space-y-3">
              {documents.map((document) => (
                <div
                  key={document.id}
                  className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-slate-700 p-4"
                >
                  <div>
                    <p className="font-medium">{document.title}</p>
                    <p className="mt-1 text-xs text-slate-400">
                      {document.original_filename} ·{" "}
                      {formatSize(document.file_size)}
                    </p>
                    <p className="mt-1 text-xs text-slate-400">
                      Status: {document.status} · Version {document.version}
                    </p>
                  </div>

                  <button
                    onClick={() => handleDelete(document.id)}
                    className="rounded-lg border border-red-700 px-4 py-2 text-sm text-red-300 hover:bg-red-950"
                  >
                    Delete
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
        <ChatPanel />
      </section>
    </main>
  );
}
