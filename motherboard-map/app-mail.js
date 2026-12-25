
(function(root){"use strict";const OS=root.OS;if(!OS)return;const{esc,fmt}=OS,num=fmt.num,KEY="mailbox";const WHO={carol:{name:"Aunt Carol",mail:"carol@folding.table",pic:'<circle cx="32" cy="32" r="32" fill="#f6c9d4"/><circle cx="32" cy="13" r="9" fill="#cfd3dc"/><path d="M12 36c-2-18 8-26 20-26s22 8 20 26z" fill="#dfe2ea"/><circle cx="32" cy="35" r="16" fill="#ffe0c7"/><path d="M16 32c4-10 28-12 32 0-8-6-24-6-32 0z" fill="#dfe2ea"/><g fill="none" stroke="#7a3b5e" stroke-width="2.4"><circle cx="25.5" cy="36" r="5.4"/><circle cx="38.5" cy="36" r="5.4"/><path d="M31 36h2"/></g><circle cx="26" cy="36.4" r="1.7" fill="#3a2430"/><circle cx="38" cy="36.4" r="1.7" fill="#3a2430"/><path d="M26.5 44.5q5.500 4.500 11 0" fill="none" stroke="#c4465e" stroke-width="2.4" stroke-linecap="round"/><path d="M8 64c2-10 12-13 24-13s22 3 24 13z" fill="#7a5ab8"/><circle cx="32" cy="54" r="2.600" fill="#fff"/><circle cx="26" cy="53" r="2.200" fill="#fff"/><circle cx="38" cy="53" r="2.200" fill="#fff"/>'},battery:{name:"Ol' Reliable",mail:"12volts@mostly.good",pic:'<circle cx="32" cy="32" r="32" fill="#8a96a8"/><rect x="11" y="22" width="42" height="30" rx="3" fill="#2c3036"/><rect x="11" y="18" width="42" height="8" rx="2" fill="#3b4048"/><rect x="16" y="12" width="8" height="7" rx="2" fill="#d14a3a"/><rect x="40" y="13" width="8" height="6" rx="1" fill="#c79a5e"/><rect x="16" y="29" width="32" height="18" rx="2" fill="#f3e6b8"/><circle cx="26" cy="36" r="2.300" fill="#2c3036"/><circle cx="38" cy="36" r="2.300" fill="#2c3036"/><path d="M27 42q5 2.500 10 -.5" fill="none" stroke="#2c3036" stroke-width="2.200" stroke-linecap="round"/>'},inspector:{name:"Building Inspector",mail:"unit7@looks.fine",pic:'<circle cx="32" cy="32" r="32" fill="#ffd05c"/><path d="M12 24h40l-4-7c-3-6-8-9-16-9s-13 3-16 9z" fill="#fff"/><rect x="9" y="22" width="46" height="5" rx="2.500" fill="#e8e8e8"/><rect x="15" y="27" width="34" height="24" rx="6" fill="#8fa3bd"/><rect x="20" y="32" width="24" height="10" rx="5" fill="#1b2433"/><circle cx="26.500" cy="37" r="3" fill="#6ff2ff"/><circle cx="37.500" cy="37" r="3" fill="#6ff2ff"/><path d="M26 47h12" stroke="#1b2433" stroke-width="2.400" stroke-linecap="round"/><path d="M18 64v-9h28v9z" fill="#ff8a2e"/><path d="M24 55v9M40 55v9" stroke="#fff6a0" stroke-width="3"/>'},cat:{name:"The cat",mail:"warmest.place@this.house",pic:'<circle cx="32" cy="32" r="32" fill="#2f4a86"/><path d="M13 14l3 18 14-9zM51 14l-3 18-14-9z" fill="#f0963c"/><ellipse cx="32" cy="36" rx="20" ry="17.500" fill="#f0963c"/><path d="M27 20l1 6M32 19v7M37 20l-1 6" stroke="#b9641c" stroke-width="2.600" stroke-linecap="round"/><ellipse cx="28" cy="43" rx="6" ry="5" fill="#fff4e2"/><ellipse cx="36" cy="43" rx="6" ry="5" fill="#fff4e2"/><ellipse cx="24" cy="34" rx="3" ry="4" fill="#3a1c0c"/><ellipse cx="40" cy="34" rx="3" ry="4" fill="#3a1c0c"/><path d="M30 39h4l-2 2.500z" fill="#e8705a"/>'},slot:{name:"An empty slot",mail:"nothing.yet@this.board",pic:'<circle cx="32" cy="32" r="32" fill="#3d9b86"/><rect x="7" y="25" width="50" height="14" rx="3" fill="#14181f"/><rect x="11" y="30" width="42" height="4" rx="1" fill="#05070a"/><path d="M13 29v6M17 29v6M21 29v6M27 29v6M31 29v6M35 29v6M39 29v6M43 29v6M47 29v6M51 29v6" stroke="#e9b94c" stroke-width="1.700"/><circle cx="26" cy="46" r="2.200" fill="#14181f"/><circle cx="38" cy="46" r="2.200" fill="#14181f"/><path d="M28 52q4 -3 8 0" stroke="#14181f" stroke-width="2" fill="none" stroke-linecap="round"/>'},outlet:{name:"The wall outlet",mail:"120volts@wall.behind.you",pic:'<circle cx="32" cy="32" r="32" fill="#b7c4dc"/><rect x="16" y="8" width="32" height="48" rx="6" fill="#fffdf6"/><circle cx="32" cy="22" r="9.500" fill="#e9e4d6"/><circle cx="32" cy="43" r="9.500" fill="#e9e4d6"/><g fill="#333"><rect x="27" y="17" width="2.400" height="6" rx="1"/><rect x="34.600" y="17" width="2.400" height="6" rx="1"/><path d="M29.500 28a2.500 2.500 0 0 1 5 0z"/><rect x="27" y="38" width="2.400" height="6" rx="1"/><rect x="34.600" y="38" width="2.400" height="6" rx="1"/><path d="M29.500 49a2.500 2.500 0 0 1 5 0z"/></g>'},ties:{name:"TIDY! Weekly",mail:"news@tidy.ties",pic:'<circle cx="32" cy="32" r="32" fill="#28324a"/><path d="M20 44c-10-12-2-28 12-28s22 16 12 28" fill="none" stroke="#7dffb0" stroke-width="6" stroke-linecap="round"/><rect x="25" y="39" width="14" height="11" rx="2.500" fill="#7dffb0"/><path d="M39 45l16 6" stroke="#7dffb0" stroke-width="5" stroke-linecap="round"/>'},pole:{name:"North Pole, spare parts",mail:"elf.on.duty@north.pole",pic:'<circle cx="32" cy="32" r="32" fill="#1f5f45"/><path d="M14 30c4-16 22-24 36-12 4 3 5 9 3 13-3-4-7-6-11-5l5 6z" fill="#d8343f"/><rect x="12" y="28" width="38" height="8" rx="4" fill="#fff"/><circle cx="54" cy="32" r="5" fill="#fff"/><circle cx="31" cy="42" r="11" fill="#ffe0c7"/><circle cx="27" cy="41" r="1.700" fill="#3a2430"/><circle cx="35" cy="41" r="1.700" fill="#3a2430"/><path d="M27 46q4 3.500 8 0" fill="none" stroke="#c4465e" stroke-width="2" stroke-linecap="round"/><path d="M20 38l-7-3 5 8zM42 38l7-3-5 8z" fill="#ffe0c7"/>'}};const face=w=>`<svg viewBox="0 0 64 64" class="av" aria-hidden="true">${WHO[w].pic}</svg>`;function facts(){const b=OS.build,hot=[...b.cards].sort((x,y)=>y.watts-x.watts)[0],free=b.free.filter(f=>f.lanes>1||f.phys)[0]||b.free[0],hours=b.circuit?b.circuit.hours:1440,w=b.warnings.find(q=>q.level==="bad")||b.warnings.find(q=>q.level==="care");return{n:b.cards.length,gb:b.memory,watts:Math.round(b.watts),wall:Math.round(b.wall||b.watts*1.1),hours,name:b.name,board:b.board.name,hot:hot?hot.name:"",hotW:hot?Math.round(hot.watts):0,free:free?free.name:"",freeN:b.free.length,bad:b.bad,care:b.care,warn:w?w.text:"",ram:b.ram?b.ram.gb:0,cpu:b.cpu.name,at:Date.now()}}const lasts=w=>{const m=595/Math.max(1,w)*60;return m>=60?`${Math.floor(m/60)} h ${Math.round(m%60)} min`:m>=1?`${Math.round(m)} minutes`:`${Math.round(m*60)} seconds`};const born=OS.store.get("mailday")||(OS.store.set("mailday",Date.now()),Date.now()),day=at=>14023+Math.floor((at-born)/864e5),cards=n=>fmt.many(n,"graphics card"),dryer=w=>{const k=w/1500;return k<.75?"less than my hair dryer":k<1.4?"one hair dryer, running all day":`${k<10?k.toFixed(1):num(k)} of my hair dryers, all at once, all day`};const L={carol1:{from:"carol",title:()=>"My folding table",text:d=>`Dear you,

${[5,6].includes(new Date(d.at).getMonth())?"the party was last summer":"the party was in June"}. The table is still with you. I know, because I can see it in your picture: it is the thing under the ${d.n?cards(d.n):"computer without a graphics card"}.

I am not in a hurry. I only ask because ${new Date(d.at).getMonth()===11?"it is Christmas":"it is somebody's birthday"}, eleven people are coming, and I own a potato salad that has nowhere to stand.

**Is my table still in one piece?**

Love,
Aunt Carol

PS: It says PROPERTY OF AUNT CAROL on the side. I wrote it myself.`,answers:[["Define table.","carol2a",14],["In one piece, and proud of it!","carol2b",14],["Which table?","carol2c",11]]},carol2a:{from:"carol",title:()=>"Re: Define table",text:d=>`Dear you,

a table is: one top, four legs, no holes.

I have looked at the picture again, with the good glasses. I count one top. I count three legs and one leg with tape. I count ${d.n>40?"so many cards that I stopped counting and made tea":d.n?`${cards(d.n)} on it, which your uncle says take ${num(d.watts)} watts. That is ${dryer(d.watts)}`:"no graphics card, so at least it is not heavy"}.

I will allow it to be called a table.

Love,
Aunt Carol`,answers:[["You may have it back on Sunday.","carol3a",18],["Can I keep it a little longer?","carol3b",18]]},carol2b:{from:"carol",title:()=>"Re: In one piece",text:d=>`Dear you,

I read your letter to the whole coffee table (mine, the other one). Everybody clapped.

Your uncle asks what "${esc(d.name)}" is. I told him it is a kind of train set. He wants to come and see it. He will bring his own fuse.

Love,
Aunt Carol

PS: "One piece" does include the leg, yes?`,answers:[["The leg is included. With tape.","carol3a",18],["Can I keep it a little longer?","carol3b",18]]},carol2c:{from:"carol",title:()=>"Re: Which table?",text:d=>`Dear you,

the one your computer is standing on, dear.

The one with my name on it. The one with the burn from 1998, the coffee rings from 2004 and a little blue paint from the bird house. The one that carries ${d.n?`${num(d.gb)} GB, whatever those weigh`:"your hopes for a graphics card"}.

*That* table.

Love,
Aunt Carol`,answers:[["Oh. THAT table. It is fine!","carol3a",16],["It looks different under all the cables.","carol3b",16]]},carol3a:{from:"carol",title:()=>"Sunday, and the potato salad",text:d=>`Dear you,

wonderful. I come on Sunday at three.

I bring the potato salad. ${d.free?`Your uncle looked at your drawing and says the place called "${esc(d.free)}" is still free. **I will put the bowl there.**`:"Your uncle looked at your drawing and says every single place is taken. **I will hold the bowl, then.** For how many hours does this thing calculate?"}

Do we need napkins, or does it have fans?

Love,
Aunt Carol`,answers:[[d=>d.free?"Please, no salad in the slots.":"I will find a chair for the salad.","carol4",20],["It has fans. Bring napkins anyway.","carol4",20]]},carol3b:{from:"carol",title:()=>"A little longer",text:d=>`Dear you,

you said "a little longer" about the drill, the ladder and the waffle iron, too.

But I asked around, and nobody else in the family has a table that does **${d.gb?`${num(d.gb)} GB`:"nothing at all, so quietly"}**. I tell people about it at the hairdresser.

So here is my offer: you keep it until spring, and I get to press a button. A real one. It should do something.

Love,
Aunt Carol`,answers:[["Deal. You get the power button.","carol4",20],["Deal. You get the big red one.","carol4",20]]},carol4:{from:"carol",title:()=>"I bought a new table",text:d=>`Dear you,

do not worry about Sunday. I found a new folding table at a garage sale. Five dollars. The man said "firm". So is the table, nearly.

**Keep the old one.** It never liked parties. I think it always wanted to hold up something important, and you gave it ${d.n>1?cards(d.n):d.n?"a graphics card":"a computer"}.

I put a paper into this letter, so that nobody can say it is stolen. Hang it up.

Love,
Aunt Carol

PS: The waffle iron I do want back.`,gift:"table",answers:[["Thank you, Aunt Carol.",null],["What waffle iron?","carol5",25]]},carol5:{from:"carol",title:()=>"Re: What waffle iron?",text:d=>`Dear you,

the one with the heart shapes. It takes 1,000 watts. ${d.wall+1e3>d.hours?`Your uncle says: ${num(d.wall)} watts from the wall for your train set, and 1,000 for the waffles, and one outlet gives ${num(d.hours)} for hours. **So it is either the computer or waffles.** I know what I would choose.`:`Your uncle says there is even enough left in the outlet for it: ${num(Math.max(0,d.hours-d.wall))} watts. **You can have both.** Not every family can say that.`}

Love,
Aunt Carol`,answers:[["Waffles.",null],["The computer. Sorry. (Waffles.)",null]]},carolfarm:{from:"carol",title:()=>"The neighbours called",text:d=>`Dear you,

the neighbours ask whether you are growing tomatoes, because of the light and the warm air. I said no, ${cards(d.n)}. They would have understood tomatoes better.

${num(d.watts)} watts! Your uncle wrote it on the calendar. In winter you could heat the church.

Does my table know about this?

Love,
Aunt Carol`,answers:[["The table is retired. This one stands on the floor.",null],["It says: it ain't much but it's honest work.",null]]},bat1:{from:"battery",title:d=>`Day ${num(day(d.at))}`,text:d=>`**Day ${num(day(d.at))}.** Somebody told me there is electric mail now. I am electric. So I write.

I sit under the table. On paper I am the emergency power for ${d.n?cards(d.n):"a computer without a picture"}. I have done the sum, at night, when it is quiet:

| If the lights go out | |
|---|---|
| The build takes | ${num(d.watts)} W |
| I have (after the inverter took its share) | 595 Wh |
| So I hold | **${lasts(d.watts)}** |
| After that | dark |

I tell you so that you save your work ${d.watts>2e3?"very quickly":d.watts>900?"quickly":"without hurry"}.

*Ol' Reliable, 12 V, 60 Ah, mostly*`,answers:[["You are doing great.","bat2a",15],["How old are you, really?","bat2b",13],["Take a nap. I watch the outlet.","bat2c",15]]},bat2a:{from:"battery",title:d=>`Day ${num(day(d.at))}, a little later`,text:()=>`I have read your letter to the inverter. It does not have ears, but it stopped beeping for a moment.

Nobody has said "great" to me since the truck.

Voltage this evening: 12.9. **That is a smile.**

*Ol' Reliable, good-ish*`,answers:[["Good night, old friend.",null]]},bat2b:{from:"battery",title:()=>"About my age",text:()=>`On my label it says "Refilled with hope since 1987". That part is true.

Of the six caps, five are mine and one is a cork. Of the acid, some is mine. Of the dust, all is mine, please do not wipe it, it holds the label on.

A battery is as old as it holds. I hold.

*Ol' Reliable*

PS: The cork is from a good bottle.`,answers:[["You do not look a day over 1990.","bat2a",16],["I will never wipe the dust.",null]]},bat2c:{from:"battery",title:()=>"zzz (12.4 V)",text:()=>`I tried. I closed all six caps (five and the cork).

But when one has started a truck once, one always listens for the truck.

I nap with one pole open.

*Ol' Reliable*`,answers:[["That is allowed.",null]]},batmore:{from:"battery",title:d=>`Day ${num(day(d.at))}: they added another card`,text:d=>`**Day ${num(day(d.at))}.** They added another card. It is ${num(d.n)} now.

If the lights go out I hold **${lasts(d.watts)}**. ${d.watts>3e3?"That is one long blink. I will make it a good one.":d.watts>1e3?"I have started to stretch in the mornings.":"That is plenty. One can write a poem in that time. A short one."}

The inverter has a face and I have seen it.

*Ol' Reliable*`,answers:[["It is the last one. I promise.","batlast",12],["There will be more.",null]]},batlast:{from:"battery",title:()=>"Re: The last one",text:()=>`**1987:** "This is the last cassette player on this battery, I promise."
**1996:** "This is the last lamp, I promise."
**2009:** "This is the last pump, I promise."

I have kept all of them. The promises too. They are light to carry.

*Ol' Reliable*`,answers:[["Fair.",null]]},batless:{from:"battery",title:d=>`Day ${num(day(d.at))}: a card less`,text:d=>`**Day ${num(day(d.at))}.** They took a card out. ${d.n?`It is ${num(d.n)} now`:"There is none left"}, and I could hold **${lasts(d.watts)}**.

It is so quiet. I did not know the wall clock ticks.

Is it for me? You did not have to. (Thank you.)

*Ol' Reliable*`,answers:[["You deserve a quiet evening.",null],["It comes back tomorrow.",null]]},insp1:{from:"inspector",title:()=>"Inspection report no. 17",stamp:true,text:d=>`**OFFICE OF BUILDINGS AND THINGS IN BUILDINGS**

I was in your room at 3:12 AM. You were asleep. I took off my wheels.

| Point | Found | Result |
|---|---|---|
| Outlet | carries ${num(d.wall)} W; made for ${num(d.hours)} W for hours | looks fine |
| Graphics cards | ${num(d.n)} | looks fine |
| Table | has tape | looks fine |
| Cat | on ${d.hot?"the warmest card":"the keyboard"} | looks very fine |
| Exit | behind the cables | looks fine |
| Duck | looked back | noted |

*Unit 7, inspector*${d.bad||d.wall>d.hours?`

Small print, which I must add by law: the calculator does not agree. It says: "${esc(d.warn)}" Between a stamp and a calculator, **believe the calculator.**`:""}`,answers:[["Are you sure?","insp2a",10],["Would you like a cookie?","insp2b",12],["Thank you, officer.",null]]},insp2a:{from:"inspector",title:()=>"Report no. 17, second look",stamp:true,text:()=>`I have looked again. With the other eye.

It looks fine.

For the third look I would need form 9, in green, signed by the duck.

*Unit 7, inspector*`,answers:[["The duck signs nothing.","insp3",14],["Fine.",null]]},insp2b:{from:"inspector",title:()=>"About the cookie",stamp:true,text:()=>`I do not eat. I have put the cookie into the folder "Evidence".

The folder looks fine. It has one bite in it now. I am looking into this.

*Unit 7, inspector*`,answers:[["It was the cat.","insp3",14],["Cookies always come back.",null]]},insp3:{from:"inspector",title:()=>"Case closed",stamp:true,text:()=>`I asked the duck. It said five words. I wrote down all of them.

I asked the cat. It lay down on the form.

Under paragraph 4 ("a form with a cat on it is a finished form") **this case is closed.**

*Unit 7, inspector*`,answers:[["Looks fine.",null]]},insphot:{from:"inspector",title:()=>"Inspection report no. 18: the outlet",stamp:true,text:d=>`The outlet called me. Outlets do not call often.

| Point | Found | Result |
|---|---|---|
| Asked of it | ${num(d.wall)} W | a lot |
| Made for | ${num(d.hours)} W for hours | less |
| Colour | orange, a little | festive |
| Smell | toast | looks fine |

*Unit 7, inspector*

Small print, by law: in a real house this is **${Math.ceil(d.wall/d.hours)} circuits**, not one, and an electrician who is not a robot. On this table it is allowed, because nothing here is real except the numbers.`,answers:[["I spread it over more circuits.",null],["Does it come with toast?","insp2b",12]]},cat1:{from:"cat",title:()=>"hhhhhhhhhhhjjjjjjjk",paws:true,text:d=>`hhhhhhhhhhhhhhhhhhhjjjjjjjk;;;;;

ffffffffffeeeeeeeeeeeeed      mmmmmmmmmmmmmmeeeeeee

,,,,,,,,,,,,,,,,,,,,,,,,,,,, 77777777777777777777


*Sent from the warm spot on ${d.hot?`${esc(d.hot)} (${num(d.hotW)} W)`:"the radiator, because this computer has no card"}*`,answers:[["Good point.","cat2",9],["Off the keyboard, please.","cat3",9],["Mrow?","cat2",7]]},cat2:{from:"cat",title:()=>"4444444444",paws:true,text:()=>`444444444444444444444

rrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrr

rrrrrrrrrrrrrrrrrrrrrrrrrrr

*(The system has marked this letter as: happy)*`,answers:[["rrrrrrrr",null]]},cat3:{from:"cat",title:()=>"no",paws:true,text:()=>`nnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnn

*(It lay down on the N.)*`,answers:[["Understood.",null],["The keyboard is yours.","cat2",8]]},slot1:{from:"slot",title:d=>`Hello from ${d.free}`,text:d=>`Hello,

we have not met. I am **${esc(d.free)}**, on your ${esc(d.board)}. I am one of ${num(d.freeN)} places with nothing in ${d.freeN===1?"it":"them"}.

I do not complain. I have a good view of the fan. I practise: somebody comes, *click*, and I hold on.

If you ever have something over (it does not have to be big), I am here. I am always here. I am soldered.

Kind regards,
the slot`,answers:[["Somebody is coming. Look at parts.","app:parts"],["Stay as you are. Free places are good.","slot2",13]]},slot2:{from:"slot",title:()=>"Re: Free places are good",text:()=>`Oh!

I had never seen it like that. I told the others. We are now not "empty". We are **"open"**.

Somebody has hung a small sign on us.

Kind regards,
the slot (open)`,answers:[["Suits you.",null]]},outlet1:{from:"outlet",title:()=>"We need to talk",text:d=>`Hi. Behind you. The wall.

You want ${num(d.wall)} W. I am a normal outlet. For hours I give ${num(d.hours)}.

I am not angry. I glow because I am *trying*.

Could you ask a colleague? There is one in the kitchen, on another circuit. It has only a toaster, and we all know that is not a career.

The wall outlet`,answers:[["I ask the kitchen.","outlet2",14],["You are the best outlet I have.","outlet2",14]]},outlet2:{from:"outlet",title:()=>"The kitchen says yes",text:()=>`The kitchen says yes. It was very excited. It asked what a "gigabyte" tastes like.

Please do it properly: one power supply on me, one on the kitchen, and their little cable between them so they start together. I read that in your calculator. I read everything that goes through me.

The wall outlet`,answers:[["Deal.",null]]},ties1:{from:"ties",title:()=>"This week: 40% more TIDY!",text:d=>`**TIDY! WEEKLY, the letter for friends of the cable tie**

- **Reader's question:** "How many ties for ${cards(d.n)}?" Answer: yes.
- **Pattern of the week:** the figure eight. Looks like a mistake. Is one. Holds.
- **Test:** we tied up a cable tie with a cable tie. We cannot open the bag any more.
- **Offer:** buy 100 ties, get the tie that holds them together free.*

*You cannot untie this offer.`,answers:[["Unsubscribe","ties2",8],["More TIDY!","ties3",12]]},ties2:{from:"ties",title:()=>"You have been tied off",text:()=>`You are off our list. We cut you out with the good pliers.

We are sorry to see you loose.

*(And this is true: no other letter from us will come. We are tidy.)*`,answers:[["Click.",null]]},ties3:{from:"ties",title:()=>"TIDY! Weekly, the extra number",text:()=>`**A reader writes:** "I tidied all my cables. Now I know what every single one is for. It is boring. What can I do?"

**We answer:** put one more card in. It comes back.

**In the next number:** Velcro, friend or fashion?`,answers:[["Unsubscribe","ties2",8],["I frame this.",null]]},pole1:{from:"pole",title:()=>"Your order: 8 memory sticks",text:d=>`Dear customer,

you asked whether the sticks in your computer (${fmt.gb(d.ram)}) are really ours, because it says "PRODUCT ORIGIN: NORTH POLE" and "REAL UGLY" on them.

Yes, and yes. The one who does the pretty stickers was on the train set that week.

They were made by hand, at minus 30, by somebody with very small gloves. **Please do not overclock them near the fireplace.**

The elf on duty`,answers:[["Greetings to the gloves.",null],["Can they run it?","pole2",12]]},pole2:{from:"pole",title:()=>"Re: Can they run it?",text:()=>`Yes. On medium.

We tried it in the break. The reindeer said the water looked wet.

The elf on duty`,answers:[["That is all I wanted to know.",null]]},xmas:{from:"pole",title:()=>"It is tomorrow",text:d=>`Dear ${esc(OS.settings.name&&OS.settings.name!=="Guest"?OS.settings.name:"friend of cables")},

a quick question from the packing table: we have "${d.n?"one more graphics card":"a graphics card"}" on your list, and next to it somebody wrote "or two".

The chimney is 16 lanes wide. It fits.

Leave a cookie out. **Not on the warm card.** Last year it was soup.

The elf on duty`,answers:[["There will be two cookies.",null],["Can it come by riser?",null]]}};const RULES=[{key:"carol1",when:()=>true,start:1},{key:"bat1",when:()=>true,start:1},{key:"insp1",when:()=>true,start:1},{key:"cat1",when:()=>true,start:1},{key:"xmas",when:()=>{const d=new Date;return d.getMonth()===11&&d.getDate()===24},start:1},{key:"pole1",when:f=>f.ram>=1024},{key:"insphot",when:f=>f.wall>f.hours*1.02&&have("insp1")},{key:"outlet1",when:f=>f.wall>f.hours*1.02&&age("insphot")>60},{key:"carolfarm",when:f=>f.n>=28&&have("carol1")},{key:"slot1",when:f=>f.freeN>0&&f.free&&age("cat1")>150},{key:"ties1",when:f=>f.n>0&&age("cat1")>320}];let S=OS.store.get(KEY)||{l:[],due:[],n:null,last:0,id:1};const keep=()=>OS.store.set(KEY,S),have=k=>S.l.some(m=>m.key===k),age=k=>{const m=S.l.find(q=>q.key===k);return m?(Date.now()-m.at)/1e3:-1},unread=()=>S.l.filter(m=>!m.read).length;const headOf=m=>{const d=L[m.key];return d?d.title(m.d):"?"};function arrive(key,quiet){if(!L[key])return;const m={id:S.id++,key,at:Date.now(),d:facts(),read:0,said:null};S.l.unshift(m);if(S.l.length>80)S.l.length=80;S.last=Date.now();keep();if(!quiet)OS.notify({title:WHO[L[key].from].name,text:headOf(m),app:"mail",run:()=>OS.open("mail",{id:m.id}),keep:true});for(const w of OS.wins)if(w.app.id==="mail")w.fire("post",m);OS.log("a letter: "+key)}function look(){if(!OS.logged)return;const now=Date.now(),f=facts();if(S.n==null){S.n=f.n;for(const r of RULES)if(r.start&&r.when(f))arrive(r.key,true);keep();setTimeout(()=>OS.seated&&unread()&&!(OS.active&&OS.active.app.id==="mail")&&OS.notify({title:`${unread()} letters for you`,text:"Aunt Carol asks about her table",app:"mail",run:()=>OS.open("mail"),button:"Read"}),9e3);return}const i=S.due.findIndex(q=>q.at<=now);if(i>=0){const[q]=S.due.splice(i,1);arrive(q.key);return}if(now-S.last<12e4)return;if(f.n!==S.n){const k=f.n>S.n?"batmore":"batless",last=S.l.find(m=>m.key===k);S.n=f.n;keep();if(!last||now-last.at>18e5)return arrive(k)}for(const r of RULES)if(!have(r.key)&&!(S.gone||[]).includes(r.key)&&r.when(f))return arrive(r.key)}OS.on("enter",()=>setTimeout(look,1200));setInterval(()=>{if(OS.seated&&!document.hidden)look()},5e3);function paper(){const e=document.createElement("canvas");e.width=900;e.height=640;const c=e.getContext("2d");c.fillStyle="#fbf3dd";c.fillRect(0,0,900,640);for(let i=0;i<1400;i++){c.fillStyle=`rgba(150,110,50,${Math.random()*.05})`;c.fillRect(Math.random()*900,Math.random()*640,2,2)}c.strokeStyle="#b06a86";c.lineWidth=6;c.strokeRect(26,26,848,588);c.lineWidth=2;c.strokeRect(40,40,820,560);for(const[x,y]of[[40,40],[860,40],[40,600],[860,600]]){c.fillStyle="#e08aa6";for(let i=0;i<6;i++){c.beginPath();c.arc(x+Math.cos(i*1.047)*13,y+Math.sin(i*1.047)*13,9,0,7);c.fill()}c.fillStyle="#ffd75e";c.beginPath();c.arc(x,y,8,0,7);c.fill()}c.textAlign="center";c.fillStyle="#5b2f45";const t=(s,y,f)=>{c.font=f;c.fillText(s,450,y,780)};t("CERTIFICATE",118,"800 54px Georgia, serif");t("This folding table",176,"italic 30px Georgia, serif");t("(one top, three legs, one leg with tape)",210,"italic 21px Georgia, serif");t("is now yours. It was mine. It was never stolen, only late.",256,"26px Georgia, serif");c.save();c.translate(450,400);c.strokeStyle="#8a8f9c";c.lineWidth=9;c.lineCap="round";for(const[a,b,x,y]of[[-150,-34,-190,70],[-110,-34,-70,70],[150,-34,190,70],[110,-34,70,70]]){c.beginPath();c.moveTo(a,b);c.lineTo(x,y);c.stroke()}c.strokeStyle="#c9b98e";c.lineWidth=15;c.beginPath();c.moveTo(164,2);c.lineTo(174,30);c.stroke();c.fillStyle="#e9e2cf";c.strokeStyle="#a89d80";c.lineWidth=3;c.beginPath();c.roundRect(-225,-54,450,24,6);c.fill();c.stroke();c.fillStyle="#5b2f45";c.font="800 13px sans-serif";c.fillText("PROPERTY OF AUNT CAROL",0,-37);OS.cat(c,-60,-92,30,{happy:true});c.fillStyle="#23262d";c.fillRect(10,-86,92,32);c.fillStyle="#8f9bb5";for(const x of[32,80]){c.beginPath();c.arc(x,-70,13,0,7);c.fill()}c.restore();t("Signed with love and a ballpoint pen that was already nearly empty",520,"italic 20px Georgia, serif");c.font='44px "Segoe Script", "Bradley Hand", "Snell Roundhand", cursive';c.fillText("Aunt Carol",450,572);return e.toDataURL("image/jpeg",.86)}const CSS=`
    .w { position: absolute; inset: 0; display: flex; } .side { width: 268px; flex: none; border-right: 1px solid var(--line); background: var(--panel); display: flex; flex-direction: column; min-height: 0; } .ls { flex: 1; overflow: auto; padding: 6px; } .av { width: 40px; height: 40px; border-radius: 50%; flex: none; display: block; } .m { display: flex; gap: 10px; width: 100%; text-align: left; padding: 9px 10px; border: 0; background: none; border-radius: 12px; font-weight: 500; position: relative; min-height: 58px; } .m:hover, .m.on { background: var(--raise); color: var(--text); filter: none; } .m.on { box-shadow: inset 3px 0 0 var(--accent); } .m div { min-width: 0; flex: 1; } .m b, .m span, .m small { display: block; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } .m b { font-weight: 650; } .m small { color: var(--soft); } .m.new b { font-weight: 850; } .m.new span { font-weight: 750; } .m.new::after { content: ""; position: absolute; right: 9px; top: 13px; width: 10px; height: 10px; border-radius: 50%; background: var(--accent); }
    .foot1 { padding: 8px 10px; border-top: 1px solid var(--line); } .read { flex: 1; min-width: 0; overflow: auto; background: var(--bg); position: relative; overscroll-behavior: contain; } .hd { display: flex; gap: 11px; align-items: center; padding: 13px 16px 11px; } .hd h2 { margin: 0; overflow-wrap: anywhere; } .hd small { color: var(--soft); } .bk { display: none; }
    .pap { margin: 2px 16px 16px; padding: 26px 30px 30px; border-radius: 6px; position: relative; color: #33281a; background: #fffdf5; box-shadow: 0 10px 26px #0004; font: 15.5px/1.6 Georgia, "Times New Roman", serif; overflow: hidden; } .pap p { margin: 0 0 1em; } .pap ul { padding-left: 1.3em; margin: 0 0 1em; } .pap li { margin: .35em 0; } .pap table { margin: 0 0 1em; } .pap th { color: inherit; opacity: .65; } .pap td, .pap th { border-color: #0003; } .pap tr:first-child th:empty { display: none; }
    .carol { background: #fff7f3; font-family: "Segoe Print", "Bradley Hand", "Chalkboard SE", "Comic Sans MS", cursive; font-size: 15px; color: #59314a; background-image: radial-gradient(circle at 12px 12px, #f3b8c9 3px, #0000 3.5px), radial-gradient(circle at 34px 30px, #f9d9a8 2.4px, #0000 3px); background-size: 46px 46px; } .carol .in { background: #fff9f5ee; margin: -8px -12px; padding: 14px 18px; border-radius: 10px; }
    .battery { background: #ecdca9; color: #2d2a22; font-family: "Courier New", monospace; font-weight: 600; font-size: 14.5px; border-left: 10px solid #d14a3a; border-right: 10px solid #23262d; } .battery::before { content: ""; position: absolute; right: 26px; top: 210px; width: 120px; height: 120px; border-radius: 50%; border: 9px solid #a9813d33; pointer-events: none; }
    .inspector { background: #fffbe9; font-family: Consolas, "Courier New", monospace; font-size: 14px; border-top: 12px solid #ffb800; background-image: repeating-linear-gradient(#0000 0 27px, #7aa0c833 27px 28px); } .stamp { position: absolute; right: 26px; bottom: 34px; transform: rotate(-14deg); border: 5px double #d1332bcc; color: #d1332bcc; font: 900 25px/1 ${OS.FONT}; padding: 10px 14px; border-radius: 8px; letter-spacing: 1px; pointer-events: none; animation: st .32s cubic-bezier(.3,1.7,.5,1) both; } @keyframes st { from { transform: rotate(-30deg) scale(2.6); opacity: 0; } } .calm .stamp { animation: none; }
    .cat { background: #f4f6fc; font: 700 19px/1.5 Consolas, monospace; overflow-wrap: anywhere; } .cat em { font: italic 14px/1.4 Georgia, serif; } .cat canvas { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; } .slot { background: #e6f6ef; color: #143c33; border-bottom: 14px solid #14181f; box-shadow: inset 0 -19px 0 -14px #e9b94c, 0 10px 26px #0004; } .outlet { background: #f7f5ee; font-family: ${OS.FONT}; border-radius: 22px; } .ties { background: #14202c; color: #d8ffe9; font-family: ${OS.FONT}; border-top: 9px dashed #7dffb0; } .ties td, .ties th { border-color: #fff3; } .pole { background: #fffafa; border: 10px solid; border-image: repeating-linear-gradient(45deg, #d8343f 0 12px, #fff 12px 24px) 10; border-radius: 0; }
    .gift { margin: 0 16px 16px; display: flex; gap: 12px; align-items: center; flex-wrap: wrap; } .gift img { width: 150px; border-radius: 6px; box-shadow: 0 4px 12px #0005; display: block; } .ans { padding: 0 16px 20px; display: flex; flex-wrap: wrap; gap: 8px; } .ans button { white-space: normal; text-align: left; } .said { margin: 0 16px 20px; padding: 11px 15px; border-radius: 14px 14px 4px 14px; background: var(--accent); color: var(--ink); font-weight: 650; width: fit-content; max-width: 80%; margin-left: auto; } .said small { display: block; opacity: .75; font-weight: 500; }
    .none { position: absolute; inset: 0; display: grid; place-content: center; text-align: center; padding: 20px; color: var(--soft); }
    .phone1 .side { width: 100%; border: 0; } .phone1 .read { display: none; } .phone1.open .side { display: none; } .phone1.open .read { display: block; } .phone1 .bk { display: grid; place-items: center; width: 44px; height: 44px; padding: 0; } .phone1 .pap { margin: 2px 10px 14px; padding: 20px 18px 26px; } .phone1 .m { min-height: 64px; }`;OS.app({id:"mail",name:"Mail",about:"Letters: Aunt Carol wants her table back, and the battery writes its diary",words:"letter post inbox aunt carol battery inspector message",group:"make",desk:true,size:[860,580],min:[330,380],icon:OS.tile("#ff9fb6","#c9447a",'<rect x="6" y="11" width="36" height="27" rx="4"/><path d="M7 14l17 14 17-14"/>'),open(win,what){win.style(CSS);win.html('<div class="w"><div class="side"><div class="ls list" role="list"></div><div class="foot1 row"><span class="soft small grow ct"></span><button class="flat small" data-new title="Empty the mailbox and let everybody write again">Start over</button></div></div><div class="read"></div></div>');const B=win.body,ls=win.$(".ls"),rd=win.$(".read");let id=null;B.classList.toggle("calm",OS.still);const fit=()=>B.classList.toggle("phone1",B.clientWidth<600);fit();win.on("size",fit);if(S.n==null){S.n=facts().n;for(const r of RULES)if(r.start&&r.when(facts()))arrive(r.key,true);keep()}const head=()=>{const n=unread();win.title=n?`Mail (${n} new)`:"Mail";win.$(".ct").textContent=`${fmt.many(S.l.length,"letter")}${S.due.length?", somebody is writing ...":""}`};const draw=()=>{ls.innerHTML=S.l.length?S.l.map(m=>{const d=L[m.key];return d?`<button class="m${m.read?"":" new"}${m.id===id?" on":""}" data-m="${m.id}">${face(d.from)}<div><b>${esc(WHO[d.from].name)}</b><span>${esc(headOf(m))}</span><small>${fmt.ago(m.at)}${m.said?", answered":""}</small></div></button>`:""}).join(""):'<p class="pad soft">No letters. The mail cat is on its way.</p>';head()};const read=m=>{if(!m){rd.innerHTML='<div class="none"><svg viewBox="0 0 64 64" style="width:88px;margin:0 auto 10px;display:block;opacity:.55">'+WHO.cat.pic+"</svg><p>Pick a letter on the left.<br><small>Real paper would have been warmer.</small></p></div>";return}id=m.id;const d=L[m.key],w=WHO[d.from];if(!m.read){m.read=Date.now();keep()}rd.innerHTML=`<div class="hd"><button class="bk flat" data-back aria-label="Back to all letters">${OS.sign("back")}</button>${face(d.from)}<div><h2>${esc(headOf(m))}</h2><small>${esc(w.name)}, ${esc(w.mail)} · ${Date.now()-m.at>648e5?fmt.date(m.at,{month:"short",day:"numeric"})+", ":""}${fmt.time(m.at)}</small></div></div><div class="pap ${d.from}"><div class="in">${(OS.rich?OS.rich(d.text(m.d)):esc(d.text(m.d))).replace(/<p>\*(.+?)\*<\/p>/g,"<p><em>$1</em></p>").replace(/(^|[\s>(])\*([^*<]+)\*(?=[\s<.,)]|$)/g,"$1<em>$2</em>")}</div>${d.stamp?'<div class="stamp">LOOKS FINE</div>':""}</div>${d.gift?'<div class="gift"><img alt="A certificate for a folding table"><div><b>In the letter: 1 certificate</b><br><button data-keep style="margin-top:7px">Keep it in Pictures</button></div></div>':""}${m.said?`<div class="said">${esc(m.said)}<small>You, ${fmt.ago(m.saidAt)}</small></div>`:`<div class="ans">${(d.answers||[]).map(([t],i)=>`<button data-a="${i}">${esc(typeof t==="function"?t(m.d):t)}</button>`).join("")}</div>`}`;if(d.stamp)OS.sound("snap","a stamp");if(d.gift){rd.querySelector("img").src=paper()}if(d.paws){const e=document.createElement("canvas"),p=rd.querySelector(".pap"),go=()=>{const x=p.clientWidth,y=p.clientHeight;if(!x)return;e.width=x*1.5;e.height=y*1.5;const c=e.getContext("2d");c.scale(1.5,1.5);for(let i=0;i<9;i++){const f=i/8,a=-.5;c.save();c.translate(x*(.08+f*.86),y*(.94-f*.86)+(i%2?18:-10));c.rotate(Math.PI/2+a);OS.paw(c,0,0,15,"rgba(120,80,50,.2)");c.restore()}};p.append(e);go()}rd.scrollTop=0;B.classList.add("open");draw()};win.tap("[data-m]",(e,b)=>read(S.l.find(m=>m.id===+b.dataset.m)));win.tap("[data-back]",()=>{B.classList.remove("open")});win.tap("[data-a]",(e,b)=>{const m=S.l.find(q=>q.id===id),a=L[m.key].answers[+b.dataset.a];m.said=b.textContent;m.saidAt=Date.now();const to=a[1];if(to&&to.startsWith("app:")){keep();read(m);if(OS.apps.has(to.slice(4)))OS.open(to.slice(4));return}if(to)S.due.push({key:to,at:Date.now()+(a[2]||15)*1e3});keep();const y=rd.scrollTop;read(m);rd.scrollTop=y;OS.sound("whoosh","a letter leaves");win.say(to?"Sent. The answer is on its way.":"Sent.");if(m.key==="carol4")OS.found("The table is yours")});win.tap("[data-keep]",()=>{const p=OS.files.free("Pictures","Certificate of a folding table.jpg");OS.files.write(p,paper(),"picture");win.say("It lies in Pictures now.");OS.found("The table is yours")});win.tap("[data-new]",async()=>{if(!await win.ask({title:"Empty the mailbox?",text:"All letters go, and everybody writes to you again from the beginning.",yes:"Start over",no:"Keep them"}))return;S={l:[],due:[],n:null,last:0,id:1};keep();id=null;B.classList.remove("open");S.n=facts().n;for(const r of RULES)if(r.start&&r.when(facts()))arrive(r.key,true);keep();draw();read(null)});win.on("post",()=>{OS.sound("note","a letter");draw()});win.every(2e4,draw);win.on("what",w=>{const m=w&&S.l.find(q=>q.id===w.id);if(m)read(m)});win.on("key",e=>{if(e.key==="Escape"&&B.classList.contains("phone1")&&B.classList.contains("open")){B.classList.remove("open");return true}if(/^Arrow(Up|Down)$/.test(e.key)&&!B.classList.contains("phone1")){const i=S.l.findIndex(m=>m.id===id),k=Math.max(0,Math.min(S.l.length-1,i+(e.key==="ArrowDown"?1:-1)));if(S.l[k])read(S.l[k]);return true}return false});const m0=what&&what.id&&S.l.find(q=>q.id===what.id);draw();if(m0)read(m0);else if(!B.classList.contains("phone1")){read(S.l.find(m=>!m.read&&m.key==="carol1")||S.l.find(m=>!m.read)||S.l[0])}else read(null),B.classList.remove("open")}});OS.answer(q=>/mail|letter|carol|post\b/.test(q)?{title:unread()?`${unread()} new letters`:"No new letters",text:"Aunt Carol, the battery, the inspector and others",icon:OS.apps.get("mail").icon,run:()=>OS.open("mail")}:null);OS.trick("The table is yours","Be kind to Aunt Carol, letter after letter.");OS.mail={arrive,get box(){return S},letters:L}})(window);
