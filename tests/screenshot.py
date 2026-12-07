import asyncio, sys, json
from playwright.async_api import async_playwright
URL = sys.argv[1]; OUT = sys.argv[2]; WAIT = float(sys.argv[3]) if len(sys.argv)>3 else 8
SCRIPT = sys.argv[4] if len(sys.argv)>4 else ''
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--autoplay-policy=no-user-gesture-required'])
        pg = await b.new_page(viewport={'width':1280,'height':720})
        logs=[]
        pg.on('console', lambda m: logs.append(f'[{m.type}] {m.text}') if m.type in ('error','warning') else None)
        pg.on('pageerror', lambda e: logs.append(f'[pageerror] {e}'))
        await pg.goto(URL)
        await pg.wait_for_timeout(int(WAIT*1000))
        if SCRIPT:
            r = await pg.evaluate(SCRIPT)
            if r is not None: print('EVAL:', json.dumps(r)[:2000])
            await pg.wait_for_timeout(2500)
        await pg.screenshot(path=OUT)
        st = await pg.evaluate("window.__game ? [window.__game.state, window.__game.fps] : null")
        print('STATE', st)
        for l in logs[:30]: print(l)
        await b.close()
asyncio.run(main())
