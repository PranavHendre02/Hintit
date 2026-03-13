console.log("HintIt content script running");

function showDebugBadge(message) {
  const existing = document.getElementById("hintit-debug-badge");
  if (existing) {
    existing.textContent = message;
    return;
  }

  const badge = document.createElement("div");
  badge.id = "hintit-debug-badge";
  badge.textContent = message;
  badge.style.position = "fixed";
  badge.style.top = "12px";
  badge.style.right = "12px";
  badge.style.zIndex = "2147483647";
  badge.style.padding = "8px 10px";
  badge.style.background = "#b91c1c";
  badge.style.color = "#fff";
  badge.style.fontFamily = "monospace";
  badge.style.fontSize = "12px";
  badge.style.borderRadius = "8px";
  badge.style.boxShadow = "0 8px 24px rgba(0,0,0,0.25)";
  document.body.appendChild(badge);
}

function ensureRoot() {
  if (document.getElementById("hintit-root")) {
    showDebugBadge("HintIt: root already exists");
    return;
  }

  const mountNode = document.createElement("div");
  mountNode.id = "hintit-root";
  document.body.appendChild(mountNode);

  console.log("HintIt root mounted");
  showDebugBadge("HintIt: content script active");
}

if (document.body) {
  ensureRoot();
} else {
  window.addEventListener("DOMContentLoaded", ensureRoot, { once: true });
}
