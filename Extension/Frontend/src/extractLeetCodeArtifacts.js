function cleanText(value) {
  return (value || "")
    .replace(/\u00a0/g, " ")
    .replace(/\r/g, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

function getTextFromSelectors(selectors) {
  for (const selector of selectors) {
    const element = document.querySelector(selector);
    const text = cleanText(element?.innerText || element?.textContent || "");
    if (text) {
      return text;
    }
  }

  return "";
}

function getTitle() {
  const titleFromDom = getTextFromSelectors([
    '[data-cy="question-title"]',
    "div.text-title-large a",
    "div.text-title-large",
    "h1",
  ]);

  if (titleFromDom) {
    return titleFromDom;
  }

  const ogTitle = cleanText(
    document
      .querySelector('meta[property="og:title"]')
      ?.getAttribute("content") || "",
  );

  if (!ogTitle) {
    return "";
  }

  return ogTitle.replace(/\s*-\s*LeetCode\s*$/, "");
}

function getProblemStatement() {
  return getTextFromSelectors([
    '[data-track-load="description_content"]',
    '[data-key="description-content"]',
    'div[data-cy="question-content"]',
    "article",
    "main",
  ]);
}

function getMonacoCode() {
  const lineNodes = Array.from(
    document.querySelectorAll(".monaco-editor .view-lines .view-line"),
  );

  if (!lineNodes.length) {
    return "";
  }

  return cleanText(
    lineNodes
      .map((line) => line.innerText || line.textContent || "")
      .join("\n"),
  );
}

function getCodeMirrorCode() {
  const lineNodes = Array.from(
    document.querySelectorAll(".cm-editor .cm-line"),
  );

  if (!lineNodes.length) {
    return "";
  }

  return cleanText(
    lineNodes
      .map((line) => line.textContent || "")
      .join("\n"),
  );
}

function getFallbackCode() {
  return getTextFromSelectors([
    '[data-track-load="code_editor"] pre',
    "pre code",
    "pre",
  ]);
}

export function extractLeetCodeArtifacts() {
  const title = getTitle();
  const statement = getProblemStatement();
  const code = getMonacoCode() || getCodeMirrorCode() || getFallbackCode();

  return {
    title,
    statement,
    code,
    url: window.location.href,
    pageTitle: document.title,
  };
}
