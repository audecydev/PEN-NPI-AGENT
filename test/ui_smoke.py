"""Browser smoke test. Needs: pip install playwright && python -m playwright install chromium.
Run `npm run build` first. Loads every test case, opens every gate, types a free brief, checks for page errors."""
import asyncio, pathlib, sys
from playwright.async_api import async_playwright
PAGE = (pathlib.Path(__file__).parent.parent / "dist" / "hydraulic-npi-agent.html").resolve().as_uri()
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); pg = await b.new_page(viewport={"width": 1440, "height": 1000})
        errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
        await pg.goto(PAGE); await pg.wait_for_timeout(1000)
        ids = await pg.evaluate("()=>[...document.querySelectorAll('#scenario option')].map(o=>o.value)")
        for i in ids:
            await pg.select_option("#scenario", i); await pg.wait_for_timeout(100)
            for g in ["match", "parts", "design", "plant", "cost", "docs", "release"]:
                el = pg.locator(f"aside [data-gate={g}]")
                if await el.is_enabled(): await el.click(); await pg.wait_for_timeout(40)
            await pg.locator("aside [data-gate=intake]").click()
        await pg.fill("#brief", "Tractor loader cylinder, 63 bore, 36 rod, 400 stroke, spherical bearings both ends, 200 bar, 600 a month")
        await pg.wait_for_timeout(700)
        assert await pg.input_value("#f-bore") == "63" and await pg.input_value("#f-stroke") == "400"
        await b.close()
        print(f"{len(ids)} cases clicked through, {len(errs)} page errors"); sys.exit(1 if errs else 0)
asyncio.run(main())
