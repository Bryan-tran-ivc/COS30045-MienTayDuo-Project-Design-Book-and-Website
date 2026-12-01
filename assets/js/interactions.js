/* File: assets/js/interactions.js
 * Purpose: Connects the page's controls to the charts (chart A checkbox, chart C and E toggles, chart D select),
 *          runs the shared navigation (the Part A / Part B story lists) and the header's reading settings (larger
 *          text, higher contrast, reduce motion; from Huy's prototype), Escape to close the tooltip or a story list,
 *          and redraws the charts on this page when the window width changes (SPEC.md §3.0.1 and §4). It also keeps
 *          the reader's age group (SPEC §3.0.4): the Home picker, the status line on chart pages, ?age= in the URL
 *          and links, localStorage, and the "agechange" event.
 *          Every page loads this file; each part does nothing if its elements are absent.
 * Project: COS30045 · Team MienTayDuo · "Few cases, long stays"
 */

// ---------- Chart controls ----------
const initChartControls = () => {
  // Chart A: remove bed days of patients who died
  d3.select("#toggle-deaths").on("change", function () {
    chartState.a.showWithoutDeaths = this.checked;
    if (drawnCharts.has("a")) updateChartA();
  });

  // Chart A: legend buttons highlight one series; pressing the highlighted one again shows both (task 2.2)
  // A11Y: real <button>s with aria-pressed (kept in step by highlightSeriesA)
  d3.selectAll("#legend-a button").on("click", function () {
    const series = this.dataset.series;
    chartState.a.highlight = chartState.a.highlight === series ? null : series;
    if (drawnCharts.has("a")) highlightSeriesA();
  });

  // Segmented toggles (charts C and E)
  // A11Y: real <button>s; aria-pressed tells screen readers which option is on
  const wireToggle = (groupId, onChange) => {
    d3.selectAll(`#${groupId} button`).on("click", function () {
      const value = this.dataset.value;
      d3.selectAll(`#${groupId} button`).attr("aria-pressed", function () {
        return String(this.dataset.value === value);
      });
      onChange(value);
    });
  };
  wireToggle("toggle-c", (value) => {
    if (chartState.c.measure === value) return;
    chartState.c.measure = value;
    if (drawnCharts.has("c")) updateChartC();
  });
  // Chart C order: age order or highest first (task 2.4)
  wireToggle("toggle-c-order", (value) => {
    if (chartState.c.order === value) return;
    chartState.c.order = value;
    if (drawnCharts.has("c")) updateChartC();
  });
  // Chart D measure: days per case or share of cases vs bed days (task 2.5)
  wireToggle("toggle-d", (value) => {
    if (chartState.d.measure === value) return;
    chartState.d.measure = value;
    if (drawnCharts.has("d")) updateChartD();
  });
  wireToggle("toggle-e", (value) => {
    if (chartState.e.view === value) return;
    chartState.e.view = value;
    if (drawnCharts.has("e")) updateChartE();
  });

  // Chart D: age group
  d3.select("#select-d").on("change", function () {
    chartState.d.ageGroup = this.value;
    if (drawnCharts.has("d")) updateChartD();
  });
};

// ---------- Navigation: the two part lists (SPEC §3.0.1) ----------
// The nav row wraps on narrow screens (as in the shared design), so there is no menu button. Returns a function that
// closes an open part list (used by the Escape handler), or null if the page has no nav.
const initNavigation = () => {
  const nav = document.querySelector(".site-nav");
  if (!nav) return null;

  // A11Y: each part button is a disclosure button; aria-expanded says whether its list of stories is open.
  // Only one list is open at a time. A list closes when focus or a click goes somewhere outside its group.
  const groupButtons = [...nav.querySelectorAll(".nav-group-button")];
  const isOpen = (button) => button.getAttribute("aria-expanded") === "true";
  const setGroup = (button, open) => button.setAttribute("aria-expanded", String(open));
  const closeGroups = (except = null) => groupButtons.forEach((button) => button !== except && setGroup(button, false));

  groupButtons.forEach((button) => {
    const group = button.closest(".nav-group");
    button.addEventListener("click", () => {
      const open = !isOpen(button);
      closeGroups(button);
      setGroup(button, open);
    });
    group.addEventListener("focusout", (event) => {
      if (!group.contains(event.relatedTarget)) setGroup(button, false);
    });
  });
  document.addEventListener("click", (event) => {
    if (!nav.contains(event.target)) closeGroups();
  });

  // Escape closes an open part list and returns focus to its button
  return () => {
    const openButton = groupButtons.find(isOpen);
    if (!openButton) return false;
    setGroup(openButton, false);
    openButton.focus();
    return true;
  };
};

// ---------- Reading settings in the header (from Huy's page prototype) ----------
// A11Y: native checkboxes for larger text, higher contrast and reduced motion; the panel is nonmodal, Escape closes it
// and returns focus to the icon. Settings are kept in this browser when storage is available.
const initAccessibility = () => {
  const trigger = document.getElementById("access-trigger");
  const panel = document.getElementById("access-panel");
  if (!trigger || !panel) return;
  const settings = {
    large: document.getElementById("access-large"),
    contrast: document.getElementById("access-contrast"),
    motion: document.getElementById("access-motion"),
  };
  const apply = (announce = true) => {
    document.body.classList.toggle("large-text", settings.large.checked);
    document.body.classList.toggle("high-contrast", settings.contrast.checked);
    document.body.classList.toggle("reduce-motion", settings.motion.checked);
    if (settings.motion.checked) window.dispatchEvent(new Event("mtd-reduced-motion"));
    try {
      const stored = Object.fromEntries(Object.entries(settings).map(([key, input]) => [key, input.checked]));
      localStorage.setItem("mtd-accessibility", JSON.stringify(stored));
    } catch (error) {
      // Storage can be disabled in private browsing; the settings still apply to this page
    }
    if (announce) document.getElementById("access-status").textContent = "Reading preferences updated.";
  };
  try {
    const stored = JSON.parse(localStorage.getItem("mtd-accessibility") || "{}");
    Object.entries(settings).forEach(([key, input]) => (input.checked = !!stored[key]));
  } catch (error) {
    // Use the defaults when storage is unavailable
  }
  apply(false);

  const close = (returnFocus = false) => {
    panel.hidden = true;
    trigger.setAttribute("aria-expanded", "false");
    if (returnFocus) trigger.focus();
  };
  trigger.addEventListener("click", () => {
    const opening = panel.hidden;
    panel.hidden = !opening;
    trigger.setAttribute("aria-expanded", String(opening));
    if (opening) {
      trigger.classList.remove("tooltip-dismissed");
      settings.large.focus();
    } else {
      trigger.focus();
    }
  });
  document.getElementById("access-close").addEventListener("click", () => close(true));
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    if (!panel.hidden) {
      event.preventDefault();
      close(true);
    } else if (document.activeElement === trigger) {
      event.preventDefault();
      trigger.classList.add("tooltip-dismissed");
    }
  });
  trigger.addEventListener("blur", () => trigger.classList.remove("tooltip-dismissed"));
  trigger.addEventListener("pointerleave", () => trigger.classList.remove("tooltip-dismissed"));
  document.addEventListener("pointerdown", (event) => {
    if (!panel.hidden && !panel.contains(event.target) && !trigger.contains(event.target)) close();
  });
  document.addEventListener("focusin", (event) => {
    if (!panel.hidden && !panel.contains(event.target) && !trigger.contains(event.target)) close();
  });
  Object.values(settings).forEach((input) => input.addEventListener("change", () => apply()));
  document.getElementById("access-reset").addEventListener("click", () => {
    Object.values(settings).forEach((input) => (input.checked = false));
    apply();
    settings.large.focus();
  });
  // Opens the first chart's data table on this page
  document.getElementById("access-table").addEventListener("click", () => {
    const details = document.querySelector(".panel details, .solutions-list details");
    if (!details) return;
    details.open = true;
    close();
    details.querySelector("summary").focus();
    details.scrollIntoView({ block: "nearest", behavior: "auto" });
  });
};

// ---------- Tooltip housekeeping ----------
const initTooltipHandling = (closeNavigation) => {
  // A11Y: Escape hides the tooltip, then closes an open story list
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    hideTooltip();
    if (closeNavigation) closeNavigation();
  });

  // When the page scrolls, a mouse tooltip is hidden so it never floats over the wrong chart. A keyboard tooltip
  // stays and follows its mark, because moving focus to a mark can itself scroll the page.
  // A11Y: keyboard users keep the tooltip of the focused mark
  window.addEventListener(
    "scroll",
    () => {
      const tip = document.getElementById("tooltip");
      if (!tip || tip.hidden) return;
      const focused = document.activeElement;
      if (focused && focused.closest && focused.closest(".chart") && focused.matches("[tabindex]")) {
        positionTooltip(null, focused);
      } else {
        hideTooltip();
      }
    },
    { passive: true },
  );
};

// ---------- Resize: redraw this page's charts at the new width (no animation) ----------
// Only when the width changes: mobile browsers change the height while scrolling, which should not redraw.
const initResize = () => {
  let lastWidth = window.innerWidth;
  let resizeTimer = null;
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (window.innerWidth === lastWidth) return;
      lastWidth = window.innerWidth;
      hideTooltip();
      drawnCharts.forEach((key) => {
        try {
          CHARTS[key].draw();
        } catch (error) {
          console.error(`Chart ${key.toUpperCase()} could not be redrawn:`, error);
        }
      });
    }, RESIZE_DEBOUNCE_MS);
  });
};

// ---------- Reader's age group (SPEC §3.0.4, task 2.1) ----------
// One site-wide setting. It is kept in the URL (?age=) and in localStorage, marks the group in charts B and C, and
// opens chart D on it. It never removes data.
const isAgeGroup = (value) => AGE_ORDER.includes(value);

// Storage can be blocked (private windows, browser settings), so every access is wrapped; the ?age= links still
// carry the choice from page to page when it is.
const readStoredAge = () => {
  try {
    return window.localStorage.getItem(AGE_STORAGE_KEY);
  } catch (error) {
    return null;
  }
};
const storeAge = (ageGroup) => {
  try {
    if (ageGroup) window.localStorage.setItem(AGE_STORAGE_KEY, ageGroup);
    else window.localStorage.removeItem(AGE_STORAGE_KEY);
  } catch (error) {
    // Nothing to do: the choice still travels in the links
  }
};

// "+" typed into an address arrives as a space ("?age=75+" → "75 ")
const ageFromUrl = () => {
  const value = new URLSearchParams(window.location.search).get(AGE_PARAM);
  return value === null ? null : value.trim().replace(/ /g, "+");
};

// Adds (or removes) ?age= on a link to another page of the site, keeping any other parameters and the #hash
const withAgeParam = (href) => {
  const match = href.match(/^([\w-]+\.html)(\?[^#]*)?(#.*)?$/);
  if (!match) return href;
  const params = new URLSearchParams(match[2] || "");
  if (siteState.ageGroup) params.set(AGE_PARAM, siteState.ageGroup);
  else params.delete(AGE_PARAM);
  const query = params.toString();
  return `${match[1]}${query ? `?${query}` : ""}${match[3] || ""}`;
};

const updateInternalLinks = () => {
  document.querySelectorAll("a[href]").forEach((link) => link.setAttribute("href", withAgeParam(link.getAttribute("href"))));
};

// Keeps the address bar in step without reloading, so a reload or a shared link keeps the choice
const updateAddressBar = () => {
  if (!window.history || !window.history.replaceState) return;
  const url = new URL(window.location.href);
  if (siteState.ageGroup) url.searchParams.set(AGE_PARAM, siteState.ageGroup);
  else url.searchParams.delete(AGE_PARAM);
  window.history.replaceState(null, "", url);
};

const setAgeGroup = (ageGroup) => {
  const next = isAgeGroup(ageGroup) ? ageGroup : null;
  if (next === siteState.ageGroup) return;
  siteState.ageGroup = next;
  storeAge(next);
  updateAddressBar();
  updateInternalLinks();
  document.dispatchEvent(new CustomEvent("agechange", { detail: { ageGroup: next } }));
};

// Status line on pages with an age-aware chart: "Marking your age group: 65–74 yrs  [Clear]"
// A11Y: the line is a role="status" region; after Clear it says so, and focus moves to it (the button is gone)
const renderAgeStatus = (message = null) => {
  d3.selectAll("[data-age-status]").each(function () {
    const status = d3.select(this);
    status.selectAll("*").remove();
    status.text("");
    if (message) {
      status.attr("hidden", null).text(message);
      return;
    }
    if (!siteState.ageGroup) {
      status.attr("hidden", true);
      return;
    }
    status.attr("hidden", null);
    status.append("span").text("Marking your age group: ");
    status.append("strong").text(AGE_LABELS[siteState.ageGroup]);
    status.append("span").text(" ");
    status
      .append("button")
      .attr("type", "button")
      .attr("class", "link-button")
      .text("Clear")
      .on("click", () => {
        setAgeGroup(null);
        renderAgeStatus("Age group cleared: the charts show every group the same way.");
        status.attr("tabindex", -1).node().focus();
      });
  });
};

// Home: the picker's live message names the chosen group and the story about it
// Home: marks the row of the story about the reader's age group in the list of four stories
const markYourStory = () => {
  const story = siteState.ageGroup ? STORIES[STORY_FOR_AGE[siteState.ageGroup]] : null;
  d3.selectAll(".story-row").classed("is-yours", function () {
    return Boolean(story) && this.getAttribute("href").split("?")[0] === story.page;
  });
};

const renderAgeMessage = () => {
  markYourStory();
  const message = d3.select("#age-message");
  if (message.empty()) return;
  message.selectAll("*").remove();
  message.text("");
  if (!siteState.ageGroup) {
    message.text("No age group chosen: the charts show every group the same way.");
    return;
  }
  const story = STORIES[STORY_FOR_AGE[siteState.ageGroup]];
  message.append("span").text(`Your age group is ${AGE_LABELS[siteState.ageGroup]}. The charts will mark it. `);
  message.append("a").attr("href", withAgeParam(story.page)).text(story.label);
  message.append("span").text(" is about your group.");
};

const initAgePicker = () => {
  const select = d3.select("#age-select");
  if (select.empty()) return;
  // Options come from the shared age order and labels, so they always match the charts
  select
    .selectAll("option")
    .data(["", ...AGE_ORDER])
    .join("option")
    .attr("value", (d) => d)
    .text((d) => (d ? AGE_LABELS[d] : "Not chosen"))
    .property("selected", (d) => d === (siteState.ageGroup || ""));
  select.on("change", function () {
    setAgeGroup(this.value || null);
    renderAgeMessage();
  });
  d3.select("#age-clear").on("click", () => {
    setAgeGroup(null);
    select.property("value", "");
    renderAgeMessage();
  });
  renderAgeMessage();
};

// Runs before load-data.js draws anything, so the charts are drawn with the reader's group already set
const initAgeGroup = () => {
  const fromUrl = ageFromUrl();
  const stored = readStoredAge();
  if (isAgeGroup(fromUrl)) {
    siteState.ageGroup = fromUrl;
    storeAge(fromUrl);
  } else if (isAgeGroup(stored)) {
    siteState.ageGroup = stored;
  }
  if (siteState.ageGroup) chartState.d.ageGroup = siteState.ageGroup; // chart D opens on the reader's group
  updateInternalLinks();
  renderAgeStatus();
  initAgePicker();
};

// The charts on this page follow a change of age group (chart F listens in its own file, task 2.9)
document.addEventListener("agechange", (event) => {
  const ageGroup = event.detail.ageGroup;
  // Pages whose charts are Huy's (huy-stories.js) do not load load-data.js, so there is no drawnCharts there
  if (typeof drawnCharts === "undefined") return;
  // A chart not yet scrolled into view stays at its baseline, so its grow-in reveal still plays later
  if (drawnCharts.has("b")) highlightAgeB();
  if (drawnCharts.has("c")) updateChartC(false, !revealed.c);
  if (drawnCharts.has("d")) {
    chartState.d.ageGroup = ageGroup || ALL_AGES;
    d3.select("#select-d").property("value", chartState.d.ageGroup);
    updateChartD(false, !revealed.d);
  }
});

// ---------- Page motion (base.css §17): section entrances ----------
// Blocks marked data-reveal get .is-in the first time they come into view, and their parts rise in turn. Without
// IntersectionObserver, or with reduced motion, everything is shown at once. Content is never hidden unless this runs
// (base.css only hides it under html.js).
// A11Y: reduced motion (system setting or the site's Reduce motion) shows every block at once, without movement
const initReveal = () => {
  const blocks = [...document.querySelectorAll("[data-reveal]")];
  const showAll = () => blocks.forEach((block) => block.classList.add("is-in"));
  if (prefersReducedMotion() || !("IntersectionObserver" in window)) {
    showAll();
    return;
  }
  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add("is-in");
        observer.unobserve(entry.target);
      });
    },
    { threshold: 0.15, rootMargin: "0px 0px -8% 0px" },
  );
  blocks.forEach((block) => observer.observe(block));
  // Turning on "Reduce motion" later shows whatever has not come in yet
  window.addEventListener("mtd-reduced-motion", showAll);
};

// ---------- Count-up on the large figures (base.css §17) ----------
// When the number in a large figure arrives (filled by fillStats, or by huy-stories.js on Huy's pages), it counts up
// from zero. The number itself is never changed: an aria-hidden copy counts while the real number is visually hidden,
// then the copy is removed. Figures to count are marked data-count-up in the HTML.
// A11Y: screen readers (and the tests) always read the final number; nothing counts with reduced motion
const countUp = (element) => {
  const match = element.textContent.trim().match(/^([^\d]*)([\d,]+(?:\.\d+)?)(.*)$/);
  if (!match || prefersReducedMotion()) return;
  const [, prefix, digits, suffix] = match;
  const target = Number(digits.replace(/,/g, ""));
  const decimals = (digits.split(".")[1] || "").length;
  const format = d3.format(`${digits.includes(",") ? "," : ""}.${decimals}f`);
  const copy = document.createElement("span");
  copy.className = "count-up";
  copy.setAttribute("aria-hidden", "true");
  element.before(copy);
  element.classList.add("is-counting");
  const timer = d3.timer((elapsed) => {
    const t = Math.min(1, elapsed / COUNT_UP_MS);
    copy.textContent = `${prefix}${format(target * d3.easeCubicOut(t))}${suffix}`;
    if (t < 1) return;
    timer.stop();
    copy.remove();
    element.classList.remove("is-counting");
  });
};

const initCountUp = () => {
  document.querySelectorAll("[data-count-up] [data-stat]").forEach((element) => {
    const filled = () => !["", "…"].includes(element.textContent.trim());
    if (filled()) return;
    const observer = new MutationObserver(() => {
      if (!filled()) return;
      observer.disconnect();
      countUp(element);
    });
    observer.observe(element, { childList: true, characterData: true, subtree: true });
  });
};

// Before / after photo comparisons on the story pages ("What can be done"). The "before" photo lies over the "after"
// photo and is cut at the divider: drag the divider left to show more of after the change, right to show more of
// before. A11Y: the divider is a native range input (arrow keys, Home/End), so it works without a pointer; its value
// text says how much of each photo shows.
const initBeforeAfter = () => {
  document.querySelectorAll("[data-before-after]").forEach((figure) => {
    const frame = figure.querySelector(".ba-frame");
    const range = figure.querySelector(".ba-range");
    if (!frame || !range) return;
    const set = (value) => {
      const pos = Math.max(0, Math.min(100, Number(value)));
      range.value = pos;
      frame.style.setProperty("--pos", `${pos}%`);
      range.setAttribute("aria-valuetext", `${Math.round(pos)}% before, ${Math.round(100 - pos)}% after`);
    };
    // Dragging anywhere on the photo moves the divider to the pointer
    const fromPointer = (event) => {
      const rect = frame.getBoundingClientRect();
      set(((event.clientX - rect.left) / rect.width) * 100);
    };
    frame.addEventListener("pointerdown", (event) => {
      if (event.button !== 0) return;
      frame.setPointerCapture(event.pointerId);
      frame.classList.add("is-dragging");
      fromPointer(event);
      range.focus({ preventScroll: true });
    });
    frame.addEventListener("pointermove", (event) => {
      if (frame.hasPointerCapture(event.pointerId)) fromPointer(event);
    });
    const end = (event) => {
      if (frame.hasPointerCapture(event.pointerId)) frame.releasePointerCapture(event.pointerId);
      frame.classList.remove("is-dragging");
    };
    frame.addEventListener("pointerup", end);
    frame.addEventListener("pointercancel", end);
    range.addEventListener("input", () => set(range.value));
    set(range.value);
  });
};

// Called once by load-data.js after the charts on this page are drawn
const initInteractions = () => {
  initChartControls();
  initResize();
};

// The navigation, Escape key and age group work as soon as the page is parsed (scripts sit at the end of <body>),
// without waiting for the data, so a slow or failed CSV never blocks them.
initTooltipHandling(initNavigation());
initAccessibility();
initAgeGroup();
initReveal();
initCountUp();
initBeforeAfter();
