// Public international instrumentation & safety standards calculation engine.
// Pure ES module with zero DOM dependencies so both the main page (script.js)
// and the cross-origin action bridge (bridge/bridge-actions.js) share one source of truth.
//
// Standards implemented strictly from public international specifications:
// - NAMUR NE43 (4-20 mA signal fault thresholds & loop headroom)
// - IEC 60751:2022 (PT100 Callendar-Van Dusen equations & Class AA/A/B tolerances)
// - IEC 60584-1 (Thermocouple Type K, J, S ITS-90 reference tables, 0 degC CJC)
// - IEC 60534-2-1 / ISA-75.01 (Liquid control valve Kv/Cv sizing & choked-flow check)
// - IEC 61508 / IEC 61511 (2oo3 safety transmitter voting & degraded mode logic)
// - ISA-18.2 (Alarm rationalization performance KPI reference)

/**
 * Round a finite number to a fixed number of decimal places.
 *
 * :param value: Numeric value.
 * :param digits: Decimal places to keep.
 * :return: Rounded number.
 */
function round(value, digits = 3) {
  const factor = 10 ** digits;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

/**
 * Public standards catalog exposed via read actions and UI summaries.
 */
export const STANDARDS_CATALOG = {
  namurNe43: {
    standard: "NAMUR NE43",
    normalSpanMa: "4.0 to 20.0 mA",
    underRangeWarnMa: "3.6 to 3.8 mA",
    overRangeWarnMa: "20.5 to 21.0 mA",
    downscaleFaultMa: "<= 3.6 mA",
    upscaleFaultMa: ">= 21.0 mA",
    headroomCheckMa: 21.5,
  },
  iec60751: {
    standard: "IEC 60751:2022 (PT100, alpha = 0.00385 /degC)",
    r0Ohm: 100.0,
    rangeC: [-200, 850],
    constants: { A: 3.9083e-3, B: -5.775e-7, C: -4.183e-12 },
    tolerances: {
      "Class AA": "+/-(0.10 + 0.0017 * |t|) degC",
      "Class A": "+/-(0.15 + 0.0020 * |t|) degC",
      "Class B": "+/-(0.30 + 0.0050 * |t|) degC",
    },
  },
  iec60584: {
    standard: "IEC 60584-1 (ITS-90, 0 degC cold junction)",
    supportedTypes: [
      { id: "TC_K", name: "Type K (NiCr-NiAl)", rangeC: [-200, 1200], class1: "max(1.5 degC, 0.004 * |t|)", class2: "max(2.5 degC, 0.0075 * |t|)" },
      { id: "TC_J", name: "Type J (Fe-CuNi)", rangeC: [0, 750], class1: "max(1.5 degC, 0.004 * |t|)", class2: "max(2.5 degC, 0.0075 * |t|)" },
      { id: "TC_S", name: "Type S (Pt10Rh-Pt)", rangeC: [0, 1600], class1: "1.0 degC (0-1100 degC), 1 + 0.003*(t-1100) (>1100 degC)", class2: "max(1.5 degC, 0.0025 * |t|)" },
    ],
  },
  iec60534: {
    standard: "IEC 60534-2-1 / ISA-75.01 (Liquid Control Valve Sizing)",
    kvFormula: "Kv = Q_m3h * sqrt(SG / dP_eff_bar)",
    cvConversion: "Cv = 1.156 * Kv",
    chokedFormula: "dP_max = FL^2 * (P1 - 0.96 * Pv)",
    recommendedMargin: "1.30x calculated Cv (targets ~60-80% operating travel)",
  },
  voting2oo3: {
    standard: "IEC 61508 / IEC 61511 (2oo3 Safety Voting)",
    healthyLogic: "2oo3 (Trip when >= 2 channels tripped)",
    degraded1FaultFailSafe: "1oo2 (Trip when >= 1 remaining healthy channel trips)",
    degraded1FaultAvailability: "2oo2 (Trip only when both remaining healthy channels trip)",
  },
  isa182: {
    standard: "ISA-18.2 / IEC 62682 (Alarm Rationalization KPIs)",
    targetAvgAlarmsPerHour: "<= 6 alarms/hour/operator (144/day)",
    targetPeakAlarmsPer10Min: "<= 10 alarms per 10-minute window",
    targetPriorityDistribution: "High ~5%, Medium ~15%, Low ~80%",
  },
  workOrderCategories: [
    { id: "loop-check", label: "4-20 mA Loop / NAMUR NE43 Check" },
    { id: "sensor-cal", label: "PT100 / Thermocouple Calibration" },
    { id: "valve-cv", label: "Control Valve Cv / Stroke Check" },
    { id: "voting-sil", label: "2oo3 Voting / SIF Channel Diagnostic" },
    { id: "alarm-rat", label: "ISA-18.2 Alarm Rationalization" },
  ],
  workOrderPriorities: ["P1-Safety", "P2-Urgent", "P3-Routine"],
  isolationModes: [
    { id: "loto-required", label: "LOTO Required (Lockout / Tagout)" },
    { id: "bypass-authorized", label: "Authorized SIF Bypass / Override" },
    { id: "non-intrusive", label: "Non-Intrusive Verification Only" },
  ],
};

// IEC 60584-1 ITS-90 reference points [temperatureC, emfMv] with 0 degC reference junction.
const TC_TABLES = {
  TC_K: [
    [-200, -5.891], [-150, -4.913], [-100, -3.554], [-50, -1.889], [0, 0.000],
    [50, 2.023], [100, 4.096], [150, 6.138], [200, 8.138], [250, 10.153],
    [300, 12.209], [350, 14.293], [400, 16.397], [450, 18.516], [500, 20.644],
    [550, 22.776], [600, 24.905], [650, 27.025], [700, 29.129], [750, 31.213],
    [800, 33.275], [850, 35.313], [900, 37.326], [950, 39.314], [1000, 41.276],
    [1050, 43.211], [1100, 45.119], [1150, 46.995], [1200, 48.838],
  ],
  TC_J: [
    [0, 0.000], [50, 2.585], [100, 5.269], [150, 8.010], [200, 10.779],
    [250, 13.555], [300, 16.327], [350, 19.090], [400, 21.848], [450, 24.610],
    [500, 27.393], [550, 30.216], [600, 33.102], [650, 36.071], [700, 39.132],
    [750, 42.281],
  ],
  TC_S: [
    [0, 0.000], [50, 0.299], [100, 0.646], [150, 1.029], [200, 1.441],
    [250, 1.874], [300, 2.323], [350, 2.786], [400, 3.259], [450, 3.742],
    [500, 4.233], [550, 4.732], [600, 5.239], [650, 5.753], [700, 6.275],
    [750, 6.806], [800, 7.345], [850, 7.893], [900, 8.449], [950, 9.014],
    [1000, 9.587], [1050, 10.168], [1100, 10.757], [1150, 11.351], [1200, 11.951],
    [1250, 12.554], [1300, 13.159], [1350, 13.766], [1400, 14.373], [1450, 14.978],
    [1500, 15.582], [1550, 16.182], [1600, 16.777],
  ],
};

/**
 * Pure engineering calculation functions following public standards.
 */
export class StandardsEngine {
  /**
   * 4-20 mA scaling, NAMUR NE43 fault classification, and DC loop voltage drop headroom.
   *
   * :param args: Object with lrv, urv, unit, measuredMa or targetPv, supplyV, loadOhm, minTransmitterV.
   * :return: Plain JSON diagnostic result or {ok: false, reason, field}.
   */
  static diagnoseLoop(args = {}) {
    const lrv = Number(args.lrv);
    const urv = Number(args.urv);
    const unit = typeof args.unit === "string" && args.unit.trim() ? args.unit.trim().slice(0, 20) : "EU";
    const supplyV = args.supplyV !== undefined && args.supplyV !== "" && args.supplyV !== null ? Number(args.supplyV) : 24;
    const loadOhm = args.loadOhm !== undefined && args.loadOhm !== "" && args.loadOhm !== null ? Number(args.loadOhm) : 250;
    const minTransmitterV = args.minTransmitterV !== undefined && args.minTransmitterV !== "" && args.minTransmitterV !== null ? Number(args.minTransmitterV) : 12;

    if (!Number.isFinite(lrv)) {
      return { ok: false, field: "lrv", reason: "Lower range value (LRV) must be a valid number." };
    }
    if (!Number.isFinite(urv)) {
      return { ok: false, field: "urv", reason: "Upper range value (URV) must be a valid number." };
    }
    const span = urv - lrv;
    if (span === 0) {
      return { ok: false, field: "urv", reason: "URV and LRV cannot be equal (span must be non-zero)." };
    }
    if (!Number.isFinite(supplyV) || supplyV <= 0 || supplyV > 60) {
      return { ok: false, field: "supplyV", reason: "Loop supply voltage must be between 0 and 60 V DC." };
    }
    if (!Number.isFinite(loadOhm) || loadOhm < 0 || loadOhm > 5000) {
      return { ok: false, field: "loadOhm", reason: "Total loop resistance must be between 0 and 5000 ohms." };
    }
    if (!Number.isFinite(minTransmitterV) || minTransmitterV < 0 || minTransmitterV >= supplyV) {
      return { ok: false, field: "minTransmitterV", reason: "Minimum transmitter voltage must be non-negative and less than supply voltage." };
    }

    const hasMa = args.measuredMa !== undefined && args.measuredMa !== "" && args.measuredMa !== null;
    const hasPv = args.targetPv !== undefined && args.targetPv !== "" && args.targetPv !== null;
    if (!hasMa && !hasPv) {
      return { ok: false, field: "measuredMa", reason: "Provide either measuredMa (0-25 mA) or targetPv to calculate." };
    }

    let currentMa;
    let pvPercent;
    let pvValue;
    let direction;

    if (hasMa) {
      currentMa = Number(args.measuredMa);
      if (!Number.isFinite(currentMa) || currentMa < 0 || currentMa > 25) {
        return { ok: false, field: "measuredMa", reason: "Measured current must be between 0 and 25 mA." };
      }
      pvPercent = ((currentMa - 4) / 16) * 100;
      pvValue = lrv + (pvPercent / 100) * span;
      direction = "mA_to_PV";
    } else {
      pvValue = Number(args.targetPv);
      if (!Number.isFinite(pvValue)) {
        return { ok: false, field: "targetPv", reason: "Target process value (PV) must be a valid number." };
      }
      pvPercent = ((pvValue - lrv) / span) * 100;
      currentMa = 4 + (pvPercent / 100) * 16;
      direction = "PV_to_mA";
    }

    // NAMUR NE43 classification
    let namurCode;
    let namurSeverity;
    let namurExplanation;
    let recommendedAction;
    if (currentMa <= 3.6) {
      namurCode = "DOWNSCALE_FAULT";
      namurSeverity = "CRITICAL";
      namurExplanation = "NAMUR NE43 Downscale Failure (<= 3.6 mA): open loop, blown loop fuse, loss of supply, or transmitter low-burnout alarm.";
      recommendedAction = "Verify 24 V DC supply, loop continuity, terminal strip fuses, and transmitter diagnostic status.";
    } else if (currentMa < 3.8) {
      namurCode = "UNDER_RANGE_WARNING";
      namurSeverity = "WARNING";
      namurExplanation = "NAMUR NE43 Under-range Warning (3.6 to 3.8 mA): reading below normal linear span.";
      recommendedAction = "Check process condition below LRV, impulse line plugging, or zero-trim drift.";
    } else if (currentMa < 4.0) {
      namurCode = "MINOR_UNDER_RANGE";
      namurSeverity = "ADVISORY";
      namurExplanation = "Minor under-range (3.8 to 4.0 mA): within NAMUR NE43 normal measurement margin below 0% PV.";
      recommendedAction = "Monitor zero drift; re-zero only if process is confirmed at true LRV.";
    } else if (currentMa <= 20.0) {
      namurCode = "NORMAL";
      namurSeverity = "OK";
      namurExplanation = "Normal NAMUR NE43 operating span (4.0 to 20.0 mA).";
      recommendedAction = "No loop fault detected.";
    } else if (currentMa <= 20.5) {
      namurCode = "MINOR_OVER_RANGE";
      namurSeverity = "ADVISORY";
      namurExplanation = "Minor over-range (20.0 to 20.5 mA): within NAMUR NE43 normal measurement margin above 100% PV.";
      recommendedAction = "Verify whether process slightly exceeds URV or span calibration has drifted.";
    } else if (currentMa < 21.0) {
      namurCode = "OVER_RANGE_WARNING";
      namurSeverity = "WARNING";
      namurExplanation = "NAMUR NE43 Over-range Warning (20.5 to 21.0 mA): transmitter approaching saturation.";
      recommendedAction = "Check process excursion above URV and verify transmitter range configuration.";
    } else {
      namurCode = "UPSCALE_FAULT";
      namurSeverity = "CRITICAL";
      namurExplanation = "NAMUR NE43 Upscale Failure (>= 21.0 mA): transmitter high-burnout alarm, shorted sensor/element, or electronics fault.";
      recommendedAction = "Inspect sensor continuity, HART/fieldbus diagnostics, and barrier/input card loading.";
    }

    // Worst-case DC loop power headroom check (21.5 mA NAMUR upscale headroom)
    const checkCurrentMa = Math.max(21.5, Math.min(25, Math.max(0, currentMa)));
    const loopDropV = (checkCurrentMa / 1000) * loadOhm;
    const availableTransmitterV = supplyV - loopDropV;
    const voltageMarginV = availableTransmitterV - minTransmitterV;
    const maxAllowedLoadOhm = (supplyV - minTransmitterV) / 0.0215;
    const powerStatus = voltageMarginV >= 0 ? "PASS" : "INSUFFICIENT_HEADROOM";

    return {
      ok: true,
      standard: "NAMUR NE43",
      direction,
      inputs: { lrv, urv, span: round(span, 4), unit, supplyV, loadOhm, minTransmitterV },
      currentMa: round(currentMa, 3),
      pvPercent: round(pvPercent, 2),
      pvValue: round(pvValue, 3),
      pvFormatted: `${round(pvValue, 3)} ${unit} (${round(pvPercent, 2)}%)`,
      namur: {
        code: namurCode,
        severity: namurSeverity,
        explanation: namurExplanation,
        recommendedAction,
      },
      loopPower: {
        checkCurrentMa: round(checkCurrentMa, 2),
        loopDropV: round(loopDropV, 2),
        availableTransmitterV: round(availableTransmitterV, 2),
        voltageMarginV: round(voltageMarginV, 2),
        maxAllowedLoadOhm: round(maxAllowedLoadOhm, 1),
        status: powerStatus,
      },
    };
  }

  /**
   * IEC 60751 PT100 forward resistance R(t) in ohms.
   */
  static pt100TempToOhm(tempC) {
    const A = 3.9083e-3;
    const B = -5.775e-7;
    const C = -4.183e-12;
    const r0 = 100.0;
    if (tempC >= 0) {
      return r0 * (1 + A * tempC + B * tempC * tempC);
    }
    return r0 * (1 + A * tempC + B * tempC * tempC + C * (tempC - 100) * (tempC ** 3));
  }

  /**
   * IEC 60751 PT100 inverse temperature T(R) in degC.
   */
  static pt100OhmToTemp(ohm) {
    const A = 3.9083e-3;
    const B = -5.775e-7;
    const C = -4.183e-12;
    const r0 = 100.0;
    if (ohm >= r0) {
      const disc = A * A - 4 * B * (1 - ohm / r0);
      return (-A + Math.sqrt(disc)) / (2 * B);
    }
    // Newton-Raphson for t < 0 degC
    let t = (ohm - r0) / (r0 * A);
    for (let i = 0; i < 10; i += 1) {
      const f = r0 * (1 + A * t + B * t * t + C * (t - 100) * (t ** 3)) - ohm;
      const df = r0 * (A + 2 * B * t + C * (4 * (t ** 3) - 300 * t * t));
      const step = f / df;
      t -= step;
      if (Math.abs(step) < 1e-8) {
        break;
      }
    }
    return t;
  }

  /**
   * Piecewise linear interpolation on a monotonic table [[x, y], ...].
   */
  static interpolate(table, value, xIndex = 0, yIndex = 1) {
    const first = table[0][xIndex];
    const last = table[table.length - 1][xIndex];
    if (value < first || value > last) {
      return null;
    }
    for (let i = 0; i < table.length - 1; i += 1) {
      const x0 = table[i][xIndex];
      const x1 = table[i + 1][xIndex];
      if (value >= x0 && value <= x1) {
        const y0 = table[i][yIndex];
        const y1 = table[i + 1][yIndex];
        if (x1 === x0) {
          return y0;
        }
        return y0 + ((value - x0) / (x1 - x0)) * (y1 - y0);
      }
    }
    return table[table.length - 1][yIndex];
  }

  /**
   * IEC 60751 PT100 or IEC 60584 Type K / J / S lookup and optional drift verification.
   *
   * :param args: { sensorType: "PT100"|"TC_K"|"TC_J"|"TC_S", temperatureC?, measuredSignal? }
   * :return: Plain JSON lookup & drift result or {ok: false, reason, field}.
   */
  static lookupSensorStandard(args = {}) {
    const sensorType = String(args.sensorType || "").trim().toUpperCase();
    const validTypes = ["PT100", "TC_K", "TC_J", "TC_S"];
    if (!validTypes.includes(sensorType)) {
      return { ok: false, field: "sensorType", reason: "Sensor type must be PT100, TC_K, TC_J, or TC_S." };
    }

    const hasTemp = args.temperatureC !== undefined && args.temperatureC !== "" && args.temperatureC !== null;
    const hasSig = args.measuredSignal !== undefined && args.measuredSignal !== "" && args.measuredSignal !== null;
    if (!hasTemp && !hasSig) {
      return { ok: false, field: "temperatureC", reason: "Provide temperatureC, measuredSignal (ohms for PT100 or mV for thermocouple), or both for a drift check." };
    }

    if (sensorType === "PT100") {
      const minT = -200;
      const maxT = 850;
      const minOhm = StandardsEngine.pt100TempToOhm(minT);
      const maxOhm = StandardsEngine.pt100TempToOhm(maxT);
      let refTempC = null;
      let expectedOhm = null;
      let measuredOhm = null;
      let impliedTempC = null;

      if (hasTemp) {
        refTempC = Number(args.temperatureC);
        if (!Number.isFinite(refTempC) || refTempC < minT || refTempC > maxT) {
          return { ok: false, field: "temperatureC", reason: `PT100 temperature must be between ${minT} and ${maxT} degC (IEC 60751).` };
        }
        expectedOhm = StandardsEngine.pt100TempToOhm(refTempC);
      }
      if (hasSig) {
        measuredOhm = Number(args.measuredSignal);
        if (!Number.isFinite(measuredOhm) || measuredOhm < minOhm - 0.1 || measuredOhm > maxOhm + 0.1) {
          return { ok: false, field: "measuredSignal", reason: `PT100 resistance must be between ${round(minOhm, 2)} and ${round(maxOhm, 2)} ohms (-200 to 850 degC).` };
        }
        impliedTempC = StandardsEngine.pt100OhmToTemp(measuredOhm);
      }

      const evalTemp = refTempC !== null ? refTempC : impliedTempC;
      const absT = Math.abs(evalTemp);
      const classAATolC = round(0.10 + 0.0017 * absT, 3);
      const classATolC = round(0.15 + 0.0020 * absT, 3);
      const classBTolC = round(0.30 + 0.0050 * absT, 3);

      let drift = null;
      if (refTempC !== null && measuredOhm !== null) {
        const deltaOhm = measuredOhm - expectedOhm;
        const driftC = impliedTempC - refTempC;
        const absDrift = Math.abs(driftC);
        let verdict;
        if (absDrift <= classAATolC) {
          verdict = "PASS_CLASS_AA";
        } else if (absDrift <= classATolC) {
          verdict = "PASS_CLASS_A";
        } else if (absDrift <= classBTolC) {
          verdict = "PASS_CLASS_B_ONLY";
        } else {
          verdict = "OUT_OF_TOLERANCE";
        }
        drift = {
          deltaOhm: round(deltaOhm, 4),
          driftC: round(driftC, 3),
          absDriftC: round(absDrift, 3),
          verdict,
          withinClassAA: absDrift <= classAATolC,
          withinClassA: absDrift <= classATolC,
          withinClassB: absDrift <= classBTolC,
        };
      }

      return {
        ok: true,
        standard: "IEC 60751:2022",
        sensorType: "PT100",
        signalUnit: "ohm",
        temperatureC: refTempC !== null ? round(refTempC, 3) : null,
        expectedSignal: expectedOhm !== null ? round(expectedOhm, 3) : null,
        measuredSignal: measuredOhm !== null ? round(measuredOhm, 3) : null,
        impliedTemperatureC: impliedTempC !== null ? round(impliedTempC, 3) : null,
        tolerancesC: { classAA: classAATolC, classA: classATolC, classB: classBTolC },
        drift,
      };
    }

    // Thermocouple (IEC 60584-1)
    const table = TC_TABLES[sensorType];
    const minT = table[0][0];
    const maxT = table[table.length - 1][0];
    const minMv = table[0][1];
    const maxMv = table[table.length - 1][1];

    let refTempC = null;
    let expectedMv = null;
    let measuredMv = null;
    let impliedTempC = null;

    if (hasTemp) {
      refTempC = Number(args.temperatureC);
      if (!Number.isFinite(refTempC) || refTempC < minT || refTempC > maxT) {
        return { ok: false, field: "temperatureC", reason: `${sensorType} temperature must be between ${minT} and ${maxT} degC.` };
      }
      expectedMv = StandardsEngine.interpolate(table, refTempC, 0, 1);
    }
    if (hasSig) {
      measuredMv = Number(args.measuredSignal);
      if (!Number.isFinite(measuredMv) || measuredMv < minMv || measuredMv > maxMv) {
        return { ok: false, field: "measuredSignal", reason: `${sensorType} EMF must be between ${minMv} and ${maxMv} mV (0 degC CJC).` };
      }
      impliedTempC = StandardsEngine.interpolate(table, measuredMv, 1, 0);
    }

    const evalTemp = refTempC !== null ? refTempC : impliedTempC;
    const absT = Math.abs(evalTemp);
    let class1TolC;
    let class2TolC;
    if (sensorType === "TC_S") {
      class1TolC = evalTemp >= 1100 ? round(1.0 + 0.003 * (evalTemp - 1100), 3) : 1.0;
      class2TolC = round(Math.max(1.5, 0.0025 * absT), 3);
    } else {
      class1TolC = round(Math.max(1.5, 0.004 * absT), 3);
      class2TolC = round(Math.max(2.5, 0.0075 * absT), 3);
    }

    let drift = null;
    if (refTempC !== null && measuredMv !== null) {
      const deltaMv = measuredMv - expectedMv;
      const driftC = impliedTempC - refTempC;
      const absDrift = Math.abs(driftC);
      let verdict;
      if (absDrift <= class1TolC) {
        verdict = "PASS_CLASS_1";
      } else if (absDrift <= class2TolC) {
        verdict = "PASS_CLASS_2_ONLY";
      } else {
        verdict = "OUT_OF_TOLERANCE";
      }
      drift = {
        deltaMv: round(deltaMv, 4),
        driftC: round(driftC, 3),
        absDriftC: round(absDrift, 3),
        verdict,
        withinClass1: absDrift <= class1TolC,
        withinClass2: absDrift <= class2TolC,
      };
    }

    return {
      ok: true,
      standard: "IEC 60584-1 (0 degC CJC)",
      sensorType,
      signalUnit: "mV",
      temperatureC: refTempC !== null ? round(refTempC, 3) : null,
      expectedSignal: expectedMv !== null ? round(expectedMv, 3) : null,
      measuredSignal: measuredMv !== null ? round(measuredMv, 3) : null,
      impliedTemperatureC: impliedTempC !== null ? round(impliedTempC, 3) : null,
      tolerancesC: { class1: class1TolC, class2: class2TolC },
      drift,
    };
  }

  /**
   * IEC 60534 liquid control valve Cv/Kv sizing OR IEC 61508 2oo3 voting simulation.
   *
   * :param args: { mode: "valve_cv"|"voting_2oo3", ... }
   * :return: Plain JSON evaluation result or {ok: false, reason, field}.
   */
  static evaluateValveAndVoting(args = {}) {
    const mode = String(args.mode || "").trim();
    if (mode === "valve_cv") {
      return StandardsEngine.sizeLiquidValve(args);
    }
    if (mode === "voting_2oo3") {
      return StandardsEngine.simulateVoting2oo3(args);
    }
    return { ok: false, field: "mode", reason: 'Mode must be "valve_cv" or "voting_2oo3".' };
  }

  /**
   * IEC 60534-2-1 liquid control valve Kv / Cv sizing with choked-flow cavitation check.
   */
  static sizeLiquidValve(args = {}) {
    const flowM3h = Number(args.flowM3h);
    const p1Bar = Number(args.p1Bar);
    const p2Bar = Number(args.p2Bar);
    const specificGravity = args.specificGravity !== undefined && args.specificGravity !== "" && args.specificGravity !== null ? Number(args.specificGravity) : 1.0;
    const vaporPressureBar = args.vaporPressureBar !== undefined && args.vaporPressureBar !== "" && args.vaporPressureBar !== null ? Number(args.vaporPressureBar) : 0.023;
    const flFactor = args.flFactor !== undefined && args.flFactor !== "" && args.flFactor !== null ? Number(args.flFactor) : 0.9;

    if (!Number.isFinite(flowM3h) || flowM3h <= 0 || flowM3h > 100000) {
      return { ok: false, field: "flowM3h", reason: "Flow rate (m3/h) must be greater than 0 and at most 100000." };
    }
    if (!Number.isFinite(p1Bar) || p1Bar <= 0 || p1Bar > 500) {
      return { ok: false, field: "p1Bar", reason: "Upstream pressure P1 (bar abs) must be between 0 and 500." };
    }
    if (!Number.isFinite(p2Bar) || p2Bar < 0 || p2Bar >= p1Bar) {
      return { ok: false, field: "p2Bar", reason: "Downstream pressure P2 (bar abs) must be non-negative and strictly less than P1." };
    }
    if (!Number.isFinite(specificGravity) || specificGravity <= 0.1 || specificGravity > 5) {
      return { ok: false, field: "specificGravity", reason: "Specific gravity (SG) must be between 0.1 and 5.0." };
    }
    if (!Number.isFinite(vaporPressureBar) || vaporPressureBar < 0 || vaporPressureBar >= p1Bar) {
      return { ok: false, field: "vaporPressureBar", reason: "Vapor pressure Pv (bar abs) must be non-negative and below P1." };
    }
    if (!Number.isFinite(flFactor) || flFactor < 0.3 || flFactor > 1.0) {
      return { ok: false, field: "flFactor", reason: "Pressure recovery factor FL must be between 0.30 and 1.00." };
    }

    const deltaP = p1Bar - p2Bar;
    const ffApprox = 0.96;
    const deltaPMax = (flFactor ** 2) * (p1Bar - ffApprox * vaporPressureBar);
    const isChoked = deltaP >= deltaPMax;
    const effectiveDeltaP = isChoked ? Math.max(deltaPMax, 0.001) : deltaP;
    const kvRequired = flowM3h * Math.sqrt(specificGravity / effectiveDeltaP);
    const cvRequired = kvRequired * 1.156;
    const recommendedRatedCv = cvRequired * 1.3;
    const flashingRisk = p2Bar <= vaporPressureBar;

    let flowRegime = "NORMAL_SUBCRITICAL";
    let advisory = "Subcritical non-choked liquid flow. Size valve rated Cv with ~1.3x margin so normal flow sits near 60-80% opening.";
    if (flashingRisk) {
      flowRegime = "FLASHING_CHOKED";
      advisory = "Downstream pressure P2 <= vapor pressure Pv: flashing occurs. Use hardened trim or angle-style body and verify outlet piping velocity.";
    } else if (isChoked) {
      flowRegime = "CAVITATING_CHOKED";
      advisory = "Delta-P exceeds IEC 60534 choked limit (dP_max): severe cavitation risk. Consider multi-stage anti-cavitation trim or higher FL valve.";
    }

    return {
      ok: true,
      mode: "valve_cv",
      standard: "IEC 60534-2-1 / ISA-75.01",
      inputs: { flowM3h, p1Bar, p2Bar, specificGravity, vaporPressureBar, flFactor },
      deltaPBar: round(deltaP, 3),
      deltaPMaxBar: round(deltaPMax, 3),
      effectiveDeltaPBar: round(effectiveDeltaP, 3),
      kvRequired: round(kvRequired, 2),
      cvRequired: round(cvRequired, 2),
      recommendedRatedCv: round(recommendedRatedCv, 2),
      isChoked,
      flashingRisk,
      flowRegime,
      advisory,
    };
  }

  /**
   * IEC 61508 / IEC 61511 2oo3 safety voting logic and degraded-mode simulator.
   */
  static simulateVoting2oo3(args = {}) {
    const validStates = ["normal", "tripped", "fault_bad", "bypassed"];
    const chA = String(args.chA || "normal").trim().toLowerCase();
    const chB = String(args.chB || "normal").trim().toLowerCase();
    const chC = String(args.chC || "normal").trim().toLowerCase();
    for (const [field, state] of [["chA", chA], ["chB", chB], ["chC", chC]]) {
      if (!validStates.includes(state)) {
        return { ok: false, field, reason: `${field} must be one of: ${validStates.join(", ")}.` };
      }
    }

    const channels = [chA, chB, chC];
    const counts = {
      normal: channels.filter((s) => s === "normal").length,
      tripped: channels.filter((s) => s === "tripped").length,
      fault_bad: channels.filter((s) => s === "fault_bad").length,
      bypassed: channels.filter((s) => s === "bypassed").length,
    };
    const activeChannels = counts.normal + counts.tripped;
    const unavailableChannels = counts.fault_bad + counts.bypassed;

    let effectiveArchitecture;
    let failSafeTrip;
    let availabilityTrip;
    let alarmPriority;
    let summary;

    if (activeChannels === 3) {
      effectiveArchitecture = "2oo3 (Full Fault Tolerance)";
      failSafeTrip = counts.tripped >= 2;
      availabilityTrip = counts.tripped >= 2;
      alarmPriority = failSafeTrip ? "CRITICAL" : (counts.tripped === 1 ? "HIGH" : "NORMAL");
      summary = failSafeTrip
        ? "TRIP ASSERTED: 2 or more healthy channels tripped in 2oo3 voting."
        : counts.tripped === 1
          ? "NO TRIP (1oo3 discrepancy): 1 channel tripped while 2 remain normal; check transmitter drift or process gradient."
          : "NORMAL: all 3 channels healthy and within limits.";
    } else if (activeChannels === 2) {
      effectiveArchitecture = "Degraded (2 active: 1oo2 Fail-Safe / 2oo2 Availability)";
      failSafeTrip = counts.tripped >= 1;
      availabilityTrip = counts.tripped >= 2;
      alarmPriority = failSafeTrip ? "CRITICAL" : "HIGH";
      summary = failSafeTrip
        ? "TRIP ASSERTED under Fail-Safe 1oo2 degradation (1 active channel tripped with 1 channel faulted/bypassed)."
        : "NO TRIP, DEGRADED SAFETY MARGIN: 1 channel unavailable; voting degraded from 2oo3 to 1oo2 (fail-safe) or 2oo2 (availability). Issue maintenance work order within MTTR.";
    } else if (activeChannels === 1) {
      effectiveArchitecture = "Degraded to 1oo1 (No Redundancy)";
      failSafeTrip = true; // Standard IEC 61511 fault-to-trip when 2 of 3 channels fail
      availabilityTrip = counts.tripped >= 1;
      alarmPriority = "CRITICAL";
      summary = "CRITICAL DEGRADATION: 2 channels unavailable (fault/bypass). Standard fail-safe SIS configuration forces safe-state trip (0oo1/2oo3 fault-to-trip).";
    } else {
      effectiveArchitecture = "Loss of All Channels (0 active)";
      failSafeTrip = true;
      availabilityTrip = false;
      alarmPriority = "CRITICAL";
      summary = "CRITICAL LOSS OF PROTECTION: all 3 channels faulted or bypassed. Immediate fail-safe trip and manual operator intervention required.";
    }

    return {
      ok: true,
      mode: "voting_2oo3",
      standard: "IEC 61508 / IEC 61511",
      channels: { chA, chB, chC },
      counts,
      activeChannels,
      unavailableChannels,
      effectiveArchitecture,
      failSafeTripOutput: failSafeTrip ? "TRIP" : "RUN",
      availabilityTripOutput: availabilityTrip ? "TRIP" : "RUN",
      isa182AlarmPriority: alarmPriority,
      summary,
    };
  }
}
