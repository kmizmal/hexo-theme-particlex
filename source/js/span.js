// 点击浮字和作者页一言共用语录池；关闭动效不影响作者信息。
(() => {
  const quotes = [
    "去活出你自己。", "今天的好计划胜过明天的完美计划。",
    "不要轻言放弃，否则对不起自己。", "紧要关头不放弃，绝望就会变成希望。",
    "如果不能改变结果，那就完善过程。", "好好活就是干有意义的事，有意义的事就是好好活！",
    "桃李春风一杯酒，江湖夜雨十年灯。", "欲买桂花同载酒，终不似，少年游。"
  ];
  const motion = window.matchMedia("(prefers-reduced-motion: no-preference)");
  const ignore = [
    "a", "button", "input", "select", "textarea", "label", "summary", "[contenteditable]",
    "[role=button]", "[role=link]", "img", "video", "audio", "pre", "code",
    "#comment", "#loading", "#preview", "#menu"
  ].join(",");
  let pending;
  let lastRefresh = 0;
  let activeQuote;

  async function loadHitokoto() {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    try {
      const response = await fetch("https://v1.hitokoto.cn", { signal: controller.signal });
      if (!response.ok) return null;
      const data = await response.json();
      return typeof data?.hitokoto === "string" && data.hitokoto.trim() ? data : null;
    } catch {
      return null;
    } finally {
      clearTimeout(timeout);
    }
  }

  function requestHitokoto() {
    if (!pending) {
      pending = loadHitokoto().finally(() => { pending = null; });
    }
    return pending;
  }

  function remember(data) {
    if (data && quotes.length < 50 && !quotes.includes(data.hitokoto)) {
      quotes.push(data.hitokoto);
    }
  }

  async function fillCardHitokoto() {
    const link = document.getElementById("hitokoto_text");
    if (!link) return;
    const data = await requestHitokoto();
    link.textContent = data ? data.hitokoto : "愿你今天也有好心情~";
    if (data?.uuid) {
      link.href = "https://hitokoto.cn/?uuid=" + encodeURIComponent(data.uuid);
    } else {
      link.removeAttribute("href");
    }
    remember(data);
  }

  function showQuote(event) {
    if (!motion.matches || event.defaultPrevented || event.detail === 0 ||
        !(event.target instanceof Element) || event.target.closest(ignore) ||
        window.getSelection()?.isCollapsed === false) return;

    activeQuote?.remove();
    const el = document.createElement("span");
    activeQuote = el;
    el.className = "quote";
    el.setAttribute("aria-hidden", "true");
    el.textContent = quotes[Math.floor(Math.random() * quotes.length)];
    document.body.append(el);

    // Keep the entire floating line inside the viewport, including at the right edge.
    const left = Math.min(event.clientX - el.offsetWidth / 2, document.documentElement.clientWidth - el.offsetWidth - 8);
    const top = event.clientY - el.offsetHeight - 12;
    el.style.left = Math.max(8, left) + "px";
    el.style.top = Math.max(40, top) + "px";
    const remove = () => {
      el.remove();
      if (activeQuote === el) activeQuote = null;
    };
    el.addEventListener("animationend", remove, { once: true });
    el.addEventListener("animationcancel", remove, { once: true });
    setTimeout(remove, 2000); // Also clean up if the stylesheet failed to load.

    const now = Date.now();
    if (now - lastRefresh >= 60000 && Math.random() > 0.5) {
      lastRefresh = now;
      requestHitokoto().then(remember);
    }
  }

  window.zmalHitokoto = { fetch: requestHitokoto };
  document.addEventListener("click", showQuote);
  fillCardHitokoto();
})();
