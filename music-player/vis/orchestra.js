// orchestra.js: a concert hall from above and behind the conductor, the orchestra in its real places (American seating), every desk with its lamp.
// A note lights the players who could really play it. A line stays with its player (link); only a new phrase chooses anew (enter). Strings light by desk: high = in front. A wind player has one tone at a time.
// An overtone belongs to the player of the tone below it. Solid bodies (metres; x right, y up, z away) are drawn once, then the light of each lamp with its shadows, in small tiles (work); the music only adds it up.
Visual.add({id:"orchestra",name:"Orchestra",make(canvas,kit){
  "use strict";
  const G=Visual.gl(canvas);if(!G) throw new Error("no WebGL 2 here");
  const {hypot,sin,cos,min,max,abs,exp,floor,ceil,sqrt}=Math,{g}=G,T2=g.TEXTURE_2D,light=G.glow(),small=kit.small,RAD=Math.PI/180,mix=(a,b,k)=>a.map((v,i)=>v+(b[i]-v)*k),mul=(a,k)=>a.map((v)=>v*k),step=(a,b,x)=>{x=max(0,min(1,(x-a)/(b-a)));return x*x*(3-2*x);};

  // ---- who sits where: [metres from the conductor, degrees, left is minus]; strings: one entry = one desk, the first desk first ----
  const RISE=[[0,0],[5.65,.22],[6.95,.46],[8.25,.74],[9.65,1.08],[11.7,0]];  // the steps: from where, how high
  const SEATS={
    v1:[[2.5,-66],[3.75,-79],[3.75,-54],[5,-81],[5,-63],[6.3,-83],[6.3,-69],[6.3,-55]],v2:[[2.5,-23],[3.75,-30],[3.75,-6.5],[5,-45],[5,-27],[5,-9],[6.3,-41]],va:[[2.5,21],[3.75,17],[3.75,41],[5,9],[5,27],[6.3,34]],vc:[[2.5,65],[3.75,66],[5,46],[5,65],[6.3,49]],cb:[[6.4,62],[6.4,72],[6.4,82],[7.7,48],[7.7,56.5],[7.7,65],[7.7,73.5],[7.7,82]],
    picc:[6.3,-20],fl2:[6.3,-12],fl1:[6.3,-4],ob1:[6.3,4],ob2:[6.3,12],eh:[6.3,20],bcl:[7.6,-17.5],cl2:[7.6,-10],cl1:[7.6,-3.3],bn1:[7.6,3.3],bn2:[7.6,10],cbn:[7.6,17.5],hn1:[7.6,-26],hn3:[7.6,-33.5],hn5:[7.6,-41],hn2:[8.9,-23],hn4:[8.9,-30],hn6:[8.9,-37],
    tp1:[8.9,-1.5],tp2:[8.9,-8],tp3:[8.9,-14.5],tb1:[8.9,6],tb2:[8.9,13],btb:[8.9,20],tu:[8.9,28.5],timp:[10.5,3],gl:[10.4,-16],xy:[10.4,-28.5],cy:[10.4,21],bd:[10.4,33.5],pf:[8.7,-62],hp:[7.7,-78],ce:[9.5,-48]};
  if(small){Object.assign(SEATS,{v1:[[2.6,-64],[4.2,-76],[4.2,-50],[6.1,-78],[6.1,-59]],v2:[[2.6,-21],[4.2,-25],[4.2,0],[6.1,-40]],va:[[2.6,21],[4.2,25],[6.1,37]],vc:[[2.6,64],[4.2,50],[4.2,76]],cb:[[6.1,56],[6.1,72],[7.7,47],[7.7,60],[7.7,73]]});for(const k of "fl2 ob2 cl2 bn2 hn5 hn6 tp3 tb2".split(" ")) delete SEATS[k];}  // fewer and larger players, the same places
  // what each can play, as it sounds (60 = middle C): lowest, highest, and from where to where a new phrase comes to him
  const CAN={v1:[55,105],v2:[55,98],va:[48,88],vc:[36,81],cb:[24,62],fl:[60,98,60,93],picc:[74,108,93,108],ob:[58,91,60,91],eh:[52,81,52,60],cl:[50,94,51,94],bcl:[34,77,34,51],bn:[34,75,36,75],cbn:[22,53,22,36],hn:[35,77,55,77],hl:[35,77,35,55],
    tp:[52,86],tb:[40,72,47,72],btb:[34,70,37,47],tu:[26,65,26,38],hp:[24,103],pf:[21,108],ce:[60,108],gl:[79,108,84,108],xy:[65,108,65,84]};
  // family (strings, woodwind, brass, k struck and plucked), side, best pitch, how wide; the players in the order in which they are asked
  const GROUPS={v1:["s",-.8,80,15],v2:["s",-.35,69,11],va:["s",.3,60,10],vc:["s",.6,50,11],cb:["s",.8,35,10],fl:["w",-.2,84,13,"fl1 fl2 picc"],ob:["w",.2,75,11,"ob1 ob2 eh"],cl:["w",-.2,68,13,"cl1 cl2 bcl"],bn:["w",.2,47,12,"bn1 bn2 cbn"],
    hn:["b",-.4,57,10,"hn1 hn3 hn5 hn2 hn4 hn6"],tp:["b",0,72,9,"tp1 tp2 tp3"],tb:["b",.3,47,12,"tb1 tb2 btb tu"],hp:["k",-.9,70,22,"hp"],pf:["k",-.7,62,26,"pf"],ce:["k",-.6,92,11,"ce"],gl:["k",-.3,97,11,"gl xy"]};

  // ---- the bodies ----
  // from A (radius) to B (radius), flatter in one direction; kind 0 round ends, 1 cylinder or cone, 2 box, 3 bell
  // the fourth number of a colour: 0 cloth, skin; 1 varnish; 2 metal; 3 paper; 4 boards; 5 the hall; 6 its lamps; 7 its gilding
  let P=[],units=[],bows=[],C=null,M={},fr=null;
  const to=(p)=>[fr.x+fr.s*(fr.fz*p[0]+fr.fx*p[2]),fr.y+fr.s*p[1],fr.z+fr.s*(fr.fz*p[2]-fr.fx*p[0])],dir=(p)=>[fr.fz*p[0]+fr.fx*p[2],p[1],fr.fz*p[2]-fr.fx*p[0]];  // his own right, up, forward
  const body=(kind,a,ra,b,rb,m,thin=[0,1,0],flat=1)=>P.push(...to(a),ra*fr.s,...to(b),rb*fr.s,...dir(thin),kind*10+flat,...m),rod=(a,b,r,m,r2=r)=>body(0,a,r,b,r2,m),ball=(a,r,m)=>body(0,a,r,a,r,m),disc=(a,r,m,h=.03)=>body(1,a,r,off(a,0,h,0),r,m),bell=(a,ra,b,rb,m)=>body(3,a,ra,b,rb,m);
  const tube=(r,m,...p)=>{for(let i=1;i<p.length;i++) rod(p[i-1],p[i],r,m);},off=(a,x,y,z)=>[a[0]+x,a[1]+y,a[2]+z],block=(c,h,m)=>body(2,off(c,-h[0],0,0),h[2],off(c,h[0],0,0),h[2],m,[0,1,0],h[1]/h[2]);
  const place=(x=0,y=0,z=0,fx=0,fz=1,s=1)=>{fr={x,y,z,fx,fz,s};},sit=([r,deg],s)=>{const x=r*sin(deg*RAD),z=r*cos(deg*RAD),d=hypot(x,z+.4);place(x,RISE.reduce((h,q)=>(r>=q[0]?q[1]:h),0),z,-x/d,-(z+.4)/d,s);};
  function person(L,R,up=0,lean=0){  // no features
    const h=1.08+up,r=kit.rnd(),hair=[...mix(mix(C.bg,C.b,r*r*.6),C.c,r>.86?.4:0),0],skin=[...mul(mix(C.b,C.ink,.1+.4*kit.rnd()),.75),0],K=M.cloth;
    for(const q of [-1,1]) up>.25?rod([q*.09,.05,0],[q*.09,.8,-.02],.075,K):tube(.07,K,[q*.1,.52,-.02],[q*.17,.53,.41],[q*.17,.06,.4]);
    body(0,[0,.56+up,-.04],.15,[0,h-.06,lean],.17,K,[0,0,1],.66);rod([-.16,h+.01,lean],[.16,h+.01,lean],.07,K);rod([0,h+.08,lean+.02],[0,h+.22,lean+.055],.05,skin,.082);ball([0,h+.27,lean+.015],.1,hair);
    [L,R].forEach((H,i)=>{const q=i*2-1;tube(.047,K,[q*.19,h-.01,lean],off(mix([q*.19,h,lean],H,.5),q*.1,-.13,-.03),H);ball(H,.042,skin);});
  }
  // a player or a desk, with stand and sheets
  function unit(name,x=0,z=.82,h=.9,w=.27,reach=1.5,high=2.6){
    const t=.3,up=[0,cos(t),-sin(t)],o=[x,h,z];for(const [y,W,D,m] of [[0,w,.17,M.metal],[.018,w-.02,.158,M.paper]]){const a=off(o,0,up[1]*y,up[2]*y);body(2,off(a,0,-sin(t)*D,-cos(t)*D),W,off(a,0,sin(t)*D,cos(t)*D),W,m,up,.008/W);}
    units.push({name,can:CAN[/hn[246]/.test(name) ? "hl" :name]||CAN[name.slice(0,2)],sheet:to(off(o,0,.03,0)),key:to([0,high,.75]),R:reach*fr.s,gain:name[0]==="v"||name==="cb"?1:2,lev:0,hot:0,last:-99});
  }
  const bow=(m,d,half)=>bows.push({m:to(m),d:mul(dir(d),fr.s*half),u:units.length}),wood=()=>mix(M.wood,M.dark,.5*kit.rnd()).map((v,i)=>(i>2?1:v)),keys=(a,b,n)=>{for(let i=1;i<n;i++) ball(off(mix(a,b,i/n),.006,.016,.016),.014,M.silver);};
  function fiddle(k){  // violin, viola: on the left shoulder
    const q=(t,y=0)=>[-.1-.56*t*k,1.17-.05*t*k+y,.1+.83*t*k],n=[0,1,.06],W=wood();person(q(.62,-.04),off(q(.27),.42,-.02,.27));
    body(0,q(.09),.115*k,q(.13),.112*k,W,n,.26);body(0,q(.12),.07*k,q(.32),.07*k,W,n,.4);body(0,q(.32),.09*k,q(.34),.088*k,W,n,.3);rod(q(.2,.045),q(.68,.015),.014,M.ebony);bow(q(.23,.075),[.83,.1,.56],.37*k);
  }
  function bass(k,up){  // cello, double bass: the neck at his left ear
    const E=[.02,.06,.6+.05*up],T=[-.13,1.24*k,.12],q=(t,o=0)=>off(mix(E,T,t),0,o*.38,o*.92),n=[0,.38,.92],w=up?1.42:1,W=wood();person(q(.8,.04),off(q(.42,.14),.4,0,-.03),up,-.06-.1*up);
    body(0,q(.2),.215*w,q(.27),.21*w,W,n,.36);body(0,q(.3),.13*w,q(.52),.13*w,W,n,.5);body(0,q(.55),.165*w,q(.58),.155*w,W,n,.4);rod(q(.46,.1),q(1.02,.05),.022*w,M.ebony);bow(q(.4,.16),[.98,-.12,.16],.36);
  }
  const lips=[0,1.26,.16],PLAY={  // k: size
    fl(k){person([.02,1.2,.24],[.2+.2*k,1.17,.2]);rod([-.09,1.275,.15],[.02+.6*k,1.2,.17],.02,M.silver);},
    ob(k){person([0,1.1,.34],[.01,.98,.44]);const b=[0,1.25-.42*k,.16+.44*k];rod(lips,b,.021,M.ebony);keys(lips,b,7);ball(b,k>1.1?.046:.034,M.ebony);},
    cl(){person([0,1.05,.3],[.01,.9,.38]);const b=[0,.74,.46];rod(lips,b,.024,M.ebony);keys(lips,b,8);},
    bcl(){person([.02,1,.34],[.02,.75,.36]);const a=[.02,1.18,.31],b=[.02,.25,.4];rod(a,b,.034,M.ebony);keys(a,b,10);bell([.02,.2,.42],.035,[.02,.42,.6],.1,M.silver);},
    bn(){person([-.03,1.1,.24],[.13,.75,.2]);const b=[-.22,1.72,.22];rod([.2,.42,.18],b,.036,M.red);ball(off(b,-.02,.05,0),.042,M.paper);},
    cbn(){person([-.02,1.05,.34],[.14,.8,.34]);for(const [x,y] of [[-.06,1.42],[.03,1.3],[.12,1.5]]) rod([x,.2,.4],[x,y,.34],.043,M.red);rod([-.06,1.44,.34],[.12,1.52,.34],.035,M.silver);},
    hn(){person([-.02,1.02,.34],[.27,.82,.2]);const p=(i,r)=>[.1+cos(i*.5236)*r,.98+sin(i*.5236)*r*.86,.3-sin(i*.5236)*r*.5];for(let i=0;i<12;i++){rod(p(i,.17),p(i+1,.17),.021,M.brass);rod(p(i,.1),p(i+1,.1),.017,M.brass);} bell([.16,.86,.3],.035,[.36,.72,.2],.1,M.brass);bell([.35,.727,.205],.095,[.43,.68,.16],.2,M.brass);},
    tp(){person([-.03,1.17,.36],[.05,1.2,.34]);rod(lips,[0,1.2,.5],.016,M.brass);bell([0,1.2,.5],.02,[0,1.15,.74],.09,M.brass);rod([0,1.13,.26],[0,1.08,.5],.02,M.silver);},
    tb(k){person([-.08,1.15,.24],[.02,1.08,.72]);tube(.014,M.brass,[-.045,1.25,.16],[-.045,1.02,1.08],[.035,1.02,1.08],[.035,1.25,.16]);tube(.02,M.brass,[-.045,1.28,-.24],[-.17,1.3,-.26],[-.17,1.24,.3]);bell([-.17,1.24,.28],.03,[-.17,1.17,.66],.14*k,M.brass);},
    tu(){person([-.14,.95,.36],[.16,.95,.42]);body(0,[0,.62,.32],.19,[0,.98,.3],.17,M.brass,[0,0,1],.7);bell([-.03,1.02,.28],.09,[-.13,1.42,.22],.16,M.brass);bell([-.13,1.41,.22],.155,[-.16,1.55,.2],.3,M.brass);},
    hp(){person([-.16,1.1,.42],[.16,1,.4]);const N=[[0,1.45,.08],[0,1.62,.28],[0,1.58,.5],[0,1.7,.74],[0,1.82,.9]];tube(.036,M.brass,...N,[0,.12,.92],[0,.12,.2]);body(0,[0,.2,.24],.12,N[0],.05,M.wood,[0,.13,1],.7);for(let i=1;i<10;i++){const k=i/2.5,j=floor(k);rod([0,1.4-.12*i,.14+.012*i],mix(N[j],N[min(4,j+1)],k-j),.005,M.skin);}},
    pf(){  // a grand without its lid, the longest strings at the left hand
      person([-.24,.8,.44],[.24,.8,.44]);const n=16,w=1.5/n,L=(x)=>2.45-1.15*step(.12,.95,x);for(let i=0;i<n;i++){const x=-.75+w*(i+.5),l=L((i+.5)/n);block([x,.74,.5+l/2],[w/2+.002,.19,l/2],M.ebony);if(i&&i<n-1) block([x,.932,.64+l/2],[w/2+.002,.012,l/2-.26],M.plate);}
      for(const x of [-.42,-.1,.2,.48]) rod([x,.95,.93],[x+.06,.95,.42+L((x+.8)/1.5)],.016,M.dark);block([0,.76,.52],[.66,.02,.07],M.paper);},
    ce(){person([-.2,.82,.36],[.2,.82,.36]);block([0,.55,.72],[.62,.5,.2],M.dark);block([0,1.07,.72],[.66,.02,.24],M.wood);},
    timp(){  // the lowest kettle at his left hand (the American way)
      person([-.2,1.12,.36],[.22,1.12,.36],.3);for(const [x,z,r] of [[-.86,.34,.42],[-.34,.74,.385],[.36,.74,.35],[.84,.36,.31]]){body(1,[x,.4,z],r*.6,[x,.8,z],r,M.copper);disc([x,.8,z],r+.02,M.brass);disc([x,.831,z],r,M.skin,.012);}},
    gl(){person([-.18,1.1,.34],[.18,1.1,.34],.3);for(let i=0;i<15;i++) block([-.46+i*.066,.925,.62],[.026,.01,.19-i*.007],M.silver);tube(.012,M.silver,[.72,1.35,.6],[.6,1.12,.6],[.84,1.12,.6],[.72,1.35,.6]);},
    xy(){person([-.18,1.1,.34],[.18,1.1,.34],.3);for(let i=0;i<17;i++) block([-.72+i*.09,.93,.66],[.036,.014,.27-i*.009],M.red);},
    cy(){person([-.3,1.1,.42],[.3,1.1,.42],.3);for(const x of [-.44,.4]){body(1,[x,1.04,.62],.3,[x,1.08,.62],.05,M.brass);}},
    bd(){person([.2,1.1,.36],[.5,1.15,.3],.3);body(1,[-.34,.7,.5],.5,[-.2,.86,.86],.5,M.wood);body(1,[-.2,.86,.86],.46,[-.195,.866,.872],.46,M.skin);body(1,[1.15,1.12,.36],.46,[1.15,1.1,.42],.42,M.copper);tube(.022,M.ebony,[.64,0,.36],[.64,1.7,.36],[1.66,1.7,.36],[1.66,0,.36]);},  // the bass drum, and the tam-tam beside it
  };

  function stage(){  // once for each choice of colours
    P=[];units=[];bows=[];const big=small?1.36:1.14,S=SEATS,m=(c,k,mat)=>[...mul(c,k),mat],W=mix(C.b,C.d,.25),floor=m(mix(C.b,C.ink,.12),.75,4);
    M={};for(const [k,a,b,f,l,t] of [["cloth",C.bg,C.b,.05,1,0],["wood",W,W,0,.9,1],["dark",C.b,C.bg,.45,.9,1],["ebony",C.bg,C.c,.09,1,1],["metal",C.bg,C.c,.16,1,0],["silver",C.c,C.c,0,1,2],["brass",C.a,C.b,.3,1,2],["plate",C.a,C.b,.3,.7,2],["copper",C.b,C.d,.4,1,2],["red",C.b,C.d,.6,.62,1],["paper",C.ink,C.ink,0,1,3],["skin",C.ink,C.ink,0,.8,3]]) M[k]=m(mix(a,b,f),l,t);
    place();block([0,-.25,-.9],[12,.25,1.3],floor);block([0,-.25,3],[6.2,.25,2.8],floor);const n=56,arc=Math.tan((90/n)*RAD)*1.01;
    for(let i=1;i<5;i++) for(let k=0;k<n;k++){const [a,h]=RISE[i],b=RISE[i+1][0],t=((180*(k+.5))/n-90)*RAD;place(0,0,0,sin(t),cos(t));block([0,h/2,(a+b)/2],[b*arc,h/2,(b-a)/2],floor);block([0,h-.012,a-.006],[a*arc,.022,.012],m(mix(C.b,C.a,.4),1,1));}
    place(0,0,-.15,0,1,big);block([0,.1,0],[.55,.1,.5],m(C.d,.6,0));fr.y=.2*big;person([-.27,.86,.12],[.3,.9,.2],.42);fr.y=0;unit("podium",0,.86,1,.33);  // the conductor: still, a dark back
    const pair=(sec,gap,f,z,reach)=>S[sec].forEach(([r,d])=>{for(const q of [-1,1]){sit([r,d+(q*gap*big)/r/RAD],big);f();} sit([r,d],big);unit(sec,0,z,.98,.27,reach);});for(const s of ["v1","v2","va"]) pair(s,.37,()=>fiddle(s==="va"?1.3:1.12),.86,1.65);pair("vc",.4,()=>bass(1,0),1,1.75);
    for(const at of S.cb){sit(at,big);bass(1.42,.34);unit("cb",-.35,.95,1.12,.24,1.6,2.9);}
    const LIKE={picc:"fl",eh:"ob",btb:"tb"},SIZE={picc:.5,eh:1.25,btb:1.2},STAND={tp:[0,.95],tb:[0,.9],btb:[0,.9],tu:[0,.95],timp:[0,1.3,.95,.27,1.9,2.8],gl:[0,1.02,1.02,.3,1.6,2.8],xy:[0,1.05,1.02,.3,1.6,2.8],cy:[0,1.05,1,.27,1.6,2.8],bd:[.35,1,1,.27,1.8,2.8],hp:[-.5,.72,1,.27,1.7,2.9],pf:[0,.86,1,.36,2.1,2.7],ce:[0,.72,1.2,.3]};
    for(const k in S) if(!Array.isArray(S[k][0])){sit(S[k],big);const f=PLAY[k]?k:LIKE[k]||k.slice(0,2);if(k==="pf"){fr.fx=.96;fr.fz=-.28;} PLAY[f](SIZE[k]||1);unit(k,...(STAND[k]||STAND[f]||[]));}
    hall(m);
  }
  function hall(m){  // galleries on three sides, red seats, two chandeliers
    place();const wall=m(mix(C.b,C.ink,.3),.6,5),gold=m(mix(C.a,C.b,.25),1,7),red=m(C.d,.55,5),lamp=m(mix(C.a,C.ink,.5),1,6);block([0,-.55,4],[30,.04,30],m(C.d,.44,5));block([0,6,16.6],[16,7,.1],wall);for(const q of [-1,1]) block([q*14.6,6,6],[.1,7,12],wall);block([0,1.4,12.9],[13,1.4,.1],wall);block([0,2.8,12.85],[13,.05,.2],gold);
    for(const y of [3.4,6.6]) for(const s of [-1,0,1]){const n=s?12:17;if(s) place(s*12.4,0,3.35,s,0);else place(0,0,12.7);for(let i=0;i<n;i++){const x=(i-(n-1)/2)*1.5;block([x,y,0],[.74,.42,.1],wall);block([x,y,-.12],[.55,.26,.02],gold);rod([x+.75,y+.32,-.24],[x+.75,y+.4,-.24],.085,lamp);} for(const h of [-.46,.46]) block([0,y+h,0],[n*.75,.05,.17],gold);}
    place();for(let r=0;r<4;r++) for(let x=-11.7;x<12;x+=.62) block([x,3.3+r*.34,13.3+r*.8],[.25,.32,.07],red);
    for(const x of [-6.4,6.4]){const p=(a,r,y)=>[x+cos(a*.4488)*r,y,11.4+sin(a*.4488)*r];for(let i=0;i<14;i++){ball(p(i,1.05,5.3),.075,lamp);rod(p(i,1.05,5.2),p(i+1,1.05,5.2),.03,gold);} rod([x,5.1,11.4],[x,12,11.4],.035,gold);}
  }

  // ---- the shaders ----
  const ZA=74/66,ZB=-560/66,HIGH = "3.4",ABC = "layout(location=0)in vec4 a;layout(location=1)in vec4 b;layout(location=2)in vec4 c;";  // seen: 4 to 70 metres; nobody on the stage stands higher than 3.4
  // the bodies, 16 corners round, 8 rings along; from the camera or (top) from the ceiling
  const SOLID=G.program(ABC + `layout(location=3)in vec4 m;uniform vec4 cam,eye;uniform vec2 tilt;uniform float top;out vec3 n;flat out vec4 col;
    void main(){int q=gl_VertexID/6,k=gl_VertexID % 6,i=q % 16,ring=q/16,j=ring +((k==2||k>3)?1:0);float t=(float(i)+((k==1||k==2||k==4)?1.:0.))*.3926991,kind=floor(c.w/10.+1e-4),flat_=c.w-kind*10.;
      vec3 d=b.xyz-a.xyz;float len=length(d);vec3 ax=len<.0001?vec3(0.,1.,0.):d/len,th=c.xyz-ax*dot(c.xyz,ax);if(dot(th,th)<1e-4)th=abs(ax.x)>.7?vec3(0.,0.,1.):vec3(1.,0.,0.);vec3 U=normalize(th-ax*dot(th,ax)),V=cross(ax,U),p;vec2 r=vec2(cos(t),sin(t));bool low=j<(kind<.5?4:3);
      if(kind<.5){float f=float(low?j-3:j-4)*.5235988;p=(ax*sin(f)+(U*r.x*flat_+V*r.y)*cos(f));n=ax*sin(f)+(U*r.x/flat_+V*r.y)*cos(f);}
      else{if(kind==2.){r/=max(abs(r.x),abs(r.y));float u=(float(i)+ .5)*.3926991;vec2 s=vec2(cos(u),sin(u));n=abs(s.x)>abs(s.y)?U*sign(s.x):V*sign(s.y);}else n=U*r.x+V*r.y-ax*(b.w-a.w)/max(len,.01);
        float R=(j==0||j>4)?0.:1.;p=(U*r.x*flat_+V*r.y)*R;if(ring==0)n=-ax;if(ring>3)n=kind>2.5?ax -(U*r.x+V*r.y)*R*1.6:ax;}
      p=low?a.xyz+p*a.w:b.xyz+p*b.w;col=m;if(top>.5){gl_Position=vec4(p.x/11.,(p.z-5.)/8.,1.-2.*p.y/${HIGH},1.);return;}
      vec3 v=p-eye.xyz;v=vec3(v.x,dot(v.yz,tilt),dot(v.yz,vec2(-tilt.y,tilt.x)));gl_Position=vec4(v.x*cam.z/cam.x,(v.y*cam.z+cam.w*v.z)/cam.y,v.z*${ZA} +(${ZB}),v.z);}`,
    `in vec3 n;flat in vec4 col;layout(location=0)out vec4 A;layout(location=1)out vec4 N;void main(){A=vec4(col.rgb,col.a/16.);N=vec4(normalize(n)*.5+.5,1.);}`);
  // what lies under a point; how high things stand; is the way to a light free; how a material answers
  const WORLD=`uniform sampler2D gA,gN;uniform highp sampler2D gD,hm;uniform vec4 cam,eye,map;uniform vec2 tilt;uniform int ss;out vec4 o;vec3 A,p,N,v;float m,j;
    float h1(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5);}
    float high(vec2 p){return(1.-textureLod(hm,vec2(p.x/11.,(p.y-5.)/8.)*.5+.5,0.).r)*${HIGH};}
    void look(ivec2 q,int i){q+=ivec2(i&1,i>>1);vec4 a=texelFetch(gA,q,0);A=a.rgb;m=floor(a.a*16.+.5);float z=(${ZB})/(texelFetch(gD,q,0).r*2.-1. - ${ZA});vec2 s=((vec2(q)+ .5)/float(ss)- cam.xy-vec2(0.,cam.w))/cam.z;p=eye.xyz+z*vec3(s.x,tilt*s.y+vec2(-tilt.y,tilt.x));v=normalize(eye.xyz-p);N=texelFetch(gN,q,0).xyz*2.-1.;if(dot(N,v)<0.)N=-N;j=fract(fract(52.9829*fract(dot(vec2(q),vec2(.06711,.00584))))+ float(i)*.25);
      if(m==4.){float x=p.x/.17,k=floor(x),z=p.z/2.3+h1(vec2(k,3.));A*=(.86+.18*h1(vec2(k,floor(z)))+ .06*sin(p.z*9.+k*7.))*(1.-.55*smoothstep(.44,.49,abs(fract(x)- .5)))*(1.-.5*smoothstep(.492,.5,abs(fract(z)- .5)));}}
    float free(vec3 a,vec3 l,int n){float s=0.;for(int i=0;i<n;i++){vec3 q=mix(a,l,.03+.9*(float(i)+ j)/float(n));s=max(s,smoothstep(0.,.16,high(q.xz)- q.y));}return 1.-s;}
    vec3 answer(vec3 l){float d=max(dot(N,l),0.),s=max(dot(N,normalize(l+v)),0.),s8=pow(s,8.);return m<.5?A*(d+.05)+ .012*s8:m<1.5?A*d+vec3(1.,.85,.65)*pow(s,40.)*.55:m==2.||m>6.5?A*(d*.4+s8*.55+pow(s,48.)*2.6):m==3.?A*(.3+.7*d):m==4.?A*d+vec3(1.,.8,.55)*pow(s,26.)*.1:A*d;}`;
  // the light of one lamp: at the sheets, and from above on player and instrument
  const LAMP = G.program(G.FULL,WORLD + `uniform vec3 sheet,key;uniform float R,gain;void main(){vec2 at=gl_FragCoord.xy*map.z+map.xy;vec3 sum=vec3(0.);int n=ss*ss,st=ss>1?7:24;
      for(int i=0;i<n;i++){look(ivec2(at*float(ss)),i);float w=1.-smoothstep(.45,1.,distance(p,sheet)/R);if(m>4.5||w<=0.)continue;vec3 a=p+N*.035,lamp=sheet+vec3(0.,.2,0.),L1=lamp-p,L2=key-p;float d1=dot(L1,L1),d2=dot(L2,L2);L1*=inversesqrt(d1);L2*=inversesqrt(d2);
        vec3 e=answer(L1)*free(a,lamp,st)*.3/(.12+d1)+ answer(L2)*free(a,key,st)*(m==4.?2.1:2.1*gain)/(1.+d2);if(m==3.)e=min(e,vec3(.8,.78,.7));sum+=e*w;}
      o=vec4(sum/float(n)*vec3(1.,.86,.62),0.);}`);
  // the house in full light; alpha = how much of this point is hall
  const HOUSE = G.program(G.FULL,WORLD + `void main(){vec3 sum=vec3(0.);float hall=0.;int n=ss*ss;for(int i=0;i<n;i++){look(ivec2(gl_FragCoord.xy*float(ss)),i);
        if(m>4.5){hall+=1.;if(m==6.){sum+=A*3.;continue;}vec3 c=A*.1;for(int k=0;k<4;k++){vec3 l=vec3(k<2?-6.4:6.4,6.8,(k&1)==0?10.6:1.)- p;float d=dot(l,l);c+=answer(l*inversesqrt(d))*9./(6.+d);}float y=p.y-3.8;sum+=c+A*(.35*exp(-abs(y>1.6?y-3.2:y)*2.2)+ .34*exp(-abs(p.y-1.)*.6)*smoothstep(17.,11.,length(p.xz)));continue;}
        float oc=0.;for(int k=0;k<6;k++){float t=(float(k)+ j)*1.0472;oc+=clamp((high(p.xz+vec2(cos(t),sin(t))*(.16+.07*float(k)))- p.y-.04)*2.2,0.,1.);}vec3 l=normalize(vec3(-p.x*.05,1.,-.55));sum+=answer(l)*free(p+N*.05,p+l*1.7,9)*.8*(1.-oc/8.)+ A*.22*(1.-oc/6.)*(.6+.4*N.y);}
      o=vec4(sum/float(n)*vec3(1.,.9,.74),hall/float(n));}`);
  // finished light, as bright as it is wanted now
  const TILE = G.program(ABC + "out vec2 uv;flat out vec4 k;void main(){vec2 s=vec2(float(gl_VertexID&1),float(gl_VertexID>>1));uv=mix(b.xy,b.zw,s);k=c;gl_Position=vec4(mix(a.xy,a.zw,s),0.,1.);}", "in vec2 uv;flat in vec4 k;out vec4 o;uniform sampler2D a;void main(){vec4 t=texture(a,uv);o=vec4(t.rgb*k.rgb*mix(1.,k.w,t.a),1.);}");
  // a soft line of light: bows and lamps
  const LINE = G.program(ABC + "uniform vec2 size;out vec2 q;flat out vec4 k;flat out float l;void main(){vec2 d=a.zw-a.xy;l=length(d);d/=max(l,.01);float w=b.w*2.5;q=vec2(mix(-w,l+w,float(gl_VertexID&1)),mix(-w,w,float(gl_VertexID>>1)));k=b;gl_Position=vec4((a.xy+d*q.x+vec2(-d.y,d.x)*q.y)/size,0.,1.);}", "in vec2 q;flat in vec4 k;flat in float l;out vec4 o;void main(){float d=length(vec2(q.x-clamp(q.x,0.,l),q.y))/k.w;o=vec4(k.rgb*exp(-d*d*1.6),1.);}");

  // ---- the one-time pictures, one or two small tiles at a time; until they are ready the old ones stay ----
  const solids=G.many([4,4,4,4]),tiles=G.many([4,4,4]),lines=G.many([4,4]),tileD=new Float32Array(12*96),lineD=new Float32Array(8*300),full=new Float32Array([-1,-1,1,1,0,0,1,1,0,0,0,0]);let W=0,H=0,jobs=null,now=null,next=null,dirty=false,seen=0,buf=null;
  const set=(u,o)=>{for(const k in o) g[`uniform${o[k].length}fv`](u[k],o[k]);},bind=(i,t)=>{g.activeTexture(g.TEXTURE0+i);g.bindTexture(T2,t);},frame=(w,h,n)=>{  // n pictures and the depth
    const f=g.createFramebuffer(),T=[],at=[];g.bindFramebuffer(g.FRAMEBUFFER,f);for(let i=0;i<=n;i++){const t=(T[i]=g.createTexture()),where=i<n?g.COLOR_ATTACHMENT0+i:g.DEPTH_ATTACHMENT;bind(0,t);if(i<n) at.push(where);g.texStorage2D(T2,1,i<n?g.RGBA8:g.DEPTH_COMPONENT24,w,h);
      for(const [k,v] of [[g.TEXTURE_MIN_FILTER,g.NEAREST],[g.TEXTURE_MAG_FILTER,g.NEAREST],[g.TEXTURE_WRAP_S,g.CLAMP_TO_EDGE],[g.TEXTURE_WRAP_T,g.CLAMP_TO_EDGE]]) g.texParameteri(T2,k,v);g.framebufferTexture2D(g.FRAMEBUFFER,where,T2,t,0);}
    g.drawBuffers(n?at:[g.NONE]);if(!n) g.readBuffer(g.NONE);return {f,T,w,h,free(){g.deleteFramebuffer(f);T.forEach((t)=>g.deleteTexture(t));}};};
  const see=(K,p)=>{const y=p[1]-K.eye[1],z=p[2]-K.eye[2],d=z*K.c-y*K.s;return [(p[0]*K.f)/d,((y*K.c+z*K.s)*K.f)/d+K.y,d];};
  function camera(){  // high behind the conductor; the whole stage fits
    const a=(W/H>1.7?41:46)*RAD,c=cos(a),s=sin(a),K={eye:[0,1+21*s,5-21*c],c,s,f:1,y:0},Q=[[-8.7,.9,2.4],[8.5,1.5,1.2],[0,.3,-.9],[0,2.9,11]].map((p)=>see(K,p)),y=Q.map((q)=>q[1]),lo=min(...y);
    K.f=min((.485*W)/max(...Q.map((q)=>abs(q[0]))),(.82*H)/(max(...y)-lo));K.y=-.485*H-lo*K.f;return K;
  }
  const drop=(x)=>{if(x) for(const k in x) if(x[k]&&x[k].free) x[k].free();};
  function plan(){
    dirty=false;drop(buf);if(next!==now) drop(next);const ss=W*H>1.7e6?1:2,K=camera(),n=P.length/16,D=new Float32Array(P);jobs=[];buf={pic:frame(W*ss,H*ss,2),map:frame(1408,1024,0)};next={K,house:G.target(W,H),quads:[],W,H};const mine=next;
    const cam={cam:[W/2,H/2,K.f,K.y],eye:[...K.eye,0],tilt:[K.c,K.s]},into=(t)=>{g.bindFramebuffer(g.FRAMEBUFFER,t.f);g.viewport(0,0,t.w,t.h);g.disable(g.BLEND);};
    for(const top of [0,1]) for(let i=0;i<n;i+=256) jobs.push([1,()=>{into(top?buf.map:buf.pic);g.enable(g.DEPTH_TEST);g.depthFunc(g.LEQUAL);if(!i){g.clearColor(0,0,0,0);g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT);} const u=SOLID.use(),m=min(256,n-i);set(u,cam);set(u,{top:[top]});solids.put(D.subarray(i*16),m);solids.draw(672,g.TRIANGLES);g.disable(g.DEPTH_TEST);}]);
    const cut=(Q,t,x0,y0,w,h,cost,own,done)=>{for(let y=0;y<h;y+=128) for(let x=0;x<w;x+=128){const a=min(128,w-x),b=min(128,h-y);jobs.push([(cost*a*b)/16384,()=>{const u=Q.use();[...buf.pic.T,buf.map.T[0]].forEach((t,i)=>bind(i,t));["gA", "gN", "gD", "hm"].forEach((k,i)=>g.uniform1i(u[k],i));g.uniform1i(u.ss,ss);set(u,cam);set(u,own);into(t);g.enable(g.SCISSOR_TEST);g.scissor(x0+x,y0+y,a,b);g.bindVertexArray(G.empty);g.drawArrays(g.TRIANGLES,0,3);g.disable(g.SCISSOR_TEST);}]);} jobs.push([0,done]);};
    cut(HOUSE,mine.house,0,0,W,H,1,{},()=>{if(!now) now=mine;});
    // where each lamp reaches on the picture, and its place in the common sheet of lights
    const boxes=units.map((q,i)=>{const p=see(K,q.sheet),e=(q.R*K.f)/p[2]*1.04,x=max(0,floor(p[0]+W/2-e)),y=max(0,floor(p[1]+H/2-e));return {i,q,x,y,w:max(4,min(W,ceil(p[0]+W/2+e))-x),h:max(4,min(H,ceil(p[1]+H/2+e))-y)};}).sort((a,b)=>b.h-a.h);
    const area=boxes.reduce((s,b)=>s+b.w*b.h,0),k=min(1,sqrt(3e6/area)),SW=max(512,ceil(sqrt(area)*k/256+1)*256);let px=0,py=0,row=0;for(const b of boxes){b.a=ceil(b.w*k);b.b=ceil(b.h*k);if(px+b.a>SW){px=0;py+=row+1;row=0;} b.u=px;b.v=py;px+=b.a+1;row=max(row,b.b);}
    const SH=py+row;next.sheet=G.target(SW,SH);for(const b of boxes) cut(LAMP,next.sheet,b.u,b.v,b.a,b.b,2,{map:[b.x-b.u/k,b.y-b.v/k,1/k,0],sheet:b.q.sheet,key:b.q.key,R:[b.q.R],gain:[b.q.gain]},()=>mine.quads.push([b.i,(b.x/W)*2-1,(b.y/H)*2-1,((b.x+b.a/k)/W)*2-1,((b.y+b.b/k)/H)*2-1,b.u/SW,b.v/SH,(b.u+b.a)/SW,(b.v+b.b)/SH]));
    jobs.push([0,()=>{if(now!==mine) drop(now);now=mine;next=null;drop(buf);buf=null;}]);
  }
  function work(){if(dirty) plan();if(!jobs) return false;for(let left=2;jobs.length&&left>0;){const j=jobs.shift();j[1]();left-=j[0];} if(!jobs.length) jobs=null;return true;}

  // ---- the notes ----
  const Q=[],voices=[],drum={timp:0,bd:0,cy:0};let at={},gen={},N0=null,tutti=0,many=0,fade=0,slow=0,crash=0,began=false;
  function seats(){at={};Q.length=0;for(const u of units) at[u.name]=u;for(const k in GROUPS){const [f,x,c,w,who=k]=GROUPS[k],q={k,f,x,c,w,own:who.split(" ").flatMap((n)=>units.filter((u)=>u.name===n)),bow:{x:0,d:1,v:0,t:0}};for(const u of q.own) u.q=q;Q.push(q);}}
  const fits=(u,p)=>p>u.can[0]-.5&&p<u.can[1]+.5,sounds=(m,n)=>m!==n&&!m._next&&m.end>n.t+.05,free=(u,n)=>!voices.some((m)=>(m._a===u||m._b===u)&&sounds(m,n));
  // who of a group takes a tone: free, in his part, rather who has just played, rather the first than the second
  function pick(q,n){let best=null,c=99;q.own.forEach((u,k)=>{if(!fits(u,n.p)||(q.f!=="k"&&!free(u,n))) return;const d=(u.can[3]?max(0,u.can[2]-n.p,n.p-u.can[3])*.2:0)+k*.1-(n.t-u.last<6?.35:0);if(d<c){c=d;best=u;}});return best;}
  // does n go on with the line of m? Small = yes, 9 = no
  function link(m,n){
    const q=m._q,gap=n.t-m.end,far=abs(m.p-n.p);if(!q||m._next||n.t-m.t<.09||gap>.7||-gap>max(.15,(m.d>1.3?.4:far<2.6?.9:.7)*m.d)||far>12.5||(q.f==="k"&&n.d>1.5)||(!fits(m._a,n.p)&&(q.f==="s"||!pick(q,n)))) return 9;
    return far/8+(n.t-m.t)*.8+max(0,gap)+abs(n.side-m.side)*.1+abs(n.s-m.s)*.8;
  }
  function seat(n,q,u){n._q=q;n._a=u;u.last=n.end;n._d=(1-max(0,min(1,(n.p-q.c)/q.w/2.2+.5)))*(q.own.length-1);}
  function enter(n){  // a new phrase
    const long=step(.2,.65,n.d),short=1-long,run=step(3,8,N0.soon(.8).filter((m)=>m.p<92&&abs(m.p-n.p)<10).length),hard=step(.45,.85,n.s)*short,alone=1-step(2,6,many),struck=step(2,5,voices.filter((m)=>abs(m.t-n.t)<.04).length)*step(1,.6,n.d);let best=-9,q0=null,u0=null;
    for(const q of Q){
      const u=q.f==="s"?fits(q.own[0],n.p)&&q.own[0]:pick(q,n);if(!u) continue;let v=exp(-(((n.p-q.c)/q.w)**2))-abs(n.side-q.x)*(q.f==="s"?.28:.12),was=0;
      v+=q.f==="s"?.25+.75*long-.2*alone-.3*hard+.45*step(56,44,n.p):q.f==="w"?.12+.3*short+.38*alone-(q.own.indexOf(u)>(small?0:1)?.3:0):q.f==="b"?.6*hard+.8*tutti-.2*alone:(q.k==="gl"?.35*hard-.75:q.k==="pf"?1.2*struck*(1-tutti)-.5:-.5)+(.35+.9*run)*short*(1-.5*tutti);
      for(const m of voices) if(m._q===q){if(sounds(m,n)){if(q.f==="s") v-=.22;}else if(m.end<=n.t+.05) was=max(was,(1-abs(m.p-n.p)/12)*(1-(n.t-m.end)/6));}  // a chord spreads over the sections; after a breath the same go on
      v+=.8*was;if(v>best){best=v;q0=q;u0=u;}
    }
    if(q0) seat(n,q0,u0);
  }
  function take(F){  // the tones that begin in this moment
    F.sort((a,b)=>a.p-b.p);const real=[];
    for(const n of F){
      n._g=gen;n._a=n._b=n._q=n._of=n._next=null;let near=.35;for(const m of voices){const h=Math.round(2**((n.p-m.p)/12)),d=abs(m.p+12*Math.log2(h)-n.p);if(h>1&&h<17&&d<near&&m.end>n.t-.04&&(n.p>90||n.s<m.s*(h>2?1.25:.8))){near=d;n._of=m;}}
      if(!n._of&&n.p>108.5) for(const m of voices) if(sounds(m,n)&&(!n._of||m.p>n._of.p)) n._of=m;  // higher than any instrument: brilliance of the highest voice
      if(!n._of&&n.p<=108.5){real.push(n);voices.push(n);}
    }
    for(;;){  // first the lines that go on, the closest first
      let c=2.4,a=null,b=null;for(const n of real) if(!n._q) for(const m of voices){const x=link(m,n);if(x<c){c=x;a=m;b=n;}}
      if(!a) break;a._next=b;seat(b,a._q,fits(a._a,b.p)?a._a:pick(a._q,b));if(a._b&&fits(a._b,b.p)) b._b=a._b;
    }
    for(const n of real.reverse()){if(!n._q) enter(n);if(n._q&&!n._b&&tutti>.35&&n._q.f!=="b"&&n.d>.1){const k=n.p>80 ? "fl":n.p>64 ? "tp":n.p>50 ? "hn" :"tb";if(k!==n._q.k) n._b=pick(Q.find((q)=>q.k===k),n);}}  // the full orchestra: the brass wakes and doubles
  }
  function listen(N){
    const dt=N.dt,add=(u,x,hot)=>{u.lev=1-(1-u.lev)*(1-min(.95,x));u.hot=max(u.hot,hot);};N0=N;if(N.jump||!began){gen={};voices.length=0;for(const u of units) u.last=-99;for(const n of N.recent(4)) take([n]);slow=N.bands[2];began=true;}
    let c=0;for(let i=voices.length-1;i>=0;i--){const m=voices[i];if(m.end<N.t-6) voices.splice(i,1);else if(m.end>N.t&&!m._next) c++;} many+=(c-many)*(1-exp(-dt*4));const want=step(.58,.82,N.loud)*step(2,6,many);tutti+=(want-tutti)*(1-exp(-dt*(want>tutti?3:1.2)));
    const F=N.on.filter((n)=>n._g!==gen);if(F.length) take(F);for(const u of units) u.lev=u.hot=0;
    for(const n of N.on){
      const m=n._of||n,q=m._q;if(!q){if(n.p>108) add(at.gl,n.glow*.3,0);continue;} let l=n.glow*(n._of?.45:1);const hot=n._of?n.glow:exp(-n.age*6)*n.s;if(m._next&&q.f!=="k") l*=exp(-max(0,N.t-m._next.t)*9);
      if(q.f!=="s") add(m._a,l,hot);else {const wide=.75+2.6*n.s*step(.15,.7,N.loud)**2,b=q.bow;q.own.forEach((u,k)=>add(u,l*exp(-(((k-m._d)/wide)**2)),hot));b.v=max(b.v,l);if(!n._of&&n.age<.03&&N.t-b.t>.35){b.t=N.t;b.d=-b.d;}}
      if(m._b) add(m._b,l*step(.35,.8,tutti)*.9,hot);
    }
    // a low hit is the timpani, a stronger one the bass drum too; a crash is treble far above what it was just now (not every hi-hat)
    for(const h of N.hits){if(h.band===0){drum.timp=max(drum.timp,.3+.6*h.s);drum.bd=max(drum.bd,step(.15,.6,h.s)*.9);} if(h.band===2&&h.s>.35) crash=h.s;}
    drum.cy=max(drum.cy,crash*step(.06,.2,N.bands[2]-slow));crash*=exp(-dt*14);slow+=(N.bands[2]-slow)*(1-exp(-dt/2));for(const k in drum) add(at[k],drum[k],0);
  }

  return {
    size(w,h){if(w===W&&h===H) return;W=w;H=h;light.size(w,h);dirty=!!C;},
    colors(c){C={};for(const k in c) C[k]=kit.rgb(c[k]);stage();seats();C.ground=mul(C.bg,.1);began=false;dirty=W>0;},
    draw(N){
      if(!C||!W) return false;const busy=work(),dt=min(.05,N.dt||0);if(N.plays){listen(N);fade=1;}else{fade*=exp(-dt*3);if(fade<.01) fade=0;tutti*=exp(-dt*1.5);began=false;} for(const k in drum) drum[k]*=exp(-dt*(k==="cy"?2.2:4));if(now) seen=min(1,seen+max(dt,.01)*1.5);
      light.begin();
      if(now){
        const t2=tutti*seen,u=TILE.use(),base=.2+.6*t2;g.uniform1i(u.a,0);full[8]=full[9]=full[10]=base*seen;full[11]=(.05+.95*t2*t2)/base;bind(0,now.house.t);tiles.put(full,1);tiles.draw(4);
        let n=0,m=0;for(const q of now.quads){const x=units[q[0]],k=(.13+2*(x.name==="podium"?.16+.2*t2:x.lev*fade))*seen,w=.12*x.hot*fade;for(let i=0;i<8;i++) tileD[n*12+i]=q[i+1];tileD[n*12+8]=tileD[n*12+9]=k*(1+w);tileD[n++*12+10]=k*(1+2.5*w);}
        if(n){bind(0,now.sheet.t);tiles.put(tileD,n);tiles.draw(4);}
        // a section bows together, turning with a new tone or at the end of the bow
        for(const q of Q){const b=q.bow;if(N.plays&&!kit.still&&b.v>.02){b.x+=b.d*dt*(.25+1.1*b.v);if(abs(b.x)>.62){b.x=.62*Math.sign(b.x);b.d=-Math.sign(b.x);b.t=N.t;}} b.v*=exp(-dt*6);}
        const K=now.K,thick=max(.7,K.f/1500),sx=W/now.W,sy=H/now.H,put=(p,r,l)=>{const i=m++*8;lineD[i]=p[0]*sx;lineD[i+1]=p[1]*sy;lineD[i+2]=r[0]*sx;lineD[i+3]=r[1]*sy;lineD[i+4]=C.ink[0]*l;lineD[i+5]=C.ink[1]*l*.88;lineD[i+6]=C.ink[2]*l*.68;lineD[i+7]=thick;};
        for(const b of bows){const x=units[b.u],s=x.q.bow.x,e=(k)=>see(K,off(b.m,b.d[0]*k,b.d[1]*k,b.d[2]*k));put(e(s-1),e(s+1),(.035+.75*x.lev*fade+.14*t2)*seen);} for(const x of units){const p=see(K,off(x.sheet,0,.08,0));put([p[0]-2.4*thick,p[1]],[p[0]+2.4*thick,p[1]],(.06+1.3*x.lev*fade)*seen);}
        const v=LINE.use();set(v,{size:[W/2,H/2]});lines.put(lineD,m);lines.draw(4);
      }
      light.end({glow:.4,bg:C.ground,shade:.8});return busy||!now||seen<1||fade>0||tutti>.004;
    },
    stop(){G.free();},
  };
}});
