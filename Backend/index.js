require("dotenv").config();
const express = require("express");
const cors = require("cors");
const { GoogleGenAI } = require("@google/genai");
const { z } = require("zod");
const rateLimit = require("express-rate-limit");

const hintit = z.object({
  conversationId: z.string().trim().min(1).optional(),
  code: z.string().trim().optional(),
  question: z.string().trim().optional(),
  problem: z.string().trim().optional(),
  codeChanged: z.boolean().optional(),
  problemChanged: z.boolean().optional(),
  metadata: z.object({
    source: z.string().trim().optional(),
    title: z.string().trim().optional(),
    url: z.string().trim().optional(),
    pageTitle: z.string().trim().optional(),
  }).optional(),
}).refine((data) => data.code || data.problem || data.question, {
  message: "At least one of code, problem, or question is required",
});

const app = express();
const PORT = process.env.PORT;
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
});
const SYSTEM_PROMPT = process.env.SYSTEM_PROMPT;
const MAX_RESPONSE = Number(process.env.MAX_RESPONSE) || 2500;
const conversationStore = new Map();

const limiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  ipv6Subnet: 56,
  message: {
    error: "Too many hints. Take a breath and try again in a minute.",
  },
});

app.use(express.json({ limit: "200kb" }));
app.use(cors());

function trimText(str, max = 7000) {
  if (!str) {
    return "";
  }

  return str.length > max ? str.slice(0, max) : str;
}

function withTimeout(promise, ms = 15000) {
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      setTimeout(() => reject(new Error("AI timeout")), ms);
    }),
  ]);
}

function getConversation(conversationId) {
  const key = conversationId || "default";

  if (!conversationStore.has(key)) {
    conversationStore.set(key, {
      latestProblem: "",
      latestCode: "",
      metadata: {},
      history: [],
      updatedAt: Date.now(),
    });
  }

  return conversationStore.get(key);
}

function pushHistory(conversation, role, text) {
  if (!text) {
    return;
  }

  conversation.history.push({
    role,
    text,
    at: Date.now(),
  });

  if (conversation.history.length > 8) {
    conversation.history = conversation.history.slice(-8);
  }
}

function formatRecentHistory(history) {
  if (!history.length) {
    return "No prior conversation.";
  }

  return history
    .slice(-6)
    .map((entry) => `${entry.role === "user" ? "User" : "Assistant"}: ${entry.text}`)
    .join("\n\n");
}

app.get("/", (req, res) => {
  res.json({ message: "HintIt backend running" });
});

app.post("/hint", limiter, async (req, res) => {
  try {
    console.log("HintIt raw request body:", {
      conversationId: req.body?.conversationId || "",
      problem: req.body?.problem?.slice?.(0, 120) || req.body?.problem || "",
      code: req.body?.code?.slice?.(0, 120) || req.body?.code || "",
      question: req.body?.question?.slice?.(0, 120) || req.body?.question || "",
      problemLength: req.body?.problem?.length || 0,
      codeLength: req.body?.code?.length || 0,
      questionLength: req.body?.question?.length || 0,
      problemChanged: !!req.body?.problemChanged,
      codeChanged: !!req.body?.codeChanged,
    });

    const {
      conversationId,
      code,
      problem,
      question,
      metadata,
    } = hintit.parse(req.body);

    const conversation = getConversation(conversationId);

    if (problem) {
      conversation.latestProblem = trimText(problem, 7000);
    }

    if (code) {
      conversation.latestCode = trimText(code, 6000);
    }

    if (metadata) {
      conversation.metadata = { ...conversation.metadata, ...metadata };
    }

    conversation.updatedAt = Date.now();

    const effectiveProblem = trimText(conversation.latestProblem, 7000);
    const effectiveCode = trimText(conversation.latestCode, 6000);
    const effectiveQuestion = trimText(question, 1000);
    const recentHistory = formatRecentHistory(conversation.history);

    console.log("HintIt effective context:", {
      conversationId: conversationId || "default",
      storedProblemLength: effectiveProblem.length,
      storedCodeLength: effectiveCode.length,
      questionLength: effectiveQuestion.length,
      historyTurns: conversation.history.length,
    });

    const userMessage = `
You are analyzing a user's coding problem.

CONVERSATION ID:
${conversationId || "default"}

PLATFORM:
${conversation.metadata?.source || "leetcode"}

PROBLEM TITLE:
${conversation.metadata?.title || "Not provided"}

PAGE URL:
${conversation.metadata?.url || "Not provided"}

PROBLEM:
${effectiveProblem || "Not provided"}

USER CODE:
${effectiveCode || "Not provided"}

RECENT CONTEXT:
${recentHistory}

CURRENT USER ISSUE:
${effectiveQuestion || "Not provided"}

The user wants practical debugging help and code improvement hints.
Do NOT give full solution. Give actionable direction and small code hints only.
If the user is continuing a prior thread, build directly on the previous context instead of starting over.
When useful, format code using fenced code blocks.
`;

    const response = await withTimeout(
      ai.models.generateContent({
        model: "gemini-2.5-flash",
        config: {
          temperature: 0.55,
          topP: 0.9,
          maxOutputTokens: 1000,
          systemInstruction: [{ text: SYSTEM_PROMPT }],
        },
        contents: [
          {
            role: "user",
            parts: [{ text: userMessage }],
          },
        ],
      }),
    );

    let reply = response?.candidates?.[0]?.content?.parts?.[0]?.text;

    if (!reply) {
      return res.status(500).json({ error: "Empty AI response" });
    }

    if (reply.length > MAX_RESPONSE) {
      reply = `${reply.slice(0, MAX_RESPONSE)} HintIt: Try breaking this into smaller parts.`;
    }

    pushHistory(conversation, "user", effectiveQuestion);
    pushHistory(conversation, "assistant", trimText(reply, 1200));

    res.json({
      hint: reply,
      conversationId: conversationId || "default",
    });
  } catch (err) {
    if (err instanceof z.ZodError) {
      return res.status(400).json({
        error: "Invalid input format",
        details: err.errors,
      });
    }

    console.error("Gemini error:", err);
    res.status(500).json({
      error: "HintIt brain is tired right now. Try again in a moment.",
    });
  }
});

app.listen(PORT, () => {
  console.log(`HintIt backend running at http://localhost:${PORT}`);
});
