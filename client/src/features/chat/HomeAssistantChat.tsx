import { useState, useRef, useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Send,
  Square,
  RotateCcw,
  User,
  Wrench,
  X,
  MessageSquareText,
  AlertTriangle,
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
import { CitationChip } from "../../components/CitationChip";
import { AiDisclaimer } from "../../components/AiDisclaimer";

interface DocumentSummary {
  id: string;
  kind: DocumentKind;
  originalName: string;
  status: string;
}

interface HomeAssistantChatProps {
  appliances: ApplianceDTO[];
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  externalPrompt?: string | null;
  onExternalPromptConsumed?: () => void;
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

export function HomeAssistantChat({
  appliances,
  isOpen,
  onOpenChange,
  externalPrompt,
  onExternalPromptConsumed,
}: HomeAssistantChatProps) {
  const queryClient = useQueryClient();
  const [selectedApplianceId, setSelectedApplianceId] = useState<string>("");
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

  const scopeKey = selectedApplianceId || "general";
  const selectedAppliance = appliances.find((a) => a.id === selectedApplianceId) || null;

  // Fetch documents for the selected appliance to display active manual names
  const { data: docsData } = useQuery<{ documents: DocumentSummary[] }>({
    queryKey: ["documents", selectedApplianceId],
    queryFn: () => apiFetch(`/api/documents?applianceId=${selectedApplianceId}`),
    enabled: isOpen && Boolean(selectedApplianceId),
  });

  const activeManuals = (docsData?.documents || []).filter((d) => d.kind === "manual");

  // Fetch conversations for the selected context (all appliances or specific appliance)
  const { data: convData } = useQuery<{ conversations: ConversationDTO[] }>({
    queryKey: ["conversations", scopeKey],
    queryFn: () =>
      apiFetch(
        selectedApplianceId
          ? `/api/chat/conversations?applianceId=${selectedApplianceId}`
          : `/api/chat/conversations?applianceId=general`
      ),
    enabled: isOpen,
  });

  const conversations = convData?.conversations || [];

  useEffect(() => {
    setActiveConversationId(conversations[0]?.id ?? null);
    setStreamedText("");
    setStreamedCitations([]);
    setIsAbstained(false);
    setStreamError(null);
  }, [scopeKey, conversations.length]);

  const { data: msgData, refetch: refetchMessages } = useQuery<{ messages: MessageDTO[] }>({
    queryKey: ["messages", activeConversationId],
    queryFn: () => apiFetch(`/api/chat/conversations/${activeConversationId}/messages`),
    enabled: isOpen && !!activeConversationId,
  });

  const messages = msgData?.messages || [];

  const showSafetyNotice =
    hasSafetyRisk(streamedText) ||
    hasSafetyRisk(inputMessage) ||
    messages.some((m) => hasSafetyRisk(m.content));

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, streamedText, streamError, isOpen]);

  const handleStop = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      setIsStreaming(false);
    }
  };

  const handleSend = async (messageToSend?: string) => {
    const text = (messageToSend ?? inputMessage).trim();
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
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(selectedApplianceId ? { applianceId: selectedApplianceId } : {}),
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

          if (!dataStr) continue;

          try {
            const data = JSON.parse(dataStr);
            if (eventType === "conversation") {
              if (data.conversationId) {
                currentConversationId = data.conversationId;
                if (data.conversationId !== activeConversationId) {
                  setActiveConversationId(data.conversationId);
                  queryClient.invalidateQueries({ queryKey: ["conversations", scopeKey] });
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
              queryClient.invalidateQueries({ queryKey: ["conversations", scopeKey] });
              setStreamedText("");
              setStreamedCitations([]);
              setIsAbstained(false);
              setIsStreaming(false);
            }
          } catch {
            // Ignore malformed JSON chunk
          }
        }
      }

      if (!sawDone && !hadStreamError && !abortController.signal.aborted && currentConversationId) {
        await queryClient.fetchQuery({
          queryKey: ["messages", currentConversationId],
          queryFn: () => apiFetch(`/api/chat/conversations/${currentConversationId}/messages`),
        });
        queryClient.invalidateQueries({ queryKey: ["conversations", scopeKey] });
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

  // Trigger external quick prompt sent from the home page banner
  useEffect(() => {
    if (isOpen && externalPrompt) {
      handleSend(externalPrompt);
      onExternalPromptConsumed?.();
    }
  }, [isOpen, externalPrompt]);

  const suggestedPrompts = selectedApplianceId
    ? [
        "What is the warranty status of this appliance?",
        "How do I troubleshoot common error codes?",
        "Draft a service request for a malfunction",
      ]
    : [
        "Which of my warranties are expiring soon?",
        "List all my tracked appliances and status",
        "Which appliances need maintenance or service?",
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
    <>
      {/* Floating Launcher Button */}
      {!isOpen && (
        <button
          type="button"
          onClick={() => onOpenChange(true)}
          aria-label="Open Ask Hearthfile"
          className="fixed bottom-20 sm:bottom-6 right-4 sm:right-6 z-40 min-h-[44px] inline-flex items-center gap-2 px-4 py-2.5 rounded-pill bg-primary hover:bg-primary-hover text-on-primary font-semibold text-sm shadow-overlay transition-colors duration-150"
        >
          <MessageSquareText className="w-5 h-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
          <span>Ask Hearthfile</span>
        </button>
      )}

      {/* Docked Drawer Panel */}
      {isOpen && (
        <div
          role="dialog"
          aria-label="Ask Hearthfile"
          className="fixed bottom-16 sm:bottom-6 right-2 sm:right-6 z-40 w-[calc(100vw-1rem)] sm:w-[440px] max-w-[calc(100vw-1rem)] h-[580px] max-h-[82vh] bg-surface border border-border rounded-card shadow-overlay flex flex-col overflow-hidden"
        >
          {/* Header */}
          <div className="px-4 py-3 border-b border-border bg-surface-sunken flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-control bg-primary text-on-primary flex items-center justify-center shrink-0">
                <MessageSquareText className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h3 className="text-base font-bold text-text leading-tight">Ask Hearthfile</h3>
                <p className="text-xs text-muted truncate">
                  {selectedAppliance
                    ? `Focused on ${selectedAppliance.name}`
                    : "All appliances on file"}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setActiveConversationId(null);
                  setStreamedText("");
                  setStreamedCitations([]);
                  setIsAbstained(false);
                  setStreamError(null);
                }}
                title="Start new conversation"
                aria-label="Start new conversation"
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-control text-muted hover:text-text hover:bg-surface transition-colors duration-150"
              >
                <RotateCcw className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => onOpenChange(false)}
                title="Close Ask Hearthfile"
                aria-label="Close Ask Hearthfile"
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-control text-muted hover:text-text hover:bg-surface transition-colors duration-150"
              >
                <X className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Appliance & Manual Context Selector */}
          <div className="px-4 py-2.5 border-b border-border bg-bg space-y-2">
            <div className="flex items-center gap-2">
              <label
                htmlFor="home-assistant-context"
                className="text-xs font-semibold text-muted shrink-0"
              >
                Appliance:
              </label>
              <select
                id="home-assistant-context"
                aria-label="Select appliance context"
                value={selectedApplianceId}
                onChange={(e) => setSelectedApplianceId(e.target.value)}
                className="flex-1 min-w-0 min-h-[44px] px-3 py-2 text-sm bg-surface border border-border-strong rounded-control text-text"
              >
                <option value="">All appliances</option>
                {appliances.map((app) => (
                  <option key={app.id} value={app.id}>
                    {app.name} {app.brand ? `(${app.brand})` : ""}
                  </option>
                ))}
              </select>
            </div>

            {selectedApplianceId && (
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
                  <span>No manual uploaded for this appliance yet.</span>
                )}
              </div>
            )}
          </div>

          {/* Gas / Electrical / Fire Safety Notice */}
          {showSafetyNotice && (
            <div
              role="note"
              className="mx-4 mt-3 p-3 rounded-control bg-expiring-bg border border-border-strong text-expiring text-xs flex items-start gap-2.5"
            >
              <ShieldAlert className="w-5 h-5 shrink-0 mt-0.5" strokeWidth={1.75} aria-hidden="true" />
              <p className="font-semibold leading-relaxed">
                Safety notice: Stop using the appliance and contact a qualified technician.
              </p>
            </div>
          )}

          {/* Messages */}
          <div aria-live="polite" className="flex-1 overflow-y-auto p-4 space-y-4">
            {messages.length === 0 && !streamedText && !isStreaming && !streamError ? (
              <div className="py-4 space-y-4">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-control bg-surface-sunken text-primary flex items-center justify-center shrink-0">
                    <BookOpen className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
                  </div>
                  <div>
                    <h4 className="text-base font-bold text-text">
                      Ask about your appliances and manuals
                    </h4>
                    <p className="text-sm text-muted mt-1 leading-relaxed">
                      Check warranty dates, search uploaded manuals, or start a service request draft.
                    </p>
                  </div>
                </div>

                <div className="flex flex-col gap-2">
                  {suggestedPrompts.map((prompt, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => handleSend(prompt)}
                      className="min-h-[44px] text-sm px-3.5 py-2.5 rounded-control border border-border-strong bg-surface hover:bg-surface-sunken text-text font-semibold transition-colors duration-150 text-left"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <>
                {messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex gap-2.5 ${msg.role === "user" ? "justify-end" : "justify-start"}`}
                  >
                    {msg.role === "assistant" && (
                      <div className="w-8 h-8 rounded-control bg-surface-sunken text-primary flex items-center justify-center shrink-0 mt-0.5">
                        <BookOpen className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
                      </div>
                    )}

                    <div
                      className={`max-w-[85%] rounded-card px-3.5 py-2.5 text-sm leading-relaxed ${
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

                {(isStreaming || streamedText) && (
                  <div className="flex gap-2.5 justify-start">
                    <div className="w-8 h-8 rounded-control bg-surface-sunken text-primary flex items-center justify-center shrink-0 mt-0.5">
                      <BookOpen className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
                    </div>
                    <div
                      className={`max-w-[85%] rounded-card px-3.5 py-2.5 text-sm leading-relaxed ${
                        isAbstained
                          ? "bg-expiring-bg border border-border text-text"
                          : "bg-bg border border-border text-text"
                      }`}
                    >
                      {activeToolStatus && (
                        <div className="flex items-center gap-2 text-xs font-semibold text-primary mb-2 pb-1.5 border-b border-border">
                          <Wrench className="w-5 h-5 animate-spin shrink-0" strokeWidth={1.75} aria-hidden="true" />
                          <span>{activeToolStatus.label}</span>
                        </div>
                      )}
                      {renderAssistantBubbleBody(streamedText, streamedCitations, isAbstained)}
                      {isStreaming && !streamedText && !activeToolStatus && (
                        <span className="inline-flex gap-1.5 py-1" aria-label="Thinking">
                          <span className="w-2 h-2 rounded-pill bg-primary animate-bounce" />
                          <span className="w-2 h-2 rounded-pill bg-primary animate-bounce [animation-delay:0.15s]" />
                          <span className="w-2 h-2 rounded-pill bg-primary animate-bounce [animation-delay:0.3s]" />
                        </span>
                      )}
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
              </>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Input Footer */}
          <div className="p-3 border-t border-border bg-bg space-y-2">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSend();
              }}
              className="flex items-center gap-2"
            >
              <input
                type="text"
                value={inputMessage}
                onChange={(e) => setInputMessage(e.target.value)}
                disabled={isStreaming}
                aria-label="Ask Hearthfile a question"
                placeholder="Ask about warranties, manuals, or service..."
                className="flex-1 min-w-0 min-h-[44px] px-3 py-2 text-base bg-surface border border-border-strong rounded-control text-text placeholder:text-muted disabled:opacity-60"
              />

              {isStreaming ? (
                <button
                  type="button"
                  onClick={handleStop}
                  className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-control bg-expired text-on-primary text-sm font-semibold transition-colors duration-150 shrink-0"
                >
                  <Square className="w-5 h-5 fill-current" strokeWidth={1.75} aria-hidden="true" />
                  <span>Stop</span>
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={!inputMessage.trim()}
                  className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center px-3 py-2 rounded-control bg-primary hover:bg-primary-hover text-on-primary transition-colors duration-150 disabled:opacity-40 shrink-0"
                  aria-label="Send message"
                >
                  <Send className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
                </button>
              )}
            </form>
            <AiDisclaimer />
          </div>
        </div>
      )}
    </>
  );
}
