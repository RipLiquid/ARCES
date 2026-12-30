/* Shared offline navigation and display preferences for the ARCES explorer pages. */
(() => {
  "use strict";

  const header = document.querySelector(".site-header");
  const pages = [
    ["index.html", "Explorer"],
    ["compare.html", "Compare"],
    ["regions.html", "Regions"],
    ["canada.html", "Canada"],
    ["canada-regions.html", "Canada Regions"],
    ["seasonal.html", "Seasons"],
    ["station-validation.html", "Stations"],
    ["heat.html", "Heat Extremes"],
    ["case-study.html", "Case study"],
  ];

  function element(tag, attributes = {}, text) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
    if (text !== undefined) node.textContent = text;
    return node;
  }

  const brand = header.querySelector(".brand");
  const wordmark = element("span", {}, "ARCES");
  wordmark.append(element("small", {}, "Earth Systems / Climate Explorer"));
  brand.replaceChildren(element("img", {src: "icon.svg", alt: "", width: "38", height: "38"}), wordmark);

  const nav = element("nav", {class: "site-nav", "aria-label": "Main navigation"});
  const disclosure = element("div", {class: "page-disclosure"});
  const button = element("button", {
    class: "page-toggle", type: "button", "aria-controls": "site-pages", "aria-expanded": "false",
  }, "Pages");
  button.append(element("span", {class: "page-caret", "aria-hidden": "true"}));
  const panel = element("div", {class: "site-menu", id: "site-pages", inert: ""});
  const list = element("ul");
  for (const [href, label] of pages) {
    const link = element("a", {href}, label);
    if (href === header.dataset.page) link.setAttribute("aria-current", "page");
    const item = element("li");
    item.append(link);
    list.append(item);
  }
  const theme = element("label", {class: "site-theme"});
  const toggle = element("input", {type: "checkbox", role: "switch", "data-oled-toggle": ""});
  theme.append("OLED mode", toggle);
  panel.append(list, theme);
  disclosure.append(button, panel);

  const github = element("a", {
    class: "site-github", href: "https://github.com/RipLiquid/ARCES", target: "_blank", rel: "noopener noreferrer",
  });
  github.append(
    element("img", {src: "github-mark.svg", alt: "", width: "17", height: "17"}),
    "GitHub",
    element("span", {class: "external-arrow", "aria-hidden": "true"}, "↗"),
  );
  nav.append(disclosure, github);
  header.append(nav);

  function setOpen(open) {
    button.setAttribute("aria-expanded", String(open));
    panel.inert = !open;
  }
  button.addEventListener("click", () => setOpen(panel.inert));
  document.addEventListener("click", event => {
    if (!disclosure.contains(event.target)) setOpen(false);
  });
  disclosure.addEventListener("focusout", event => {
    if (!disclosure.contains(event.relatedTarget)) setOpen(false);
  });
  disclosure.addEventListener("keydown", event => {
    if (event.key !== "Escape" || panel.inert) return;
    event.stopPropagation();
    setOpen(false);
    button.focus();
  });

  const toggles = document.querySelectorAll("[data-oled-toggle]");
  const storageKey = "arces-oled-mode";
  function applyTheme(enabled) {
    document.documentElement.classList.toggle("oled", enabled);
    for (const input of toggles) input.checked = enabled;
    document.dispatchEvent(new CustomEvent("arces-themechange", {detail: enabled}));
  }
  let enabled = false;
  try { enabled = localStorage.getItem(storageKey) === "true"; } catch { /* Local storage is optional. */ }
  applyTheme(enabled);
  for (const input of toggles) {
    input.addEventListener("change", () => {
      applyTheme(input.checked);
      try { localStorage.setItem(storageKey, String(input.checked)); } catch { /* Display still updates. */ }
    });
  }
  window.addEventListener("storage", event => {
    if (event.key === storageKey) applyTheme(event.newValue === "true");
  });
})();
