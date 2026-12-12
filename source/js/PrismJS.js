// Hexo already renders Prism tokens and line numbers. Enhance only article blocks.
(() => {
  const PREVIEW_LINES = 5;
  let nextId = 0;

  function makeButton(className, label) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = className;
    button.textContent = label;
    return button;
  }

  function copyButton(code) {
    const button = makeButton("copycode", "复制代码");
    button.setAttribute("aria-live", "polite");
    let reset;
    button.addEventListener("click", async () => {
      clearTimeout(reset);
      try {
        // Preserve indentation and blank lines, including any folded content.
        await navigator.clipboard.writeText(code.textContent);
        button.textContent = "已复制";
      } catch {
        button.textContent = "复制失败";
      }
      reset = setTimeout(() => { button.textContent = "复制代码"; }, 1800);
    });
    return button;
  }

  function foldButton(wrapper, pre) {
    const button = makeButton("code-toggle", "展开代码");
    if (!pre.id) {
      let id;
      do { id = "article-code-" + ++nextId; } while (document.getElementById(id));
      pre.id = id;
    }
    button.setAttribute("aria-controls", pre.id);
    button.setAttribute("aria-expanded", "false");
    wrapper.classList.add("code-collapsible");
    wrapper.style.setProperty("--preview-lines", PREVIEW_LINES);

    function expand(expanded) {
      wrapper.classList.toggle("expanded", expanded);
      button.setAttribute("aria-expanded", String(expanded));
      button.textContent = expanded ? "收起代码" : "展开代码";
    }

    button.addEventListener("click", () => expand(!wrapper.classList.contains("expanded")));
    wrapper.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && wrapper.classList.contains("expanded")) {
        expand(false);
        button.focus();
      }
    });
    return button;
  }

  function enhance(body) {
    for (const code of body.querySelectorAll("pre > code")) {
      if (code.closest(".code-wrapper")) continue;
      const pre = code.parentElement;
      const wrapper = document.createElement("div");
      wrapper.className = "code-wrapper";
      const toolbar = document.createElement("div");
      toolbar.className = "code-toolbar";
      const label = document.createElement("span");
      label.className = "code-lang";
      const lang = pre.dataset.language || code.className.match(/\blanguage-([\w-]+)/)?.[1];
      label.textContent = lang && lang !== "none" ? lang.toUpperCase() : "TEXT";

      pre.before(wrapper);
      wrapper.append(toolbar, pre);
      toolbar.append(label);
      // A trailing newline ends the last line; it doesn't introduce an extra row.
      const lines = 1 + (code.textContent.match(/\n(?!$)/g) || []).length;
      if (lines > PREVIEW_LINES) toolbar.append(foldButton(wrapper, pre));
      toolbar.append(copyButton(code));
    }
  }

  function init() {
    document.querySelectorAll(".article-body").forEach(enhance);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }

  document.addEventListener("particlex:decrypted", (event) => {
    if (event.target.matches?.(".article-body")) enhance(event.target);
  });
})();
