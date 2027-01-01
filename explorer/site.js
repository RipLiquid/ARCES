/* Shared offline navigation and display preferences for the ARCES explorer pages. */
(() => {
  "use strict";

  const header = document.querySelector(".site-header");
  const currentPage = header.dataset.page;
  const directPages = [
    ["index.html", "Explorer"],
    ["compare.html", "Compare"],
  ];
  const groups = [
    ["Geography", [
      ["regions.html", "Ontario Regions", "Compare custom Ontario study areas"],
      ["canada.html", "Canada", "Compare provinces and territories"],
      ["canada-regions.html", "Canada Regions", "Draw custom study areas across Canada"],
    ]],
    ["Climate", [
      ["seasonal.html", "Seasons", "Seasonal means and anomalies"],
      ["heat.html", "Heat Extremes", "Explore extreme heat"],
    ]],
    ["Research", [
      ["station-validation.html", "Stations", "Compare against station observations"],
      ["case-study.html", "Case Study", "Read the Ontario research findings"],
    ]],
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

  function pageLink([href, label, description], className = "") {
    const link = element("a", {href, class: className}, label);
    if (description) {
      const id = "description-" + href.replace(".html", "");
      link.setAttribute("aria-label", label);
      link.setAttribute("aria-describedby", id);
      link.append(element("small", {id}, description));
    }
    if (href === currentPage) link.setAttribute("aria-current", "page");
    return link;
  }

  const disclosures = [];
  function disclosure(label, id, contents, active = false) {
    const root = element("div", {class: "page-disclosure"});
    const button = element("button", {
      class: "page-toggle", type: "button", "aria-controls": id, "aria-expanded": "false",
    }, label);
    if (active) button.dataset.currentSection = "";
    button.append(element("span", {class: "page-caret", "aria-hidden": "true"}));
    const panel = element("div", {class: "site-menu", id, inert: ""});
    panel.append(contents);
    root.append(button, panel);

    function setOpen(open) {
      button.setAttribute("aria-expanded", String(open));
      panel.inert = !open;
    }
    disclosures.push({root, setOpen});
    button.addEventListener("click", () => {
      const open = panel.inert;
      for (const other of disclosures) other.setOpen(false);
      setOpen(open);
    });
    root.addEventListener("focusout", event => {
      if (!root.contains(event.relatedTarget)) setOpen(false);
    });
    root.addEventListener("keydown", event => {
      if (event.key === "Escape" && !panel.inert) {
        event.stopPropagation();
        setOpen(false);
        button.focus();
      }
    });
    return root;
  }

  const nav = element("nav", {class: "site-nav", "aria-label": "Main navigation"});
  const mobileButton = element("button", {
    class: "tools-toggle page-toggle", type: "button", "aria-controls": "site-tools", "aria-expanded": "false",
  }, "Tools");
  mobileButton.append(element("span", {class: "page-caret", "aria-hidden": "true"}));
  const tools = element("div", {class: "site-tools", id: "site-tools"});
  for (const page of directPages) tools.append(pageLink(page, "site-tab"));
  for (const [label, pages] of groups) {
    const list = element("ul");
    for (const page of pages) {
      const item = element("li");
      item.append(pageLink(page));
      list.append(item);
    }
    tools.append(disclosure(label, "site-" + label.toLowerCase(), list,
      pages.some(([href]) => href === currentPage)));
  }
  nav.append(mobileButton, tools);
  header.append(nav);

  function closeTools() {
    mobileButton.setAttribute("aria-expanded", "false");
    for (const item of disclosures) if (tools.contains(item.root)) item.setOpen(false);
  }
  mobileButton.addEventListener("click", () => {
    if (mobileButton.getAttribute("aria-expanded") === "true") closeTools();
    else {
      for (const item of disclosures) item.setOpen(false);
      mobileButton.setAttribute("aria-expanded", "true");
    }
  });
  nav.addEventListener("focusout", event => {
    if (!nav.contains(event.relatedTarget)) closeTools();
  });
  nav.addEventListener("keydown", event => {
    if (event.key === "Escape" && mobileButton.getAttribute("aria-expanded") === "true") {
      closeTools();
      mobileButton.focus();
    }
  });
  window.matchMedia("(max-width: 1050px)").addEventListener("change", closeTools);

  const utilities = element("div", {class: "site-utilities"});
  // Explorer already provides a Display panel with its map controls.
  // Other research pages need a display control for the shared preference.
  if (!document.querySelector("[data-oled-toggle]")) {
    const theme = element("label", {class: "site-theme"});
    const toggle = element("input", {
      type: "checkbox", role: "switch", "data-oled-toggle": "", "aria-describedby": "site-oled-description",
    });
    const description = element("div");
    description.append("OLED mode", element("small", {id: "site-oled-description"}, "True-black backgrounds for OLED displays."));
    theme.append(toggle, description);
    utilities.append(disclosure("Display", "site-display", theme));
  }

  const github = element("a", {
    class: "site-github", href: "https://github.com/RipLiquid/ARCES", target: "_blank", rel: "noopener noreferrer",
    "aria-label": "GitHub",
  });
  github.append(
    element("img", {src: "github-mark.svg", alt: "", width: "17", height: "17"}),
    element("span", {class: "github-label"}, "GitHub"),
    element("span", {class: "external-arrow", "aria-hidden": "true"}, "↗"),
  );
  utilities.append(github);
  header.append(utilities);

  document.addEventListener("click", event => {
    if (!nav.contains(event.target)) closeTools();
    for (const item of disclosures) {
      if (!item.root.contains(event.target)) item.setOpen(false);
    }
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
