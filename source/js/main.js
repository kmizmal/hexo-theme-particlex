// 导航、封面和阅读进度统一按实际布局计算，不假定封面占满一屏。
function usePageNavigation() {
  const homeBackground = Vue.ref(null);
  const menuColor = Vue.ref(true);
  const compactMenu = Vue.ref(false);
  const showMenuItems = Vue.ref(false);
  const scrollPercent = Vue.ref(0);
  const hideMobileMenu = () => { showMenuItems.value = false; };
  const toggleMobileMenu = () => { showMenuItems.value = !showMenuItems.value; };
  const scrollToTop = () => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: reduced ? "instant" : "smooth" });
  };

  const events = new AbortController();
  const { signal } = events;
  let observer, frame;

  Vue.onMounted(() => {
    const background = homeBackground.value;
    if (background?.dataset.images) {
      const raw = background.dataset.images;
      const images = raw.startsWith("[") ? JSON.parse(raw) : raw.split(",");
      if (images.length) {
        const image = images[Math.floor(Math.random() * images.length)];
        background.style.backgroundImage = "url(" + JSON.stringify(image) + ")";
      }
    }

    const hero = document.querySelector(".hero");
    const fade = hero?.querySelector(".hero-fade");
    const menu = document.getElementById("menu");
    const bar = menu.querySelector(".menu-bar");
    const brand = menu.querySelector(".menu-brand");
    const links = document.getElementById("menu-links");
    const toggle = document.getElementById("menu-toggle");

    const updateScroll = () => {
      const range = document.documentElement.scrollHeight - window.innerHeight;
      scrollPercent.value = range > 0 ? Math.max(0, Math.min(100, 100 * window.scrollY / range)) : 0;
      const boundary = fade || hero;
      menuColor.value = !!boundary && (fade
        ? fade.getBoundingClientRect().top
        : hero.getBoundingClientRect().bottom) > menu.getBoundingClientRect().bottom;
    };

    // 测横排所需的原始宽度；收起后的菜单宽度不能用来判断是否可展开。
    const measureMenu = () => {
      if (!bar || !links || !toggle) return;
      const active = document.activeElement;
      menu.classList.add("is-measuring");
      const items = Array.from(bar.children).filter(el => el !== toggle && el.offsetWidth);
      const gap = parseFloat(getComputedStyle(bar).columnGap) || 0;
      const required = items.reduce((width, el) => width + el.getBoundingClientRect().width, 0)
        + gap * Math.max(0, items.length - 1);
      const compact = required > bar.getBoundingClientRect().width + 0.1;
      // 只在中间 24% 完全没有导航文字时减淡圆环上方的遮罩。
      const width = menu.getBoundingClientRect().width;
      menu.toggleAttribute("data-clear-center", !compact && brand.getBoundingClientRect().right < width * 0.38
        && links.getBoundingClientRect().left > width * 0.62);
      menu.classList.remove("is-measuring");
      if (compact === compactMenu.value) return;
      compactMenu.value = compact;
      hideMobileMenu();
      if (compact && links.contains(active)) Vue.nextTick(() => toggle.focus({ preventScroll: true }));
      if (!compact && active === toggle) Vue.nextTick(() => links.querySelector("a")?.focus({ preventScroll: true }));
    };

    const refresh = () => {
      if (signal.aborted) return;
      measureMenu();
      updateScroll();
    };
    const onScroll = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => { frame = null; updateScroll(); });
    };
    refresh();
    window.addEventListener("scroll", onScroll, { passive: true, signal });
    window.addEventListener("resize", refresh, { signal });
    window.addEventListener("pageshow", refresh, { signal });
    document.fonts?.ready.then(refresh);
    if (window.ResizeObserver) {
      observer = new ResizeObserver(entries => {
        if (entries.some(({ target }) => target === bar || target === brand)) {
          measureMenu();
        }
        updateScroll();
      });
      [bar, brand, hero, document.body].filter(Boolean).forEach(el => observer.observe(el));
    }

    links?.addEventListener("click", hideMobileMenu, { signal });
    document.addEventListener("focusin", event => {
      if (showMenuItems.value && !menu.contains(event.target)) hideMobileMenu();
    }, { signal });
    document.addEventListener("keydown", event => {
      if (showMenuItems.value && event.key === "Escape") {
        hideMobileMenu();
        toggle.focus({ preventScroll: true });
      }
    }, { signal });
  });

  Vue.onBeforeUnmount(() => {
    events.abort();
    observer?.disconnect();
    cancelAnimationFrame(frame);
  });
  return { homeBackground, menuColor, compactMenu, showMenuItems, hideMobileMenu, toggleMobileMenu, scrollPercent, scrollToTop };
}

// 使用真实的文章元素过滤，不对空白文本节点取 dataset，也不用负边距折叠结果。
function useArchive() {
  const timeline = Vue.ref(null);
  const searchInput = Vue.ref(null);
  const rawSearch = Vue.ref("");
  const noResults = Vue.ref(false);
  const normalize = value => value.toLowerCase().replace(/\s+/g, "");

  const toggleYear = event => {
    const trigger = event.currentTarget;
    const list = document.getElementById(trigger.getAttribute("aria-controls"));
    list.hidden = !list.hidden;
    trigger.setAttribute("aria-expanded", String(!list.hidden));
  };
  Vue.watch(rawSearch, value => {
    if (!timeline.value) return;
    const query = normalize(value);
    let matches = 0;
    for (const section of timeline.value.querySelectorAll(".archive-year")) {
      let count = 0;
      for (const item of section.querySelectorAll("[data-title]")) {
        item.hidden = !normalize(item.dataset.title).includes(query);
        if (!item.hidden) count++;
      }
      section.hidden = !count;
      section.querySelector(".archive-list").hidden = false;
      section.querySelector("button").setAttribute("aria-expanded", "true");
      matches += count;
    }
    noResults.value = !!query && !matches;
  });

  const clearSearch = () => {
    rawSearch.value = "";
    searchInput.value?.focus();
  };
  return { timeline, searchInput, rawSearch, noResults, clearSearch, toggleYear };
}

function useSiteSearch() {
  const siteSearchInput = Vue.ref(null);
  const searchLoading = Vue.ref(false);
  const searchError = Vue.ref(false);
  const entries = Vue.ref([]);

  // url_for 生成以站点根路径开头的链接；按解析后的路径再检查一次，避免越过部署子目录。
  const validEntry = (post, root) => {
    const path = post?.url;
    if (typeof path !== "string" || !path.startsWith(root) || path.startsWith("//") || /[\\?#\s]/.test(path)) return false;
    const url = new URL(path, location.href);
    return url.origin === location.origin && url.pathname.startsWith(root) && url.pathname !== root &&
      typeof post.title === "string" && typeof post.summary === "string" &&
      typeof post.date === "string" && Number.isFinite(Date.parse(post.date)) &&
      [post.tags, post.categories].every(list => Array.isArray(list) && list.every(item => typeof item === "string"));
  };

  Vue.onMounted(async () => {
    const index = siteSearchInput.value?.closest("[data-search-index]")?.dataset.searchIndex;
    if (!index) return;
    searchLoading.value = true;
    try {
      const url = new URL(index, location.href);
      if (url.origin !== location.origin || !/^https?:$/.test(url.protocol)) throw new Error("搜索索引地址无效");
      const response = await fetch(index, { mode: "same-origin" });
      if (!response.ok) throw new Error("搜索索引请求失败");
      const data = await response.json();
      if (!Array.isArray(data)) throw new Error("搜索索引格式错误");
      const root = new URL(".", url).pathname;
      entries.value = data.filter(post => validEntry(post, root));
    } catch {
      searchError.value = true;
    } finally {
      searchLoading.value = false;
    }
  });

  const searchQuery = Vue.ref("");
  const normalize = value => value.toLowerCase().replace(/\s+/g, "");
  const query = Vue.computed(() => normalize(searchQuery.value));
  const searchResults = Vue.computed(() => {
    if (!query.value) return [];
    return entries.value.filter(({ title, summary, tags, categories }) =>
      [title, summary, ...tags, ...categories].some(text => normalize(text).includes(query.value))
    );
  });
  const searchStatus = Vue.computed(() => {
    if (searchLoading.value) return "正在加载搜索索引…";
    if (searchError.value) return "搜索索引加载失败，请刷新页面重试。";
    if (!query.value) return "请输入关键词搜索文章。";
    const count = searchResults.value.length;
    return count ? `找到 ${count} 篇文章。` : "未找到相关文章，请尝试其他关键词。";
  });
  const clearSiteSearch = () => {
    searchQuery.value = "";
    siteSearchInput.value?.focus();
  };
  return { siteSearchInput, searchQuery, searchResults, searchStatus, searchLoading, searchError, clearSiteSearch };
}

// 只增强正文/相册内可独立操作的图片；有链接的图片保留原本的点击语义。
function usePreview() {
  const preview = Vue.ref(null);
  const previewContent = Vue.ref(null);
  const previewShow = Vue.ref(false);
  const events = new AbortController();
  const { signal } = events;
  let source = null;

  const closePreview = () => {
    if (!previewShow.value) return;
    previewShow.value = false;
    source?.focus({ preventScroll: true });
    source = null;
  };

  Vue.onMounted(() => {
    const dialog = preview.value;
    if (!dialog || !previewContent.value) return;
    const closeButton = dialog.querySelector("#preview-close") || dialog;
    const open = image => {
      source = image;
      previewContent.value.alt = image.alt;
      previewContent.value.src = image.currentSrc || image.src;
      previewShow.value = true;
      Vue.nextTick(() => closeButton.focus({ preventScroll: true }));
    };

    const initImages = scope => {
      for (const image of scope.querySelectorAll("img")) {
        if (image.closest("a, button, [data-no-preview], .no-preview, [role=button]")) continue;
        image.classList.add("is-previewable");
        image.setAttribute("role", "button");
        image.setAttribute("aria-haspopup", "dialog");
        image.setAttribute("aria-label", image.alt ? "预览：" + image.alt : "预览图片");
        image.tabIndex = 0;
        image.addEventListener("click", () => open(image), { signal });
        image.addEventListener("keydown", event => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            open(image);
          }
        }, { signal });
      }
    };
    document.querySelectorAll("[data-preview-scope]").forEach(initImages);
    document.addEventListener("particlex:decrypted", event => {
      if (event.target.matches("[data-preview-scope]")) initImages(event.target);
    }, { signal });
    dialog.addEventListener("click", closePreview, { signal });
    document.addEventListener("keydown", event => {
      if (!previewShow.value) return;
      if (event.key === "Escape") closePreview();
      if (event.key === "Tab") {
        event.preventDefault();
        closeButton.focus({ preventScroll: true });
      }
    }, { signal });
  });
  Vue.onBeforeUnmount(() => events.abort());
  return { preview, previewContent, previewShow, closePreview };
}

// useMath - 数学公式渲染功能
const useMath = () => {
  const renderMath = () => {
    if (typeof renderMathInElement === 'undefined') return;
    renderMathInElement(document.body, {
      delimiters: [
        { left: "$$", right: "$$", display: true },
        { left: "$", right: "$", display: false },
        { left: "\\(", right: "\\)", display: false },
        { left: "\\[", right: "\\]", display: true },
      ],
    });
  };

  return {
    renderMath
  };
};

// useCrypto - 文章加密功能
const useCrypto = () => {
  const crypto = Vue.ref("");
  const cryptoStatus = Vue.ref("");
  const cryptoInput = Vue.ref(null);
  const content = Vue.ref(null);

  Vue.watch(crypto, (value) => {
    if (!cryptoInput.value || !content.value) return;
    if (typeof CryptoJS === 'undefined') return;

    const { encrypted, shasum } = cryptoInput.value.dataset;
    try {
      const decrypted = CryptoJS.AES.decrypt(encrypted, value).toString(CryptoJS.enc.Utf8);
      if (CryptoJS.SHA256(decrypted).toString() === shasum) {
        cryptoStatus.value = "success";
        content.value.innerHTML = decrypted;
        Vue.nextTick(() => content.value.dispatchEvent(new CustomEvent("particlex:decrypted", { bubbles: true })));
      } else {
        cryptoStatus.value = "failure";
      }
    } catch {
      cryptoStatus.value = "failure";
    }
  });

  return {
    crypto,
    cryptoStatus,
    cryptoInput,
    content
  };
};

const createSite = () => window.Vue?.createApp({
  setup() {
    const loading = Vue.ref(true);
    const navigation = usePageNavigation();
    const archive = useArchive();
    const siteSearch = useSiteSearch();
    const preview = usePreview();
    const encryption = useCrypto();
    const { renderMath } = useMath();

    Vue.onMounted(() => {
      // The content is ready. Fade now, independent of decorative images and third-party scripts.
      loading.value = false;
      renderMath();
    });
    return { loading, ...navigation, ...archive, ...siteSearch, ...preview, ...encryption };
  }
});

// <picture> does not fall back on a failed download. Check both the initial image
// and its Vue replacement so an early 404 is not retried during mount.
function guardHomeCover() {
  const image = document.querySelector("#home-head picture > #home-background");
  const source = image?.parentElement.querySelector("source");
  if (!source) return;
  if (image.complete && !image.naturalWidth) source.remove();
  else image.addEventListener("error", () => source.remove(), { once: true });
}

// Bind the native buttons after Vue has replaced the navigation (or failed to load).
function bindColorMenu(select) {
  const trigger = document.getElementById("color-mode");
  const menu = document.getElementById("color-menu");
  const entries = Array.from(menu.querySelectorAll('[role="menuitemradio"]'));
  const close = (restoreFocus = false) => {
    menu.hidden = true;
    trigger.setAttribute("aria-expanded", "false");
    if (restoreFocus) trigger.focus({ preventScroll: true });
  };

  trigger.disabled = false;
  trigger.addEventListener("click", () => {
    if (!menu.hidden) return close();
    menu.hidden = false;
    trigger.setAttribute("aria-expanded", "true");
    menu.querySelector('[aria-checked="true"]').focus();
  });
  trigger.addEventListener("keydown", event => {
    if (!["ArrowDown", "ArrowUp"].includes(event.key)) return;
    event.preventDefault();
    if (menu.hidden) trigger.click();
    entries[event.key === "ArrowDown" ? 0 : entries.length - 1].focus();
  });

  entries.forEach(entry => {
    entry.addEventListener("click", () => {
      select(entry.value);
      close(true);
    });
  });
  menu.addEventListener("keydown", event => {
    // Restore the natural tab order from the trigger, not a row with tabindex=-1.
    if (event.key === "Tab") return close(true);
    const i = entries.indexOf(event.target);
    const n = entries.length;
    const next = { ArrowDown: (i + 1) % n, ArrowUp: (i + n - 1) % n, Home: 0, End: n - 1 };
    if (!Object.hasOwn(next, event.key)) return;
    event.preventDefault();
    entries[next[event.key]].focus();
  });

  const box = trigger.parentElement;
  box.addEventListener("keydown", event => {
    if (event.key === "Escape" && !menu.hidden) {
      event.preventDefault();
      event.stopPropagation();
      close(true);
    }
  });
  const dismiss = event => {
    if (!menu.hidden && !box.contains(event.target)) close();
  };
  document.addEventListener("pointerdown", dismiss);
  document.addEventListener("focusin", dismiss);

  return mode => {
    const current = entries.find(entry => entry.value === mode);
    const name = current.querySelector("span").textContent;
    for (const entry of entries) entry.setAttribute("aria-checked", String(entry === current));
    trigger.querySelector("span").textContent = name;
    trigger.querySelector("path").setAttribute("d", current.querySelector("path").getAttribute("d"));
    trigger.setAttribute("aria-label", "外观模式：" + name);
  };
}

function mountSite() {
  const app = createSite();
  if (!app) return;
  app.mount("#layout");
  guardHomeCover();
}

guardHomeCover();
if (window.particlexVueReady) window.particlexVueReady.then(mountSite);
else mountSite();
