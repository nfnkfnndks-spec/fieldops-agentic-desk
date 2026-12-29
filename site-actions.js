// Registers FieldOps Agentic Desk's operations with the browser agent runtime.
// agent-manifest.json loads this module via "actions.module". Only names listed in
// "actions.agentTools" become model tools named website_<name>.
import { App } from "./script.js";

/**
 * Describes FieldOps Agentic Desk operations as grounded site actions.
 *
 * Read and write actions run immediately; irreversible actions prompt the visitor
 * through AssistantMount's confirmation dialog before execute runs.
 */
class SiteActions {
  static registerActions(actions) {
    actions.register(SiteActions.getDeskStateAction());
    actions.register(SiteActions.calculateLoopAction());
    actions.register(SiteActions.lookupSensorAction());
    actions.register(SiteActions.evaluateValveAndVotingAction());
    actions.register(SiteActions.addWorkOrderItemAction());
    actions.register(SiteActions.clearWorkOrderAction());
    actions.register(SiteActions.issueWorkOrderAction());
  }

  static getDeskStateAction() {
    return {
      name: "get_desk_state",
      description: "Read the public standards catalog (NAMUR NE43, IEC 60751, IEC 60584, IEC 60534, 2oo3 voting, ISA-18.2), page facts, latest calculator outputs, the current work order checklist with its version, the latest issued work order in this tab, and today's date and time. Call it before answering about any of these, and again in each turn that needs current state.",
      effect: "read",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: () => App.page.getState(),
    };
  }

  static calculateLoopAction() {
    return {
      name: "calculate_loop_diagnostic",
      description: "Compute 4-20 mA linear scaling (PV from measured mA, or expected mA from target PV), NAMUR NE43 fault classification (<=3.6 mA downscale / >=21.0 mA upscale), and DC loop voltage headroom at 21.5 mA. Read-only: changes nothing on the page.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["lrv", "urv"],
        properties: {
          lrv: { type: "number", description: "Lower range value at 4 mA." },
          urv: { type: "number", description: "Upper range value at 20 mA (must differ from lrv)." },
          unit: { type: "string", maxLength: 20, description: "Engineering unit, such as bar, kPa, degC, or %." },
          measuredMa: { type: "number", minimum: 0, maximum: 25, description: "Measured loop current in mA (0 to 25). Provide either measuredMa or targetPv." },
          targetPv: { type: "number", description: "Target process value to convert to expected mA (used when measuredMa is omitted)." },
          supplyV: { type: "number", minimum: 1, maximum: 60, description: "DC loop supply voltage (default 24)." },
          loadOhm: { type: "number", minimum: 0, maximum: 5000, description: "Total loop resistance in ohms (default 250)." },
          minTransmitterV: { type: "number", minimum: 0, maximum: 59, description: "Minimum required transmitter terminal voltage in V DC (default 12)." },
        },
      },
      execute: (args) => App.page.calculateLoop(args),
    };
  }

  static lookupSensorAction() {
    return {
      name: "lookup_sensor_standard",
      description: "Calculate exact IEC 60751 PT100 resistance (Callendar-Van Dusen) or IEC 60584 Type K, J, or S thermocouple EMF (0 degC CJC), convert signal to temperature, and run a tolerance-class drift check when both temperatureC and measuredSignal are supplied. Read-only: changes nothing on the page.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["sensorType"],
        properties: {
          sensorType: {
            type: "string",
            enum: ["PT100", "TC_K", "TC_J", "TC_S"],
            description: "Sensor type: PT100 (IEC 60751) or TC_K, TC_J, TC_S (IEC 60584).",
          },
          temperatureC: {
            type: "number",
            minimum: -200,
            maximum: 1600,
            description: "Reference temperature in degC.",
          },
          measuredSignal: {
            type: "number",
            minimum: -10,
            maximum: 400,
            description: "Measured resistance in ohms (for PT100) or EMF in mV (for thermocouples).",
          },
        },
      },
      execute: (args) => App.page.lookupSensor(args),
    };
  }

  static evaluateValveAndVotingAction() {
    return {
      name: "evaluate_valve_and_voting",
      description: "Evaluate either liquid control valve Kv/Cv sizing with IEC 60534 choked-flow check (mode valve_cv) or IEC 61508/61511 2oo3 safety voting degradation logic (mode voting_2oo3). Read-only: changes nothing on the page.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["mode"],
        properties: {
          mode: {
            type: "string",
            enum: ["valve_cv", "voting_2oo3"],
            description: "Calculation mode: valve_cv or voting_2oo3.",
          },
          flowM3h: { type: "number", minimum: 0.001, maximum: 100000, description: "Liquid volumetric flow rate in m3/h (valve_cv)." },
          p1Bar: { type: "number", minimum: 0.01, maximum: 500, description: "Upstream pressure P1 in bar abs (valve_cv)." },
          p2Bar: { type: "number", minimum: 0, maximum: 499.99, description: "Downstream pressure P2 in bar abs, less than P1 (valve_cv)." },
          specificGravity: { type: "number", minimum: 0.1, maximum: 5, description: "Liquid specific gravity relative to water, default 1.0 (valve_cv)." },
          vaporPressureBar: { type: "number", minimum: 0, maximum: 499, description: "Liquid vapor pressure Pv in bar abs, default 0.023 (valve_cv)." },
          flFactor: { type: "number", minimum: 0.3, maximum: 1.0, description: "Valve liquid pressure recovery factor FL, default 0.90 (valve_cv)." },
          chA: { type: "string", enum: ["normal", "tripped", "fault_bad", "bypassed"], description: "Channel A state (voting_2oo3)." },
          chB: { type: "string", enum: ["normal", "tripped", "fault_bad", "bypassed"], description: "Channel B state (voting_2oo3)." },
          chC: { type: "string", enum: ["normal", "tripped", "fault_bad", "bypassed"], description: "Channel C state (voting_2oo3)." },
        },
      },
      execute: (args) => App.page.evaluateValveOrVoting(args),
    };
  }

  static addWorkOrderItemAction() {
    return {
      name: "add_work_order_item",
      description: "Call it only when the visitor asks to add a diagnostic finding or maintenance task to the visible work order checklist. Returns the added item and updated cart with its new version, or ok false with a reason. Does not issue the final work order.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["tag", "category", "priority", "summary"],
        properties: {
          tag: { type: "string", minLength: 1, maxLength: 40, description: "Instrument or loop tag, such as PT-204A or TT-101." },
          category: { type: "string", enum: App.VALID_CATEGORIES, description: "Task category from website_get_desk_state." },
          priority: { type: "string", enum: App.VALID_PRIORITIES, description: "Priority level: P1-Safety, P2-Urgent, or P3-Routine." },
          summary: { type: "string", minLength: 1, maxLength: 240, description: "Concise diagnostic finding or field action summary." },
          standardRef: { type: "string", maxLength: 60, description: "Optional public standard reference, such as NAMUR NE43 or IEC 60751." },
        },
      },
      execute: (args) => App.page.addWorkOrderItem(args),
    };
  }

  static clearWorkOrderAction() {
    return {
      name: "clear_work_order",
      description: "Call it only when the visitor asks to clear all draft tasks from the visible work order checklist cart. Returns the emptied cart with its new version. Does not cancel any already-issued work order.",
      effect: "write",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: () => App.page.clearWorkOrder(),
    };
  }

  static issueWorkOrderAction() {
    return {
      name: "issue_work_order",
      description: "Finalize and issue the current work order checklist cart as a numbered local maintenance record ready for JSON/Markdown export. First ask for technician, area, and isolationMode (and optional notes). In the turn you call it, first call website_get_desk_state and wait for its result to obtain cart.version for expectedVersion. The browser asks the visitor to confirm before it runs. Refuses an empty checklist or stale expectedVersion.",
      effect: "irreversible",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["technician", "area", "isolationMode", "expectedVersion"],
        properties: {
          technician: { type: "string", minLength: 1, maxLength: 80, description: "Assigned technician name given by the visitor." },
          area: { type: "string", minLength: 1, maxLength: 80, description: "Plant area or unit name given by the visitor." },
          isolationMode: { type: "string", enum: App.VALID_ISOLATION_MODES, description: "Safety isolation mode: loto-required, bypass-authorized, or non-intrusive." },
          notes: { type: "string", maxLength: 300, description: "Optional permit prerequisites or shift handoff notes." },
          expectedVersion: { type: "integer", minimum: 0, description: "Current cart.version from website_get_desk_state in this turn." },
        },
      },
      execute: (args) => App.page.issueWorkOrder(args),
    };
  }
}

export const registerActions = SiteActions.registerActions;
