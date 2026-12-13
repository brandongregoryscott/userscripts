// ==UserScript==
// @name         Gmail: Email Sampler and Selectors
// @namespace    https://github.com/brandongregoryscott/userscripts
// @version      1.5.0
// @description  Sample visible Gmail messages, save reusable selectors, and select matching messages for review.
// @match        https://mail.google.com/*
// @noframes
// @run-at       document-idle
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_registerMenuCommand
// ==/UserScript==

(() => {
  "use strict";

  const LOG_PREFIX = "[gmail-email-sampler]";
  const STORAGE_KEY = "savedEmailSelectors";
  const SAMPLE_CACHE_KEY = "sampledEmailCache";
  const CACHE_ENABLED_KEY = "sampledEmailCacheEnabled";
  const MAX_CACHED_MESSAGES = 5000;
  const ROW_SELECTOR = 'tr[role="row"], tr.zA';
  const SUBJECT_SELECTOR = "span[data-thread-id], .bog";
  const CHECKBOX_SELECTOR = '[role="checkbox"]';
  const SENDER_SELECTOR = "[email]";
  const SNIPPET_SELECTOR = ".y2";
  const SELECT_MENU_ANCHOR = '[role="menuitem"][selector="unstarred"]';
  const MENU_ITEM_ID = "gmail-email-sampler-selectors";
  const PANEL_ID = "gmail-email-sampler-panel";
  const STYLE_ID = "gmail-email-sampler-style";

  // Add reusable built-in patterns here. Rules only select messages; they never
  // archive, delete, or otherwise modify Gmail data.
  const BUILT_IN_SELECTORS = [
    {
      id: "github-workflow-failures",
      label: "GitHub workflow failures",
      description: "GitHub notifications with a failed workflow subject",
      matches: isGitHubWorkflowFailure,
    },
    {
      id: "github-linear-bot-comments",
      label: "GitHub Linear bot comments",
      description: "Messages sent by linear[bot]@github.com",
      matches: isGitHubLinearBot,
    },
  ];
  const TOPIC_RULES = [
    { id: "signin-codes", label: "Sign-in and verification codes", pattern: /\b(sign[ -]?in code|login code|verification code|authentication code|one[ -]?time password|one[ -]?time code|\botp\b|security code(?: to sign in)?)\b/ },
    { id: "payroll", label: "Payslips and salary updates", pattern: /\b(pay ?slips?|pay ?stubs?|payroll|salary|wages?|earnings statement|compensation statement|direct deposit|pay advice)\b/ },
    { id: "email-verification", label: "Email and account verification", pattern: /\b(?:verify|confirm|verification of) (?:(?:your|the) )?(?:email(?: address)?|account)\b|\bactivate (?:your )?account\b|\bemail address (?:is )?(?:confirmed|verified)\b/ },
    { id: "password-security", label: "Password and account security updates", pattern: /\b(password|passkey|security key|account security|security alert|sign[ -]?in alert|new device sign[ -]?in|two[ -]?factor|2fa|authentication method|recovery email|recovery phone)\b/ },
    { id: "security-advisories", label: "Security advisories and vulnerabilities", pattern: /\b(security advisory|security advisories|vulnerabilit(?:y|ies)|dependency alert|dependabot|server patches? available|security update available)\b/ },
    { id: "shipping-delivery", label: "Shipping and delivery updates", pattern: /\b(shipped|shipping|shipment|out for delivery|delivery (?:update|date|attempt|exception)|track (?:your )?(?:order|package|parcel)|tracking number|package is on its way|has been delivered|items? have arrived)\b/ },
    { id: "orders", label: "Order and purchase updates", pattern: /\b(order|purchase) (?:#?\w+ )?(?:confirmed|confirmation|received|scheduled|details|has been placed)\b|\border\b.{0,60}\b(?:confirmed|confirmation|received|scheduled|details|placed)\b|\bthanks for shopping\b|\bcomplete your purchase\b|\byour order is confirmed\b/ },
    { id: "subscriptions-renewals", label: "Subscription and renewal notices", pattern: /\b(subscription (?:cancelled|canceled|renewal|renewed|ended|expir\w*)|your subscription|domains? (?:will )?expire|domain renewal|renewal reminder)\b/ },
    { id: "tax-filing", label: "Tax filing and refund updates", pattern: /\b(tax (?:return|refund|filing)|(?:federal|state) tax return|e[ -]?filing|tax documents? (?:are )?ready|return (?:accepted|received))\b/ },
    { id: "financial-statements", label: "Financial and benefits statements", pattern: /\b(?:401\s?\(?k\)?|credit card|bank|investment|retirement|account) statement\b|\bstatement is (?:ready|available)\b|\bexplanation of benefits\b|\bbenefits statement\b/ },
    { id: "payments-receipts", label: "Payments, billing, and receipts", pattern: /\b(payment|paid|receipt|invoice|billing|bill due|transaction|charged|charge|purchase confirmation|order confirmation|subscription renewal|renewal receipt|bank statement|payment method)\b/ },
    { id: "health-portal", label: "Health portal notifications", pattern: /\b(?:new message|new notification) in your .{1,50}[\w.-]*(?:health|patient|medical)[\w.-]*.{0,20}\b(?:account|portal)\b|\bpatient portal\b/ },
    { id: "job-search", label: "Job applications and recruiting", pattern: /\b(?:thanks|thank you) for applying\b|\bapplication (?:update|status|received|for (?:the )?(?:role|position|job))\b|\binterview (?:availability|confirmation|with)\b|\bjob opportunity\b|\bsoftware engineer opportunity\b/ },
    { id: "calendar-invitations", label: "Calendar invitations and event updates", pattern: /\b(?:invitation|updated invitation|canceled event|cancelled event|event invitation|calendar invitation)\b/ },
    { id: "recurring-digests", label: "Recurring reports and digests", pattern: /\b(?:weekly|monthly|daily|quarterly) (?:recap|digest|summary|report|roundup)\b|\b(?:stats|statistics) for your\b|\byour (?:weekly|monthly) recap\b/ },
    { id: "account-changes", label: "Account changes and deletion notices", pattern: /\baccount deletion\b|\b(?:email|password|phone|username) address change\b|\b(?:your )?email address has changed\b|\baccount (?:created|activated|closed)\b/ },
    { id: "privacy-policy", label: "Privacy policy updates", pattern: /\b(privacy policy|privacy notice|data protection policy|personal data policy)\b/ },
    { id: "terms-updates", label: "Terms and conditions updates", pattern: /\b(terms (?:and|&) conditions|terms of (?:service|use)|conditions of use|user agreement)\b/ },
    { id: "promotions", label: "Promotions and marketing", pattern: /\b(unsubscribe|special offer|limited.time offer|sale ends|\b\d+% off\b|weekly newsletter|monthly newsletter)\b/ },
  ];

  let savedSelectors = loadSavedSelectors();

  function main() {
    GM_registerMenuCommand("Sample Gmail messages across pages", openSampler);
    GM_registerMenuCommand("Select all email presets on this page", selectAllPresets);
    GM_registerMenuCommand("Export cached email samples", exportSampleCache);
    GM_registerMenuCommand("Clear cached email samples", clearSampleCache);
    document.addEventListener("keydown", handleKeyboardShortcut, true);
    for (const selector of BUILT_IN_SELECTORS) {
      GM_registerMenuCommand(`Select: ${selector.label}`, () => selectMatches(selector));
    }
    new MutationObserver(injectSelectorMenu).observe(document.body, {
      childList: true,
      subtree: true,
    });
  }

  function getVisibleRows() {
    return [...document.querySelectorAll(ROW_SELECTOR)].filter(isVisible);
  }

  function getMessageData(row) {
    const sender = row.querySelector(SENDER_SELECTOR);
    const senderEmail = (sender?.getAttribute("email") ?? "").trim().toLowerCase();
    const senderName = (sender?.getAttribute("name") ?? sender?.textContent ?? "").trim();
    const subject = (row.querySelector(SUBJECT_SELECTOR)?.textContent ?? "").trim();
    const snippet = (row.querySelector(SNIPPET_SELECTOR)?.textContent ?? "").trim();
    return { senderEmail, senderName, subject, snippet };
  }

  function openSampler() {
    document.getElementById(PANEL_ID)?.remove();
    ensureStyles();

    const panel = document.createElement("section");
    panel.id = PANEL_ID;
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-label", "Gmail email sampler");

    const header = document.createElement("header");
    const heading = document.createElement("strong");
    heading.textContent = "Email sampler";
    const closeButton = document.createElement("button");
    closeButton.type = "button";
    closeButton.setAttribute("aria-label", "Close");
    closeButton.textContent = "×";
    closeButton.addEventListener("click", () => panel.remove());
    header.append(heading, closeButton);
    panel.append(header);

    const controls = document.createElement("div");
    controls.className = "ges-sample-controls";
    controls.append(
      makeButton("Select all presets (⌥⇧S)", selectAllPresets),
      makeButton("Sample 10 pages", () => samplePages(panel, 10)),
      makeButton("Sample 25 pages", () => samplePages(panel, 25)),
      makeButton("Sample 50 pages", () => samplePages(panel, 50)),
      makeButton("Scan all pages", () => scanAllPages(panel)),
      makeButton("Random 10 pages", () => sampleRandomPages(panel, 10)),
      makeButton("Random 25 pages", () => sampleRandomPages(panel, 25)),
      makeButton("Random 50 pages", () => sampleRandomPages(panel, 50)),
    );
    panel.append(controls);
    const cacheToggleLabel = document.createElement("label");
    cacheToggleLabel.className = "ges-cache-toggle";
    const cacheToggle = document.createElement("input");
    cacheToggle.type = "checkbox";
    cacheToggle.checked = GM_getValue(CACHE_ENABLED_KEY, false) === true;
    cacheToggle.addEventListener("change", () => GM_setValue(CACHE_ENABLED_KEY, cacheToggle.checked));
    cacheToggleLabel.append(cacheToggle, document.createTextNode(" Keep sampled subjects and senders in local Tampermonkey storage for export"));
    panel.append(cacheToggleLabel);
    const cacheActions = document.createElement("div");
    cacheActions.className = "ges-cache-actions";
    cacheActions.append(
      makeButton("Export cached data", exportSampleCache),
      makeButton("Clear cached data", clearSampleCache),
    );
    panel.append(cacheActions);
    const content = document.createElement("div");
    content.className = "ges-content";
    panel.append(content);
    const currentPageMessages = getVisibleRows().map(getMessageData);
    cacheSampleMessages(currentPageMessages);
    renderSample(panel, currentPageMessages, 1, "current page");
    document.body.append(panel);
  }

  function renderSample(panel, messages, pages, description) {
    const content = panel.querySelector(".ges-content");
    if (!content) return;
    content.replaceChildren();
    const intro = document.createElement("p");
    intro.textContent = `Sampled ${messages.length} visible messages from ${description} (${pages} page${pages === 1 ? "" : "s"}). Groups can combine different senders when their subjects describe the same kind of email.`;
    content.append(intro);
    const groups = groupMessages(messages);
    if (groups.length === 0) {
      const empty = document.createElement("p");
      empty.textContent = "No visible messages to sample. Open a Gmail message list and try again.";
      content.append(empty);
    } else {
      const list = document.createElement("div");
      list.className = "ges-groups";
      for (const group of groups) list.append(createGroupCard(group));
      content.append(list);
    }
    const footer = document.createElement("footer");
    footer.textContent = "Random sampling jumps to distinct page numbers across this Gmail view using its URL, then returns to where it started. Shortcuts: Alt+Shift+S selects all presets, Alt+Shift+D deletes already-selected messages, and Alt+Shift+N opens the next older page. Selectors only check messages; review before deleting.";
    content.append(footer);
  }

  async function sampleRandomPages(panel, requestedCount) {
    const pagination = getPaginationInfo();
    if (!pagination) {
      alert("Could not read Gmail's page range. Random sampling needs the visible 'start-end of total' count.");
      return;
    }
    const currentRoute = getCurrentRoute();
    const pageCount = Math.min(requestedCount, pagination.totalPages);
    const pages = chooseRandomPages(pagination.totalPages, pageCount);
    const description = `${pages.length} random page${pages.length === 1 ? "" : "s"} across ${pagination.totalPages} pages`;
    const buttons = panel.querySelectorAll(".ges-sample-controls button");
    buttons.forEach((button) => { button.disabled = true; });
    const content = panel.querySelector(".ges-content");
    const status = document.createElement("p");
    status.textContent = `Sampling ${description}… keep Gmail open.`;
    content.replaceChildren(status);

    const messages = [];
    let sampledPages = 0;
    try {
      for (const page of pages) {
        if (getCurrentRoute().page !== page || getCurrentRoute().base !== currentRoute.base) {
          const before = pageFingerprint();
          window.location.hash = hashForPage(currentRoute.base, page);
          if (!await waitForPageNumber(page, currentRoute.base, before)) {
            console.warn(LOG_PREFIX, `Gmail did not load page ${page}; ending random sample.`);
            break;
          }
        }
        const rows = getVisibleRows();
        if (rows.length === 0) break;
        messages.push(...rows.map(getMessageData));
        sampledPages++;
      }
    } finally {
      const route = getCurrentRoute();
      if (route.base !== currentRoute.base || route.page !== currentRoute.page) {
        const before = pageFingerprint();
        window.location.hash = currentRoute.hash;
        await waitForPageNumber(currentRoute.page, currentRoute.base, before);
      }
      buttons.forEach((button) => { button.disabled = false; });
      cacheSampleMessages(messages);
      renderSample(panel, messages, sampledPages, description);
    }
  }

  async function scanAllPages(panel) {
    const pagination = getPaginationInfo();
    if (!pagination) {
      alert("Could not read Gmail's page range. Scanning all pages needs the visible 'start-end of total' count.");
      return;
    }

    const startingRoute = getCurrentRoute();
    const controls = panel.querySelector(".ges-sample-controls");
    const buttons = [...controls.querySelectorAll("button")];
    buttons.forEach((button) => { button.disabled = true; });
    const content = panel.querySelector(".ges-content");
    const status = document.createElement("p");
    const messages = [];
    let cancelled = false;
    let complete = true;
    let pagesScanned = 0;
    const cancelButton = makeButton("Cancel scan", () => { cancelled = true; });
    controls.append(cancelButton);
    content.replaceChildren(status);

    try {
      for (let page = 1; page <= pagination.totalPages; page++) {
        if (cancelled) {
          complete = false;
          break;
        }
        status.textContent = `Scanning page ${page} of ${pagination.totalPages} · ${messages.length} messages collected…`;
        const currentRoute = getCurrentRoute();
        if (currentRoute.base !== startingRoute.base || currentRoute.page !== page) {
          const before = pageFingerprint();
          window.location.hash = hashForPage(startingRoute.base, page);
          if (!await waitForPageNumber(page, startingRoute.base, before)) {
            console.warn(LOG_PREFIX, `Gmail did not load page ${page}; stopping the full scan.`);
            complete = false;
            break;
          }
        }
        const rows = getVisibleRows();
        if (rows.length === 0) {
          console.warn(LOG_PREFIX, `Gmail page ${page} contained no visible message rows; stopping the full scan.`);
          complete = false;
          break;
        }
        messages.push(...rows.map(getMessageData));
        pagesScanned++;
      }
    } finally {
      const currentRoute = getCurrentRoute();
      if (currentRoute.base !== startingRoute.base || currentRoute.page !== startingRoute.page) {
        const before = pageFingerprint();
        window.location.hash = startingRoute.hash;
        await waitForPageNumber(startingRoute.page, startingRoute.base, before);
      }
      cancelButton.remove();
      buttons.forEach((button) => { button.disabled = false; });
      cacheSampleMessages(messages);
      const description = complete
        ? `all ${pagesScanned} pages`
        : `partial scan: ${pagesScanned} of ${pagination.totalPages} pages`;
      renderSample(panel, messages, pagesScanned, description);
    }
  }

  function chooseRandomPages(totalPages, count) {
    const pages = [...Array(totalPages).keys()].map((page) => page + 1);
    for (let index = pages.length - 1; index > 0; index--) {
      const swapIndex = Math.floor(Math.random() * (index + 1));
      [pages[index], pages[swapIndex]] = [pages[swapIndex], pages[index]];
    }
    return pages.slice(0, count).sort((a, b) => a - b);
  }

  function getPaginationInfo() {
    const text = document.body.innerText;
    const match = text.match(/\b([\d,]+)\s*[-–]\s*([\d,]+)\s+of\s+([\d,]+)\b/i);
    if (!match) return null;
    const [, startText, endText, totalText] = match;
    const start = Number(startText.replaceAll(",", ""));
    const end = Number(endText.replaceAll(",", ""));
    const total = Number(totalText.replaceAll(",", ""));
    const pageSize = end - start + 1;
    if (!Number.isFinite(total) || total < 1 || pageSize < 1) return null;
    return { totalPages: Math.ceil(total / pageSize), pageSize, total, start, end };
  }

  function getCurrentRoute() {
    const hash = window.location.hash.slice(1) || "inbox";
    const match = hash.match(/^(.*?)(?:\/p(\d+))?$/);
    return {
      hash,
      base: match?.[1] || "inbox",
      page: Number(match?.[2] ?? 1),
    };
  }

  function hashForPage(base, page) {
    return `#${base}${page === 1 ? "" : `/p${page}`}`;
  }

  async function waitForPageNumber(page, base, previousFingerprint) {
    for (let attempt = 0; attempt < 80; attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 150));
      const route = getCurrentRoute();
      const range = getPaginationInfo();
      const rangeMatches = range && Math.ceil(range.start / range.pageSize) === page;
      if (route.page === page && route.base === base &&
          (pageFingerprint() !== previousFingerprint || rangeMatches)) return true;
    }
    return false;
  }

  function handleKeyboardShortcut(event) {
    const target = event.target;
    const isEditing = target instanceof Element && (
      target.isContentEditable || target.matches("input, textarea, select")
    );
    if (!event.altKey || !event.shiftKey || event.ctrlKey || event.metaKey || isEditing || event.defaultPrevented) return;
    const actions = {
      KeyS: selectAllPresets,
      KeyD: deleteSelectedMessages,
      KeyN: goToNextPage,
    };
    const action = actions[event.code];
    if (!action) return;
    event.preventDefault();
    event.stopPropagation();
    action();
  }

  function deleteSelectedMessages() {
    const hasSelectedMessage = getVisibleRows().some((row) =>
      row.querySelector(CHECKBOX_SELECTOR)?.getAttribute("aria-checked") === "true",
    );
    if (!hasSelectedMessage) {
      console.info(LOG_PREFIX, "Delete shortcut ignored because no visible messages are selected.");
      return;
    }

    const deleteControl = [...document.querySelectorAll('button, [role="button"]')]
      .filter(isVisible)
      .find((control) => {
        const labels = [
          control.getAttribute("aria-label"),
          control.getAttribute("data-tooltip"),
          control.getAttribute("data-tooltip-label"),
          control.getAttribute("title"),
        ].filter(Boolean).map((label) => label.trim().toLowerCase());
        return labels.some((label) => label === "delete" || label.startsWith("delete "));
      });
    if (!deleteControl || isDisabled(deleteControl)) {
      console.warn(LOG_PREFIX, "Delete shortcut could not find an enabled Gmail Delete control.");
      return;
    }
    activateGmailControl(deleteControl);
  }

  async function goToNextPage() {
    const current = getCurrentRoute();
    const pagination = getPaginationInfo();
    const nextPage = current.page + 1;
    if (pagination && nextPage > pagination.totalPages) return;
    const before = pageFingerprint();
    window.location.hash = hashForPage(current.base, nextPage);
    if (!await waitForPageNumber(nextPage, current.base, before)) {
      console.warn(LOG_PREFIX, `Keyboard shortcut could not load Gmail page ${nextPage}.`);
    }
  }

  async function samplePages(panel, offsetsOrCount, description = `${offsetsOrCount} consecutive pages`) {
    const offsets = Array.isArray(offsetsOrCount)
      ? offsetsOrCount
      : [...Array(offsetsOrCount).keys()];
    const wantedOffsets = new Set(offsets);
    const finalOffset = Math.max(...offsets);
    const buttons = panel.querySelectorAll(".ges-sample-controls button");
    buttons.forEach((button) => { button.disabled = true; });
    const content = panel.querySelector(".ges-content");
    const status = document.createElement("p");
    status.textContent = `Sampling ${description}… keep Gmail open.`;
    content.replaceChildren(status);

    const messages = [];
    const startingRoute = getCurrentRoute();
    const startingFingerprint = pageFingerprint();
    let sampledPages = 0;
    try {
      for (let page = 0; page <= finalOffset; page++) {
        const rows = getVisibleRows();
        if (rows.length === 0) break;
        if (wantedOffsets.has(page)) {
          messages.push(...rows.map(getMessageData));
          sampledPages++;
        }
        if (page === finalOffset) break;
        const older = getPageButton("older");
        if (!older || isDisabled(older)) {
          if (sampledPages === 1) {
            console.warn(LOG_PREFIX, "Could not find an enabled, visible Gmail Older page button.");
          }
          break;
        }
        const before = pageFingerprint();
        activateGmailControl(older);
        if (!await waitForPageChange(before)) {
          console.warn(LOG_PREFIX, "Gmail did not change pages after activating its Older control; stopping the sample.", {
            ariaLabel: older.getAttribute("aria-label"),
            tooltip: older.getAttribute("data-tooltip"),
            title: older.getAttribute("title"),
            element: older,
          });
          break;
        }
      }
    } finally {
      const currentRoute = getCurrentRoute();
      if (currentRoute.base !== startingRoute.base || currentRoute.page !== startingRoute.page) {
        const before = pageFingerprint();
        window.location.hash = startingRoute.hash;
        await waitForPageNumber(startingRoute.page, startingRoute.base, before);
      }
      buttons.forEach((button) => { button.disabled = false; });
      cacheSampleMessages(messages);
      renderSample(panel, messages, sampledPages, description);
      if (startingFingerprint !== pageFingerprint()) {
        console.warn(LOG_PREFIX, "Gmail may not have returned to the starting page after sampling.");
      }
    }
  }

  function getPageButton(direction) {
    const labels = direction === "older" ? ["older", "next"] : ["newer", "previous"];
    const candidates = [...document.querySelectorAll('button, [role="button"], [aria-label], [data-tooltip], [title]')]
      .filter(isVisible);
    candidates.sort((left, right) => Number(isInteractive(right)) - Number(isInteractive(left)));
    return candidates.find((button) => {
      const labelsToCheck = [
        button.getAttribute("aria-label"),
        button.getAttribute("data-tooltip"),
        button.getAttribute("data-tooltip-label"),
        button.getAttribute("title"),
      ].filter(Boolean).map((label) => label.toLowerCase());
      return labelsToCheck.some((candidate) => labels.some((label) => candidate.includes(label)));
    });
  }

  function isInteractive(element) {
    return element.matches("button, [role='button']");
  }

  function activateGmailControl(element) {
    // Tampermonkey may run this in a different JS world from Gmail, so passing
    // its Window as UIEventInit.view can fail the browser's Window conversion.
    const options = { bubbles: true, cancelable: true };
    element.dispatchEvent(new MouseEvent("mousedown", options));
    element.dispatchEvent(new MouseEvent("mouseup", options));
    element.dispatchEvent(new MouseEvent("click", options));
  }

  function isDisabled(button) {
    return button.disabled || button.getAttribute("aria-disabled") === "true";
  }

  function pageFingerprint() {
    return getVisibleRows().map((row) => {
      const message = getMessageData(row);
      return `${message.senderEmail}\n${message.subject}`;
    }).join("\n");
  }

  async function waitForPageChange(previousFingerprint) {
    for (let attempt = 0; attempt < 40; attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 150));
      if (pageFingerprint() !== previousFingerprint) return true;
    }
    return false;
  }

  function groupMessages(messages) {
    const groups = new Map();
    const fuzzyGroups = [];
    for (const message of messages) {
      const category = classifyMessage(message);
      const tokens = subjectTokens(message.subject);
      if (!message.subject && !message.senderEmail) continue;
      let group;
      if (category) {
        const key = `category:${category.id}`;
        group = groups.get(key) ?? createGroup(category.label, category.id, "category", []);
        groups.set(key, group);
      } else {
        group = fuzzyGroups.find((candidate) => tokenSimilarity(candidate.tokens, tokens) >= 0.42);
        if (!group) {
          group = createGroup(truncate(normalizeSubject(message.subject) || "Other emails", 56), null, "fuzzy", tokens);
          fuzzyGroups.push(group);
        }
      }
      addToGroup(group, message);
    }
    return [...groups.values(), ...fuzzyGroups]
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
  }

  function createGroup(label, category, type, tokens) {
    return { label, category, type, tokens, examples: [], senders: new Set(), count: 0 };
  }

  function addToGroup(group, message) {
    group.count++;
    if (message.senderEmail) group.senders.add(message.senderEmail);
    const example = message.subject || message.snippet;
    if (example && group.examples.length < 3 && !group.examples.includes(example)) group.examples.push(example);
  }

  function classifyMessage(message) {
    const text = `${message.subject} ${message.snippet}`.toLowerCase();
    return TOPIC_RULES.find(({ pattern }) => pattern.test(text)) ?? null;
  }

  function subjectTokens(subject) {
    const ignored = new Set(["your", "you", "the", "for", "from", "with", "and", "this", "that", "has", "have", "was", "are", "our", "new", "update", "updated", "important", "please", "hi", "hello", "order", "confirmed", "confirmation", "notification", "reminder", "today", "tomorrow", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday", "january", "february", "march", "april", "june", "july", "august", "september", "october", "november", "december"]);
    return new Set(normalizeSubject(subject)
      .replace(/\{(?:date|time|commit|number)\}/g, " ")
      .split(/[^a-z0-9]+/)
      .filter((token) => token.length > 2 && !ignored.has(token) && !/^\d+$/.test(token)));
  }

  function tokenSimilarity(first, second) {
    if (first.size === 0 || second.size === 0) return 0;
    const intersection = [...first].filter((token) => second.has(token)).length;
    if (intersection === 0) return 0;
    // Let a short subject template match a longer variant, but require two
    // shared terms unless the subjects reduce to the same single token.
    if (Math.min(first.size, second.size) === 1) return first.size === second.size ? 1 : 0;
    const jaccard = intersection / (first.size + second.size - intersection);
    const containment = (intersection / Math.min(first.size, second.size)) * 0.72;
    return Math.max(jaccard, containment);
  }

  function createGroupCard(group) {
    const card = document.createElement("article");
    card.className = "ges-group";
    const title = document.createElement("strong");
    title.textContent = `${group.label} · ${group.count} message${group.count === 1 ? "" : "s"}`;
    const details = document.createElement("div");
    details.className = "ges-details";
    details.textContent = `${group.senders.size} sender${group.senders.size === 1 ? "" : "s"}`;
    const example = document.createElement("small");
    example.textContent = group.examples.join(" / ");
    card.append(title, details, example);

    const actions = document.createElement("div");
    actions.className = "ges-actions";
    const select = makeButton("Select group on this page", () => selectMatches(createGroupSelector(group)));
    actions.append(select);
    if (group.type === "category") {
      actions.append(makeButton("Save topic selector", () => saveSelector({
        id: `category-${group.category}`,
        label: group.label,
        type: "category",
        value: group.category,
      })));
    } else {
      actions.append(makeButton("Save fuzzy selector", () => saveSelector({
        id: `fuzzy-${slug(group.label)}`,
        label: `Similar to: ${group.label}`,
        type: "fuzzy",
        value: [...group.tokens].sort(),
      })));
    }
    card.append(actions);
    return card;
  }

  function createGroupSelector(group) {
    return {
      label: group.label,
      matches: group.type === "category"
        ? (row) => classifyMessage(getMessageData(row))?.id === group.category
        : (row) => tokenSimilarity(group.tokens, subjectTokens(getMessageData(row).subject)) >= 0.42,
    };
  }

  function saveSelector(selector) {
    const existing = savedSelectors.findIndex((item) => item.id === selector.id);
    let message = `Saved selector: ${selector.label}`;
    if (selector.type === "fuzzy") {
      const variants = existing >= 0 && savedSelectors[existing].type === "fuzzy"
        ? getFuzzyVariants(savedSelectors[existing].value)
        : [];
      const newPattern = [...new Set(selector.value)].sort();
      if (variants.some((pattern) => sameTokens([...pattern].sort(), newPattern))) {
        message = `That subject pattern is already saved in ${selector.label}`;
      } else {
        variants.push(newPattern);
        savedSelectors[existing >= 0 ? existing : savedSelectors.length] = {
          ...selector,
          value: variants,
        };
        message = `Added pattern ${variants.length} to ${selector.label}`;
      }
    } else if (existing >= 0) {
      savedSelectors[existing] = selector;
    } else {
      savedSelectors.push(selector);
    }
    GM_setValue(STORAGE_KEY, savedSelectors);
    alert(message);
    injectSelectorMenu();
  }

  function getFuzzyVariants(value) {
    if (!Array.isArray(value)) return [];
    return value.length > 0 && value.every((token) => typeof token === "string")
      ? [value]
      : value.filter((variant) => Array.isArray(variant) && variant.every((token) => typeof token === "string"));
  }

  function sameTokens(first, second) {
    return first.length === second.length && first.every((token, index) => token === second[index]);
  }

  function loadSavedSelectors() {
    const value = GM_getValue(STORAGE_KEY, []);
    return Array.isArray(value) ? value.filter((item) =>
      item && typeof item.id === "string" && typeof item.label === "string" && (
        (["sender", "subject", "category"].includes(item.type) && typeof item.value === "string") ||
        (item.type === "fuzzy" && getFuzzyVariants(item.value).length > 0)
      ),
    ) : [];
  }

  function cacheSampleMessages(messages) {
    if (GM_getValue(CACHE_ENABLED_KEY, false) !== true || messages.length === 0) return;
    const previous = GM_getValue(SAMPLE_CACHE_KEY, []);
    const cache = Array.isArray(previous) ? previous : [];
    const entries = new Map(cache.map((item) => [cacheKey(item), item]));
    for (const message of messages) {
      const item = {
        senderEmail: message.senderEmail.slice(0, 254),
        senderName: message.senderName.slice(0, 100),
        subject: message.subject.slice(0, 250),
      };
      if (item.subject === "") continue;
      const key = cacheKey(item);
      if (!entries.has(key)) entries.set(key, item);
    }
    const cached = [...entries.values()].slice(-MAX_CACHED_MESSAGES);
    GM_setValue(SAMPLE_CACHE_KEY, cached);
  }

  function cacheKey(item) {
    return `${item.senderEmail}\n${item.senderName}\n${item.subject}`.toLowerCase();
  }

  function exportSampleCache() {
    const cached = GM_getValue(SAMPLE_CACHE_KEY, []);
    if (!Array.isArray(cached) || cached.length === 0) {
      alert("There are no cached samples to export. Enable local caching in the sampler and run a sample first.");
      return;
    }
    const messages = cached.map((item) => ({
      senderEmail: item.senderEmail,
      senderName: item.senderName,
      subject: item.subject,
      snippet: "",
    }));
    const groups = groupMessages(messages).map((group) => ({
      label: group.label,
      count: group.count,
      senderCount: group.senders.size,
      examples: group.examples,
    }));
    const payload = {
      generatedAt: new Date().toISOString(),
      cachedUniqueMessages: cached.length,
      instructions: "Suggest cross-sender categories for these email records using only sender and subject. Return concise categories with include phrases, exclude phrases, and a few matching examples. Separate sign-in codes, account security, payroll, payments/receipts, shipping, policy updates, and marketing when the data supports them. Do not infer or perform email actions.",
      currentGroups: groups,
      messages: cached,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `gmail-email-samples-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function clearSampleCache() {
    GM_setValue(SAMPLE_CACHE_KEY, []);
    alert("Cleared cached email samples from Tampermonkey storage.");
  }

  function selectMatches(selector) {
    let candidates = 0;
    let selected = 0;
    for (const row of getVisibleRows()) {
      if (!selector.matches(row)) continue;
      candidates++;
      if (selectRow(row)) selected++;
    }
    console.info(LOG_PREFIX, `Selected ${selected} of ${candidates} ${selector.label} messages`);
  }

  function selectAllPresets() {
    const selectors = getAllSelectors();
    selectMatches({
      label: "all preset matches",
      matches: (row) => selectors.some((selector) => selector.matches(row)),
    });
  }

  function selectRow(row) {
    const checkbox = row.querySelector(CHECKBOX_SELECTOR);
    if (!checkbox) return false;
    if (checkbox.getAttribute("aria-checked") !== "true") checkbox.click();
    return checkbox.getAttribute("aria-checked") === "true";
  }

  function injectSelectorMenu() {
    const anchor = document.querySelector(SELECT_MENU_ANCHOR);
    if (!anchor) return;
    const all = [
      {
        id: "all-presets",
        label: "Select all email presets",
        matches: (row) => getAllSelectors().some((selector) => selector.matches(row)),
      },
      ...getAllSelectors(),
    ];
    let previous = anchor;
    for (const selector of all) {
      const id = `${MENU_ITEM_ID}-${slug(selector.id)}`;
      if (document.getElementById(id)) continue;
      const menuItem = anchor.cloneNode(true);
      menuItem.id = id;
      menuItem.removeAttribute("selector");
      setMenuLabel(menuItem, selector.label);
      menuItem.addEventListener("mouseup", (event) => {
        event.stopPropagation();
        closeMenus();
        selectMatches(selector);
      });
      previous.after(menuItem);
      previous = menuItem;
    }
  }

  function getAllSelectors() {
    return [
      ...BUILT_IN_SELECTORS,
      ...savedSelectors.map((saved) => ({
        id: saved.id,
        ...saved,
        matches: (row) => {
          const message = getMessageData(row);
          if (saved.type === "sender") return message.senderEmail === saved.value;
          if (saved.type === "category") return classifyMessage(message)?.id === saved.value;
          if (saved.type === "fuzzy") {
            const tokens = subjectTokens(message.subject);
            return getFuzzyVariants(saved.value)
              .some((pattern) => tokenSimilarity(new Set(pattern), tokens) >= 0.42);
          }
          return normalizeSubject(message.subject) === saved.value;
        },
      })),
    ];
  }

  function isGitHubWorkflowFailure(row) {
    const sender = row.querySelector('[email$="@github.com"]');
    const subject = row.querySelector(SUBJECT_SELECTOR)?.textContent ?? "";
    return Boolean(sender) && /\[[\w.-]+\/[\w.-]+\]\s+(?:PR )?run failed:/i.test(subject);
  }

  function isGitHubLinearBot(row) {
    return row.querySelector('[email$="@github.com"][name="linear[bot]"]') !== null;
  }

  function normalizeSubject(subject) {
    return subject
      .replace(/^\s*(?:re|fw|fwd):\s*/i, "")
      .replace(/\b\d{4}-\d{2}-\d{2}\b/g, "{date}")
      .replace(/\b(?:#\s*)?\d{4,}\b/g, "{number}")
      .replace(/\b\d{1,2}:\d{2}(?::\d{2})?\b/g, "{time}")
      .replace(/\b[0-9a-f]{7,40}\b/gi, "{commit}")
      .replace(/\s+/g, " ")
      .trim()
      .toLowerCase();
  }

  function makeButton(label, onClick) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = label;
    button.addEventListener("click", onClick);
    return button;
  }

  function ensureStyles() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement("style");
    style.id = STYLE_ID;
    style.textContent = `
      #${PANEL_ID}{position:fixed;z-index:2147483647;right:24px;top:72px;width:min(520px,calc(100vw - 32px));max-height:calc(100vh - 96px);overflow:auto;background:#fff;color:#202124;border:1px solid #dadce0;border-radius:10px;box-shadow:0 6px 24px #0004;font:14px/1.45 Arial,sans-serif;padding:16px}
      #${PANEL_ID} header{display:flex;align-items:center;justify-content:space-between;font-size:18px}
      #${PANEL_ID} header button{font-size:22px;border:0;background:none;cursor:pointer}
      #${PANEL_ID} footer{border-top:1px solid #eee;margin-top:12px;padding-top:10px;color:#5f6368;font-size:12px}
      #${PANEL_ID} .ges-groups{display:grid;gap:8px}
      #${PANEL_ID} .ges-sample-controls{display:flex;flex-wrap:wrap;gap:8px;margin:12px 0}
      #${PANEL_ID} .ges-sample-controls button{cursor:pointer}
      #${PANEL_ID} .ges-cache-toggle{display:flex;align-items:center;gap:6px;color:#5f6368;font-size:12px}
      #${PANEL_ID} .ges-cache-actions{display:flex;gap:8px;margin:8px 0}
      #${PANEL_ID} .ges-cache-actions button{cursor:pointer}
      #${PANEL_ID} .ges-group{border:1px solid #dadce0;border-radius:8px;padding:10px}
      #${PANEL_ID} .ges-details{overflow-wrap:anywhere;color:#5f6368;margin:3px 0}
      #${PANEL_ID} small{display:block;color:#80868b;overflow-wrap:anywhere}
      #${PANEL_ID} .ges-actions{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}
      #${PANEL_ID} .ges-actions button{cursor:pointer;border:1px solid #dadce0;border-radius:5px;background:#f8f9fa;padding:5px 8px}
    `;
    document.head.append(style);
  }

  function setMenuLabel(element, label) {
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (node.nodeValue.trim()) { node.nodeValue = label; return; }
    }
    element.textContent = label;
  }

  function closeMenus() {
    document.body.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true }));
  }

  function isVisible(element) { return element.getClientRects().length > 0; }
  function slug(value) { return value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 72); }
  function truncate(value, length) { return value.length > length ? `${value.slice(0, length - 1)}…` : value; }

  main();
})();
