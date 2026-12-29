# FieldOps Agentic Desk

**Browser-Native Industrial Instrumentation & Safety Diagnostics — Built for the Open Agentic Web**

FieldOps Agentic Desk is a 100% static, open-source, privacy-first agentic web application for instrument, controls, and safety engineers. Every calculation runs deterministically in the browser from **public international engineering standards**—with zero backend servers, zero third-party scripts, and zero proprietary or plant-specific data.

Visitors can use all four interactive engineering workstations directly on the page or collaborate with the embedded **two-agent Neuro SAN network** running locally in JavaScript with Bring Your Own Key (BYOK). Other agentic websites can also call our four read-only standards calculators across origins through the published Open Agentic Web action bridge.

---

## Public International Standards Implemented

- **NAMUR NE43**: 4–20 mA linear scaling (mA ↔ PV), fault-band classification (`≤ 3.6 mA` downscale fault, `≥ 21.0 mA` upscale fault, under/over-range warning bands), and 21.5 mA worst-case DC loop voltage headroom / max load resistance check.
- **IEC 60751:2022 (PT100 RTD)**: Exact Callendar–Van Dusen equations (`α = 0.00385 /°C`, `-200 °C` to `+850 °C`), inverse resistance-to-temperature solver, and tolerance-class drift checking (Class AA, A, B).
- **IEC 60584-1 (Thermocouples)**: Type K, Type J, and Type S ITS-90 reference tables (`0 °C` cold junction), EMF ↔ temperature conversion, and Class 1 / Class 2 drift checking.
- **IEC 60534-2-1 / ISA-75.01 (Control Valve Sizing)**: Liquid volumetric flow `Kv` / `Cv` sizing, choked-flow pressure drop limit (`ΔPmax = FL² · (P1 - 0.96·Pv)`), cavitation/flashing regime detection, and 1.3× rated `Cv` guidance.
- **IEC 61508 / IEC 61511 (2oo3 Safety Voting)**: Interactive 3-channel voting logic simulator (`normal`, `tripped`, `fault_bad`, `bypassed`) showing fail-safe `1oo2` vs. availability `2oo2` degradation and ISA-18.2 alarm priority.
- **ISA-18.2 / IEC 62682**: Alarm rationalization KPI targets exposed in the public desk state.

---

## Agent Network Architecture (`fieldops_desk`)

The published Neuro SAN network (`site/fieldops_desk.hocon` → `site/fieldops_desk.network.json`) separates routine diagnostics from irreversible record issuance across two cooperating agents:

| Agent | Role | Grounded Tools (`website_*`) |
| --- | --- | --- |
| `fieldops_desk_assistant` (front agent) | Runs engineering diagnostics, answers standards questions, renders CRUSE UI widgets when helpful, manages draft work-order items, and delegates final issuance. | `website_get_desk_state`, `website_calculate_loop_diagnostic`, `website_lookup_sensor_standard`, `website_evaluate_valve_and_voting`, `website_add_work_order_item`, `website_clear_work_order`, `work_order_issuer` |
| `work_order_issuer` (specialist) | Isolated permission boundary that validates `cart.version` (`expectedVersion`) and executes the irreversible work-order issuance tool. | `website_get_desk_state`, `website_issue_work_order` |

### Registered Site Actions (`site/site-actions.js`)

| Action | Effect | Bridge Shared? | Behavior |
| --- | --- | --- | --- |
| `get_desk_state` | `read` | Yes (`*`) | Returns public standards catalog, page facts, latest calculations, draft cart + `version`, latest work order, and clock. |
| `calculate_loop_diagnostic` | `read` | Yes (`*`) | Pure 4–20 mA / NAMUR NE43 / DC loop headroom calculator. |
| `lookup_sensor_standard` | `read` | Yes (`*`) | Pure IEC 60751 PT100 and IEC 60584 Type K/J/S lookup & drift checker. |
| `evaluate_valve_and_voting` | `read` | Yes (`*`) | Pure IEC 60534 liquid valve `Cv`/`Kv` sizing or 2oo3 voting simulator. |
| `add_work_order_item` | `write` | Local only | Appends a validated diagnostic task to the visible draft work-order checklist and increments `cart.version`. |
| `clear_work_order` | `write` | Local only | Clears draft checklist tasks and increments `cart.version` (does not alter issued records). |
| `issue_work_order` | `irreversible` | Local only | Runs read-only `checkWorkOrder()` (including stale `expectedVersion` check), prompts the visitor with an explicit browser confirmation dialog (`"Issue work order"` / `"Keep as draft"`), and generates a numbered local work order exportable as JSON or Markdown. |

### Cross-Site Interoperability

- **Network URL:** `<deployed-site-url>/fieldops_desk` (for example `https://<user>.github.io/<repo>/fieldops_desk`).
- **Action Bridge (`site/bridge/bridge-actions.js`):** Exposes the four stateless, public-standard read actions (`get_desk_state`, `calculate_loop_diagnostic`, `lookup_sensor_standard`, `evaluate_valve_and_voting`) with `callerOrigins: ["*"]` so any peer agentic website can run deterministic IEC/NAMUR engineering calculations in a hidden frame on this origin. Draft checklists and work-order issuance remain strictly on this page.

---

## Project Layout

```text
.
├── LICENSE                          MIT license (runtime/ is Apache 2.0)
├── README.md                        Project documentation & deployment guide
├── DEVPOST_SUBMISSION_PACK.md       Devpost submission copy & publishing checklist
├── DEMO_VIDEO_SCRIPT_90S.md         90-second walkthrough script
├── FieldOps_Agentic_Desk_Demo_1080p.mp4  1080p video walkthrough
└── site/                            Deployable static Open Agentic Web bundle
    ├── index.html                   Engineering dashboard + official #agent-app mount
    ├── styles.css                   Dark/Light engineering UI + assistant CSS overrides
    ├── favicon.svg                  Vector instrument gauge icon
    ├── standards.js                 Pure IEC / NAMUR / ISA math engine (zero DOM deps)
    ├── script.js                    Shared page controller (App.page)
    ├── site.js                      Browser runtime bootstrap + confirmation dialog
    ├── site-actions.js              Local-only grounded actions registry
    ├── chat-follow.js               Non-intrusive chat auto-scroll helper
    ├── fieldops_desk.hocon          Source of truth for the 2-agent Neuro SAN network
    ├── fieldops_desk.network.json   Built JSON network (generated by build_network.mjs)
    ├── agent-manifest.json          Open Agentic Web manifest
    ├── links.json                   Published peer link map
    ├── agent-mcp.json               Generated static MCP descriptor
    ├── _headers                     CORS & sandbox-worker CSP headers (Netlify / CF Pages)
    ├── .well-known/                 Generated discovery files (nsdeploy.json, nsdeploy-agent.json)
    ├── bridge/                      Generated action-bridge.html, agent-manifest.json + bridge-actions.js
    ├── runtime/                     Unchanged reference browser runtime from agentic-web
    └── tests/                       Node unit & integration tests (agentified.test.mjs)
```

---

## Local Run & Conformance Verification

Requires **Node.js 22+** (verified with Node v24.22.1) and the official [`cognizant-ai-labs/agentic-web`](https://github.com/cognizant-ai-labs/agentic-web) scripts (`AGENTIC_WEB_DIR` points to your local clone of `agentic-web`).

### 1. Run Unit & Integration Tests (No API Key Required)

```bash
node --test "site/tests/*.test.mjs"
```

### 2. Verify Built Network & Discovery Files

```bash
node "$AGENTIC_WEB_DIR/skills/agentify-website/scripts/build_network.mjs" \
  site/fieldops_desk.hocon --manifest site/agent-manifest.json --check
```

### 3. Serve Locally with Proper CORS Headers

```bash
node "$AGENTIC_WEB_DIR/skills/agentify-website/scripts/serve_site.mjs" site --port 8080
```

Open `http://127.0.0.1:8080/`. To test the AI assistant live, expand **AI model settings**, enter your own provider API key (Otari, OpenRouter, OpenAI, Gemini, Anthropic, etc.) with a low spending limit, and select **Save and start**. When done testing locally, click **Delete setup** under **Advanced settings (optional)** and close the browser tab so no local key cookie remains.

> **Privacy note:** All calculators run locally in JavaScript. When you send a message in the AI assistant, your message and the page data returned by `website_*` tools are sent directly from your browser to the LLM provider you configure.

### 4. Verify Cross-Site Partner Discovery & Stage 1 Conformance

While `serve_site.mjs` is running on port `8080`:

```bash
# Verify other agentic websites can load this network and its action bridge
node "$AGENTIC_WEB_DIR/skills/agentify-website/scripts/check_partner.mjs" \
  http://127.0.0.1:8080/fieldops_desk

# Run full Stage 1 conformance check (files + headless Chrome page execution)
node "$AGENTIC_WEB_DIR/conformance/check_site.mjs" \
  http://127.0.0.1:8080/ --local-site
```

---

## Static HTTPS Deployment (GitHub Pages / Netlify / Cloudflare Pages)

Deploy the contents of `site/` directly to any static HTTPS host:

1. **GitHub Pages (zero config):** Push the contents of `site/` (or configure GitHub Pages to deploy from `site/` via GitHub Actions). GitHub Pages automatically serves HTTPS and `Access-Control-Allow-Origin: *` on all static JSON files.
2. **Netlify / Cloudflare Pages:** Publish `site/` directly; the included `site/_headers` file configures `Access-Control-Allow-Origin: *` on `agent-manifest.json`, `fieldops_desk.network.json`, `links.json`, `agent-mcp.json`, and `.well-known/*.json`, plus the strict CSP on `runtime/sandbox-worker.js` without blocking framing on `bridge/`.
3. **Verify your live HTTPS URL** before submitting:
   ```bash
   node "$AGENTIC_WEB_DIR/conformance/check_site.mjs" https://<your-domain>/
   ```

---

## Known Limitations & Scope Boundaries

- Runs strictly as a static browser bundle using the patched Open Agentic Web reference runtime; it cannot connect to live plant DCS/PLC/SIS hardware, modify control setpoints, approve physical safety bypasses, or dispatch external CMMS tickets.
- In the reference runtime, `read` and `write` site actions execute immediately without a confirmation dialog (only `irreversible` actions such as `issue_work_order` open the modal confirmation dialog).
- All published network files (including agent instructions) are public by design, and the visitor's chosen LLM provider must support browser CORS requests.

## License

Project source code is released under the [MIT License](LICENSE). The bundled runtime in `site/runtime/` is Apache 2.0 (see `site/runtime/LICENSE.txt`).
