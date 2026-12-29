// Public read-only actions shared with calling agentic websites via the action bridge.
// Runs in a hidden frame on this site's origin with no page DOM.
// Shares ONLY stateless public international engineering standards and math (zero visitor data).
import { STANDARDS_CATALOG, StandardsEngine } from "../standards.js";
import { trustedHtml } from "../runtime/trusted-types.js";

class BridgeActions {
  // All four shared actions compute strictly public IEC / NAMUR / ISA standards data.
  static EVERY_SITE = ["*"];
  static PAGE = new URL("../index.html", import.meta.url).href;

  static registerActions(actions) {
    actions.register(BridgeActions.getDeskStateAction());
    actions.register(BridgeActions.calculateLoopAction());
    actions.register(BridgeActions.lookupSensorAction());
    actions.register(BridgeActions.evaluateValveAndVotingAction());
  }

  static getDeskStateAction() {
    return {
      name: "get_desk_state",
      description: "Read FieldOps Agentic Desk's public standards catalog (NAMUR NE43, IEC 60751, IEC 60584, IEC 60534, 2oo3 voting, ISA-18.2) and page scope facts. Read-only: changes nothing.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: BridgeActions.readDeskState,
    };
  }

  static calculateLoopAction() {
    return {
      name: "calculate_loop_diagnostic",
      description: "Compute 4-20 mA linear scaling, NAMUR NE43 fault classification, and DC loop voltage headroom at 21.5 mA. Read-only.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["lrv", "urv"],
        properties: {
          lrv: { type: "number", description: "Lower range value at 4 mA." },
          urv: { type: "number", description: "Upper range value at 20 mA." },
          unit: { type: "string", maxLength: 20, description: "Engineering unit." },
          measuredMa: { type: "number", minimum: 0, maximum: 25, description: "Measured loop current in mA." },
          targetPv: { type: "number", description: "Target process value (used if measuredMa is omitted)." },
          supplyV: { type: "number", minimum: 1, maximum: 60, description: "Loop supply voltage in V DC." },
          loadOhm: { type: "number", minimum: 0, maximum: 5000, description: "Loop load resistance in ohms." },
          minTransmitterV: { type: "number", minimum: 0, maximum: 59, description: "Minimum transmitter voltage in V DC." },
        },
      },
      execute: (args) => StandardsEngine.diagnoseLoop(args),
    };
  }

  static lookupSensorAction() {
    return {
      name: "lookup_sensor_standard",
      description: "Calculate exact IEC 60751 PT100 resistance or IEC 60584 Type K/J/S thermocouple EMF and optional drift check. Read-only.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["sensorType"],
        properties: {
          sensorType: { type: "string", enum: ["PT100", "TC_K", "TC_J", "TC_S"], description: "Sensor standard." },
          temperatureC: { type: "number", minimum: -200, maximum: 1600, description: "Reference temperature in degC." },
          measuredSignal: { type: "number", minimum: -10, maximum: 400, description: "Measured ohms (PT100) or mV (thermocouple)." },
        },
      },
      execute: (args) => StandardsEngine.lookupSensorStandard(args),
    };
  }

  static evaluateValveAndVotingAction() {
    return {
      name: "evaluate_valve_and_voting",
      description: "Evaluate IEC 60534 liquid valve Kv/Cv sizing or IEC 61508 2oo3 safety voting degradation. Read-only.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["mode"],
        properties: {
          mode: { type: "string", enum: ["valve_cv", "voting_2oo3"], description: "Evaluation mode." },
          flowM3h: { type: "number", minimum: 0.001, maximum: 100000, description: "Flow rate in m3/h (valve_cv)." },
          p1Bar: { type: "number", minimum: 0.01, maximum: 500, description: "Upstream pressure P1 bar abs (valve_cv)." },
          p2Bar: { type: "number", minimum: 0, maximum: 499.99, description: "Downstream pressure P2 bar abs (valve_cv)." },
          specificGravity: { type: "number", minimum: 0.1, maximum: 5, description: "Specific gravity (valve_cv)." },
          vaporPressureBar: { type: "number", minimum: 0, maximum: 499, description: "Vapor pressure bar abs (valve_cv)." },
          flFactor: { type: "number", minimum: 0.3, maximum: 1.0, description: "Recovery factor FL (valve_cv)." },
          chA: { type: "string", enum: ["normal", "tripped", "fault_bad", "bypassed"], description: "Channel A (voting_2oo3)." },
          chB: { type: "string", enum: ["normal", "tripped", "fault_bad", "bypassed"], description: "Channel B (voting_2oo3)." },
          chC: { type: "string", enum: ["normal", "tripped", "fault_bad", "bypassed"], description: "Channel C (voting_2oo3)." },
        },
      },
      execute: (args) => StandardsEngine.evaluateValveAndVoting(args),
    };
  }

  static async readDeskState() {
    const page = await BridgeActions.readPage(BridgeActions.PAGE);
    const readText = (selector) => {
      const el = page.querySelector(selector);
      return el ? String(el.textContent || "").trim().replace(/\s+/g, " ") : "";
    };
    return {
      standards: STANDARDS_CATALOG,
      pageFacts: {
        standardsSummary: readText("#desk-standards-note"),
        scopeAndLimitations: readText("#desk-scope-note"),
        privacyNotice: readText("#desk-privacy-note"),
      },
    };
  }

  static async readPage(url) {
    if (typeof DOMParser === "undefined") {
      throw new Error("Reading the site's page needs a browser.");
    }
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`The site's page answered ${response.status}.`);
    }
    const page = new DOMParser().parseFromString(trustedHtml(await response.text()), "text/html");
    const base = page.createElement("base");
    base.href = url;
    page.head.prepend(base);
    return page;
  }
}

export const registerActions = BridgeActions.registerActions;
