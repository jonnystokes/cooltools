
(function(root){"use strict";const OS=root.OS,{esc,sign,fmt}=OS,add=OS.files.add,B=()=>OS.build;const count=l=>{const c={};for(const n of l)c[n]=(c[n]||0)+1;return Object.entries(c)};add("Desktop/Read me first.txt","text",`# Read me first

Hello! This computer belongs to whoever sits in front of it.

- Press the paw at the lower left: all programs are there.
- Out here everything opens with a double-click. The right button knows what else can be done. (With a finger: one tap opens, holding asks.)
- Everything about your build is true. It is counted anew whenever you change something.
- Everything else is for fun.
- Nothing you do in here leaves this browser.

Things people find sooner or later: a duck, a letter from Aunt Carol, a door that says "Do not open".

PS: Yes, it can. On medium.`);add("Documents/Letter from Aunt Carol.txt","text",`# About my table

Dear you,

I hear my folding table is now holding up a computer. That is lovely. It has held up eleven birthday parties, one wedding cake (three floors) and your uncle.

Please remember:
- It is only lent.
- The leg with the tape is the good leg.
- No soldering without something under it. I know about the burn. I have known since 1998.
- If anybody asks, it was $5, firm.

Love,
Carol

PS: What is a "PCIe lane", and does it need ironing?`);add("Documents/Second letter from Aunt Carol.txt","text",()=>{const b=B(),n=b.cards.length;return`# Is my table still in one piece?

Dear you,

the neighbours say your window glows at night. ${n?`You told me "just one card". I am told it is ${fmt.many(n,"card")} now.`:"You told me there would be a graphics card. I am told there is none, and that you are staring at a black screen. Eat something."}

${b.watts>1440?`Your uncle worked it out: ${fmt.watts(b.watts)}. That is ${(b.watts/1500).toFixed(1)} of my big hair dryers. At once. All day.`:`Your uncle worked it out: ${fmt.watts(b.watts)}. My hair dryer takes 1,500, so I suppose it is all right.`}

I am bringing soup on Sunday. Please clear a corner of the table. MY table.

Love,
Carol`});add("Documents/The battery's diary.txt","text",`# Diary of a battery (12 V, 60 Ah, mostly)

**Day 1.** New. Shiny. They say I will start a truck.

**Day 2.** I started a truck!

**Day 3,650.** Ten years. The truck is gone. I am not.

**Day 9,112.** Somebody replaced one of my caps with a cork. Honestly? More comfortable.

**Day 12,870.** Wrote "wash me" in my own dust. Nobody has.

**Day 14,020.** A new job. An inverter with a face sits on me and worries.

**Day 14,021.** They added another card.

**Day 14,022.** They added another card. The inverter beeped. I told it: we have an hour and nine minutes, use them well.

**Day 14,023.** Refilled with hope. Good-ish.`);add("Documents/The Plan.txt","text",()=>{const n=B().cards.length;return`# THE PLAN

1. One card = good
2. Four cards = very good
3. Five cards = better! (power?)
4. ???
5. Heating not needed any more

**Where we are:** ${n?fmt.many(n,"card"):"no card yet"}. ${n>40?"Point 5 was reached some time ago.":n>4?"Somewhere between point 3 and point 5.":n?"On the way.":"Point 1 is waiting."}

Note to self: buy cable ties. Buy MORE cable ties. Tidy up the cable ties.`});add("Documents/Power bill.txt","text",()=>{const b=B(),day=b.wall*24/1e3,c=.17;return`# Power bill

| What | How much |
|---|---|
| The parts take | ${fmt.watts(b.watts)} |
| From the outlet | about ${fmt.watts(b.wall)} |
| One day at full work | ${day.toFixed(1)} kWh |
| One day costs | $${(day*c).toFixed(2)} |
| One month (30 days) | $${(day*30*c).toFixed(2)} |
| and one cookie | 1 cookie |

Worked out with 17 cents for each kilowatt hour. That is a usual price in the US; yours is on your own bill. Nobody works at full power all day. Except the kettle.

${b.circuit?`One outlet of ${b.circuit.short} may give ${fmt.num(b.circuit.hours)} W for hours. This build needs ${b.circuit.need>1?`${b.circuit.need} of those`:"only that one"}.`:""}`});add("Documents/Packing list.txt","text",()=>{const b=B(),N=Object.values(b.sol.nodes).filter(n=>n.part&&!/^(cpu|chipset|free)$/.test(n.kind));return`# What is in this build

**${b.name}**, on the ${b.board.name}

- 1 × ${b.cpu.name}
${b.ram?`- ${b.ram.n} × ${b.ram.name}
`:""}${count(N.map(n=>b.cards.length>3&&/^Graphics card \d+$/.test(n.name)?"Graphics card":n.name)).map(([n,k])=>`- ${k} × ${n}`).join("\n")}
${b.supplies.length?count(b.supplies.map(s=>s.name)).map(([n,k])=>`- ${k} × ${n}`).join("\n"):"- 1 × power supply, not chosen yet"}
- 1 × cat (came with the box)

Counted just now. Change the build and open this again.`});add("Documents/Visit of the building inspector.txt","text",()=>{const b=B(),f=b.circuit?b.wall/b.circuit.hours:0;return`# Inspection report

**Inspector:** a small robot with a clipboard
**Place:** one table, one outlet

- [x] There is an outlet
- [x] Something is plugged into it
- [${f<=1?"x":" "}] It is not glowing${f>1?` (the build wants ${Math.round(f*100)}% of what the circuit may give for hours)`:""}
- [x] There is a cat
- [ ] The cat has a permit

**Remarks:** ${f>3?"Warm in here. Took off my coat. I do not own a coat.":f>1?"Smells of toast. No toast seen.":"Quiet. Suspiciously quiet."}

**Result:** looks fine.`});add("Documents/PCIe explained by a cat.txt","text",`# PCIe, explained by a cat

Imagine a wall with cat flaps. Every flap is one **lane**.

- **x1**: one flap. One cat at a time. The others queue and complain.
- **x4**: four flaps. Four cats side by side.
- **x16**: sixteen flaps. Do not stand there at dinner time.

Now the speed. Each new **version** makes every cat run twice as fast:

| Version | One lane | Sixteen lanes |
|---|---|---|
| 1.0 | 0.25 GB/s | 4 GB/s |
| 2.0 | 0.5 GB/s | 8 GB/s |
| 3.0 | 0.98 GB/s | 15.8 GB/s |
| 4.0 | 1.97 GB/s | 31.5 GB/s |
| 5.0 | 3.94 GB/s | 63 GB/s |

Every cat wears a collar with its address, and collars weigh something: about a tenth of it. That is why the other pages say 28.2 for x16 of 4.0, not 31.5.

So four fast cats (x4 5.0) bring as much as sixteen slow ones (x16 3.0).

A **splitter** hangs one wall in four rooms: four flaps each. A **switch** is a hallway with a very quick cat who sorts the others. Nobody gets more flaps that way, but nobody waits while the rest are asleep.

That is all. The rest is naps.

(Numbers: what the line carries after coding, one direction. The packets take a little more off.)`);add("Documents/Solved by the duck.txt","text",`# Problems solved by explaining them to the duck

1. **"The card is not found."** Halfway through the sentence: it was not plugged in.
2. **"The screen is black."** The duck looked at the monitor cable. So did I. It was on the floor.
3. **"It only runs at x1."** The duck said nothing for a long time. Dust in the slot.
4. **"It is loud."** The duck suggested nothing. We both listened. It was the neighbour's leaf blower.
5. **"I need more cards."** The duck and I do not agree on this one. Yet.

Duck's bill so far: one bow tie.`);add("Documents/Noodles for long tests.txt","text",`# Noodles for long tests

**Needs:** noodles, water, an egg, one test that takes 40 minutes.

1. Start the test.
2. Boil the water. Not on the graphics card. (Asked and answered.)
3. Noodles in, 3 minutes. Egg in, at the end.
4. Go back and look at the test. It stopped after 12 seconds, waiting for a key.
5. Press the key.
6. Eat. You have 40 minutes.`);add("Documents/Old/passwords.txt","text",`# All my passwords

There are none. Press the paw.

(Nice try. Real passwords never belong into a text file. The cat keeps them, and the cat does not talk.)`);add("Documents/Old/List of lists.txt","text",`# List of lists

1. This list
2. Shopping list (cables)
3. Shopping list (longer cables)
4. List of cables that were the wrong ones
5. List of things not to tell Aunt Carol
6. List 4, continued`);add("Documents/Old/Songs the fans hum.txt","text",`# Songs the fans hum

- 800 turns a minute: a lullaby in A, very low
- 1,500: the refrigerator song
- 2,400: "The Little Vacuum Cleaner That Could"
- 4,000: opera
- 7,000 (server room): everybody's favourite, but nobody can hear you say so`);add("Documents/Do not open/Really do not/You have been warned.txt","text",`# You have been warned

There is one more folder. It is right there. It would be so easy.

Do not.`);add("Documents/Do not open/Really do not/Last chance/WE KNEW YOU WOULD.txt","duck","");const paint=(f,w,h)=>()=>{const c=document.createElement("canvas");c.width=w||1280;c.height=h||720;f(c.getContext("2d"),c.width,c.height);return c.toDataURL("image/jpeg",.9)},wallPic=(id,t)=>paint((c,w,h)=>OS.walls.get(id).make(w,h,{dark:true,accent:"#ffb347",still:true,night:true})(c,t||30,0));add("Pictures/Your build, just now.jpg","picture",()=>{const M=root.MM;if(M&&M.compose&&M.table&&M.table()&&M.table().now)try{return M.compose().toDataURL("image/jpeg",.9)}catch(e){OS.log("photo: "+e.message)}return wallPic("lanes",30)()});add("Pictures/Blueprint of your board.jpg","picture",wallPic("blueprint"));add("Pictures/All your lanes.jpg","picture",wallPic("lanes",33));add("Pictures/The hut in winter.jpg","picture",wallPic("night",14));add("Pictures/Portrait of the cat.jpg","picture",paint((c,w,h)=>{const g=c.createRadialGradient(w/2,h*.42,40,w/2,h/2,w*.6);g.addColorStop(0,"#8c3b3b");g.addColorStop(1,"#3a1620");c.fillStyle=g;c.fillRect(0,0,w,h);c.strokeStyle="#d9a441";c.lineWidth=34;c.strokeRect(30,30,w-60,h-60);c.strokeStyle="#8a5f1c";c.lineWidth=4;c.strokeRect(52,52,w-104,h-104);c.fillStyle="#22334f";c.beginPath();c.ellipse(w/2,h*.93,270,210,0,Math.PI,0);c.fill();c.fillStyle="#fff";c.beginPath();c.moveTo(w/2,h*.74);c.lineTo(w/2-70,h*.71);c.lineTo(w/2-70,h*.83);c.closePath();c.moveTo(w/2,h*.74);c.lineTo(w/2+70,h*.71);c.lineTo(w/2+70,h*.83);c.closePath();c.fillStyle="#d33a3a";c.fill();OS.cat(c,w/2,h*.43,190,{look:[.4,0]});c.fillStyle="#d9a441";c.fillRect(w/2-190,h*.885,380,46);c.fillStyle="#2c1a08";c.font="800 24px Georgia, serif";c.textAlign="center";c.textBaseline="middle";c.fillText("HEAD OF THE HEATING DEPARTMENT",w/2,h*.885+24,360)}));function duck(done){const e=OS.make('<canvas style="position:absolute;inset:0;width:100%;height:100%;z-index:8;pointer-events:none"></canvas>'),S=OS.size,host=OS.root.querySelector(".os");host.append(e);e.width=S.w;e.height=S.h;const c=e.getContext("2d"),t0=performance.now(),R=Math.min(S.h*.34,S.w*.3),T2=OS.still?4500:9e3;OS.sound("quack","the duck");OS.found("The giant duck");let q=1;const go=ms=>{const f=(ms-t0)/T2;if(f>=1||!OS.seated){e.remove();if(done)done();return}requestAnimationFrame(go);if(f>.5&&q){q=0;OS.sound("quack","the duck, again")}c.clearRect(0,0,S.w,S.h);const x=OS.still?S.w/2:-R*1.6+f*(S.w+R*3.2),y=S.h*.5+Math.sin(f*14)*S.h*.03;c.save();c.translate(x,y);c.rotate(OS.still?0:Math.sin(f*9)*.12);c.scale(R/100,R/100);c.lineJoin=c.lineCap="round";const g=c.createRadialGradient(-20,-40,10,0,0,170);g.addColorStop(0,"#fff08a");g.addColorStop(.55,"#ffcf33");g.addColorStop(1,"#e59a12");c.fillStyle=g;c.beginPath();c.moveTo(-118,-8);c.quadraticCurveTo(-112,78,-10,80);c.quadraticCurveTo(98,80,96,8);c.quadraticCurveTo(92,-22,40,-22);c.quadraticCurveTo(-30,-14,-76,-8);c.quadraticCurveTo(-104,-12,-118,-34);c.closePath();c.fill();c.beginPath();c.arc(48,-58,50,0,7);c.fill();c.fillStyle="#f0b01e";c.beginPath();c.moveTo(-62,14);c.quadraticCurveTo(-10,66,46,22);c.quadraticCurveTo(10,2,-62,14);c.fill();c.fillStyle="#ff7a2e";c.beginPath();c.moveTo(88,-66);c.quadraticCurveTo(128,-66,134,-52);c.quadraticCurveTo(120,-38,86,-42);c.fill();c.strokeStyle="#b34d12";c.lineWidth=2.5;c.beginPath();c.moveTo(92,-53);c.lineTo(130,-52);c.stroke();c.fillStyle="#fff";c.strokeStyle="#22283a";c.lineWidth=5;for(const a2 of[44,76]){c.beginPath();c.arc(a2,-70,14,0,7);c.fill();c.stroke()}c.beginPath();c.moveTo(58,-71);c.lineTo(62,-71);c.stroke();c.fillStyle="#1a1206";for(const a2 of[48,79]){c.beginPath();c.arc(a2,-69,6,0,7);c.fill()}c.fillStyle="#d33a3a";c.beginPath();c.moveTo(52,-8);c.lineTo(22,-22);c.lineTo(24,8);c.closePath();c.moveTo(52,-8);c.lineTo(82,-22);c.lineTo(80,8);c.closePath();c.fill();c.beginPath();c.arc(52,-7,8,0,7);c.fill();c.restore();c.fillStyle="#fff";c.strokeStyle="#0009";c.lineWidth=8;c.font=`900 ${Math.min(58,S.w*.075)}px ${OS.FONT}`;c.textAlign="center";const a=Math.min(1,f*8,(1-f)*8);c.globalAlpha=a;c.strokeText("WE KNEW YOU WOULD",S.w/2,S.h*.17);c.fillText("WE KNEW YOU WOULD",S.w/2,S.h*.17);c.globalAlpha=1};requestAnimationFrame(go)}OS.duck=duck;OS.app({id:"duck",name:"The duck",hidden:true,secret:true,opens:["duck"],run:()=>duck(),icon:OS.tile("#ffd34d","#e59a12",'<path d="M8 28c4 12 26 12 30 0 0-6-6-6-10-6a9 9 0 1 0-15-8M31 13h8l-3 5h-4"/>')});OS.trick("The giant duck","Some folders say what one should not do.");function rich(t){const line=s=>esc(s).replace(/\*\*(.+?)\*\*/g,"<b>$1</b>").replace(/\[x\]/g,"<span class='tk'>✓</span>").replace(/\[ \]/g,"<span class='tk'></span>");let out="",list="",rows=[];const flush=()=>{if(list){out+=`</${list}>`;list=""}if(rows.length){const[h,...r]=rows;out+=`<table><tr>${h.map(c=>`<th>${c}</th>`).join("")}</tr>${r.map(q=>`<tr>${q.map(c=>`<td>${c}</td>`).join("")}</tr>`).join("")}</table>`;rows=[]}};for(const l of String(t).split("\n")){if(/^\|[-| ]+\|$/.test(l))continue;if(/^\|.*\|$/.test(l)){if(list)flush();rows.push(l.slice(1,-1).split("|").map(c=>line(c.trim())));continue}const li=/^(-|\d+\.) (.*)/.exec(l);if(li){const k=li[1]==="-"?"ul":"ol";if(list!==k){flush();out+=`<${k}>`;list=k}out+=`<li>${line(li[2])}</li>`;continue}flush();const h=/^(#+) (.*)/.exec(l);if(h)out+=h[1].length>1?`<h2>${line(h[2])}</h2>`:`<h1>${line(h[2])}</h1>`;else if(l.trim())out+=`<p>${line(l)}</p>`}flush();return out}OS.rich=rich;OS.app({id:"reader",name:"Reader",about:"Opens texts and pictures",hidden:true,many:true,best:1,opens:["text","picture"],size:[560,520],min:[280,220],group:"tools",icon:OS.tile("#f0e4c6","#c9a45c",'<path d="M24 13c-5-4-12-4-17-2v26c5-2 12-2 17 2 5-4 12-4 17-2V11c-5-2-12-2-17 2zM24 13v26"/>'),open(win,f){if(!f){win.html('<div class="pad">Open a file in Files.</div>');return}win.title=f.short||f.name;win.shy=!!f.ref||/^xxx/i.test(f.name);{const off=OS.on("moved",(a,b)=>{if(f.path===a){f=OS.files.get(b)||{...f,path:b};win.title=f.short||f.name}});win.on("close",()=>{off()})}if(f.type==="picture"){win.style(".v { height: 100%; display: flex; flex-direction: column; } .v .im { flex: 1; min-height: 0; display: grid; place-items: center; background: #0008; } .v img { max-width: 100%; max-height: 100%; display: block; }");win.html(`<div class="v"><div class="im"><img alt="${esc(f.name)}"></div><div class="row pad" style="padding:9px 12px"><button data-w>Take it as wallpaper</button><span class="grow"></span><span class="soft small z"></span></div></div>`);const i=win.$("img");setTimeout(()=>{i.onload=()=>{win.$(".z").textContent=`${i.naturalWidth} × ${i.naturalHeight}`};i.src=f.data},30);i.addEventListener("dragstart",()=>{if(f.path)OS.things.carry([f.path])});if(win.r)win.resize(760,520);win.tap("[data-w]",()=>{OS.store.set("mywall",i.src);own(i.src);OS.set("wall","mine");win.say("It hangs on the wall now.")});return}win.style(`.pg { min-height: 100%; background: #fffdf5; color: #33281a; padding: 26px clamp(18px, 7%, 46px) 40px; font: 15.5px/1.6 Georgia, "Times New Roman", serif; } .pg h1 { font-size: 1.7em; margin-bottom: .7em; } .pg h2 { font-size: 1.2em; } .pg th, .pg td { border-color: #33281a33; font-size: .95em; } .pg th { color: #7c6847; } .pg ul, .pg ol { padding-left: 1.4em; margin: 0 0 1em; } .pg li { margin: .3em 0; } .tk { display: inline-block; width: 1.15em; height: 1.15em; border: 1.5px solid #7c6847; border-radius: 4px; text-align: center; line-height: 1; vertical-align: -2px; margin-right: 4px; } textarea { width: 100%; height: 100%; border: 0; border-radius: 0; resize: none; padding: 20px; font: 14.5px/1.6 Consolas, monospace; } .ft { position: sticky; bottom: 0; display: flex; justify-content: flex-end; padding: 8px 12px; pointer-events: none; } .ft button { pointer-events: auto; background: #33281a; color: #fffdf5; border: 0; }`);let edit=false,base="",shown="";const draw=()=>{const now=OS.files.read(f.path)||f;win.html(edit?`<textarea aria-label="Text" autofocus spellcheck="false"></textarea><div class="ft" style="position:absolute;right:0;bottom:0"><button data-e>Done</button></div>`:`<div class="pg">${rich(now.data)}</div>${f.path?'<div class="ft"><button data-e>Change the text</button></div>':""}`);if(edit){const t=win.$("textarea");t.value=base=now.data;t.focus()}shown=now.data},keep=()=>{const t=win.$("textarea");if(t&&t.value!==(OS.files.read(f.path)||{}).data){OS.files.write(f.path,t.value,"text",base);base=t.value;OS.log("saved a text")}};{const off=OS.on("files",()=>{const now=!edit&&OS.files.read(f.path);if(now&&!now.made&&now.data!==shown)draw()});win.on("close",()=>{off()})}win.tap("[data-e]",()=>{if(edit){keep();win.say("Saved")}edit=!edit;draw()});{const D=root.OSDisk;if(D&&D.last){D.last.add(keep);win.on("close",()=>{keep();D.last.delete(keep)})}else win.on("close",keep)}win.on("build",()=>!edit&&draw());draw()}});function own(src){let asked=false;const from=()=>{if(/^data:/.test(src))return src;if(/(^|\/)xxx[^/]*$/i.test(src))return"";const f=OS.files.get(src)||{};if(f.sign&&!asked&&OS.drive&&OS.drive.bring){asked=true;OS.drive.bring(src)}return f.data};OS.wallpaper({id:"mine",name:"Your picture",about:"Chosen by you",live:true,make:(w,h)=>{let done=false,i=null;return c=>{if(done)return;c.fillStyle="#0b1226";c.fillRect(0,0,w,h);if(!i){const u=from();if(!u)return;i=new Image;i.src=u}if(i.complete&&i.naturalWidth){const k=Math.max(w/i.naturalWidth,h/i.naturalHeight),a=i.naturalWidth*k,b=i.naturalHeight*k;c.drawImage(i,(w-a)/2,(h-b)/2,a,b);done=true}}}})}OS.ownWall=own;{const s=OS.store.get("mywall");if(s)own(s)}const FULL=OS.tile("#8a97b8","#55617f",'<path d="M10 14h28M19 14V9h10v5M14 14l2 26h16l2-26M20 21v12M28 21v12"/>'),TOP=[["Desktop","all"],["Documents","pen"],["Pictures","pic"],["Music","vol"],["Bin","bin"]],NET="Network",CABLE='<svg viewBox="0 0 24 24" class="sign" aria-hidden="true"><path d="M4 4.500h16v6H4zM12 10.500V16M4 18.500h5M15 18.500h5M9.500 18.500a2.500 2.500 0 1 0 5 0 2.500 2.500 0 0 0-5 0zM7.500 7.500h.01"/></svg>',T=OS.things,made=new Map;function open(win,what){let dir=typeof what==="string"?what:win.store.get("dir","Documents"),job=0;let net=null;const onNet=()=>dir===NET&&!!OS.drive;if(dir!=="Bin"&&dir&&!onNet()&&!OS.files.isFolder(dir))dir="Documents";const sort=()=>win.store.get("sort","name"),askIn=o=>win.ask(o);win.style(`.phone1 .w { flex-direction: column-reverse; } .phone1 .l { display: block !important; width: auto; padding: 0 12px; border-right: 0; border-top: 1px solid var(--line); } .phone1 .l > :not(.sz) { display: none !important; } .phone1 .l .sz { display: block; position: static; padding: 7px 0; } .phone1 .r, .phone1 .n { min-height: 0; } .w { display: flex; height: 100%; } .l { width: 158px; flex: none; background: var(--panel); border-right: 1px solid var(--line); padding: 9px 7px; } .r { flex: 1; min-width: 0; display: flex; flex-direction: column; } .h { display: flex; align-items: center; gap: 6px; padding: 8px 10px; border-bottom: 1px solid var(--line); min-height: 51px; } .h b { flex: 1; min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; } .h button { padding: 5px 9px; display: flex; align-items: center; gap: 6px; } .fs { flex: 1; position: relative; overflow: auto; display: grid; grid-template-columns: repeat(auto-fill, minmax(104px, 1fr)); grid-auto-rows: 112px; gap: 4px; padding: 11px; align-content: start; user-select: none; -webkit-user-select: none; outline: none; } .f { display: flex; flex-direction: column; align-items: center; gap: 5px; border: 1px solid transparent; border-radius: 10px; padding: 9px 5px; font-size: 13px; line-height: 1.2; font-weight: 600; text-align: center; overflow: hidden; cursor: default; min-width: 0; } .f:hover { background: var(--panel); } .f.sel { background: color-mix(in srgb, var(--accent) 24%, transparent); border-color: var(--accent); } .f.drag { opacity: .5; } .f .tile { width: 42px; height: 42px; } .f span { max-height: 3.7em; overflow: hidden; overflow-wrap: anywhere; } .no { grid-column: 1/-1; padding: 14px; margin: 0; } .f { content-visibility: auto; contain-intrinsic-size: 104px 112px; } .n { flex: 1; min-width: 0; display: flex; } .l { display: flex; flex-direction: column; } .l .sz { margin-top: auto; padding: 8px 9px 2px; line-height: 1.3; } .phone1 .l { display: none; } .up { min-width: 38px; }`);win.html(`<div class="w"><nav class="l">${TOP.map(([d,s])=>`<button class="it" data-d="${d}">${sign(s)}${d}</button>${d==="Music"&&OS.drive?`<button class="it" data-d="${NET}" style="margin-top:8px">${CABLE}Network drive</button><hr style="border:0;border-top:1px solid var(--line);width:88%;margin:8px auto">`:""}`).join("")}<small class="soft sz"></small></nav><div class="r"><div class="h"><button class="flat up" data-up aria-label="One folder up" title="One folder up (Backspace)">${sign("up")}</button><b></b><button data-new>${sign("add")}New text</button><button data-empty>Empty the bin</button></div><div class="fs"></div></div><div class="n" hidden></div></div>`);const box=win.$(".fs"),fit=()=>win.body.classList.toggle("phone1",win.body.clientWidth<460);fit();win.on("size",fit);const things=()=>!dir?TOP.map(([d])=>({key:d,path:d,name:d,folder:true,fixed:true,icon:d==="Bin"?FULL:OS.FOLDER})).concat(OS.drive?[{key:NET,path:NET,name:"Network drive",folder:true,fixed:true,icon:OS.drive.icon}]:[]):T.sorted(dir==="Bin"?OS.files.bin().map(f=>({key:f.path,path:f.path,name:f.short,type:f.type,folder:f.type==="folder",binned:true,at:f.gone,icon:OS.files.icon(f)})):[...OS.files.folders(dir).map(d=>({key:`${dir}/${d}`,path:`${dir}/${d}`,name:d,folder:true,icon:OS.FOLDER,at:(OS.files.get(`${dir}/${d}`)||{}).at})),...OS.files.list(dir).map(f=>({key:f.path,path:f.path,name:f.short,type:f.type,at:f.at,file:f,icon:small(f)||OS.files.face(f)}))],sort());const small=f=>{const m=f.made&&made.get(f.path);return m&&m.s===OS.build.sol?`<img class="tile pic" src="${m.u}" alt="${esc(f.name)}">`:""};const develop=()=>{clearTimeout(job);if(!dir.startsWith("Pictures")||win.gone)return;job=setTimeout(()=>{if(win.gone)return;const t=shelf.list.find(q=>q.file&&q.file.type==="picture"&&q.file.made&&!small(q.file));if(!t)return;if(win.away||!OS.seated||document.hidden)return develop();try{made.set(t.path,{s:OS.build.sol,u:t.file.data});const i=OS.make(small(t.file)),old=t.el.querySelector(".tile");if(i&&old)old.replaceWith(i)}catch(e){OS.log("small picture: "+e.message);return}develop()},160)};const back=async l=>{const n=l.length;if(await win.ask({title:n===1?l[0].name:OS.fmt.many(n,"thing"),text:`${n===1?"It lies":"They lie"} in the bin. In there nothing opens.`,yes:n===1?"Put it back":"Put them back",no:"Leave it here"}))OS.files.together(()=>l.forEach(t=>OS.files.back(t.path)))};const c={ask:askIn,open:l=>l[0].binned?back(l):T.openAll(l,go),bin:l=>{const q=l.filter(t=>!t.fixed);if(!q.length)return;if(q[0].binned)T.burn(q,askIn);else OS.files.remove(q.map(t=>t.path))},rename:async t=>{const to=await T.newName(t,askIn);if(to)shelf.choose([to],to)}};const text=async()=>{const n=await win.ask({title:"Name of the text",input:"New text",yes:"Make it"});if(!n)return;const q=n.replace(/[/\\]/g,"-"),p=OS.files.free(dir,/\.\w+$/.test(q)?q:q+".txt");if(!OS.files.write(p,`# ${q.replace(/\.\w+$/,"")}

`,"text"))return;shelf.choose([p],p);OS.open(p)};const ground=e=>{const p={clientX:e.clientX,clientY:e.clientY},all=shelf.list.length,bin=dir==="Bin",inside=dir&&!bin,me={path:dir||"This computer",name:dir.split("/").pop()||"This computer",folder:true};return[inside&&{text:"New folder ...",sign:"add",run:async()=>{const q=await T.newFolder(dir,askIn);if(q)shelf.choose([q],q)}},inside&&dir!=="Pictures"&&{text:"New text ...",sign:"pen",run:text},"-",inside&&{text:"Paste",key:"Ctrl + V",off:!T.clip.paths.some(q=>OS.files.may(q,dir)),run:()=>{const l=T.paste(dir);if(l.length)shelf.choose(l,l[0])}},bin&&{text:"Put everything back",sign:"restart",off:!all,run:()=>OS.files.together(()=>shelf.list.forEach(t=>OS.files.back(t.path)))},bin&&{text:"Empty the bin ...",sign:"bin",off:!all,run:()=>T.emptyBin(askIn)},{text:"Choose all",key:"Ctrl + A",off:!all,run:()=>shelf.choose(shelf.list.map(t=>t.key))},"-",dir&&{text:"Sort by ...",sign:"all",run:()=>T.sortMenu(p,sort(),k=>{win.store.set("sort",k);draw()})},dir&&"-",dir&&{text:`About ${bin?"the bin":"this folder"} ...`,sign:"info",run:()=>T.about(me,askIn)}]};const shelf=T.shelf(box,{draw:t=>OS.make(`<div class="f" title="${esc(t.name)}">${t.icon}<span>${esc(t.name)}</span></div>`),dir:()=>dir&&dir!=="Bin"?dir:"",up:()=>dir&&go(T.up(dir)),...c,menu:l=>T.menu(l,c),ground});T.landing(win.body,e=>{const el=e.target.closest?e.target.closest(".f, [data-d]"):null,t=el&&el.spot;if(el&&el.dataset.d===NET||t&&t.path===NET)return null;if(el&&el.dataset.d)return{dir:el.dataset.d,el};if(t&&t.folder&&!t.binned)return{dir:t.path,el};return dir&&!onNet()&&box.contains(e.target)?{dir,el:box}:null});function draw(){win.store.set("dir",dir);const N=win.$(".n"),R=win.$(".r");if(win.where)win.where();N.hidden=!onNet();R.hidden=onNet();if(!onNet()&&net){net.close();net=null}if(onNet()){win.title="Network drive";win.shy=true;for(const b of win.$$("[data-d]"))b.classList.toggle("on",b.dataset.d===NET);clearTimeout(job);if(!net){net=OS.drive.pane(win,N,{leave:()=>go("")});net.show("root")}return}const bin=dir==="Bin",words=dir||"This computer",l=things();win.title=words.split("/").pop();win.shy=l.some(t=>t.file&&(t.file.ref||/^xxx/i.test(t.file.name)));win.$(".h b").textContent=words.split("/").join("  ›  ");win.$("[data-up]").disabled=!dir;win.$("[data-new]").hidden=!dir||bin||dir==="Pictures";win.$("[data-empty]").hidden=!bin||!l.length;for(const b of win.$$("[data-d]"))b.classList.toggle("on",dir===b.dataset.d||dir.startsWith(b.dataset.d+"/"));shelf.fill(l);const no=box.querySelector(".no");if(no)no.remove();if(!l.length)box.append(OS.make(`<p class="soft no">${bin?"Empty. The cat checked.":"An empty folder. So much room for activities."}</p>`));develop()}function go(d){const from=dir;dir=d;draw();box.scrollTop=0;const k=from.startsWith(d?d+"/":"")&&shelf.list.find(t=>from===t.path||from.startsWith(t.path+"/"));shelf.choose(k?[k.key]:[],k?k.key:null)}win.tap("[data-d]",(e,b)=>go(b.dataset.d));win.tap("[data-up]",()=>go(T.up(dir)));win.tap("[data-new]",text);win.tap("[data-empty]",()=>T.emptyBin(askIn));win.on("key",e=>{const q=e.composedPath()[0];if(/^(BUTTON|INPUT|SELECT)$/.test(q.tagName||"")&&/^(Enter| )$/.test(e.key))return false;return onNet()&&net?net.key(e):shelf.key(e)});win.on("front",()=>{if(net)net.front()});win.on("what",d=>typeof d==="string"&&go(d));win.on("build",()=>develop());const off=OS.on("files",()=>{if(win.gone)return;if(dir&&dir!=="Bin"&&!onNet()&&!OS.files.isFolder(dir)){let d=dir;while(d&&!OS.files.isFolder(d))d=T.up(d);dir=d}draw()}),off2=OS.on("moved",(a,b)=>{if(dir===a||dir.startsWith(a+"/"))dir=b+dir.slice(a.length)});win.on("close",()=>{off();off2();clearTimeout(job);shelf.close();if(net)net.close()});win.where=()=>{const e=win.$(".sz"),w=OS.drive&&OS.drive.where?OS.drive.where():"";if(e&&typeof OS.files.used==="number"&&root.OSNet)e.textContent=`${root.OSNet.size(OS.files.used)} on this computer${OS.files.left?`, room for ${root.OSNet.size(OS.files.left)}`:""}.${w?" "+w:""}`};win.shelf=shelf;win.dropDir=()=>dir&&dir!=="Bin"&&!onNet()?dir:"";Object.defineProperty(win,"net",{get:()=>net});draw()}OS.app({id:"files",name:"Files",about:"Texts and pictures, some of them worth opening",words:"folder document picture explorer letter aunt carol diary bill",group:"tools",size:[640,440],min:[300,260],desk:true,icon:OS.tile("#ffc25e","#d9822b",'<path d="M7 14a3 3 0 0 1 3-3h9l4 5h15a3 3 0 0 1 3 3v15a3 3 0 0 1-3 3H10a3 3 0 0 1-3-3z"/>'),open});OS.app({id:"bin",name:"Bin",about:"What was thrown away, until you empty it",words:"trash recycle delete undo",group:"tools",icon:FULL,run:()=>{const w=OS.wins.find(q=>q.app.id==="files");if(w){w.front(true);w.fire("what","Bin");return w}return OS.open("files","Bin")}})})(window);
