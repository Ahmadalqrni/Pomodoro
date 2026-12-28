// Small messages at the top of the page. The colors come from css/theme.css.
// Usage: showGlassAlert("message", "error" | "success" | "warning" | "info")

(function () {
  if (window.showGlassAlert) return;

  // color of the line on the left side
  const TYPE_COLORS = {
    info: "var(--accent)",
    success: "#74e6a0",
    warning: "#ffc98a",
    error: "var(--danger)",
  };

  function injectStyles() {
    if (document.getElementById("glass-alert-styles")) return;
    const style = document.createElement("style");
    style.id = "glass-alert-styles";
    style.textContent = `
#glass-alert-container {
  position: fixed;
  top: 24px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 99999;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  pointer-events: none;
  width: 100%;
  padding: 0 16px;
  box-sizing: border-box;
}

.glass-alert {
  pointer-events: auto;
  display: flex;
  align-items: center;
  gap: 10px;
  max-width: 420px;
  width: max-content;
  padding: 6px 6px 6px 16px;
  background: var(--panel);
  border: 1px solid var(--border);
  border-left: 3px solid var(--alert-color);
  border-radius: 4px;
  color: var(--text);
  opacity: 0;
  transform: translateY(-16px);
  transition: opacity 0.25s ease, transform 0.25s ease;
}

.glass-alert.glass-alert-show {
  opacity: 1;
  transform: translateY(0);
}

.glass-alert-message {
  flex: 1;
}

.glass-alert-close {
  width: 44px;
  padding: 0;
  background: none;
  color: var(--text-muted);
}

@media (max-width: 600px) {
  .glass-alert {
    max-width: 100%;
    width: 100%;
  }
}
`;
    document.head.appendChild(style);
  }

  function getContainer() {
    let container = document.getElementById("glass-alert-container");
    if (!container) {
      container = document.createElement("div");
      container.id = "glass-alert-container";
      document.body.appendChild(container);
    }
    return container;
  }

  function showGlassAlert(message, type = "info", duration = 4000) {
    injectStyles();
    const container = getContainer();

    const toast = document.createElement("div");
    toast.className = "glass-alert";
    toast.setAttribute("role", "alert");
    toast.style.setProperty(
      "--alert-color",
      TYPE_COLORS[type] || TYPE_COLORS.info,
    );

    const messageEl = document.createElement("span");
    messageEl.className = "glass-alert-message";
    messageEl.textContent = message;

    const closeBtn = document.createElement("button");
    closeBtn.className = "glass-alert-close";
    closeBtn.textContent = "✕";
    closeBtn.setAttribute("aria-label", "Dismiss");

    toast.appendChild(messageEl);
    toast.appendChild(closeBtn);
    container.appendChild(toast);

    requestAnimationFrame(() => toast.classList.add("glass-alert-show"));

    let dismissed = false;
    function dismiss() {
      if (dismissed) return;
      dismissed = true;
      toast.classList.remove("glass-alert-show");
      toast.addEventListener("transitionend", () => toast.remove(), {
        once: true,
      });
      setTimeout(() => toast.remove(), 400);
    }

    closeBtn.addEventListener("click", dismiss);
    setTimeout(dismiss, duration);
  }

  window.showGlassAlert = showGlassAlert;
})();
