// Integration test for the embedded document and its offline host.
// Built only by tools/windows.ps1 -Verify. It never shows a desktop window.
using System;
using System.Threading.Tasks;
using System.Windows.Forms;

namespace Snowbell {
    sealed partial class GameWindow {
        readonly Timer deadline = new Timer();
        void VerifyEmbeddedGame() {
            var formHandle = Handle;
            var viewHandle = browser.Handle;
            deadline.Interval = 24000;
            deadline.Tick += (s,e) => {Console.Error.WriteLine("Game startup timed out"); ExitTest(2);};
            deadline.Start();
            BeginInvoke(new Action(() => OnShownReady(this, EventArgs.Empty)));
            Application.Run();
        }
        void ExitTest(int code) {
            deadline.Stop();
            Environment.ExitCode = code;
            Application.ExitThread();
        }
        async void CheckLoadedDocument(bool success) {
            if (!success) {Console.Error.WriteLine("Offline document failed to load"); ExitTest(1);return;}
            try {
                const string check = @"(() => {
                    const canvas = document.getElementById('board');
                    if(!canvas || document.getElementById('boot'))return {
                        url:location.href, title:document.title, readyState:document.readyState, canvas:!!canvas,
                        body:document.body?.textContent?.trim().slice(0,60),
                        boot:document.getElementById('boot')?.textContent,
                        scripts:[...document.scripts].map(n=>n.text.length),
                        errors:window.integrationLog?.slice(0,5)
                    };
                    const context = canvas.getContext('2d');
                    const pixel = context.getImageData(canvas.width / 2, canvas.height * 211/900, 1, 1).data;
                    const label = document.getElementById('levelName').textContent;
                    const assets = Array.from(document.querySelectorAll('img[data-art]'));
                    const ready = assets.every(el=>el.complete && el.naturalWidth>0);
                    const hasBall = document.querySelectorAll('#pearls span').length === 7;
                    localStorage.setItem('embedded-test', 'ok');
                    const storage = localStorage.getItem('embedded-test')==='ok';
                    if(ready && hasBall && storage && pixel[0] > 195 && pixel[1] > 125 && pixel[2] < 130 && pixel[3] >= 245 && label==='初雪小镇')return true;
                    return {label,ready,hasBall,storage,pixel:[...pixel],resolution:[canvas.width,canvas.height]};
                })()";
                string result = null;
                for (int i=0;i<40;i++) {
                    await Task.Delay(125);
                    result=await browser.CoreWebView2.ExecuteScriptAsync(check);
                    if (result=="true") {
                        await VerifyAimAndImpact();
                        ExitTest(0);return;
                    }
                }
                Console.Error.WriteLine("Unexpected game state: "+result); ExitTest(1);
            } catch (Exception e) { Console.Error.WriteLine(e); ExitTest(1); }
        }
        async Task VerifyAimAndImpact() {
            // Move the aim across the top star, then hit it and the right
            // bell. The lower left should remain still for the first 2s.
            const string play = @"(() => {
                try {
                    const b=document.getElementById('board');
                    const rect=b.getBoundingClientRect();
                    const layers=[...document.querySelectorAll('#playfield canvas')];
                    const tile=document.createElement('canvas');
                    tile.width=200; tile.height=252;
                    const c=tile.getContext('2d',{willReadFrequently:true});
                    const read=()=>{
                        c.clearRect(0,0,200,252);
                        for(const el of layers) c.drawImage(el,-39,-532,800,900);
                        return c.getImageData(0,0,200,252).data;
                    };
                    let t=1000, worst=0;
                    const advance=()=>{
                        for(const cb of window.pendingGameFrames.splice(0))cb(t);
                        t+=1000/60;
                    };
                    const move=x=>b.dispatchEvent(new PointerEvent('pointermove',{
                        isPrimary:true,pointerType:'mouse',
                        clientX:rect.x+rect.width*x/800,clientY:rect.y+rect.height*375/900
                    }));
                    advance();
                    const initial=read();
                    const compare=()=>{
                        const now=read();let d=0;
                        for(let i=0;i<initial.length;i+=4){
                            const diff=Math.abs(now[i]-initial[i])+Math.abs(now[i+1]-initial[i+1])+Math.abs(now[i+2]-initial[i+2]);
                            if(diff>95) d++;
                        }
                        worst=Math.max(worst,d);
                    };
                    for(let i=0;i<40;i++){move(i%2?305:308);advance();if(i%6===0)compare();}
                    move(400);advance();
                    document.body.dispatchEvent(new KeyboardEvent('keydown',{key:' ',bubbles:true}));
                    for(let i=0;i<126;i++){advance();if(i%3===0)compare();}
                    const combo=Number(document.querySelector('#combo').textContent);
                    const attrs=b.getContext('2d').getContextAttributes();
                    const result={layers:layers.length,attrs,combo,worst,errors:window.integrationLog};
                    if(layers.length===1 && attrs.willReadFrequently && !attrs.desynchronized && combo>=6 && worst<45 && !window.integrationLog.length)return true;
                    return result;
                }catch(e){return String(e);}
            })()";
            var result=await browser.CoreWebView2.ExecuteScriptAsync(play);
            if (result!="true") throw new Exception("Unexpected WebView2 motion result: " + result);
            Console.WriteLine("PASS. WebView2 loaded the embedded game and saves. The unhit corner remained stable through rapid aim, star and bell impacts.");
        }
    }
}
