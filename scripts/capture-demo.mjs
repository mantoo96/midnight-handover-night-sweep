// Recreate the submission media from the real, disconnected production game.
import { chromium } from 'playwright-core';
import { mkdir, mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { performance } from 'node:perf_hooks';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
const exec = promisify(execFile);
const media = fileURLToPath(new URL('../media/', import.meta.url));
const game = new URL('../dist/offline.html', import.meta.url).href;
const tmp = await mkdtemp(join(tmpdir(), 'midnight-media-'));
const sleep = ms => new Promise(r => setTimeout(r, ms));
await mkdir(media, {recursive:true});
const browser = await chromium.launch({channel:'chromium'});

async function ready(p) {
  await p.locator('.hotspot-button:enabled').first().waitFor();
}
async function image(p,name) {
  await p.evaluate(() => document.fonts.ready);
  await p.mouse.move(2,2);
  await p.screenshot({path:join(media,name+'.png'),animations:'disabled'});
}
async function stills() {
  const desktop = await browser.newContext({viewport:{width:1440,height:900},offline:true});
  const p = await desktop.newPage(); await p.goto(game); await p.locator('.start-button').waitFor();
  await p.locator('.preview-photo img').evaluateAll(els=>Promise.all(els.map(e=>e.decode())));
  await image(p,'home');
  await p.locator('.start-button').click();await ready(p);
  await p.locator('.scene-card').first().locator('.hotspot-button').first().click();
  await p.locator('.hint-button').click();await p.locator('.feedback-toast').waitFor({state:'hidden'});
  await image(p,'investigation');
  for(const i of [1,2]) await p.locator('.scene-card').nth(i%2).locator('.hotspot-button').nth(i).click();
  await p.locator('.result-success').waitFor();await p.locator('.best-score-row em').waitFor();
  await image(p,'handover');await desktop.close();
  const mobile=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true,offline:true});
  const phone=await mobile.newPage();await phone.goto(game);await phone.locator('.start-button').waitFor();await image(phone,'mobile');
  await mobile.close();
}
async function recording() {
  // Captions and pointer sit OUTSIDE the game. No clock, score, or board state is injected.
  const shell='<!doctype html><meta charset="utf-8"><style>*{box-sizing:border-box}html,body{margin:0;width:100%;height:100%;overflow:hidden;background:#17111d;color:#f8eddc;font-family:"PingFang SC","Microsoft YaHei",sans-serif}body{display:grid;grid-template-rows:minmax(0,1fr) 86px}iframe{width:100%;height:100%;border:0}aside{display:flex;align-items:center;gap:26px;padding:0 48px;background:#231927;border-top:2px solid #b78363}aside b{font-size:16px;color:#e6b48e;letter-spacing:2px}aside strong,aside small{display:block}aside strong{font-size:25px;line-height:1.45}aside small{font-size:17px;color:#d4bdcb}aside i{margin-left:auto;color:#d9b18f;font:17px monospace}#cursor{position:fixed;left:-99px;top:-99px;pointer-events:none;width:24px;height:24px;border:2px solid #ffdfb8;border-radius:50%;box-shadow:0 0 0 3px #30202d99,0 0 14px #fff3;background:#f5b57b30;transform:translate(-50%,-50%);transition:left .32s ease,top .32s ease}#cursor.tap{background:#ffe2a9ba}</style><iframe title="午夜巡查" src="'+game+'"></iframe><aside><b>现场实录<br>MIDNIGHT</b><div><strong id="zh">午夜巡查：谁动过旅店前台？</strong><small id="en">Midnight Handover · A spot-the-difference mystery</small></div><i id="step">01 / 08</i></aside><span id="cursor"></span>';
  const wrapper=join(tmp,'screen.html');await writeFile(wrapper,shell);
  const c=await browser.newContext({viewport:{width:1600,height:900},offline:true,recordVideo:{dir:tmp,size:{width:1600,height:900}}});
  const p=await c.newPage();const video=p.video();await p.goto(pathToFileURL(wrapper).href);
  const f=p.frameLocator('iframe');await f.locator('.start-button').waitFor();
  const t0=performance.now();
  const at=s=>sleep(Math.max(0,s*1000-(performance.now()-t0)));
  const cap=(step,cn,en)=>p.evaluate(([n,zh,en])=>{document.querySelector('#step').textContent=String(n).padStart(2,'0')+' / 08';document.querySelector('#zh').textContent=zh;document.querySelector('#en').textContent=en;},[step,cn,en]);
  async function tap(locator,point) {
    await locator.scrollIntoViewIfNeeded();const box=await locator.boundingBox();
    if(!box) throw Error('Missing visible control');
    const x=box.x+box.width*(point?point[0]/480:.5),y=box.y+box.height*(point?point[1]/320:.5);
    await p.evaluate(([x,y])=>{const el=document.querySelector('#cursor');el.style.left=x+'px';el.style.top=y+'px';},[x,y]);
    await p.mouse.move(x,y,{steps:12});await sleep(380);
    await p.evaluate(()=>document.querySelector('#cursor').classList.add('tap'));
    await p.mouse.click(x,y);await sleep(160);await p.evaluate(()=>document.querySelector('#cursor').classList.remove('tap'));
  }
  const board=(side,xy)=>tap(f.locator('.hotspot-layer').nth(side),xy);
  await at(5);await cap(2,'前台只有 45 秒。对照交班前后的两张照片，找出三处变化。','You have 45 seconds. Compare the two photographs and find three changes.');
  await tap(f.locator('.start-button'));await f.locator('.hotspot-button:enabled').first().waitFor();
  await at(10);await cap(3,'短针走过了好几个钟点。点左图，两张图都会留下标记。','The hour hand jumped. Either photo confirms the same clue for 120 points.');
  await board(0,[77,58]);await at(14);await board(1,[77,58]);
  await at(17);await cap(4,'同一处只计一次。误点扣 25 分；每关还可看一条免费提示。','Duplicates are free; a miss costs 25. Each case offers one optional hint.');
  await board(1,[260,36]);await at(20.5);await tap(f.locator('.hint-button'));
  await at(24);await cap(5,'猫画像旁的钥匙、地毯上的湿脚印，补齐了这张交接单。','A key beside the portrait and two wet paw prints complete the handover.');
  await board(1,[407,109]);await at(29);await board(0,[241,276]);await f.locator('.result-success').waitFor();
  await at(31.5);await cap(6,'最后一次命中就封存成绩。剩余每秒加 10 分，交接单解释每条线索。','Your final tap locks the score. Remaining seconds earn a bonus and the evidence is filed.');
  await at(37);await tap(f.locator('.next-level-button'));await f.locator('.hotspot-button:enabled').first().waitFor();
  await cap(7,'第二站是女巫厨房：对照铜钟、配方卷轴和锅里的蒸汽。','Next: the witch’s kitchen. Inspect the clock, the recipe, and the steam.');
  await at(40);await board(0,[390,67]);await at(42.5);await board(1,[100,181]);await at(45);await board(1,[257,170]);
  await f.locator('.next-level-button').waitFor();await at(47.5);await tap(f.locator('.next-level-button'));
  await cap(8,'最后一站是墓园。三处现场、九条线索，中英双语，一个离线文件。','Last stop: the cemetery. Three cases, nine clues, two languages, one offline file.');
  await at(50);await tap(f.locator('.language-toggle'));await at(52);await board(1,[398,168]);
  await at(56);await c.close();
  const raw=await video.path();
  await exec('ffmpeg',['-hide_banner','-loglevel','error','-y','-i',raw,'-an','-vf','fps=25','-c:v','libx264','-preset','medium','-crf','22','-pix_fmt','yuv420p','-movflags','+faststart',join(media,'walkthrough.mp4')],{maxBuffer:1024*1024});
}
try {await stills();console.log('Four screenshots saved.');await recording();console.log('Captioned MP4 saved.');}
finally {await browser.close();await rm(tmp,{recursive:true,force:true});}
