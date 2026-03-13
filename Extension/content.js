console.log("⚡ HintIt injected");

// create root for React
const root = document.createElement("div");
root.id = "hintit-root";
document.body.appendChild(root);

// inject React build
const script = document.createElement("script");
script.type = "module";
script.src = chrome.runtime.getURL("dist/index.js");

script.onload = () => console.log("✅ React UI loaded");
script.onerror = () => console.log("❌ Failed loading React");

document.body.appendChild(script);