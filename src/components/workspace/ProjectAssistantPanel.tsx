"use client";

import { useEffect, useRef, useState } from "react";
import {
  Bot,
  FileText,
  MessageSquarePlus,
  Send,
  Square,
  User,
} from "lucide-react";
import type {
  ConversationMessageRecord,
  ConversationRecord,
  ModelTier,
} from "@/types/platform";

export function ProjectAssistantPanel({
  orgSlug,
  projectId,
  projectName,
}: {
  orgSlug: string;
  projectId: string | null;
  projectName?: string;
}) {
  const [conversations, setConversations] = useState<ConversationRecord[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ConversationMessageRecord[]>([]);
  const [modelTier, setModelTier] = useState<ModelTier>("routine");
  const [input, setInput] = useState("");
  const [loadingList, setLoadingList] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoadingList(true);
      setError(null);
      const q = projectId
        ? `?project_id=${encodeURIComponent(projectId)}`
        : "";
      const res = await fetch(
        `/api/workspace/${orgSlug}/conversations${q}`
      );
      const json = await res.json();
      if (!active) return;
      if (res.ok) {
        const list = (json.conversations ?? []) as ConversationRecord[];
        setConversations(list);
        if (list[0]) {
          setActiveConvId(list[0].id);
          setModelTier(list[0].model_tier);
        } else {
          setActiveConvId(null);
          setMessages([]);
        }
      }
      setLoadingList(false);
    }
    load();
    return () => {
      active = false;
    };
  }, [orgSlug, projectId]);

  useEffect(() => {
    if (!activeConvId) return;
    let active = true;
    async function loadMessages() {
      const res = await fetch(
        `/api/workspace/${orgSlug}/conversations/${activeConvId}`
      );
      const json = await res.json();
      if (!active) return;
      if (res.ok) {
        setMessages(json.messages ?? []);
      }
    }
    loadMessages();
    return () => {
      active = false;
    };
  }, [orgSlug, activeConvId]);

  async function handleNewConversation() {
    setError(null);
    const res = await fetch(`/api/workspace/${orgSlug}/conversations`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        project_id: projectId,
        title: projectName
          ? `${projectName} · ${new Date().toLocaleDateString()}`
          : "Workspace Assistant",
        model_tier: modelTier,
      }),
    });
    const json = await res.json();
    if (res.ok && json.conversation) {
      setConversations((prev) => [json.conversation, ...prev]);
      setActiveConvId(json.conversation.id);
      setMessages([]);
    } else {
      setError(json.error || "Failed to start conversation.");
    }
  }

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    if (!input.trim() || sending) return;
    setError(null);

    let targetConvId = activeConvId;
    if (!targetConvId) {
      const createRes = await fetch(`/api/workspace/${orgSlug}/conversations`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          project_id: projectId,
          title: input.trim().slice(0, 50),
          model_tier: modelTier,
        }),
      });
      const created = await createRes.json();
      if (!createRes.ok || !created.conversation) {
        setError(created.error || "Could not create conversation.");
        return;
      }
      setConversations((prev) => [created.conversation, ...prev]);
      targetConvId = created.conversation.id;
      setActiveConvId(targetConvId);
    }

    const controller = new AbortController();
    abortRef.current = controller;
    setSending(true);
    const contentToSend = input.trim();
    setInput("");

    try {
      const res = await fetch(
        `/api/workspace/${orgSlug}/conversations/${targetConvId}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            content: contentToSend,
            model_tier: modelTier,
          }),
          signal: controller.signal,
        }
      );
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "AI generation failed.");
        setInput(contentToSend);
        setSending(false);
        return;
      }

      setMessages((prev) => [
        ...prev,
        json.userMessage,
        json.assistantMessage,
      ]);
      setSending(false);
    } catch (err) {
      if ((err as Error).name === "AbortError") {
        setError("Generation cancelled.");
      } else {
        setError("Network error while communicating with Gemini.");
      }
      setInput(contentToSend);
      setSending(false);
    }
  }

  function handleCancel() {
    abortRef.current?.abort();
  }

  return (
    <div className="grid gap-5 lg:grid-cols-12">
      {/* Conversations Sidebar */}
      <aside className="border border-[var(--charcoal)] bg-[var(--charcoal)]/20 p-4 lg:col-span-4">
        <div className="flex items-center justify-between border-b border-[var(--charcoal)] pb-3">
          <span className="text-[11px] font-medium tracking-[0.16em] text-[var(--antique-gold)] uppercase">
            Conversations
          </span>
          <button
            type="button"
            onClick={handleNewConversation}
            className="inline-flex items-center gap-1 border border-[var(--antique-gold)]/40 bg-[var(--antique-gold)]/10 px-2.5 py-1 text-[10px] tracking-[0.1em] text-[var(--champagne)] uppercase hover:bg-[var(--antique-gold)] hover:text-[var(--obsidian)]"
          >
            <MessageSquarePlus className="h-3 w-3" />
            New
          </button>
        </div>

        <div className="mt-3">
          <label className="block text-[10px] tracking-[0.14em] text-[var(--muted-ivory)]/70 uppercase">
            Gemini Routing Tier
          </label>
          <select
            value={modelTier}
            onChange={(e) => setModelTier(e.target.value as ModelTier)}
            className="mt-1.5 min-h-[44px] w-full border border-[var(--charcoal)] bg-[var(--obsidian)] px-3 py-2 text-xs text-[var(--ivory)]"
          >
            <option value="routine">Routine (gemini-helium)</option>
            <option value="reasoning">Deep Reasoning (gemini-4-neon)</option>
            <option value="frontier">Frontier Audit (gemini-4-carbon)</option>
          </select>
        </div>

        <div className="mt-4 space-y-1.5">
          {loadingList ? (
            <p className="text-xs text-[var(--muted-ivory)]/70">
              Loading threads...
            </p>
          ) : conversations.length === 0 ? (
            <p className="text-xs text-[var(--muted-ivory)]/70">
              No saved threads yet. Ask a question to start.
            </p>
          ) : (
            conversations.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => {
                  setActiveConvId(c.id);
                  setModelTier(c.model_tier);
                }}
                className={`block min-h-[44px] w-full truncate border px-3 py-2 text-left text-xs transition-colors ${
                  activeConvId === c.id
                    ? "border-[var(--antique-gold)] bg-[var(--charcoal)] text-[var(--champagne)]"
                    : "border-[var(--charcoal)] bg-[var(--obsidian)] text-[var(--muted-ivory)] hover:text-[var(--ivory)]"
                }`}
              >
                {c.title}
              </button>
            ))
          )}
        </div>
      </aside>

      {/* Active Chat Panel */}
      <div className="flex flex-col justify-between border border-[var(--charcoal)] bg-[var(--charcoal)]/20 p-4 sm:p-5 lg:col-span-8">
        <div>
          <div className="border-b border-[var(--charcoal)] pb-3">
            <h2 className="text-xs font-medium tracking-[0.18em] text-[var(--antique-gold)] uppercase">
              Grounded Project Reasoning{" "}
              {projectName ? `— ${projectName}` : ""}
            </h2>
            <p className="mt-1 text-[11px] text-[var(--muted-ivory)]/70">
              Retrieves top matching chunks from this project&apos;s private
              knowledge base and records citations + token usage.
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="mt-3 border border-red-500/40 bg-red-950/40 px-3 py-2 text-xs text-red-200"
            >
              {error}
            </div>
          )}

          <div className="mt-4 max-h-[52dvh] space-y-4 overflow-y-auto pr-1 sm:max-h-[420px]">
            {messages.length === 0 ? (
              <p className="py-10 text-center text-xs text-[var(--muted-ivory)]/65">
                Ask about product architecture, traction, grants, or uploaded
                documents in this project.
              </p>
            ) : (
              messages.map((m) => (
                <div
                  key={m.id}
                  className={`border p-4 ${
                    m.role === "assistant"
                      ? "border-[var(--antique-gold)]/30 bg-[var(--obsidian)]"
                      : "border-[var(--charcoal)] bg-[var(--charcoal)]/40"
                  }`}
                >
                  <div className="flex items-center justify-between text-[10px] tracking-[0.12em] uppercase">
                    <span className="flex items-center gap-1.5 text-[var(--antique-gold)]">
                      {m.role === "assistant" ? (
                        <Bot className="h-3.5 w-3.5" />
                      ) : (
                        <User className="h-3.5 w-3.5" />
                      )}
                      {m.role === "assistant"
                        ? m.model || "Gemini"
                        : "Operator"}
                    </span>
                    {m.role === "assistant" && (
                      <span className="text-[var(--muted-ivory)]/60">
                        {m.input_tokens + m.output_tokens} tokens
                      </span>
                    )}
                  </div>

                  <p className="mt-2 whitespace-pre-line text-xs leading-relaxed text-[var(--ivory)]">
                    {m.content}
                  </p>

                  {m.citations && m.citations.length > 0 && (
                    <div className="mt-3 border-t border-[var(--charcoal)] pt-2">
                      <p className="text-[10px] tracking-[0.12em] text-[var(--champagne)] uppercase">
                        Citations
                      </p>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {m.citations.map((c) => (
                          <span
                            key={c.chunk_id}
                            className="inline-flex items-center gap-1 border border-[var(--charcoal)] bg-[var(--charcoal)]/40 px-2 py-0.5 text-[10px] text-[var(--muted-ivory)]"
                          >
                            <FileText className="h-2.5 w-2.5 text-[var(--antique-gold)]" />
                            {c.document_title}
                            {c.page_number ? ` p.${c.page_number}` : ""}
                            {c.section_heading ? ` · ${c.section_heading}` : ""}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>

        <form
          onSubmit={handleSend}
          className="mt-4 flex flex-col gap-2 border-t border-[var(--charcoal)] pt-4 sm:flex-row"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask a grounded question about this project..."
            className="min-h-[44px] flex-1 border border-[var(--charcoal)] bg-[var(--obsidian)] px-3.5 py-2.5 text-xs text-[var(--ivory)] outline-none focus:border-[var(--antique-gold)]"
          />
          {sending ? (
            <button
              type="button"
              onClick={handleCancel}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 border border-red-500/50 bg-red-950/40 px-4 py-2.5 text-xs font-semibold text-red-200 uppercase"
            >
              <Square className="h-3 w-3" />
              Stop
            </button>
          ) : (
            <button
              type="submit"
              disabled={!input.trim()}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 border border-[var(--antique-gold)] bg-[var(--antique-gold)] px-4 py-2.5 text-xs font-semibold text-[var(--obsidian)] uppercase hover:bg-[var(--deep-antique-gold)] disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" />
              Send
            </button>
          )}
        </form>
      </div>
    </div>
  );
}
