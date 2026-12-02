"""End to end agent test with the scripted model (test/mock_anthropic.py), on both connection paths:
  1. API key in the browser: the page calls the (mock) Messages API directly with the key
  2. server.mjs relay: the key stays on the server
Loads the 'new' test case, runs all agents through the orchestrator, then checks every
gate, the part designs, a question to the engineer and a chat instruction."""
import asyncio, subprocess, os, time, sys, pathlib
from playwright.async_api import async_playwright
HERE = pathlib.Path(__file__).parent.parent
async def wait_idle(pg, n=240):
    for _ in range(n):
        await pg.wait_for_timeout(250)
        if not await pg.locator("#agentstop").count(): return
LIB = {"@jscad/modeling@2.13.0/dist/jscad-modeling.min.js": "node_modules/@jscad/modeling/dist/jscad-modeling.min.js", "three@0.160.0/build/three.min.js": "node_modules/three/build/three.min.js"}
async def libs(route):
    for k, v in LIB.items():
        if route.request.url.endswith(k): return await route.fulfill(path=str(HERE / v), content_type="application/javascript")
    await route.abort()
PACK = sys.argv[1] if len(sys.argv) > 1 else "hydraulic"
P = {"hydraulic": {"tags": ("bore", "pin"), "msg": "use a 70 rod", "field": "#f-rod", "kpi": "closed length"},
     "pen": {"tags": ("mech", "refill"), "msg": "use a 122 barrel", "field": "#f-barrelLen", "kpi": "overall length"}}[PACK]
async def run(pg, label):
    errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
    await pg.route("https://cdn.jsdelivr.net/**", libs)
    await pg.select_option("#scenario", "new"); await pg.wait_for_timeout(300)
    print(f"[{label}] running all agents", flush=True)
    await pg.click("#agentall"); await pg.wait_for_timeout(500); await wait_idle(pg)
    print(f"[{label}] idle", flush=True)
    plan = await pg.locator(".agentpanel details.steps").first.inner_text()
    print(f"[{label}] orchestrator plan:", " > ".join(l.split(" ")[0] + " " + l.split(" ")[1] for l in plan.split("\n")[1:] if l.strip())[:400])
    for g in ["intake", "match", "parts", "partdesign", "design", "cad", "dfx", "plant", "cost", "docs", "release"]:
        await pg.locator(f"aside [data-gate={g}]").click(); await pg.wait_for_timeout(120)
        head = await pg.locator(".agentpanel .panelhead").inner_text()
        print(f"[{label}] {g:10}", head.replace("\n", " | "))
    await pg.locator("aside [data-gate=partdesign]").click(); await pg.wait_for_timeout(150)
    print(f"[{label}] part designs:", (await pg.locator("main .panel:not(.agentpanel) .panelhead").all_inner_texts()))
    await pg.locator("aside [data-gate=cad]").click(); await pg.wait_for_timeout(1500)
    print(f"[{label}] CAD:", (await pg.locator(".arow .hint").first.inner_text()), "| overlap panel:", (await pg.locator("main .panel").nth(3).inner_text())[:160].replace("\n", " "), "| canvas:", await pg.locator("#cadview canvas").count())
    if label == "key": await pg.screenshot(path=str(HERE / f"cad-{PACK}.png"))
    if label == "key":
        await pg.locator("#cadexplode").fill("100"); await pg.wait_for_timeout(500)
        await pg.locator("[data-cadcol=source]").click(); await pg.locator("[data-cadhide]").first.click(); await pg.wait_for_timeout(500)
        await pg.locator("#cadview").scroll_into_view_if_needed(); await pg.locator("#cadview").screenshot(path=str(HERE / f"exploded-{PACK}.png"))
        print(f"[{label}] exploded view: chips", await pg.locator("[data-cadhide]").count(), "hidden", await pg.locator('[data-cadhide][aria-pressed="false"]').count())
    await pg.locator("aside [data-gate=dfx]").click(); await pg.wait_for_timeout(200)
    print(f"[{label}] DFM/DFA:", " | ".join(t.replace("\n", " ") for t in (await pg.locator(".kpi").all_inner_texts())[:6]), "| agent review:", await pg.locator("text=Agent review").count())
    await pg.locator("aside [data-gate=docs]").click(); await pg.wait_for_timeout(200)
    print(f"[{label}] docs: PFMEA rows", await pg.locator("text=Process FMEA").count(), "SOPs", await pg.locator("details.sop").count())
    await pg.locator("aside [data-gate=design]").click(); await pg.wait_for_timeout(150)
    print(f"[{label}] {P['kpi']} kpi:", (await pg.locator(".kpi").nth(3).inner_text()).replace("\n", " "))
    await pg.locator("aside [data-gate=release]").click(); await pg.wait_for_timeout(150)
    print(f"[{label}] release:", (await pg.locator(".checks").inner_text()).replace("\n", " | ")[:500])
    if label == "key":
        await pg.locator("aside [data-gate=partdesign]").click(); await pg.wait_for_timeout(200)
        await pg.screenshot(path=str(HERE / f"pd-{PACK}.png"), full_page=True)
    await pg.locator("aside [data-gate=intake]").click(); await pg.wait_for_timeout(150)
    print(f"[{label}] tags {P['tags']}:", await pg.inner_text(f"#src-{P['tags'][0]}"), "/", await pg.inner_text(f"#src-{P['tags'][1]}"), "| questions:", await pg.locator(".q").count())
    await pg.fill("#agentmsg", P["msg"]); await pg.click("#agentsend"); await pg.wait_for_timeout(400); await wait_idle(pg)
    print(f"[{label}] after chat:", await pg.input_value(P["field"]), "| stale notes:", await pg.locator(".warnline").count())
    print(f"[{label}] page errors:", errs); return not errs
async def main():
    mock = subprocess.Popen([sys.executable, str(HERE/"test/mock_anthropic.py"), "8901"])
    static = subprocess.Popen([sys.executable, "-m", "http.server", "8903", "--directory", str(HERE/"dist")], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    srv = subprocess.Popen(["node", str(HERE/"server.mjs")], env=dict(os.environ, ANTHROPIC_API_KEY="server-key", ANTHROPIC_BASE_URL="http://127.0.0.1:8901", PORT="8902"), stdout=subprocess.DEVNULL)
    time.sleep(1.2); ok = True
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch()
            pg = await b.new_page(viewport={"width": 1440, "height": 1000})
            await pg.goto(f"http://localhost:8903/{PACK}-npi-agent.html"); await pg.wait_for_timeout(1200)
            print("[key] before:", await pg.inner_text("#status"))
            await pg.click("#connbtn"); await pg.check("input[name=pref][value=api]")
            await pg.fill("#ckey", "sk-ant-test"); await pg.fill("#cbase", "http://127.0.0.1:8901")
            await pg.click("#ctest"); await pg.wait_for_timeout(800); print("[key] test:", await pg.inner_text("#cmsg"))
            await pg.click("#connx"); await pg.wait_for_timeout(200)
            ok &= await run(pg, "key")
            await pg.close()
            pg2 = await b.new_page(viewport={"width": 1440, "height": 1000})
            await pg2.goto(f"http://localhost:8902/{PACK}"); await pg2.wait_for_timeout(1200)
            print("[server] status:", (await pg2.inner_text("#status")).replace("\n", " "))
            ok &= await run(pg2, "server")

            await b.close()
    finally:
        srv.terminate(); static.terminate(); mock.terminate()
    sys.exit(0 if ok else 1)
asyncio.run(main())
