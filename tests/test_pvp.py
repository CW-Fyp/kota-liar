# Ujian PvP: 2 tab (transport tempatan). A tembak B, B tumbuk A, mod pasif, tumpas & mesej kill.
import asyncio, json
from playwright.async_api import async_playwright
BASE='http://localhost:8090/?net=local&q=low&debug&time=16'
ARGS=['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows']
STEP="(async(n)=>{const g=__game; for(let i=0;i<n;i++){g.frame(); await new Promise(r=>setTimeout(r,30));}})"
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=ARGS)
        ctx = await b.new_context(viewport={'width':1280,'height':720}); logs=[]
        A = await ctx.new_page(); B = await ctx.new_page()
        for n,pg in (('A',A),('B',B)):
            pg.on('pageerror', lambda e, n=n: logs.append(f'{n}[pageerror] {e}'))
            pg.on('console', lambda m, n=n: logs.append(f'{n}[{m.type}] {m.text}') if m.type=='error' else None)
        await A.goto(BASE+'&auto=host&room=PVP1&name=Emran'); await A.wait_for_timeout(16000)
        await B.goto(BASE+'&auto=join&room=PVP1&name=Kawan'); await B.wait_for_function('window.__game && __game.player && __game.remotes.size>0', timeout=90000); await A.wait_for_function('__game.remotes.size>0', timeout=30000)
        ev = lambda pg, js: pg.evaluate(js)
        for pg in (A,B): await pg.evaluate("(()=>{const g=__game; g.r.gl.setAnimationLoop(null); g._rr=g.r.render; g.r.render=()=>{}; g.clock.getDelta=()=>1/30;})()")
        step = lambda pg, n: pg.evaluate(STEP+f"({n})")
        async def both(n=6, k=3):
            for _ in range(k): await step(A,n); await step(B,n)
        # B berdiri 8m di depan A; A pegang pistol & bidik
        await ev(B,"(()=>{const g=__game; g.player.x=6; g.player.z=10; g.player.yaw=Math.PI;})()")
        await ev(A,"(()=>{const g=__game; g.player.x=6; g.player.z=2; g.player.y=g.city.heightAt(6,2); g.combat.give('pistol',24); g.combat.equip('pistol'); g.input.locked=true; g.input.keys.add('Mouse2'); g.rig.yaw=0; g.rig.pitch=0.05;})()")
        await ev(B,"(()=>{const g=__game; g.player.y=g.city.heightAt(6,10);})()")
        await both()
        print('A nampak B', await ev(A,"(()=>{const r=__game.remotes.get('p1'); return [Math.round(r.x),Math.round(r.z), __game.combat.targets().filter(t=>t.remote).length]})()"))
        print('B nampak A pegang', await ev(B,"(()=>{const r=__game.remotes.get('host'); return [r.wp, r.char.aiming]})()"))
        # A tembak 3 das terus ke arah B
        for i in range(3):
            r = await ev(A,"(()=>{const g=__game; const r=g.remotes.get('p1'); const c=g.r.camera; const T=c.position.constructor; c.lookAt(r.x, r.y+1.1, r.z); g.combat.cool=0; const before=g.session? 1:0; g.combat._shoot({range:80}); return 1})()")
            await both(4,2)
        print('B hp selepas 3 das', await ev(B,"[+__game.vitals.hp.toFixed(0), __game.vitals.dead]"))
        # mod pasif B: A tak boleh sasar B
        await ev(B,"(()=>{__game.save.settings.pvp=false;})()"); await both()
        print('pasif: sasaran remote di A', await ev(A,"__game.combat.targets().filter(t=>t.remote).length"))
        await ev(B,"(()=>{__game.save.settings.pvp=true;})()"); await both()
        # tumpaskan B dengan beberapa das lagi
        for i in range(4):
            await ev(A,"(()=>{const g=__game; const r=g.remotes.get('p1'); if(!r) return; g.r.camera.lookAt(r.x, r.y+1.1, r.z); g.combat._shoot({range:80});})()")
            await both(4,2)
        await both(10,3)
        print('B mati?', await ev(B,"[__game.vitals.dead, __game.state, __game.save.stats.deaths||0]"))
        await A.wait_for_timeout(2500); await both(4,2)
        print('B selepas respawn', await ev(B,"[__game.state, document.getElementById('resultsTitle').textContent, __game.vitals.hp]"))
        print('A wang/toast', await ev(A,"[__game.save.money, document.getElementById('toast').innerText]"))
        await ev(A,"void(__game.r.render=__game._rr)"); await ev(B,"void(__game.r.render=__game._rr)")
        await A.evaluate("__game.frame()"); await A.screenshot(path='/tmp/pvpA.png')
        await B.evaluate("__game.frame()"); await B.screenshot(path='/tmp/pvpB.png')
        for l in logs[:20]: print(l)
        await b.close()
asyncio.run(main())
