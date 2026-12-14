import { useState, useRef, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Send,
  Square,
  AlertTriangle,
  RotateCcw,
  FileQuestion,
  User,
  Wrench,
  MessageSquareText,
  BookOpen,
  ShieldAlert,
  ExternalLink,
} from "lucide-react";
import {
  ApplianceDTO,
  CitationItem,
  ToolStatusEvent,
  MessageDTO,
  ConversationDTO,
  DocumentKind,
} from "@homevault/shared";
import { apiFetch, authFetch } from "../../lib/api";
import { useAppShell } from "../../lib/appShell";
import { CitationChip } from "../../components/CitationChip";
import { AiDisclaimer } from "../../components/AiDisclaimer";

interface DocumentSummary {
  id: string;
  kind: DocumentKind;
  originalName: string;
  status: string;
}

interface ApplianceChatProps {
  applianceId: string;
  applianceName: string;
  hasIndexedManual: boolean;
}

const SAFETY_RISK_REGEX =
  /\b(gas|leak|leaking|spark|sparking|sparks|smoke|smoking|burn|burning|burnt|fire|electrical|shock|short\s+circuit|flame|smell)\b/i;

function hasSafetyRisk(text: string): boolean {
  return SAFETY_RISK_REGEX.test(text);
}

function isAbstentionMessage(content: string, flaggedAbstained?: boolean): boolean {
  if (flaggedAbstained) return true;
  return /couldn['’]?t find|could not find|not found in (?:your |the )?manual/i.test(content);
}

function stripLeadingAbstentionSentence(content: string): string {
  return content
    .replace(/^I couldn['’]?t find that in (?:your manuals|the uploaded manual[^.]*)\.\s*/i, "")
    .trim();
}

export function ApplianceChat({
  applianceId,
  applianceName,
  hasIndexedManual,
}: ApplianceChatProps) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { openAssistant } = useAppShell();

  const [inputMessage, setInputMessage] = useState("");
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [isStreaming, setIsStreaming] = useState(false);
  const [streamedText, setStreamedText] = useState("");
  const [streamedCitations, setStreamedCitations] = useState<CitationItem[]>([]);
  const [isAbstained, setIsAbstained] = useState(false);
  const [activeToolStatus, setActiveToolStatus] = useState<ToolStatusEvent | null>(null);
  const [streamError, setStreamError] = useState<string | null>(null);

  const abortControllerRef = useRef<AbortController | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  // Reset active conversation when switching appliances
  useEffect(() => {
    setActiveConversationId(null);
    setStreamedText("");
    setStreamedCitations([]);
    setIsAbstained(false);
    setActiveToolStatus(null);
    setStreamError(null);
  }, [applianceId]);

  // Fetch all appliances for the context switcher
  const { data: appliancesData } = useQuery<{ items: ApplianceDTO[] }>({
    queryKey: ["appliances", "", "", "", "soonest_expiry"],
    queryFn: () => apiFetch("/api/appliances?sort=soonest_expiry"),
  });

  const appliances = appliancesData?.items || [];

  // Fetch documents for the current appliance to show active manual filename(s)
  const { data: docsData } = useQuery<{ documents: DocumentSummary[] }>({
    queryKey: ["documents", applianceId],
    queryFn: () => apiFetch(`/api/documents?applianceId=${applianceId}`),
    enabled: !!applianceId,
  });

  const activeManuals = (docsData?.documents || []).filter((d) => d.kind === "manual");

  // Fetch conversations for this appliance
  const { data: convData } = useQuery<{ conversations: ConversationDTO[] }>({
    queryKey: ["conversations", applianceId],
    queryFn: () => apiFetch(`/api/chat/conversations?applianceId=${applianceId}`),
    enabled: !!applianceId,
  });

  const conversations = convData?.conversations || [];

  useEffect(() => {
    if (!activeConversationId && conversations.length > 0) {
      setActiveConversationId(conversations[0].id);
    }
  }, [conversations, activeConversationId]);

  // Fetch messages for active conversation
  const { data: msgData, refetch: refetchMessages } = useQuery<{ messages: MessageDTO[] }>({
    queryKey: ["messages", activeConversationId],
    queryFn: () => apiFetch(`/api/chat/conversations/${activeConversationId}/messages`),
    enabled: !!activeConversationId,
  });

  const messages = msgData?.messages || [];

  const showSafetyNotice =
    hasSafetyRisk(streamedText) ||
    hasSafetyRisk(inputMessage) ||
    messages.some((m) => hasSafetyRisk(m.content));

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, streamedText, streamError]);

  const handleStop = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      setIsStreaming(false);
    }
  };

  const handleContextChange = (nextId: string) => {
    if (nextId === "") {
      openAssistant();
      return;
    }
    if (nextId !== applianceId) {
      navigate(`/appliances/${nextId}/chat`);
    }
  };

  const handleSend = async (messageToSend?: string) => {
    const text = (messageToSend || inputMessage).trim();
    if (!text || isStreaming) return;

    setInputMessage("");
    setIsStreaming(true);
    setStreamedText("");
    setStreamedCitations([]);
    setIsAbstained(false);
    setActiveToolStatus(null);
    setStreamError(null);

    const abortController = new AbortController();
    abortControllerRef.current = abortController;
    let currentConversationId = activeConversationId;
    let sawDone = false;
    let hadStreamError = false;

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
        throw new Error(errorData.error?.message || errorData.error || `HTTP ${response.status}`);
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
                if (data.conversationId) {
                  currentConversationId = data.conversationId;
                  if (data.conversationId !== activeConversationId) {
                    setActiveConversationId(data.conversationId);
                    queryClient.invalidateQueries({ queryKey: ["conversations", applianceId] });
                  }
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
              } else if (eventType === "error") {
                hadStreamError = true;
                setActiveToolStatus(null);
                setStreamError(data.error || "Could not complete answer. Please try again.");
              } else if (eventType === "done") {
                sawDone = true;
                setActiveToolStatus(null);
                if (currentConversationId) {
                  await queryClient.fetchQuery({
                    queryKey: ["messages", currentConversationId],
                    queryFn: () =>
                      apiFetch(`/api/chat/conversations/${currentConversationId}/messages`),
                  });
                } else {
                  await refetchMessages();
                }
                queryClient.invalidateQueries({ queryKey: ["conversations", applianceId] });
                setStreamedText("");
                setStreamedCitations([]);
                setIsAbstained(false);
                setIsStreaming(false);
              }
            } catch {
              // Ignore non-json lines
            }
          }
        }
      }

      if (!sawDone && !hadStreamError && !abortController.signal.aborted && currentConversationId) {
        await queryClient.fetchQuery({
          queryKey: ["messages", currentConversationId],
          queryFn: () => apiFetch(`/api/chat/conversations/${currentConversationId}/messages`),
        });
        queryClient.invalidateQueries({ queryKey: ["conversations", applianceId] });
        setStreamedText("");
        setStreamedCitations([]);
        setIsAbstained(false);
      }
    } catch (err: unknown) {
      const errorObj = err as { name?: string; message?: string };
      if (errorObj?.name !== "AbortError") {
        setStreamError(
          errorObj?.message
            ? `Could not receive an answer: ${errorObj.message}`
            : "Could not receive an answer. Please try again."
        );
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
            return (
              <span key={i} className="text-muted text-xs tabular-nums">
                [{index}]
              </span>
            );
          }
          return part;
        })}
      </span>
    );
  };

  const renderSourcesList = (citations: CitationItem[] = []) => {
    if (!citations || citations.length === 0) return null;
    return (
      <div className="mt-2.5 pt-2 border-t border-border flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold text-muted">Sources:</span>
        {citations.map((cit) => {
          const canOpen = Boolean(cit.documentId && cit.documentId !== "doc");
          const href = canOpen
            ? `/api/documents/${cit.documentId}/file${cit.page ? `#page=${cit.page}` : ""}`
            : null;
          return (
            <span key={`${cit.chunkId}-${cit.index}`} className="inline-flex items-center gap-1">
              <CitationChip citation={cit} />
              {href ? (
                <a
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs font-semibold text-primary hover:underline inline-flex items-center gap-1 tabular-nums"
                >
                  <span>
                    {cit.section || "Manual"} (p. {cit.page})
                  </span>
                  <ExternalLink className="w-5 h-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                </a>
              ) : (
                <span className="text-xs text-muted tabular-nums">
                  {cit.section || "Manual"} (p. {cit.page})
                </span>
              )}
            </span>
          );
        })}
      </div>
    );
  };

  const renderAssistantBubbleBody = (
    content: string,
    citations: CitationItem[] = [],
    abstainedFlag?: boolean
  ) => {
    const abstained = isAbstentionMessage(content, abstainedFlag);
    const extraAdvice = abstained ? stripLeadingAbstentionSentence(content) : content;

    return (
      <>
        {abstained && (
          <div className="mb-2 space-y-1">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-expiring">
              <AlertTriangle className="w-5 h-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <span>I couldn&apos;t find that in your manuals.</span>
            </div>
            <p className="text-xs font-semibold text-muted">
              General advice (not from your manuals)
            </p>
          </div>
        )}
        {extraAdvice ? renderMessageContent(extraAdvice, citations) : null}
        {renderSourcesList(citations)}
      </>
    );
  };

  return (
    <div className="flex flex-col h-[640px] max-w-chat mx-auto bg-surface rounded-card border border-border overflow-hidden">
      {/* Header */}
      <div className="px-4 sm:px-6 py-3.5 border-b border-border bg-surface-sunken flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-control bg-primary text-on-primary flex items-center justify-center shrink-0">
            <MessageSquareText className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h3 className="text-base font-bold text-text leading-tight">Ask Hearthfile</h3>
            <p className="text-xs text-muted truncate">
              Asking about {applianceName}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setActiveConversationId(null);
            setStreamedText("");
            setStreamedCitations([]);
            setIsAbstained(false);
            setStreamError(null);
          }}
          className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-text rounded-control border border-border-strong bg-surface hover:bg-surface-sunken transition-colors duration-150 shrink-0"
        >
          <RotateCcw className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
          <span>New chat</span>
        </button>
      </div>

      {/* Context Switcher & Active Manual Bar */}
      <div className="px-4 sm:px-6 py-3 border-b border-border bg-bg space-y-2">
        <div className="flex flex-col sm:flex-row sm:items-center gap-2">
          <label
            htmlFor="appliance-chat-context"
            className="text-xs font-semibold text-muted shrink-0"
          >
            Asking about:
          </label>
          <select
            id="appliance-chat-context"
            aria-label="Switch appliance or Ask Hearthfile context"
            value={applianceId}
            onChange={(e) => handleContextChange(e.target.value)}
            className="flex-1 min-w-0 min-h-[44px] px-3 py-2 text-sm bg-surface border border-border-strong rounded-control text-text"
          >
            <option value="">All appliances (Open Ask Hearthfile)</option>
            {appliances.length === 0 ? (
              <option value={applianceId}>{applianceName}</option>
            ) : (
              appliances.map((app) => (
                <option key={app.id} value={app.id}>
                  {app.name} {app.brand ? `(${app.brand})` : ""}
                </option>
              ))
            )}
          </select>
        </div>

        <div className="flex items-center gap-2 text-xs text-muted">
          <BookOpen className="w-5 h-5 text-primary shrink-0" strokeWidth={1.75} aria-hidden="true" />
          {activeManuals.length > 0 ? (
            <span className="truncate">
              Manual:{" "}
              <strong className="font-semibold text-text">
                {activeManuals.map((m) => m.originalName).join(", ")}
              </strong>
            </span>
          ) : (
            <span>No manual uploaded for {applianceName} yet.</span>
          )}
        </div>
      </div>

      {/* Gas / Electrical / Fire Safety Notice */}
      {showSafetyNotice && (
        <div
          role="note"
          className="mx-4 sm:mx-6 mt-3 p-3 rounded-control bg-expiring-bg border border-border-strong text-expiring text-xs flex items-start gap-2.5"
        >
          <ShieldAlert className="w-5 h-5 shrink-0 mt-0.5" strokeWidth={1.75} aria-hidden="true" />
          <p className="font-semibold leading-relaxed">
            Safety notice: Stop using the appliance and contact a qualified technician.
          </p>
        </div>
      )}

      {/* Main Messages Container */}
      <div aria-live="polite" className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
        {!hasIndexedManual && messages.length === 0 && !streamedText && !isStreaming && !streamError ? (
          <div className="text-center py-10 px-4 max-w-md mx-auto">
            <FileQuestion className="w-5 h-5 text-muted mx-auto mb-3" strokeWidth={1.75} aria-hidden="true" />
            <h4 className="text-base font-bold text-text">No manual indexed yet</h4>
            <p className="text-sm text-muted mt-1 leading-relaxed">
              Upload the user manual for {applianceName} under <strong>Documents &amp; Manuals</strong> to search it and ask troubleshooting questions.
            </p>
          </div>
        ) : messages.length === 0 && !streamedText && !isStreaming && !streamError ? (
          <div className="py-6 max-w-md mx-auto space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-control bg-surface-sunken text-primary flex items-center justify-center shrink-0">
                <BookOpen className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
              </div>
              <div>
                <h4 className="text-base font-bold text-text">Ask about {applianceName}</h4>
                <p className="text-sm text-muted mt-1">
                  Ask troubleshooting, error code, maintenance, or warranty questions.
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <span className="text-xs font-semibold text-muted uppercase tracking-wider text-left block">
                Suggested questions
              </span>
              {suggestedPrompts.map((prompt, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handleSend(prompt)}
                  className="min-h-[44px] text-left text-sm px-3.5 py-2.5 rounded-control border border-border-strong bg-surface hover:bg-surface-sunken transition-colors duration-150 font-semibold text-text"
                >
                  {prompt}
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
              <div className="w-8 h-8 rounded-control bg-surface-sunken text-primary flex items-center justify-center shrink-0 mt-0.5">
                <BookOpen className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
              </div>
            )}

            <div
              className={`max-w-[85%] sm:max-w-[75%] rounded-card px-4 py-3 text-sm leading-relaxed ${
                msg.role === "user"
                  ? "bg-primary text-on-primary"
                  : isAbstentionMessage(msg.content, msg.abstained)
                  ? "bg-expiring-bg border border-border text-text"
                  : "bg-bg border border-border text-text"
              }`}
            >
              {msg.role === "user" ? (
                <p className="whitespace-pre-line">{msg.content}</p>
              ) : (
                renderAssistantBubbleBody(msg.content, msg.citations, msg.abstained)
              )}
            </div>

            {msg.role === "user" && (
              <div className="w-8 h-8 rounded-control bg-surface-sunken text-muted flex items-center justify-center shrink-0 mt-0.5">
                <User className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
              </div>
            )}
          </div>
        ))}

        {/* Live Streaming Message Bubble & Tool Status */}
        {isStreaming && (
          <div className="flex flex-col gap-2">
            {activeToolStatus && (
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-pill bg-surface-sunken border border-border text-primary text-xs w-fit ml-11">
                <Wrench className="w-5 h-5 animate-spin shrink-0" strokeWidth={1.75} aria-hidden="true" />
                <span className="font-semibold">
                  {activeToolStatus.label || `Running ${activeToolStatus.tool}...`}
                </span>
              </div>
            )}

            <div className="flex gap-3 justify-start">
              <div className="w-8 h-8 rounded-control bg-surface-sunken text-primary flex items-center justify-center shrink-0 mt-0.5">
                <BookOpen className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
              </div>

              <div
                className={`max-w-[85%] sm:max-w-[75%] rounded-card px-4 py-3 text-sm leading-relaxed ${
                  isAbstained
                    ? "bg-expiring-bg border border-border text-text"
                    : "bg-bg border border-border text-text"
                }`}
              >
                {renderAssistantBubbleBody(streamedText, streamedCitations, isAbstained)}
                {!streamedText && !activeToolStatus && (
                  <span className="inline-flex gap-1.5 py-1" aria-label="Thinking">
                    <span className="w-2 h-2 rounded-pill bg-primary animate-bounce" />
                    <span className="w-2 h-2 rounded-pill bg-primary animate-bounce [animation-delay:0.15s]" />
                    <span className="w-2 h-2 rounded-pill bg-primary animate-bounce [animation-delay:0.3s]" />
                  </span>
                )}
              </div>
            </div>
          </div>
        )}

        {streamError && (
          <div
            role="alert"
            className="p-3 rounded-control bg-expired-bg border border-border text-expired text-xs flex items-start gap-2"
          >
            <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" strokeWidth={1.75} aria-hidden="true" />
            <span className="font-semibold leading-relaxed">{streamError}</span>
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
            aria-label={`Ask Hearthfile about ${applianceName}`}
            placeholder={
              hasIndexedManual
                ? "Ask troubleshooting, warranty, error codes, or draft a service request..."
                : "Ask about warranty, service drafts, or upload a manual for troubleshooting..."
            }
            className="flex-1 min-w-0 min-h-[44px] max-h-28 px-3.5 py-2.5 rounded-control bg-bg border border-border-strong text-base text-text placeholder:text-muted disabled:opacity-50 resize-none"
          />

          {isStreaming ? (
            <button
              type="button"
              onClick={handleStop}
              className="min-h-[44px] px-3.5 py-2 rounded-control bg-expired text-on-primary text-sm font-semibold inline-flex items-center gap-1.5 transition-colors duration-150 shrink-0"
            >
              <Square className="w-5 h-5 fill-current" strokeWidth={1.75} aria-hidden="true" />
              <span>Stop</span>
            </button>
          ) : (
            <button
              type="submit"
              disabled={!inputMessage.trim()}
              className="min-h-[44px] px-4 py-2 rounded-control bg-primary hover:bg-primary-hover text-on-primary text-sm font-semibold transition-colors duration-150 disabled:opacity-50 shrink-0 inline-flex items-center gap-1.5"
            >
              <Send className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
              <span>Send</span>
            </button>
          )}
        </form>
      </div>
    </div>
  );
}
