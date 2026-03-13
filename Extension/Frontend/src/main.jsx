import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App.jsx";

function mountApp() {
  console.log("HintIt frontend entry running");
  const root = document.getElementById("hintit-root");

  if (root) {
    ReactDOM.createRoot(root).render(<App />);
  } else {
    setTimeout(mountApp, 200);
  }
}

mountApp();
