# Ujian multiplayer: 2 tab (host + klien) melalui BroadcastChannel tempatan
import asyncio, json
from playwright.async_api import async_playwright
BASE='http://localhost:8080/?net=local&q=low&debug&time=16'
async def ev(pg, js):
    return await pg.evaluate(js)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows'])
        ctx = await b.new_context(viewport={'width':1280,'height':720})
        logs=[]
        A = await ctx.new_page(); B = await ctx.new_page()
        for n,pg in (('A',A),('B',B)):
            pg.on('console', lambda m, n=n: logs.append(f'{n}[{m.type}] {m.text}') if m.type=='error' or (m.type=='warning' and 'GPU stall' not in m.text and 'AudioContext' not in m.text) else None)
            pg.on('pageerror', lambda e, n=n: logs.append(f'{n}[pageerror] {e}'))
        await A.goto(BASE+'&auto=host&room=TEST&name=Emran'); await A.wait_for_timeout(18000)
        print('A', await ev(A,"[__game.state, __game.session && __game.session.id]"))
        await B.goto(BASE+'&auto=join&room=TEST&name=Kawan'); await B.wait_for_timeout(18000)
        print('B', await ev(B,"[__game.state, __game.session && __game.session.id, [...__game.session.players.values()].map(p=>p.name)]"))
        print('A players', await ev(A,"[...__game.session.players.values()].map(p=>p.name)"))
        # Letak B betul-betul di hadapan A supaya kelihatan
        await ev(B,"(()=>{const g=__game,a=g.player; a.x=g.city.spawn.x+3; a.z=g.city.spawn.z+6;})()")
        await ev(A,"(()=>{const g=__game; g.rig.yaw=0.45; g.rig.pitch=0.2;})()")
        await ev(B,"__game.sendChat('Jom lumba!')")
        await A.wait_for_timeout(3000)
        print('A sees remotes', await ev(A,"[...__game.remotes.values()].map(r=>[r.info.name, +r.x.toFixed(1), +r.z.toFixed(1)])"))
        print('A chat', await ev(A,"document.getElementById('chatLog').innerText"))
        await A.bring_to_front(); await A.wait_for_timeout(1500)
        await A.screenshot(path='/tmp/mpA.png')
        # B ambil kereta parkir terdekat & pandu sedikit
        r = await ev(B,"(()=>{const g=__game; let best=null,bd=1e9; for(const c of g.parked.values()){const d=Math.hypot(c.x-g.player.x,c.z-g.player.z); if(c.slot>=0&&d<bd){bd=d;best=c;}} g.player.x=best.x+2; g.player.z=best.z; const f=g.nearestCar(5); g.enterCar(f); return [best.id, f.kind];})()")
        print('B took', r)
        await B.wait_for_timeout(1500)
        for l in logs: print(l)
        logs.clear()
        await B.wait_for_timeout(2500)
        print('A parked hidden?', await ev(A,f"(()=>{{const c=__game.parked.get('{r[0]}'); return c? c.slot : 'gone'}})()"), 'A remote car:', await ev(A,"[...__game.remotes.values()].map(r=>r.carId)"))
        print('exit', await ev(B,"(()=>{try{__game.exitCar(); return 'ok'}catch(e){return String(e.stack)}})()")); await B.wait_for_timeout(2500)
        print('A after drop slot', await ev(A,f"__game.parked.get('{r[0]}')?.slot"), await ev(A,'JSON.stringify(__game.session.world.cars)'), await ev(A,'[...__game.session.players.keys()]'), await ev(A,'[...__game.session.tr.seen.keys()]'))
        # Lumba: host mula, kedua-dua teleport ke setiap checkpoint
        print('race', await ev(A,"(()=>{try{__game.hostStartRace(); return [__game.race.state]}catch(e){return String(e.stack)}})()"))
        for l in logs: print(l)
        await A.wait_for_timeout(1500)
        print('B race', await ev(B,"[__game.race.state, __game.race.cps && __game.race.cps.length]"))
        await B.bring_to_front(); await B.wait_for_timeout(500); await B.screenshot(path='/tmp/mpB_count.png')
        await A.wait_for_timeout(5000)
        js = "(async()=>{const g=__game; const cps=g.race.cps.slice(); for(let i=g.race.idx;i<cps.length;i++){const c=cps[i]; const v=g.player.vehicle; if(!v) break; v.x=c.x; v.z=c.z; g.frame(); await new Promise(r=>setTimeout(r,300));} return [g.race.state, g.state]})()"
        print('B race end', await ev(B, js))
        await A.bring_to_front(); await A.wait_for_timeout(300)
        print('A after B finish', await ev(A,"[__game.state, __game.race.state, document.getElementById('resultsList').innerText, JSON.stringify(__game.raceResults), JSON.stringify(__game.raceOrder)]"))
        print("A race end", await ev(A, js))
        await A.wait_for_timeout(3000)
        print('A state', await ev(A,"[__game.state, document.getElementById('resultsList').innerText, __game.save.money]"))
        print('B state', await ev(B,"[__game.state, document.getElementById('resultsList').innerText, __game.save.money]"))
        await A.screenshot(path='/tmp/mpA_results.png')
        # B keluar -> A dapat leave
        await ev(B,"__game.quit()"); await A.wait_for_timeout(2000)
        print('A remotes after leave', await ev(A,"__game.remotes.size"), await ev(A,"__game.session.players.size"))
        for l in logs[:40]: print(l)
        await b.close()
asyncio.run(main())
