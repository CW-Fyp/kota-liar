import asyncio, json
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
        pg = await b.new_page(viewport={'width':1280,'height':720}); logs=[]
        pg.on('pageerror', lambda e: logs.append(str(e)))
        await pg.goto('http://localhost:8080/?auto=solo&q=low&debug&time=12'); await pg.wait_for_timeout(18000)
        st = lambda: pg.evaluate("(()=>{const g=__game,p=g.player,v=p.vehicle; return v?{car:1,x:+v.x.toFixed(1),z:+v.z.toFixed(1),kmh:Math.round(Math.abs(v.vF)*3.6),yaw:+v.yaw.toFixed(2)}:{car:0,x:+p.x.toFixed(1),z:+p.z.toFixed(1),anim:p.anim}})()")
        await pg.keyboard.down('w'); await pg.keyboard.down('Shift'); await pg.wait_for_timeout(2500); print('lari', await st())
        await pg.keyboard.up('w'); await pg.keyboard.up('Shift'); await pg.wait_for_timeout(500)
        # pergi ke kereta parkir terdekat & tekan F
        await pg.evaluate("(()=>{const g=__game; let best=null,bd=1e9; for(const c of g.parked.values()){const d=Math.hypot(c.x-g.player.x,c.z-g.player.z); if(c.slot>=0&&d<bd){bd=d;best=c;}} g.player.x=best.x+2.2; g.player.z=best.z;})()")
        await pg.wait_for_timeout(500); print('prompt', await pg.evaluate("document.getElementById('prompt').innerText"))
        await pg.keyboard.press('f'); await pg.wait_for_timeout(800); print('naik', await st())
        await pg.keyboard.down('w'); await pg.wait_for_timeout(4000); print('pecut 4s', await st())
        await pg.keyboard.down('a'); await pg.wait_for_timeout(1500); print('belok kiri', await st()); await pg.keyboard.up('a')
        await pg.wait_for_timeout(4000); print('terus', await st())
        await pg.screenshot(path='/tmp/drive.png')
        await pg.keyboard.up('w'); await pg.keyboard.down('s'); await pg.wait_for_timeout(3000); await pg.keyboard.up('s'); print('brek', await st())
        await pg.keyboard.press('f'); await pg.wait_for_timeout(800); print('turun', await st())
        print('errors', logs[:5])
        await b.close()
asyncio.run(main())
