// FieldOps Agentic Desk page controller.
// Exports App (and App.page) so both the page's own UI controls and site-actions.js
// share one state object and one validation rule set.
import { STANDARDS_CATALOG, StandardsEngine } from "./standards.js";

const VALID_CATEGORIES = STANDARDS_CATALOG.workOrderCategories.map((c) => c.id);
const VALID_PRIORITIES = STANDARDS_CATALOG.workOrderPriorities;
const VALID_ISOLATION_MODES = STANDARDS_CATALOG.isolationModes.map((m) => m.id);

const ISOLATION_LABELS = Object.fromEntries(
  STANDARDS_CATALOG.isolationModes.map((m) => [m.id, m.label]),
);

/**
 * Main page controller class for FieldOps Agentic Desk.
 */
export class App {
  /**
   * Clock hook so tests can pin the date deterministically.
   */
  static now = () => new Date();

  static VALID_CATEGORIES = VALID_CATEGORIES;
  static VALID_PRIORITIES = VALID_PRIORITIES;
  static VALID_ISOLATION_MODES = VALID_ISOLATION_MODES;

  /**
   * Return current date and time strings in machine and human formats.
   */
  static today() {
    const d = App.now();
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    const hh = String(d.getHours()).padStart(2, "0");
    const min = String(d.getMinutes()).padStart(2, "0");
    const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    return {
      isoDate: `${yyyy}-${mm}-${dd}`,
      displayDate: `${days[d.getDay()]}, ${months[d.getMonth()]} ${d.getDate()}, ${yyyy}`,
      timeLocal: `${hh}:${min}`,
      isoTimestamp: d.toISOString(),
    };
  }

  /**
   * Extract public page facts directly from an HTML document (live page or DOMParser doc).
   */
  static factsIn(doc) {
    const readText = (selector) => {
      const el = doc.querySelector(selector);
      return el ? String(el.textContent || "").trim().replace(/\s+/g, " ") : "";
    };
    return {
      standardsSummary: readText("#desk-standards-note"),
      scopeAndLimitations: readText("#desk-scope-note"),
      privacyNotice: readText("#desk-privacy-note"),
    };
  }

  /**
   * Render an issued work order as a clean Markdown checklist document.
   */
  static formatWorkOrderMarkdown(wo) {
    const lines = [
      `# Field Maintenance Work Order: ${wo.workOrderId}`,
      "",
      `- **Issued:** ${wo.issuedAt} (${wo.issuedDateDisplay})`,
      `- **Assigned Technician:** ${wo.technician}`,
      `- **Plant Area / Unit:** ${wo.area}`,
      `- **Isolation / Safety Mode:** ${wo.isolationLabel} (\`${wo.isolationMode}\`)`,
      `- **Task Count:** ${wo.items.length}`,
    ];
    if (wo.notes) {
      lines.push(`- **Field Notes:** ${wo.notes}`);
    }
    lines.push("", "## Checklist Tasks", "");
    wo.items.forEach((item, index) => {
      const refPart = item.standardRef ? ` [${item.standardRef}]` : "";
      lines.push(`${index + 1}. **[${item.priority}] \`${item.tag}\` (${item.category})${refPart}** — ${item.summary}`);
    });
    lines.push(
      "",
      "## Pre-Work Safety Verification (Public Standards Checklist)",
      "- [ ] Confirm plant permit-to-work and energy isolation state matches declared isolation mode.",
      "- [ ] Verify calibrated test equipment traceability before opening loop or sensor circuit.",
      "- [ ] Record as-found and as-left values and verify alarm return-to-normal (ISA-18.2).",
    );
    return lines.join("\n");
  }

  constructor() {
    this.cart = [];
    this.cartVersion = 0;
    this.nextItemSeq = 1;
    this.issuedCount = 0;
    this.latestWorkOrder = null;
    this.lastLoopResult = null;
    this.lastSensorResult = null;
    this.lastValveResult = null;
    this.lastVotingResult = null;

    this.cacheElements();
    this.bindEvents();
    this.runInitialExamples();
    this.renderCart();
  }

  cacheElements() {
    const q = (id) => document.querySelector(`#${id}`);
    this.els = {
      themeToggle: q("theme-toggle"),
      loopForm: q("loop-form"),
      loopLrv: q("loop-lrv"),
      loopUrv: q("loop-urv"),
      loopUnit: q("loop-unit"),
      loopMa: q("loop-ma"),
      loopPv: q("loop-pv"),
      loopSupply: q("loop-supply"),
      loopLoad: q("loop-load"),
      loopMinV: q("loop-minv"),
      loopError: q("loop-error"),
      loopResult: q("loop-result"),
      loopPill: q("loop-status-pill"),
      loopMeterFill: q("loop-meter-fill"),
      loopToWo: q("loop-to-wo"),

      sensorForm: q("sensor-form"),
      sensorType: q("sensor-type"),
      sensorTemp: q("sensor-temp"),
      sensorSignal: q("sensor-signal"),
      sensorError: q("sensor-error"),
      sensorResult: q("sensor-result"),
      sensorPill: q("sensor-status-pill"),
      sensorToWo: q("sensor-to-wo"),

      valveForm: q("valve-form"),
      valveFlow: q("valve-flow"),
      valveP1: q("valve-p1"),
      valveP2: q("valve-p2"),
      valveSg: q("valve-sg"),
      valvePv: q("valve-pv"),
      valveFl: q("valve-fl"),
      valveError: q("valve-error"),
      valveResult: q("valve-result"),

      votingForm: q("voting-form"),
      voteChA: q("vote-cha"),
      voteChB: q("vote-chb"),
      voteChC: q("vote-chc"),
      votingError: q("voting-error"),
      votingResult: q("voting-result"),
      votingToWo: q("voting-to-wo"),
      vvPill: q("vv-status-pill"),

      woAddForm: q("wo-add-form"),
      woTag: q("wo-tag"),
      woCategory: q("wo-category"),
      woPriority: q("wo-priority"),
      woSummary: q("wo-summary"),
      woStdRef: q("wo-stdref"),
      woClearBtn: q("wo-clear-btn"),
      woCartList: q("wo-cart-list"),
      woCountBadge: q("wo-count-badge"),
      woVersionBadge: q("wo-version-badge"),

      woIssueForm: q("wo-issue-form"),
      woTechnician: q("wo-technician"),
      woArea: q("wo-area"),
      woIsolation: q("wo-isolation"),
      woNotes: q("wo-notes"),
      woError: q("wo-error"),
      woReceipt: q("wo-receipt"),
      woReceiptTitle: q("wo-receipt-title"),
      woReceiptId: q("wo-receipt-id"),
      woReceiptBody: q("wo-receipt-body"),
      woDownloadJson: q("wo-download-json"),
      woDownloadMd: q("wo-download-md"),
    };
  }

  bindEvents() {
    if (this.els.themeToggle) {
      this.els.themeToggle.addEventListener("click", () => this.toggleTheme());
    }
    if (this.els.loopForm) {
      this.els.loopForm.addEventListener("submit", (e) => {
        e.preventDefault();
        this.handleLoopSubmit();
      });
    }
    if (this.els.loopToWo) {
      this.els.loopToWo.addEventListener("click", () => this.pushLoopFindingToCart());
    }
    if (this.els.sensorForm) {
      this.els.sensorForm.addEventListener("submit", (e) => {
        e.preventDefault();
        this.handleSensorSubmit();
      });
    }
    if (this.els.sensorToWo) {
      this.els.sensorToWo.addEventListener("click", () => this.pushSensorFindingToCart());
    }
    if (this.els.valveForm) {
      this.els.valveForm.addEventListener("submit", (e) => {
        e.preventDefault();
        this.handleValveSubmit();
      });
    }
    if (this.els.votingForm) {
      this.els.votingForm.addEventListener("submit", (e) => {
        e.preventDefault();
        this.handleVotingSubmit();
      });
    }
    if (this.els.votingToWo) {
      this.els.votingToWo.addEventListener("click", () => this.pushVotingFindingToCart());
    }
    if (this.els.woAddForm) {
      this.els.woAddForm.addEventListener("submit", (e) => {
        e.preventDefault();
        this.handleWoAddSubmit();
      });
    }
    if (this.els.woClearBtn) {
      this.els.woClearBtn.addEventListener("click", () => {
        this.clearWorkOrder();
      });
    }
    if (this.els.woIssueForm) {
      this.els.woIssueForm.addEventListener("submit", (e) => {
        e.preventDefault();
        this.handleWoIssueSubmit();
      });
    }
    if (this.els.woDownloadJson) {
      this.els.woDownloadJson.addEventListener("click", () => this.downloadLatestWorkOrder("json"));
    }
    if (this.els.woDownloadMd) {
      this.els.woDownloadMd.addEventListener("click", () => this.downloadLatestWorkOrder("md"));
    }
  }

  toggleTheme() {
    const root = document.documentElement;
    if (!root) {
      return;
    }
    const current = root.getAttribute("data-theme") || "dark";
    const next = current === "dark" ? "light" : "dark";
    root.setAttribute("data-theme", next);
    if (this.els.themeToggle) {
      this.els.themeToggle.textContent = next === "dark" ? "Light Mode" : "Dark Mode";
    }
  }

  runInitialExamples() {
    this.lastLoopResult = StandardsEngine.diagnoseLoop({
      lrv: 0, urv: 100, unit: "bar", measuredMa: 12.0, supplyV: 24, loadOhm: 250, minTransmitterV: 12,
    });
    this.renderLoopResult(this.lastLoopResult);

    this.lastSensorResult = StandardsEngine.lookupSensorStandard({
      sensorType: "PT100", temperatureC: 100, measuredSignal: 138.85,
    });
    this.renderSensorResult(this.lastSensorResult);

    this.lastValveResult = StandardsEngine.sizeLiquidValve({
      flowM3h: 45, p1Bar: 10, p2Bar: 6, specificGravity: 1.0, vaporPressureBar: 0.023, flFactor: 0.90,
    });
    this.renderValveResult(this.lastValveResult);

    this.lastVotingResult = StandardsEngine.simulateVoting2oo3({
      chA: "normal", chB: "normal", chC: "fault_bad",
    });
    this.renderVotingResult(this.lastVotingResult);

    // Seed one sample public-standard draft item so visitors can test work-order review immediately
    // (can be dropped or cleared at any time; initial cartVersion stays 0).
    this.cart = [{
      itemId: `TASK-${String(this.nextItemSeq).padStart(3, "0")}`,
      tag: "PT-101",
      category: "loop-check",
      priority: "P2-Urgent",
      summary: "Sample draft task: verify 4-20 mA NAMUR NE43 span and 24 V DC headroom (250 ohm load).",
      standardRef: "NAMUR NE43",
    }];
    this.nextItemSeq += 1;
  }

  showError(el, message) {
    if (!el) {
      return;
    }
    if (message) {
      el.textContent = message;
      el.hidden = false;
    } else {
      el.textContent = "";
      el.hidden = true;
    }
  }

  // ---- Pure read-only calculators (used by site-actions.js without mutating page state) ----

  calculateLoop(args) {
    return StandardsEngine.diagnoseLoop(args);
  }

  lookupSensor(args) {
    return StandardsEngine.lookupSensorStandard(args);
  }

  evaluateValveOrVoting(args) {
    return StandardsEngine.evaluateValveAndVoting(args);
  }

  // ---- Interactive UI form handlers ----

  handleLoopSubmit() {
    const res = StandardsEngine.diagnoseLoop({
      lrv: this.els.loopLrv?.value,
      urv: this.els.loopUrv?.value,
      unit: this.els.loopUnit?.value,
      measuredMa: this.els.loopMa?.value,
      targetPv: this.els.loopPv?.value,
      supplyV: this.els.loopSupply?.value,
      loadOhm: this.els.loopLoad?.value,
      minTransmitterV: this.els.loopMinV?.value,
    });
    if (!res.ok) {
      this.showError(this.els.loopError, res.reason);
      return;
    }
    this.showError(this.els.loopError, "");
    this.lastLoopResult = res;
    this.renderLoopResult(res);
  }

  renderLoopResult(res) {
    if (!res || !res.ok || !this.els.loopResult) {
      return;
    }
    const pctClamped = Math.max(0, Math.min(100, (res.currentMa / 22) * 100));
    if (this.els.loopMeterFill) {
      this.els.loopMeterFill.style.width = `${pctClamped}%`;
      this.els.loopMeterFill.className = res.namur.severity === "CRITICAL"
        ? "meter-fill meter-crit"
        : res.namur.severity === "WARNING"
          ? "meter-fill meter-warn"
          : "meter-fill";
    }
    if (this.els.loopPill) {
      this.els.loopPill.textContent = res.namur.code;
      this.els.loopPill.className = res.namur.severity === "CRITICAL"
        ? "pill pill-crit"
        : res.namur.severity === "WARNING" || res.namur.severity === "ADVISORY"
          ? "pill pill-warn"
          : "pill pill-ok";
    }
    this.renderMetrics(this.els.loopResult, [
      ["Signal Current", `${res.currentMa} mA`],
      ["Scaled Process Value", res.pvFormatted],
      ["Loop Drop @ " + res.loopPower.checkCurrentMa + " mA", `${res.loopPower.loopDropV} V (Max ${res.loopPower.maxAllowedLoadOhm} Ω)`],
      ["Tx Headroom", `${res.loopPower.availableTransmitterV} V (${res.loopPower.status})`],
    ], `${res.namur.explanation} ${res.namur.recommendedAction}`);
  }

  pushLoopFindingToCart() {
    if (!this.lastLoopResult || !this.lastLoopResult.ok) {
      return;
    }
    const r = this.lastLoopResult;
    const priority = r.namur.severity === "CRITICAL" ? "P1-Safety" : r.namur.severity === "WARNING" ? "P2-Urgent" : "P3-Routine";
    this.addWorkOrderItem({
      tag: "LOOP-CHECK-01",
      category: "loop-check",
      priority,
      summary: `${r.currentMa} mA (${r.pvFormatted}) — ${r.namur.code}; ${r.namur.recommendedAction}`,
      standardRef: "NAMUR NE43",
    });
  }

  handleSensorSubmit() {
    const res = StandardsEngine.lookupSensorStandard({
      sensorType: this.els.sensorType?.value,
      temperatureC: this.els.sensorTemp?.value,
      measuredSignal: this.els.sensorSignal?.value,
    });
    if (!res.ok) {
      this.showError(this.els.sensorError, res.reason);
      return;
    }
    this.showError(this.els.sensorError, "");
    this.lastSensorResult = res;
    this.renderSensorResult(res);
  }

  renderSensorResult(res) {
    if (!res || !res.ok || !this.els.sensorResult) {
      return;
    }
    const metrics = [
      ["Standard", res.standard],
      ["Expected Signal", res.expectedSignal !== null ? `${res.expectedSignal} ${res.signalUnit}` : "—"],
      ["Implied Temp", res.impliedTemperatureC !== null ? `${res.impliedTemperatureC} °C` : `${res.temperatureC} °C`],
    ];
    let note = "";
    let pillText = "Verified";
    let pillClass = "pill pill-ok";
    if (res.sensorType === "PT100") {
      metrics.push(["IEC 60751 Limits", `AA ±${res.tolerancesC.classAA} / A ±${res.tolerancesC.classA} / B ±${res.tolerancesC.classB} °C`]);
    } else {
      metrics.push(["IEC 60584 Limits", `Class 1 ±${res.tolerancesC.class1} / Class 2 ±${res.tolerancesC.class2} °C`]);
    }
    if (res.drift) {
      pillText = res.drift.verdict;
      if (res.drift.verdict === "OUT_OF_TOLERANCE") {
        pillClass = "pill pill-crit";
      } else if (res.drift.verdict.includes("ONLY")) {
        pillClass = "pill pill-warn";
      }
      note = `Measured ${res.measuredSignal} ${res.signalUnit} vs expected ${res.expectedSignal} ${res.signalUnit}: drift = ${res.drift.driftC >= 0 ? "+" : ""}${res.drift.driftC} °C (${res.drift.verdict}).`;
    } else {
      note = "Provide both Reference Temp and Measured Signal to evaluate IEC tolerance class drift.";
    }
    if (this.els.sensorPill) {
      this.els.sensorPill.textContent = pillText;
      this.els.sensorPill.className = pillClass;
    }
    this.renderMetrics(this.els.sensorResult, metrics, note);
  }

  pushSensorFindingToCart() {
    if (!this.lastSensorResult || !this.lastSensorResult.ok) {
      return;
    }
    const r = this.lastSensorResult;
    const isFail = r.drift && r.drift.verdict === "OUT_OF_TOLERANCE";
    const summary = r.drift
      ? `${r.sensorType} drift check at ${r.temperatureC} °C: measured ${r.measuredSignal} ${r.signalUnit} (drift ${r.drift.driftC} °C, ${r.drift.verdict}).`
      : `${r.sensorType} reference check: ${r.temperatureC ?? r.impliedTemperatureC} °C <-> ${r.expectedSignal ?? r.measuredSignal} ${r.signalUnit}.`;
    this.addWorkOrderItem({
      tag: `${r.sensorType}-CAL-01`,
      category: "sensor-cal",
      priority: isFail ? "P2-Urgent" : "P3-Routine",
      summary,
      standardRef: r.standard,
    });
  }

  handleValveSubmit() {
    const res = StandardsEngine.sizeLiquidValve({
      flowM3h: this.els.valveFlow?.value,
      p1Bar: this.els.valveP1?.value,
      p2Bar: this.els.valveP2?.value,
      specificGravity: this.els.valveSg?.value,
      vaporPressureBar: this.els.valvePv?.value,
      flFactor: this.els.valveFl?.value,
    });
    if (!res.ok) {
      this.showError(this.els.valveError, res.reason);
      return;
    }
    this.showError(this.els.valveError, "");
    this.lastValveResult = res;
    this.renderValveResult(res);
  }

  renderValveResult(res) {
    if (!res || !res.ok || !this.els.valveResult) {
      return;
    }
    if (this.els.vvPill) {
      this.els.vvPill.textContent = res.flowRegime;
      this.els.vvPill.className = res.flashingRisk ? "pill pill-crit" : res.isChoked ? "pill pill-warn" : "pill pill-ok";
    }
    this.renderMetrics(this.els.valveResult, [
      ["Required Cv / Kv", `Cv ${res.cvRequired} / Kv ${res.kvRequired}`],
      ["Recommended Rated Cv", `${res.recommendedRatedCv} (1.3× margin)`],
      ["ΔP vs Choked ΔPmax", `${res.deltaPBar} bar vs ${res.deltaPMaxBar} bar`],
      ["Flow Regime", res.flowRegime],
    ], res.advisory);
  }

  handleVotingSubmit() {
    const res = StandardsEngine.simulateVoting2oo3({
      chA: this.els.voteChA?.value,
      chB: this.els.voteChB?.value,
      chC: this.els.voteChC?.value,
    });
    if (!res.ok) {
      this.showError(this.els.votingError, res.reason);
      return;
    }
    this.showError(this.els.votingError, "");
    this.lastVotingResult = res;
    this.renderVotingResult(res);
  }

  renderVotingResult(res) {
    if (!res || !res.ok || !this.els.votingResult) {
      return;
    }
    if (this.els.vvPill) {
      this.els.vvPill.textContent = `Fail-Safe: ${res.failSafeTripOutput}`;
      this.els.vvPill.className = res.isa182AlarmPriority === "CRITICAL"
        ? "pill pill-crit"
        : res.isa182AlarmPriority === "HIGH"
          ? "pill pill-warn"
          : "pill pill-ok";
    }
    this.renderMetrics(this.els.votingResult, [
      ["Effective Architecture", res.effectiveArchitecture],
      ["Fail-Safe / Avail Output", `${res.failSafeTripOutput} / ${res.availabilityTripOutput}`],
      ["Active Channels", `${res.activeChannels} / 3 (Fault: ${res.counts.fault_bad}, Bypass: ${res.counts.bypassed})`],
      ["ISA-18.2 Alarm Priority", res.isa182AlarmPriority],
    ], res.summary);
  }

  pushVotingFindingToCart() {
    if (!this.lastVotingResult || !this.lastVotingResult.ok) {
      return;
    }
    const r = this.lastVotingResult;
    this.addWorkOrderItem({
      tag: "SIF-2OO3-LOOP",
      category: "voting-sil",
      priority: r.isa182AlarmPriority === "CRITICAL" ? "P1-Safety" : "P2-Urgent",
      summary: `Ch A=${r.channels.chA}, B=${r.channels.chB}, C=${r.channels.chC} -> ${r.effectiveArchitecture} (Fail-Safe: ${r.failSafeTripOutput}).`,
      standardRef: "IEC 61508 / IEC 61511",
    });
  }

  renderMetrics(container, pairs, noteText) {
    container.textContent = "";
    const grid = document.createElement("div");
    grid.className = "result-grid";
    for (const [label, value] of pairs) {
      const cell = document.createElement("div");
      const lbl = document.createElement("span");
      lbl.className = "metric-label";
      lbl.textContent = label;
      const val = document.createElement("span");
      val.className = "metric-value";
      val.textContent = value;
      cell.append(lbl, val);
      grid.append(cell);
    }
    container.append(grid);
    if (noteText) {
      const note = document.createElement("p");
      note.className = "result-note";
      note.textContent = noteText;
      container.append(note);
    }
  }

  // ---- Work Order Cart Operations (shared by page buttons AND site-actions.js) ----

  cartSnapshot() {
    return {
      version: this.cartVersion,
      itemCount: this.cart.length,
      items: this.cart.map((item) => ({ ...item })),
    };
  }

  /**
   * Read full desk state (standards reference, current cart with version, latest work order, clock, page facts).
   */
  getState() {
    return {
      today: App.today(),
      standards: STANDARDS_CATALOG,
      pageFacts: App.factsIn(document),
      latestDiagnostics: {
        loop: this.lastLoopResult ? { ...this.lastLoopResult } : null,
        sensor: this.lastSensorResult ? { ...this.lastSensorResult } : null,
        valve: this.lastValveResult ? { ...this.lastValveResult } : null,
        voting: this.lastVotingResult ? { ...this.lastVotingResult } : null,
      },
      cart: this.cartSnapshot(),
      latestWorkOrder: this.latestWorkOrder ? {
        ...this.latestWorkOrder,
        items: this.latestWorkOrder.items.map((item) => ({ ...item })),
      } : null,
    };
  }

  /**
   * Add a diagnostic task to the visible Work Order Checklist cart.
   * Refuses bad input by returning {ok: false, reason, field} without mutating state.
   */
  addWorkOrderItem(args = {}) {
    const tag = String(args.tag ?? "").trim();
    const category = String(args.category ?? "").trim();
    const priority = String(args.priority ?? "").trim();
    const summary = String(args.summary ?? "").trim();
    const standardRef = args.standardRef !== undefined && args.standardRef !== null
      ? String(args.standardRef).trim()
      : "";

    if (!tag || tag.length > 40) {
      return { ok: false, field: "tag", reason: "Instrument tag is required (1 to 40 characters)." };
    }
    if (!VALID_CATEGORIES.includes(category)) {
      return { ok: false, field: "category", reason: `Category must be one of: ${VALID_CATEGORIES.join(", ")}.` };
    }
    if (!VALID_PRIORITIES.includes(priority)) {
      return { ok: false, field: "priority", reason: `Priority must be one of: ${VALID_PRIORITIES.join(", ")}.` };
    }
    if (!summary || summary.length > 240) {
      return { ok: false, field: "summary", reason: "Diagnostic summary is required (1 to 240 characters)." };
    }
    if (standardRef.length > 60) {
      return { ok: false, field: "standardRef", reason: "Standard reference must be at most 60 characters." };
    }
    if (this.cart.length >= 25) {
      return { ok: false, field: "tag", reason: "Work order draft cart is full (maximum 25 tasks)." };
    }

    const item = {
      itemId: `TASK-${String(this.nextItemSeq).padStart(3, "0")}`,
      tag,
      category,
      priority,
      summary,
      standardRef,
    };
    this.nextItemSeq += 1;
    this.cart.push(item);
    this.cartVersion += 1;
    this.showError(this.els.woError, "");
    this.renderCart();

    return {
      ok: true,
      added: { ...item },
      cart: this.cartSnapshot(),
    };
  }

  /**
   * Remove a single draft item by itemId (used by the page's per-row button).
   */
  removeDraftItem(itemId) {
    const idx = this.cart.findIndex((i) => i.itemId === itemId);
    if (idx === -1) {
      return { ok: false, field: "itemId", reason: `Draft task ${itemId} not found.` };
    }
    this.cart.splice(idx, 1);
    this.cartVersion += 1;
    this.showError(this.els.woError, "");
    this.renderCart();
    return { ok: true, cart: this.cartSnapshot() };
  }

  /**
   * Clear all items from the draft Work Order Checklist cart.
   */
  clearWorkOrder() {
    const clearedCount = this.cart.length;
    this.cart = [];
    this.cartVersion += 1;
    this.showError(this.els.woError, "");
    this.renderCart();
    return {
      ok: true,
      clearedCount,
      cart: this.cartSnapshot(),
    };
  }

  /**
   * Read-only validation check for issuing a Work Order.
   * Called by BOTH issueWorkOrder() and site.js reviewDetails() so refused calls open no dialog.
   */
  checkWorkOrder(args = {}) {
    if (this.cart.length === 0) {
      return { ok: false, field: "cart", reason: "The work order checklist is empty. Add at least one task before issuing a work order." };
    }
    if (args.expectedVersion !== undefined) {
      if (!Number.isInteger(args.expectedVersion) || args.expectedVersion !== this.cartVersion) {
        return {
          ok: false,
          field: "expectedVersion",
          reason: `The work order checklist changed (current version is ${this.cartVersion}). Read the checklist state again before issuing.`,
        };
      }
    }
    const technician = String(args.technician ?? "").trim();
    const area = String(args.area ?? "").trim();
    const isolationMode = String(args.isolationMode ?? "").trim();
    const notes = args.notes !== undefined && args.notes !== null ? String(args.notes).trim() : "";

    if (!technician || technician.length > 80) {
      return { ok: false, field: "technician", reason: "Assigned technician name is required (1 to 80 characters)." };
    }
    if (!area || area.length > 80) {
      return { ok: false, field: "area", reason: "Plant area or unit is required (1 to 80 characters)." };
    }
    if (!VALID_ISOLATION_MODES.includes(isolationMode)) {
      return { ok: false, field: "isolationMode", reason: `Isolation mode must be one of: ${VALID_ISOLATION_MODES.join(", ")}.` };
    }
    if (notes.length > 300) {
      return { ok: false, field: "notes", reason: "Field notes must be at most 300 characters." };
    }

    return {
      ok: true,
      technician,
      area,
      isolationMode,
      isolationLabel: ISOLATION_LABELS[isolationMode],
      notes,
      items: this.cart.map((item) => ({ ...item })),
      itemCount: this.cart.length,
      version: this.cartVersion,
    };
  }

  /**
   * Irreversible operation: finalize and issue the current draft work order cart,
   * generate its sequential ID and downloadable record, and reset the draft cart.
   */
  issueWorkOrder(args = {}) {
    const check = this.checkWorkOrder(args);
    if (!check.ok) {
      return check;
    }

    const nowInfo = App.today();
    this.issuedCount += 1;
    const dateDigits = nowInfo.isoDate.replace(/-/g, "");
    const workOrderId = `WO-${dateDigits}-${String(this.issuedCount).padStart(3, "0")}`;

    const record = {
      workOrderId,
      issuedAt: nowInfo.isoTimestamp,
      issuedDateDisplay: `${nowInfo.displayDate} ${nowInfo.timeLocal}`,
      technician: check.technician,
      area: check.area,
      isolationMode: check.isolationMode,
      isolationLabel: check.isolationLabel,
      notes: check.notes,
      items: check.items,
      itemCount: check.itemCount,
      localExportOnly: true,
    };

    this.latestWorkOrder = record;
    this.cart = [];
    this.cartVersion += 1;
    this.showError(this.els.woError, "");
    this.renderCart();
    this.renderReceipt(record);

    return {
      ok: true,
      workOrder: {
        ...record,
        items: record.items.map((item) => ({ ...item })),
      },
      cart: this.cartSnapshot(),
    };
  }

  handleWoAddSubmit() {
    const res = this.addWorkOrderItem({
      tag: this.els.woTag?.value,
      category: this.els.woCategory?.value,
      priority: this.els.woPriority?.value,
      summary: this.els.woSummary?.value,
      standardRef: this.els.woStdRef?.value,
    });
    if (!res.ok) {
      this.showError(this.els.woError, res.reason);
      return;
    }
    if (this.els.woTag) { this.els.woTag.value = ""; }
    if (this.els.woSummary) { this.els.woSummary.value = ""; }
    if (this.els.woStdRef) { this.els.woStdRef.value = ""; }
  }

  handleWoIssueSubmit() {
    const res = this.issueWorkOrder({
      technician: this.els.woTechnician?.value,
      area: this.els.woArea?.value,
      isolationMode: this.els.woIsolation?.value,
      notes: this.els.woNotes?.value,
      expectedVersion: this.cartVersion,
    });
    if (!res.ok) {
      this.showError(this.els.woError, res.reason);
      return;
    }
    if (this.els.woNotes) { this.els.woNotes.value = ""; }
  }

  renderCart() {
    if (this.els.woCountBadge) {
      this.els.woCountBadge.textContent = `${this.cart.length} ${this.cart.length === 1 ? "item" : "items"}`;
    }
    if (this.els.woVersionBadge) {
      this.els.woVersionBadge.textContent = `v${this.cartVersion}`;
    }
    const list = this.els.woCartList;
    if (!list) {
      return;
    }
    list.textContent = "";
    if (this.cart.length === 0) {
      const empty = document.createElement("li");
      empty.className = "wo-empty";
      empty.textContent = "No tasks in the draft work order yet. Add a task above or ask the assistant.";
      list.append(empty);
      return;
    }
    for (const item of this.cart) {
      const li = document.createElement("li");
      li.className = "wo-item";
      const main = document.createElement("div");
      main.className = "wo-item-main";
      const top = document.createElement("div");
      top.className = "wo-item-top";
      const tagEl = document.createElement("span");
      tagEl.className = "wo-tag";
      tagEl.textContent = item.tag;
      const prioEl = document.createElement("span");
      prioEl.className = item.priority === "P1-Safety"
        ? "pill pill-crit"
        : item.priority === "P2-Urgent"
          ? "pill pill-warn"
          : "pill pill-info";
      prioEl.textContent = item.priority;
      const catEl = document.createElement("span");
      catEl.className = "pill pill-neutral";
      catEl.textContent = item.category;
      top.append(tagEl, prioEl, catEl);
      const sumEl = document.createElement("div");
      sumEl.className = "wo-summary";
      sumEl.textContent = item.standardRef ? `${item.summary} (${item.standardRef})` : item.summary;
      main.append(top, sumEl);

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "btn-ghost";
      delBtn.textContent = "Drop";
      delBtn.addEventListener("click", () => this.removeDraftItem(item.itemId));

      li.append(main, delBtn);
      list.append(li);
    }
  }

  renderReceipt(wo) {
    if (!this.els.woReceipt) {
      return;
    }
    this.els.woReceipt.hidden = false;
    if (this.els.woReceiptTitle) {
      this.els.woReceiptTitle.textContent = `Issued Work Order — ${wo.area}`;
    }
    if (this.els.woReceiptId) {
      this.els.woReceiptId.textContent = wo.workOrderId;
    }
    if (this.els.woReceiptBody) {
      this.els.woReceiptBody.textContent = App.formatWorkOrderMarkdown(wo);
    }
  }

  downloadLatestWorkOrder(format) {
    if (!this.latestWorkOrder || typeof Blob === "undefined" || typeof URL === "undefined" || typeof URL.createObjectURL !== "function") {
      return;
    }
    const wo = this.latestWorkOrder;
    const isJson = format === "json";
    const content = isJson ? JSON.stringify(wo, null, 2) : App.formatWorkOrderMarkdown(wo);
    const mime = isJson ? "application/json" : "text/markdown";
    const ext = isJson ? "json" : "md";
    const blob = new Blob([content], { type: mime });
    const href = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = href;
    a.download = `${wo.workOrderId}.${ext}`;
    document.body.append(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(href);
  }
}

// Create the one shared page instance on load.
App.page = new App();
