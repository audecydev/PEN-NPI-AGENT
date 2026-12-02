# Audecy NPI agents, v5

Brief to release NPI workbenches for the Wipro Hydraulics engagement. Hydraulic cylinders and writing instruments run on one multi agent core. Every stage is done by a Claude agent calling engineering tools; the page itself only calculates and draws.

| Page | Product | Archive |
|---|---|---|
| `/hydraulic` | Hydraulic cylinders: the P19110, P19112 and P19113 drawings plus sample records | Mostly sample |
| `/pen` | Pens: click, twist, capped, capless, magnetic and multi | 1,751 records from the 2010 to 2025 registers |

## Host it on your server

Needs Node 18 or later and an Anthropic API key.

```
cp .env.example .env        # put ANTHROPIC_API_KEY=sk-ant-... in it
npm install                 # CAD libraries for the 3D view, served from your server
npm run selftest            # checks the key, the model and a tool call round trip
npm start                   # http://your-server:8080
```

Or with Docker (includes CadQuery for STEP export):

```
docker build -t audecy-npi .
docker run -d -p 8080:8080 --env-file .env -v npi-data:/data audecy-npi
```

What the server does:
- **Relays every agent call** to the Anthropic API. The key stays on the server and never reaches a browser.
- **Checks the key at start.** The log and the home page say "agents are live", or why not.
- **Keeps the release archive on disk** (`data/releases-<pack>.json`), so everyone using the server shares it and the next search finds it.
- **Serves the CAD libraries itself**, so the 3D view does not depend on a CDN.
- **Writes STEP files** through CadQuery when it is installed.

Settings, in `.env` or the environment (the environment wins):
- `ANTHROPIC_API_KEY`: required
- `ANTHROPIC_MODEL`: default `claude-sonnet-5-5`
- `PORT`: default 8080
- `ACCESS_TOKEN`: if set, each browser opens `/?token=VALUE` once
- `DATA_DIR`: default `./data`
- `MAX_CONCURRENT`: model calls in flight at once, default 6
- `PYTHON`: interpreter with CadQuery, default `python3`

Put it behind your usual HTTPS reverse proxy (nginx, Caddy) for use outside the office network. Google Fonts load from the internet when available; without them the page falls back to system fonts.

## Deploy: Render (backend) + Cloudflare Pages (frontend)

1. **Backend on Render** (from `audecy-npi-agents/`):
   - Create a Web Service (or use the `render.yaml` blueprint).
   - **Root Directory:** `audecy-npi-agents` (if pushing the parent folder).
   - **Build Command:** `npm install --omit=optional && npm run build`
   - **Start Command:** `npm start`
   - **Health Check Path:** `/api/health`
   - **Environment Variables:** `ANTHROPIC_API_KEY` (required), `CORS_ORIGIN` (set to your Cloudflare Pages URL, e.g. `https://audecy-npi.pages.dev`, or `*`).
   - Note: On Render's free tier, the filesystem is ephemeral; attach a persistent disk and set `DATA_DIR=/data` if you want the shared release archive to persist across deploys. For server-side STEP export, deploy using the `Dockerfile` instead of the Node runtime.

2. **Frontend on Cloudflare Pages** (from `audecy-npi-agents/`):
   - **Root Directory:** `audecy-npi-agents` (if pushing the parent folder).
   - **Build Command:** `npm run build`
   - **Build Output Directory:** `dist`
   - **Environment Variable:** `BACKEND_URL=https://<your-render-service>.onrender.com`
   - Pages served: `/`, `/hydraulic`, and `/pen`. If `ACCESS_TOKEN` is set on Render, open the Pages URL once with `?token=VALUE`.

**Cost:** a full run from brief to release is about 50 to 100 model calls. The agent panel shows the calls and tokens used, next to the connection. System prompts and tools are cached between calls, which cuts the input cost.

## The agents

An orchestrator agent reads the project status and picks the next specialist. It sends each one an instruction and loops until every stage is current. Each specialist is its own Claude call, with its own system prompt and tools:

| Gate | Agent | Its job |
|---|---|---|
| G1 | Requirements | Read the brief, set the spec, mark what was stated and what was assumed, ask the engineer about gaps |
| G2 | Archive | Search the released records, open the close ones, decide reuse, mix or new |
| G3 | BOM | Decide every component: carry over, modify, bought out or new |
| G4 | Part design | Design every new part against its interfaces. Run the checks, fix what fails, then save |
| G5 | Design review | Recheck the assembly with the designed dimensions and write the risks |
| G6 | CAD | Build 3D solids of every part and the assembly, add features, check for overlaps, write the notes |
| G7 | DFM and DFA | Decide every manufacturing finding (accept, fix in design, change process); question which parts the assembly really needs (Boothroyd Dewhurst); choose the redesigns worth doing |
| G8 | Manufacturing | Match operations to machines and plan the gaps |
| G9 | Costing | Should cost and quote |
| G10 | Quality | DFMEA, process FMEA, control plan and SOP notes for this application |
| G11 | Release | Check the whole packet before release |

On the brief page, **Start the agents on this brief** runs the whole chain. When an agent asks a question you cannot skip, answer it in the agent panel; every agent sees the answer on its next run.

You can also type an instruction to the lead agent at any gate, for example "use a 122 mm barrel and recheck the refill fit". It changes the spec, the checks rerun, and any later stage that depended on it is marked out of date.

The calculations are deterministic tools the agents call: the engineering engine, the part design checks and the CAD kernel. The agents make the decisions. Without a model connection the page shows only the calculations and a rule based draft, labelled as such.

## Reliability with a real model

- Rate limits and overloads are retried with backoff, following the API's retry-after.
- Tool calls run one after another, since they change shared state.
- A tool that is given bad input returns the error to the agent, which corrects itself.
- If the orchestrator's plan is not valid, it is asked again. If it says "done" while agents are out of date, it is told which ones.

## Connecting a model

Open **Connection** at the top of the page. There are three options:

1. **Your API key in the page.** Paste an Anthropic key. Calls go straight from the browser to the Messages API, and the key stays in this browser.
2. **server.mjs relay.** Run `ANTHROPIC_API_KEY=sk-ant-... npm start`, then open `http://localhost:8787/hydraulic` or `/pen`. The key stays on the server. Set `ACCESS_TOKEN` to require a token from the page.
3. **Inside Claude.** When the page is opened as a Claude artifact, it uses the viewer's Claude.

Server settings:
- `ANTHROPIC_MODEL` (default `claude-sonnet-5-5`)
- `ANTHROPIC_BASE_URL`
- `PORT` (default 8787)
- `PYTHON` (used for STEP export)

## CAD

The CAD agent builds every part as a list of operations: revolve a profile, cylinders, boxes and extrusions, each one adding or cutting material. It uses the part design agent's dimensions where they exist, and estimates from the spec otherwise. Each part is labelled with which one it used.

- **In the browser:** JSCAD builds the solids and three.js shows them. The viewer has:
  - a section view;
  - an exploded view slider that spreads the parts in assembly order;
  - part chips to hide parts;
  - colours by material, or by designed, bought out and carried over.
  The libraries come from your server, or jsDelivr as a fallback.
- **Assembly half section drawing:** made from the same solids, with balloons, a parts list (part number, source and mass) and a title block. It downloads as SVG.
- **Overlap check:** the agent checks the pairs that must not overlap. A real overlap is reported as a CAD issue and blocks release.
- **Exports per part and for the assembly:** STL; DXF section profiles; a CadQuery script that rebuilds the same solids.
- **STEP:** `server.mjs` writes STEP through `tools/step.py` when CadQuery is installed (`pip install cadquery`). Without the server, run the CadQuery script yourself.

JSCAD and CadQuery volumes agree to within 0.4 % on the test parts.

## Build and test

```
npm install          # only for the tests; the pages need nothing installed
npm run build        # writes dist/*.html from core/ and packs/
npm test             # hydraulic engine cases
node test/cad_check.cjs pen '[{"mech":"click"}]'
python3 test/agent_e2e.py hydraulic   # or pen; needs Playwright
```

`test/mock_anthropic.py` is a scripted stand in for the Messages API. It also fails once on purpose (an overloaded reply, and a plan that is not JSON), to prove the retries. `test/agent_e2e.py` runs it through both connection options. A run against a real key is `npm run selftest`, then the page.

The scripted model proves the plumbing: the orchestrator choosing agents, tools running in the page, the part design agent failing a check and fixing it, and the CAD agent building and checking the assembly. It says nothing about how good a real model's judgement is.

## Layout

- `core/agentcore.js`: orchestrator, agent loop, connections, generic tools and agent panels
- `core/cad.js`: CAD kernel wrapper, viewer (section, exploded, hide, colour), half section drawing, exports and CAD tools
- `core/dfx.js`: DFA and DFM engine, PFMEA draft, SOPs, the DFM and DFA agent's tools and page
- `core/shell.html`: page shell and styles
- `packs/<product>/`:
  - `engine.js`: engineering rules, archive search, parts, process, cost, FMEA
  - `design.js`: part design briefs, checks and drawings
  - `cadparts.js`: CAD templates for each part
  - `dfx.js`: DFA part answers and times, DFM checks for this product
  - `agents.js`: agent prompts and pack tools
  - `ui.js`: the pages
  - `scenarios.js`: test cases
- `server.mjs`: host, API relay, release archive, CAD libraries and STEP export
- `scripts/selftest.mjs`: key, model and tool call check
- `legacy/`: the earlier rule based pen page, v2.1

## Data status

Plant models, machine rates, costs and most hydraulic archive records are sample values. Replace them with Wipro data before quoting from these tools. Material values and design formulas are planning level. An engineer checks and signs every drawing before release.

Prepared by Audecy AI Technologies Pvt. Ltd., NITK STEP, Surathkal.
