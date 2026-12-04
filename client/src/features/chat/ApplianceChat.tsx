import { useState, useRef, useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Send,
  Square,
  AlertTriangle,
  RotateCcw,
  Sparkles,
  FileQuestion,
  User,
  Bot,
  Wrench,
} from "lucide-react";
import { CitationItem, ToolStatusEvent, MessageDTO, ConversationDTO } from "@homevault/shared";
import { apiFetch, authFetch } from "../../lib/api";
import { CitationChip } from "../../components/CitationChip";
import { AiDisclaimer } from "../../components/AiDisclaimer";

interface ApplianceChatProps {
  applianceId: string;
  applianceName: string;
  hasIndexedManual: boolean;
}

export function ApplianceChat({ applianceId, applianceName, hasIndexedManual }: ApplianceChatProps) {
  const queryClient = useQueryClient();
  const [inputMessage, setInputMessage] = useState("");
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [isStreaming, setIsStreaming] = useState(false);
  const [streamedText, setStreamedText] = useState("");
  const [streamedCitations, setStreamedCitations] = useState<CitationItem[]>([]);
  const [isAbstained, setIsAbstained] = useState(false);
  const [activeToolStatus, setActiveToolStatus] = useState<ToolStatusEvent | null>(null);

  const abortControllerRef = useRef<AbortController | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  // 1. Fetch conversations for this appliance
  const { data: convData } = useQuery<{ conversations: ConversationDTO[] }>({
    queryKey: ["conversations", applianceId],
    queryFn: () => apiFetch(`/api/chat/conversations?applianceId=${applianceId}`),
    enabled: !!applianceId,
  });

  const conversations = convData?.conversations || [];

  // Set active conversation to most recent if available and none selected
  useEffect(() => {
    if (!activeConversationId && conversations.length > 0) {
      setActiveConversationId(conversations[0].id);
    }
  }, [conversations, activeConversationId]);

  // 2. Fetch messages for active conversation
  const { data: msgData, refetch: refetchMessages } = useQuery<{ messages: MessageDTO[] }>({
    queryKey: ["messages", activeConversationId],
    queryFn: () => apiFetch(`/api/chat/conversations/${activeConversationId}/messages`),
    enabled: !!activeConversationId,
  });

  const messages = msgData?.messages || [];

  // Auto scroll to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, streamedText]);

  // Stop active stream
  const handleStop = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      setIsStreaming(false);
    }
  };

  // Send message via SSE stream
  const handleSend = async (messageToSend?: string) => {
    const text = (messageToSend || inputMessage).trim();
    if (!text || isStreaming) return;

    setInputMessage("");
    setIsStreaming(true);
    setStreamedText("");
    setStreamedCitations([]);
    setIsAbstained(false);
    setActiveToolStatus(null);

    const abortController = new AbortController();
    abortControllerRef.current = abortController;

    try {
      const response = await authFetch("/api/chat/stream", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          applianceId,
          message: text,
          conversationId: activeConversationId || undefined,
        }),
        signal: abortController.signal,
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || `HTTP ${response.status}`);
      }

      if (!response.body) {
        throw new Error("No response body received");
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder("utf-8");
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split("\n\n");
        buffer = events.pop() || "";

        for (const evt of events) {
          if (!evt.trim()) continue;
          const lines = evt.split("\n");
          let eventType = "message";
          let dataStr = "";

          for (const line of lines) {
            if (line.startsWith("event: ")) {
              eventType = line.slice(7).trim();
            } else if (line.startsWith("data: ")) {
              dataStr = line.slice(6).trim();
            }
          }

          if (dataStr) {
            try {
              const data = JSON.parse(dataStr);
              if (eventType === "conversation") {
                if (data.conversationId && data.conversationId !== activeConversationId) {
                  setActiveConversationId(data.conversationId);
                  queryClient.invalidateQueries({ queryKey: ["conversations", applianceId] });
                }
              } else if (eventType === "tool_status") {
                if (data.state === "done") {
                  setActiveToolStatus(null);
                } else {
                  setActiveToolStatus(data);
                }
              } else if (eventType === "token") {
                setActiveToolStatus(null);
                setStreamedText((prev) => prev + (data.token || ""));
              } else if (eventType === "citation") {
                setStreamedCitations((prev) => {
                  if (prev.some((c) => c.index === data.citation.index)) return prev;
                  return [...prev, data.citation];
                });
              } else if (eventType === "abstain") {
                setIsAbstained(true);
                setActiveToolStatus(null);
                setStreamedText(data.token || "");
              } else if (eventType === "done") {
                setActiveToolStatus(null);
                setIsStreaming(false);
                refetchMessages();
                queryClient.invalidateQueries({ queryKey: ["conversations", applianceId] });
              }
            } catch {
              // Ignore non-json lines
            }
          }
        }
      }
    } catch (err: any) {
      if (err.name !== "AbortError") {
        setStreamedText((prev) => prev + `\n[Error: ${err.message || "Failed to receive answer"}]`);
      }
    } finally {
      setIsStreaming(false);
      setActiveToolStatus(null);
      abortControllerRef.current = null;
    }
  };

  const suggestedPrompts = [
    "What does error code E18 / E4 mean?",
    "How do I clean the lint and drain filter?",
    "How to enable Child Lock mode?",
    "What are the maintenance steps before vacation?",
  ];

  // Helper to render text with inline citation chips
  const renderMessageContent = (content: string, citations: CitationItem[] = []) => {
    const parts = content.split(/(\[\d+\])/g);
    return (
      <span className="whitespace-pre-line">
        {parts.map((part, i) => {
          const match = part.match(/^\[(\d+)\]$/);
          if (match) {
            const index = parseInt(match[1], 10);
            const cit = citations.find((c) => c.index === index);
            if (cit) {
              return <CitationChip key={i} citation={cit} />;
            }
            return <span key={i} className="text-muted text-xs">[{index}]</span>;
          }
          return part;
        })}
      </span>
    );
  };

  return (
    <div className="flex flex-col h-[600px] max-w-3xl mx-auto bg-surface rounded-xl border border-border overflow-hidden shadow-sm">
      {/* Header */}
      <div className="px-5 py-3.5 border-b border-border bg-bg/50 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
            <Sparkles className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-text">Appliance Assistant</h3>
            <p className="text-[11px] text-muted">
              Grounded in {applianceName}&apos;s manual
            </p>
          </div>
        </div>

        {conversations.length > 1 && (
          <button
            onClick={() => {
              setActiveConversationId(null);
              setStreamedText("");
            }}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-muted hover:text-text rounded-lg border border-border hover:bg-bg transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>New Chat</span>
          </button>
        )}
      </div>

      {/* Main Messages Container (aria-live="polite" per DESIGN.md Section 8) */}
      <div aria-live="polite" className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
        {!hasIndexedManual ? (
          <div className="text-center py-12 px-4 max-w-md mx-auto">
            <FileQuestion className="w-12 h-12 text-muted/60 mx-auto mb-3" />
            <h4 className="text-sm font-bold text-text">No Manual Indexed Yet</h4>
            <p className="text-xs text-muted mt-1 leading-relaxed">
              To ask questions and troubleshoot issues with {applianceName}, please upload the user manual under the <strong>Documents & Manuals</strong> tab above.
            </p>
          </div>
        ) : messages.length === 0 && !streamedText && !isStreaming ? (
          <div className="text-center py-10 px-4 max-w-md mx-auto">
            <Bot className="w-10 h-10 text-primary/70 mx-auto mb-2" />
            <h4 className="text-sm font-bold text-text">How can I help you today?</h4>
            <p className="text-xs text-muted mt-1 mb-6">
              Ask troubleshooting, error code, maintenance, or feature questions.
            </p>

            <div className="flex flex-col gap-2">
              <span className="text-[11px] font-semibold text-muted uppercase tracking-wider text-left block">
                Suggested questions:
              </span>
              {suggestedPrompts.map((prompt, idx) => (
                <button
                  key={idx}
                  onClick={() => handleSend(prompt)}
                  className="text-left text-xs p-2.5 rounded-lg border border-border bg-bg hover:border-primary/40 hover:text-primary transition-colors font-medium text-slate-700 dark:text-slate-300"
                >
                  &quot;{prompt}&quot;
                </button>
              ))}
            </div>
          </div>
        ) : null}

        {/* Existing Messages */}
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`flex gap-3 ${msg.role === "user" ? "justify-end" : "justify-start"}`}
          >
            {msg.role !== "user" && (
              <div className="w-7 h-7 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0 mt-0.5">
                <Bot className="w-4 h-4" />
              </div>
            )}

            <div
              className={`max-w-[85%] sm:max-w-[75%] rounded-2xl px-4 py-3 text-xs leading-relaxed ${
                msg.role === "user"
                  ? "bg-primary text-white rounded-tr-sm"
                  : msg.abstained
                  ? "bg-amber-500/10 border border-amber-500/30 text-slate-800 dark:text-slate-200 rounded-tl-sm"
                  : "bg-bg border border-border text-text rounded-tl-sm"
              }`}
            >
              {msg.abstained && (
                <div className="flex items-center gap-1.5 text-amber-600 font-semibold mb-1">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  <span>Not Found in Manual</span>
                </div>
              )}

              {msg.role === "user" ? (
                <p className="whitespace-pre-line">{msg.content}</p>
              ) : (
                renderMessageContent(msg.content, msg.citations)
              )}
            </div>

            {msg.role === "user" && (
              <div className="w-7 h-7 rounded-lg bg-slate-200 dark:bg-slate-700 text-muted flex items-center justify-center shrink-0 mt-0.5">
                <User className="w-4 h-4" />
              </div>
            )}
          </div>
        ))}

        {/* Live Streaming Message Bubble & Tool Status */}
        {isStreaming && (
          <div className="flex flex-col gap-2">
            {activeToolStatus && (
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-primary/10 border border-primary/20 text-primary text-xs w-fit animate-pulse ml-10">
                <Wrench className="w-3.5 h-3.5 animate-spin" />
                <span className="font-medium">{activeToolStatus.label || `Running ${activeToolStatus.tool}...`}</span>
              </div>
            )}

            <div className="flex gap-3 justify-start">
              <div className="w-7 h-7 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0 mt-0.5">
                <Bot className="w-4 h-4" />
              </div>

              <div
                className={`max-w-[85%] sm:max-w-[75%] rounded-2xl px-4 py-3 text-xs leading-relaxed ${
                  isAbstained
                    ? "bg-amber-500/10 border border-amber-500/30 text-slate-800 dark:text-slate-200 rounded-tl-sm"
                    : "bg-bg border border-border text-text rounded-tl-sm"
                }`}
              >
                {isAbstained && (
                  <div className="flex items-center gap-1.5 text-amber-600 font-semibold mb-1">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    <span>Not Found in Manual</span>
                  </div>
                )}

                {renderMessageContent(streamedText, streamedCitations)}
                <span className="inline-block w-1.5 h-3.5 bg-primary ml-1 animate-pulse align-middle" />
              </div>
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* AI Disclaimer */}
      <AiDisclaimer />

      {/* Input Field */}
      <div className="p-3 bg-surface border-t border-border">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSend();
          }}
          className="flex items-end gap-2"
        >
          <textarea
            rows={1}
            value={inputMessage}
            onChange={(e) => setInputMessage(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                handleSend();
              }
            }}
            disabled={isStreaming}
            aria-label="Ask a question about this appliance"
            placeholder={
              hasIndexedManual
                ? "Ask troubleshooting, warranty, error codes, or draft a service request... (Shift+Enter for new line)"
                : "Ask about warranty, service drafts, or upload manual for troubleshooting..."
            }
            className="flex-1 px-3.5 py-2.5 rounded-lg bg-bg border border-border text-xs text-text placeholder:text-muted/60 focus:outline-none focus:ring-1 focus:ring-primary disabled:opacity-50 resize-none min-h-[40px] max-h-28"
          />

          {isStreaming ? (
            <button
              type="button"
              onClick={handleStop}
              className="px-3.5 py-2.5 rounded-lg bg-danger/10 text-danger border border-danger/30 hover:bg-danger/20 text-xs font-semibold flex items-center gap-1.5 transition-colors"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
              <span>Stop</span>
            </button>
          ) : (
            <button
              type="submit"
              disabled={!inputMessage.trim()}
              className="px-4 py-2.5 rounded-lg bg-primary text-white text-xs font-semibold hover:bg-primary/90 transition-colors disabled:opacity-50 shrink-0 flex items-center gap-1.5"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Send</span>
            </button>
          )}
        </form>
      </div>
    </div>
  );
}
