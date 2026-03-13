import { useState, useRef, useEffect, useCallback } from "react";
import { extractLeetCodeArtifacts } from "./extractLeetCodeArtifacts.js";
import { buildCachedPayload, updateConversationCache } from "./conversationCache.js";

const HintItLogo = ({ size = 26, glow = false }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 36 36"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    style={glow ? {
      filter: "drop-shadow(0 0 6px rgba(255,161,22,0.7)) drop-shadow(0 0 14px rgba(255,161,22,0.35))",
    } : {}}
  >
    <circle cx="18" cy="18" r="16.5" stroke="#FFA116" strokeWidth="0.8" strokeDasharray="2.5 2" opacity="0.45" />
    <path
      d="M18 7.5C13.858 7.5 10.5 10.858 10.5 15c0 2.76 1.39 5.196 3.5 6.674V23.5h8V21.674C24.11 20.196 25.5 17.76 25.5 15c0-4.142-3.358-7.5-7.5-7.5z"
      fill="rgba(255,161,22,0.12)"
      stroke="#FFA116"
      strokeWidth="1.4"
      strokeLinejoin="round"
    />
    <line x1="14.2" y1="25.2" x2="21.8" y2="25.2" stroke="#FFA116" strokeWidth="1.4" strokeLinecap="round" />
    <line x1="15.2" y1="27.2" x2="20.8" y2="27.2" stroke="#FFA116" strokeWidth="1.4" strokeLinecap="round" />
    <rect x="17.2" y="11" width="1.6" height="6.5" rx="0.8" fill="#FFA116" />
    <circle cx="18" cy="19.8" r="0.95" fill="#FFA116" />
    <line x1="23.5" y1="22.5" x2="28.5" y2="27.5" stroke="#FFA116" strokeWidth="0.8" strokeLinecap="round" opacity="0.28" />
  </svg>
);

const getAdaptiveColors = (opacity) => {
  const t = opacity;
  const textAlpha = Math.round((1 - (t - 0.28) / 0.69 * 0.3) * 100) / 100;
  const subAlpha = Math.round((0.7 - (t - 0.28) / 0.69 * 0.25) * 100) / 100;
  const dimAlpha = Math.round((0.45 - (t - 0.28) / 0.69 * 0.15) * 100) / 100;
  const borderAlpha = Math.max(0.08, 0.05 + (1 - t) * 0.12);

  return {
    textPrimary: `rgba(255,255,255,${Math.min(1, textAlpha)})`,
    textSub: `rgba(255,255,255,${Math.min(0.72, subAlpha)})`,
    textDim: `rgba(255,255,255,${Math.min(0.4, dimAlpha)})`,
    bubbleBotBg: `rgba(255,255,255,${Math.max(0.04, 0.02 + (1 - t) * 0.08)})`,
    bubbleBotBorder: `rgba(255,255,255,${borderAlpha})`,
    bubbleUserBg: `rgba(255,161,22,${Math.max(0.1, 0.08 + (1 - t) * 0.08)})`,
    divider: `rgba(255,255,255,${Math.max(0.06, 0.04 + (1 - t) * 0.1)})`,
    paneBg: `rgba(255,255,255,${Math.max(0.015, 0.01 + (1 - t) * 0.04)})`,
    inputBg: `rgba(255,255,255,${Math.max(0.05, 0.03 + (1 - t) * 0.07)})`,
    ctrlText: `rgba(255,255,255,${Math.min(0.45, 0.22 + (1 - t) * 0.2)})`,
  };
};

const Thinking = () => (
  <span className="flex items-center gap-1 py-0.5">
    {[0, 1, 2].map((i) => (
      <span
        key={i}
        className="w-1.5 h-1.5 rounded-full inline-block animate-bounce"
        style={{ background: "#FFA116", animationDelay: `${i * 0.16}s`, animationDuration: "0.85s" }}
      />
    ))}
  </span>
);

function parseMessageContent(content) {
  if (!content) {
    return [];
  }

  const parts = [];
  const regex = /```(\w+)?\n?([\s\S]*?)```/g;
  let lastIndex = 0;
  let match;

  while ((match = regex.exec(content)) !== null) {
    const textBefore = content.slice(lastIndex, match.index);
    if (textBefore.trim()) {
      parts.push({ type: "text", value: textBefore.trim() });
    }

    parts.push({
      type: "code",
      language: (match[1] || "").trim(),
      value: (match[2] || "").replace(/\n$/, ""),
    });

    lastIndex = match.index + match[0].length;
  }

  const trailingText = content.slice(lastIndex);
  if (trailingText.trim()) {
    parts.push({ type: "text", value: trailingText.trim() });
  }

  if (!parts.length && content.trim()) {
    parts.push({ type: "text", value: content.trim() });
  }

  return parts;
}

const MessageContent = ({ msg, colors, isUser }) => {
  if (msg.thinking) {
    return <Thinking />;
  }

  const parts = parseMessageContent(msg.content);

  return (
    <div className="flex flex-col gap-2">
      {parts.map((part, index) => {
        if (part.type === "code") {
          return (
            <div
              key={`${msg.id}-code-${index}`}
              style={{
                background: "rgba(7,10,18,0.9)",
                border: "1px solid rgba(255,255,255,0.08)",
                borderRadius: 10,
                overflow: "hidden",
              }}
            >
              <div
                className="px-2.5 py-1.5"
                style={{
                  borderBottom: "1px solid rgba(255,255,255,0.06)",
                  background: "rgba(255,255,255,0.03)",
                  color: "rgba(255,255,255,0.45)",
                  fontSize: 9,
                  letterSpacing: "0.12em",
                  textTransform: "uppercase",
                }}
              >
                {part.language || "code"}
              </div>
              <pre
                style={{
                  margin: 0,
                  padding: "10px 12px",
                  overflowX: "auto",
                  whiteSpace: "pre",
                  fontSize: 11,
                  lineHeight: 1.55,
                  color: "#f8fafc",
                  textShadow: "none",
                }}
              >
                <code>{part.value}</code>
              </pre>
            </div>
          );
        }

        return (
          <div
            key={`${msg.id}-text-${index}`}
            style={{
              whiteSpace: "pre-wrap",
              wordBreak: "break-word",
              color: isUser ? "#fff3d6" : colors.textPrimary,
            }}
          >
            {part.value}
          </div>
        );
      })}
    </div>
  );
};

const Bubble = ({ msg, colors }) => {
  const isUser = msg.role === "user";

  return (
    <div
      className={`flex w-full ${isUser ? "justify-end" : "justify-start"}`}
      style={{ animation: "hintIn 0.2s ease forwards" }}
    >
      <div
        className={`flex max-w-[88%] items-end gap-2 ${isUser ? "flex-row-reverse" : "flex-row"}`}
      >
        {!isUser && (
          <div className="flex-shrink-0 mb-1">
            <HintItLogo size={18} glow />
          </div>
        )}
        <div
          className="px-3 py-2.5 leading-relaxed break-words"
          style={{
            minWidth: isUser ? 96 : 140,
            fontFamily: "'JetBrains Mono', monospace",
            fontSize: 11.5,
            lineHeight: 1.7,
            borderRadius: isUser ? "16px 16px 4px 16px" : "16px 16px 16px 4px",
            background: isUser ? colors.bubbleUserBg : colors.bubbleBotBg,
            border: `1px solid ${isUser ? "rgba(255,161,22,0.28)" : colors.bubbleBotBorder}`,
            color: isUser ? "#fff3d6" : colors.textPrimary,
            textShadow: isUser ? "0 1px 2px rgba(0,0,0,0.28)" : "0 1px 2px rgba(0,0,0,0.4)",
            boxShadow: isUser
              ? "0 8px 24px rgba(255,161,22,0.08)"
              : "0 8px 24px rgba(0,0,0,0.14)",
          }}
        >
          <MessageContent msg={msg} colors={colors} isUser={isUser} />
        </div>
      </div>
    </div>
  );
};

const SendIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <line x1="22" y1="2" x2="11" y2="13" />
    <polygon points="22 2 15 22 11 13 2 9 22 2" />
  </svg>
);

const SpinIcon = () => (
  <svg
    width="14"
    height="14"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.5"
    style={{ animation: "hintSpin 0.75s linear infinite" }}
  >
    <path d="M21 12a9 9 0 1 1-6.219-8.56" />
  </svg>
);

const RefreshIcon = () => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
    <polyline points="1 4 1 10 7 10" />
    <polyline points="23 20 23 14 17 14" />
    <path d="M20.49 9A9 9 0 0 0 5.64 5.64L1 10m22 4l-4.64 4.36A9 9 0 0 1 3.51 15" />
  </svg>
);

const WELCOME = {
  role: "bot",
  content: "// ready\n\nAsk me anything about the current problem.\nI'll nudge you - not spoil it.",
  id: "welcome",
};

export default function App() {
  const [messages, setMessages] = useState([WELCOME]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [minimized, setMinimized] = useState(false);
  const [opacity, setOpacity] = useState(0.78);
  const [focused, setFocused] = useState(false);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [dragStart, setDragStart] = useState(null);

  const bottomRef = useRef(null);
  const taRef = useRef(null);
  const sendInFlightRef = useRef(false);
  const nextMessageIdRef = useRef(1);
  const colors = getAdaptiveColors(opacity);

  const getMessageId = () => {
    const id = `msg-${Date.now()}-${nextMessageIdRef.current}`;
    nextMessageIdRef.current += 1;
    return id;
  };

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  useEffect(() => {
    if (!minimized) {
      setTimeout(() => taRef.current?.focus(), 120);
    }
  }, [minimized]);

  const onHeaderDown = useCallback((e) => {
    if (e.target.closest("button,input,textarea")) {
      return;
    }

    e.preventDefault();
    setDragging(true);
    setDragStart({ mx: e.clientX, my: e.clientY, px: pos.x, py: pos.y });
  }, [pos]);

  useEffect(() => {
    if (!dragging || !dragStart) {
      return;
    }

    const move = (e) => {
      setPos({
        x: dragStart.px + e.clientX - dragStart.mx,
        y: dragStart.py + e.clientY - dragStart.my,
      });
    };

    const up = () => setDragging(false);

    window.addEventListener("mousemove", move);
    window.addEventListener("mouseup", up);

    return () => {
      window.removeEventListener("mousemove", move);
      window.removeEventListener("mouseup", up);
    };
  }, [dragging, dragStart]);

  const send = async () => {
    const question = input.trim();
    if (!question || loading || sendInFlightRef.current) {
      return;
    }

    const artifacts = extractLeetCodeArtifacts();
    const { conversationId, payload, diagnostics } = buildCachedPayload(artifacts, question);

    const userMessageId = getMessageId();
    const thinkingId = getMessageId();
    sendInFlightRef.current = true;

    setMessages((current) => [
      ...current,
      { role: "user", content: question, id: userMessageId },
      { role: "bot", thinking: true, id: thinkingId },
    ]);
    setInput("");

    if (taRef.current) {
      taRef.current.style.height = "auto";
    }

    setLoading(true);

    try {
      if (!artifacts.statement) {
        throw new Error("Could not extract the problem statement from the page");
      }

      if (!artifacts.code) {
        throw new Error("Could not extract the editor code from the page");
      }

      console.log("HintIt payload preview:", {
        conversationId,
        problemChanged: diagnostics.problemChanged,
        codeChanged: diagnostics.codeChanged,
        problemLength: diagnostics.problem.length,
        codeLength: diagnostics.code.length,
        questionLength: payload.question.length,
        problemPreview: diagnostics.problem.slice(0, 120),
        codePreview: diagnostics.code.slice(0, 120),
        questionPreview: payload.question.slice(0, 120),
      });
      console.log("HintIt full question:", payload.question);
      console.log("HintIt full code:", diagnostics.code);
      console.log("HintIt full problem:", diagnostics.problem);
      console.log("HintIt cache diagnostics:", diagnostics);

      const res = await fetch("http://localhost:3000/hint", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }

      const data = await res.json();
      updateConversationCache(conversationId, diagnostics);
      setMessages((current) => current.map((msg) => (
        msg.id === thinkingId
          ? { ...msg, thinking: false, content: data.hint || "No hint returned." }
          : msg
      )));
    } catch (err) {
      setMessages((current) => current.map((msg) => (
        msg.id === thinkingId
          ? { ...msg, thinking: false, content: `Warning: ${err.message}\n\nEnsure backend is running on :3000` }
          : msg
      )));
    } finally {
      sendInFlightRef.current = false;
      setLoading(false);
    }
  };

  const hintCount = messages.filter((msg) => msg.role === "bot" && !msg.thinking && msg.id !== "welcome").length;
  const widgetBg = `rgba(0,0,0,${opacity})`;

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=JetBrains+Mono:ital,wght@0,300;0,400;0,500;0,600;1,300&family=Space+Mono:wght@400;700&display=swap');

        @keyframes hintIn   { from{opacity:0;transform:translateY(8px)} to{opacity:1;transform:none} }
        @keyframes hintPop  { from{opacity:0;transform:scale(0.93) translateY(14px)} to{opacity:1;transform:none} }
        @keyframes hintSpin { to{transform:rotate(360deg)} }
        @keyframes hintPulse{ 0%,100%{opacity:.45} 50%{opacity:1} }

        .hscroll::-webkit-scrollbar       { width: 3px; }
        .hscroll::-webkit-scrollbar-track { background: transparent; }
        .hscroll::-webkit-scrollbar-thumb { background: rgba(255,161,22,0.18); border-radius:99px; }

        .hta {
          background: none;
          border: none;
          outline: none;
          resize: none;
          font-family: 'JetBrains Mono', monospace;
          font-size: 11.5px;
          line-height: 1.65;
          width: 100%;
        }

        .hta::placeholder { font-style: italic; }
        .hslider {
          -webkit-appearance:none;
          width:58px;
          height:2px;
          background:rgba(255,255,255,0.12);
          border-radius:99px;
          outline:none;
          cursor:pointer;
        }

        .hslider::-webkit-slider-thumb {
          -webkit-appearance:none;
          width:9px;
          height:9px;
          border-radius:50%;
          background:#FFA116;
          cursor:pointer;
          box-shadow:0 0 7px rgba(255,161,22,.6);
        }

        .hctrl {
          display:flex;
          align-items:center;
          justify-content:center;
          width:26px;
          height:26px;
          border-radius:7px;
          background:none;
          border:none;
          cursor:pointer;
          transition: background 0.12s, color 0.12s;
        }

        .hctrl:hover { background: rgba(255,255,255,0.06); }
        .hctrl:active { transform: scale(0.9); }
        .send-btn { transition: all 0.15s ease; }
        .send-btn:hover:not(:disabled) { transform: scale(1.06); }
        .send-btn:active:not(:disabled) { transform: scale(0.94); }
      `}</style>

      <div
        className="fixed z-[2147483647]"
        style={{
          bottom: Math.max(14, 14 - pos.y),
          right: Math.max(14, 14 - pos.x),
          userSelect: dragging ? "none" : "auto",
          fontFamily: "'JetBrains Mono', monospace",
        }}
      >
        {minimized ? (
          <button
            onClick={() => setMinimized(false)}
            className="flex items-center gap-2 px-3.5 py-2 rounded-full cursor-pointer border"
            style={{
              background: widgetBg,
              backdropFilter: "blur(28px) saturate(160%)",
              borderColor: "rgba(255,161,22,0.22)",
              boxShadow: "0 4px 24px rgba(0,0,0,0.65), 0 0 12px rgba(255,161,22,0.06)",
              animation: "hintPop 0.22s ease forwards",
              fontFamily: "'Space Mono', monospace",
            }}
          >
            <HintItLogo size={20} glow />
            <span style={{ color: colors.textPrimary, fontSize: 10.5, fontWeight: 700, letterSpacing: "0.12em", textShadow: "0 0 8px rgba(255,161,22,0.3)" }}>
              Hint-It
            </span>
            <span
              className="w-1.5 h-1.5 rounded-full inline-block"
              style={{
                background: loading ? "#FFA116" : "#2ec866",
                boxShadow: `0 0 5px ${loading ? "#FFA116" : "#2ec866"}`,
                animation: "hintPulse 1s infinite",
              }}
            />
          </button>
        ) : (
          <div
            className="flex flex-col overflow-hidden"
            style={{
              width: 374,
              height: 532,
              borderRadius: 14,
              background: widgetBg,
              backdropFilter: "blur(36px) saturate(180%)",
              border: `1px solid ${colors.divider}`,
              boxShadow: "0 0 0 1px rgba(255,161,22,0.06), 0 32px 80px rgba(0,0,0,0.75), 0 0 40px rgba(255,161,22,0.03) inset",
              animation: "hintPop 0.28s cubic-bezier(.16,1,.3,1) forwards",
            }}
          >
            <div
              onMouseDown={onHeaderDown}
              className="flex items-center justify-between px-3 py-2.5 flex-shrink-0"
              style={{
                borderBottom: `1px solid ${colors.divider}`,
                background: colors.paneBg,
                cursor: dragging ? "grabbing" : "grab",
              }}
            >
              <div className="flex items-center gap-2.5">
                <HintItLogo size={24} glow />
                <div>
                  <div
                    className="font-bold leading-none"
                    style={{
                      fontFamily: "'Space Mono', monospace",
                      fontSize: 13,
                      letterSpacing: "0.1em",
                      color: colors.textPrimary,
                      textShadow: "0 0 10px rgba(255,161,22,0.25), 0 1px 3px rgba(0,0,0,0.5)",
                    }}
                  >
                    Hint-It
                  </div>
                  <div className="mt-1 uppercase tracking-[0.18em]" style={{ fontSize: 7.5, color: colors.textDim }}>
                    AI coding buddy
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1">
                <div className="flex items-center gap-1.5 mr-2">
                  <span style={{ fontSize: 8, color: colors.textDim, letterSpacing: "0.14em" }}>BG</span>
                  <input
                    type="range"
                    min={0.18}
                    max={0.97}
                    step={0.01}
                    value={opacity}
                    onChange={(e) => setOpacity(parseFloat(e.target.value))}
                    className="hslider"
                    title={`Background opacity: ${Math.round(opacity * 100)}%`}
                    onMouseDown={(e) => e.stopPropagation()}
                  />
                  <span style={{ fontSize: 8, color: colors.textDim, minWidth: 24 }}>
                    {Math.round(opacity * 100)}%
                  </span>
                </div>

                <button
                  className="hctrl"
                  onClick={() => setMessages([WELCOME])}
                  style={{ color: colors.ctrlText }}
                  title="Clear chat"
                >
                  <RefreshIcon />
                </button>

                <button
                  className="hctrl"
                  onClick={() => setMinimized(true)}
                  style={{ color: colors.ctrlText }}
                  title="Minimize"
                >
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
                    <line x1="5" y1="12" x2="19" y2="12" />
                  </svg>
                </button>
              </div>
            </div>

            <div
              className="flex items-center gap-1.5 flex-shrink-0"
              style={{
                padding: "4px 14px",
                borderBottom: `1px solid ${colors.divider}`,
                background: "rgba(0,0,0,0.15)",
              }}
            >
              <span
                className="w-1.5 h-1.5 rounded-full flex-shrink-0 inline-block"
                style={{
                  background: loading ? "#FFA116" : "#2ec866",
                  boxShadow: `0 0 5px ${loading ? "#FFA116" : "#2ec866"}`,
                  animation: loading ? "hintPulse 0.7s ease-in-out infinite" : "none",
                }}
              />
              <span style={{ fontSize: 8.5, color: colors.textDim, letterSpacing: "0.08em" }}>
                {loading
                  ? "processing hint..."
                  : hintCount === 0
                    ? "ready - hints only, no full solutions"
                    : `${hintCount} hint${hintCount !== 1 ? "s" : ""} given - no full solutions`}
              </span>
            </div>

            <div className="flex-1 overflow-y-auto hscroll flex flex-col gap-3.5 px-3.5 py-4">
              {messages.map((msg) => (
                <Bubble key={msg.id} msg={msg} colors={colors} />
              ))}
              <div ref={bottomRef} />
            </div>

            <div
              className="flex-shrink-0 px-3 pt-2.5 pb-3"
              style={{
                borderTop: `1px solid ${colors.divider}`,
                background: "rgba(0,0,0,0.1)",
              }}
            >
              <div
                className="flex items-end gap-2 px-3 py-2 rounded-[9px] transition-all duration-150"
                style={{
                  background: focused ? "rgba(255,255,255,0.06)" : colors.inputBg,
                  border: focused
                    ? "1px solid rgba(255,161,22,0.35)"
                    : `1px solid ${colors.bubbleBotBorder}`,
                  boxShadow: focused ? "0 0 0 3px rgba(255,161,22,0.07)" : "none",
                }}
              >
                <span
                  className="flex-shrink-0 pb-px select-none"
                  style={{ fontSize: 13, color: "rgba(255,161,22,0.65)", fontFamily: "'JetBrains Mono', monospace" }}
                >
                  {">_"}
                </span>

                <textarea
                  ref={taRef}
                  className="hta flex-1"
                  placeholder="ask for a hint..."
                  rows={1}
                  value={input}
                  disabled={loading}
                  onFocus={() => setFocused(true)}
                  onBlur={() => setFocused(false)}
                  style={{
                    color: colors.textPrimary,
                    caretColor: "#FFA116",
                  }}
                  onChange={(e) => {
                    setInput(e.target.value);
                    e.target.style.height = "auto";
                    e.target.style.height = `${Math.min(e.target.scrollHeight, 96)}px`;
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      send();
                    }
                  }}
                />

                <button
                  onClick={send}
                  disabled={loading || !input.trim()}
                  className="send-btn flex-shrink-0 flex items-center justify-center rounded-lg"
                  style={{
                    width: 32,
                    height: 32,
                    background: input.trim() && !loading
                      ? "linear-gradient(135deg, rgba(255,161,22,0.9), rgba(255,120,0,0.8))"
                      : "rgba(255,161,22,0.1)",
                    border: input.trim() && !loading
                      ? "1px solid rgba(255,161,22,0.5)"
                      : `1px solid ${colors.bubbleBotBorder}`,
                    color: input.trim() && !loading ? "#000" : colors.ctrlText,
                    boxShadow: input.trim() && !loading
                      ? "0 0 14px rgba(255,161,22,0.35), 0 2px 8px rgba(0,0,0,0.4)"
                      : "none",
                    cursor: loading || !input.trim() ? "not-allowed" : "pointer",
                  }}
                >
                  {loading ? <SpinIcon /> : <SendIcon />}
                </button>
              </div>

              <div className="flex items-center justify-between mt-2 px-0.5">
                <div className="flex items-center gap-3">
                  <span className="flex items-center gap-1" style={{ fontSize: 8.5, color: colors.textDim }}>
                    <kbd
                      className="px-1 py-px rounded"
                      style={{
                        fontFamily: "'Space Mono', monospace",
                        fontSize: 7.5,
                        background: "rgba(255,255,255,0.08)",
                        border: `1px solid ${colors.divider}`,
                        color: colors.textSub,
                      }}
                    >
                      Enter
                    </kbd>
                    <span style={{ color: colors.textDim }}>send</span>
                  </span>

                  <span className="flex items-center gap-1" style={{ fontSize: 8.5, color: colors.textDim }}>
                    <kbd
                      className="px-1 py-px rounded"
                      style={{
                        fontFamily: "'Space Mono', monospace",
                        fontSize: 7.5,
                        background: "rgba(255,255,255,0.08)",
                        border: `1px solid ${colors.divider}`,
                        color: colors.textSub,
                      }}
                    >
                      Shift+Enter
                    </kbd>
                    <span style={{ color: colors.textDim }}>new line</span>
                  </span>
                </div>

                <span
                  style={{
                    fontFamily: "'Space Mono', monospace",
                    fontSize: 8,
                    color: "rgba(255,161,22,0.3)",
                    letterSpacing: "0.06em",
                  }}
                >
                  Hint-It v2
                </span>
              </div>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
