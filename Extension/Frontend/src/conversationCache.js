const CACHE_PREFIX = "hintit-cache:";

function normalizeText(value) {
  return (value || "")
    .replace(/\r/g, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function hashText(value) {
  const text = normalizeText(value);
  let hash = 5381;

  for (let i = 0; i < text.length; i += 1) {
    hash = ((hash << 5) + hash) ^ text.charCodeAt(i);
  }

  return `h${(hash >>> 0).toString(16)}`;
}

function getStorageKey(conversationId) {
  return `${CACHE_PREFIX}${conversationId}`;
}

export function createConversationId(artifacts) {
  const url = new URL(artifacts.url || window.location.href);
  const path = url.pathname.replace(/\/$/, "");
  const seed = artifacts.title || artifacts.pageTitle || path || "leetcode";

  const slug = seed
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);

  return `lc-${slug || "session"}`;
}

export function loadConversationCache(conversationId) {
  try {
    const raw = localStorage.getItem(getStorageKey(conversationId));
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function saveConversationCache(conversationId, cache) {
  try {
    localStorage.setItem(getStorageKey(conversationId), JSON.stringify(cache));
  } catch {
    // Ignore storage failures.
  }
}

export function buildCachedPayload(artifacts, question) {
  const conversationId = createConversationId(artifacts);
  const cached = loadConversationCache(conversationId);
  const problem = [
    artifacts.title ? `Title: ${artifacts.title}` : "",
    artifacts.statement ? `Problem Statement:\n${artifacts.statement}` : "",
  ].filter(Boolean).join("\n\n");
  const code = artifacts.code || "";
  const problemHash = hashText(problem);
  const codeHash = hashText(code);
  const problemChanged = cached?.problemHash !== problemHash;
  const codeChanged = cached?.codeHash !== codeHash;

  const payload = {
    conversationId,
    question,
    metadata: {
      source: "leetcode",
      title: artifacts.title,
      url: artifacts.url,
      pageTitle: artifacts.pageTitle,
    },
    problemChanged,
    codeChanged,
  };

  if (problemChanged) {
    payload.problem = problem;
  }

  if (codeChanged) {
    payload.code = code;
  }

  return {
    conversationId,
    payload,
    diagnostics: {
      problem,
      code,
      problemHash,
      codeHash,
      problemChanged,
      codeChanged,
      cachedProblemHash: cached?.problemHash || null,
      cachedCodeHash: cached?.codeHash || null,
    },
  };
}

export function updateConversationCache(conversationId, diagnostics) {
  saveConversationCache(conversationId, {
    problemHash: diagnostics.problemHash,
    codeHash: diagnostics.codeHash,
    updatedAt: Date.now(),
  });
}
