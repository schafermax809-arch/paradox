'use strict';
globalThis.Paradox ||= {};
(() => {
  const rooms=[
    ['Beobachtung',0,0,800,340,'#57d6ff'],['Sicherheit',800,0,800,340,'#ffb35b'],
    ['Kühlung',1600,0,1040,340,'#54f4e3'],['Empfang',0,340,800,580,'#ff8558'],
    ['Atrium',800,340,800,580,'#ce99ff'],['Inversionslabor',1600,340,1040,580,'#639aff'],
    ['Archiv',0,920,800,680,'#eda768'],['Versorgung',800,920,800,680,'#61bfff'],
    ['Reaktorkern',1600,920,1040,680,'#ff5246']
  ].map(([name,x,y,w,h,tint],id)=>({name,x,y,w,h,tint,id}));
  const walls=[],doors=[],glass=[],racks=[];
  const lab={rooms,walls,doors,glass,racks,width:2640,height:1600,start:{x:310,y:470},
    rings:['machine','returnRing'],devices:[]};
  const wall=(x,y,w,h)=>walls.push({x,y,w,h});
  wall(0,0,2640,120);wall(0,120,36,1480);wall(2604,120,36,1480);wall(36,1564,2568,36);
  // A divider is built around its cutouts. Gates, art and collision use the same bounds.
  function divide(horizontal,line,lo,hi,openings){
    const block=(a,b)=>horizontal?{x:a,y:line-22,w:b-a,h:44}:{x:line-22,y:a,w:44,h:b-a};
    for(const [center,id,width=112] of openings){
      const a=center-width/2,b=a+width,box={...block(a,b),id,horizontal};
      if(a>lo)walls.push(block(lo,a));
      if(id==='window'){glass.push(box);walls.push(box);}
      else if(id==='break'){lab.pane=box;}
      else if(id)doors.push(box);
      lo=b;
    }
    if(hi>lo)walls.push(block(lo,hi));
  }
  divide(false,800,120,1564,[[230,'D'],[550,'A'],[1240,'E']]);
  divide(false,1600,120,1564,[[230,null,136],[550,'B'],[760,'window',174],[1240,'F']]);
  divide(true,340,36,2604,[[270,'R'],[510,'window',290],[1440,'H'],[2140,'C']]);
  divide(true,920,36,2604,[[500,'G'],[1200,'break',176],[1480,null,116],[1880,'window',280],[2460,'J']]);
  for(const [x,y,w,h] of [
    [66,578,158,144],[344,630,228,86],[636,764,116,94],[654,398,92,76],
    [880,396,158,82],[1120,408,146,68],[922,658,122,166],[1294,650,80,170],
    [1680,406,206,64],[1692,646,166,158],[1980,736,190,84],[2300,394,180,90],[2344,650,184,100],
    [950,128,88,72],[1758,126,180,68],[2368,190,174,90],
    [90,1034,236,78],[90,1168,236,78],[90,1302,236,78],[628,1008,88,154],[480,1402,226,88],
    [872,986,134,126],[924,1384,156,104],[1288,1384,190,104],
    [1720,990,162,94],[1710,1416,138,88],[2222,1416,282,88],[2410,1040,98,108]
  ]){racks.push({x,y,w,h});wall(x,y,w,h);}
  lab.turbine={x:1990,y:1240};wall(1878,1128,224,224);
  const device=(id,x,y,label,r=71)=>{lab.devices.push(id);lab[id]={x,y,label,r,id};};
  device('desk',470,470,'Empfang'); device('relay',1170,230,'Relais B');
  device('scanner',570,230,'Scanner A',62);device('core',1200,1240,'Magnetkran');
  device('machine',2140,550,'Ring I',56);device('returnRing',180,230,'Ring II',56);
  device('archive',500,1240,'Archiv');device('reactor',2300,1240,'Speicher 07');
  device('note',1120,724,'Schichtbuch');device('record',1940,550,'Laborbericht');
  lab.room=p=>rooms.find(r=>p.x>=r.x&&p.x<r.x+r.w&&p.y>=r.y&&p.y<r.y+r.h);
  Paradox.lab=lab;
})();

'use strict';
(() => {
  const radius=15;
  const near = (a,b) => Math.hypot(a.x-b.x,a.y-b.y) <= b.r;
  const clamp = (x,lo,hi) => Math.max(lo,Math.min(x,hi));
  const inside = (p,b) => Math.hypot(p.x-clamp(p.x,b.x,b.x+b.w),
    p.y-clamp(p.y,b.y,b.y+b.h)) < radius - 1e-7;

  // Separate the disk along one axis at a time, keeping tangential motion.
  function slide(p, obstacles, axis, delta) {
    if (!delta) return;
    p[axis] += delta;
    const other = axis === 'x' ? 'y' : 'x';
    for (const b of obstacles) {
      if (!inside(p,b)) continue;
      const offset = p[other]-clamp(p[other], b[other], b[other]+(axis==='x'?b.h:b.w));
      const reach = Math.sqrt(Math.max(0,radius*radius-offset*offset));
      p[axis] = delta > 0 ? b[axis]-reach : b[axis]+(axis==='x'?b.w:b.h)+reach;
    }
  }

  Object.assign(Paradox,{near,inside,slide});
})();

'use strict';
(() => {
  // One Float64 record per changed sample. Idle spans occupy no extra space.
  // Immutable complete pages can be shared with a checkpoint.
  const N=512,W=6;
  class Track {
    constructor(start,dir,pose,id){
      Object.assign(this,{start,dir,id,pages:[],length:0,count:0});
      this.append(pose);
    }
    append(p){
      const i=this.length++,q=this.last;
      if(q&&q.x===p.x&&q.y===p.y&&q.dx===p.dx&&q.dy===p.dy&&q.stride===p.stride)return;
      const n=this.count++,k=n%N;
      if(!k)this.pages.push(new Float64Array(N*W));
      this.pages[this.pages.length-1].set([i,p.x,p.y,p.dx,p.dy,p.stride],k*W);
      this.last=p;
    }
    get end(){return this.start+this.dir*(this.length-1);}
    at(t){
      const i=(t-this.start)*this.dir;
      if(i<0||i>=this.length)return;
      if(i===this.length-1)return this.last;
      let lo=0,hi=Math.min(this.count,i+1);
      while(lo+1<hi){
        const m=Math.floor((lo+hi)/2);
        if(this.pages[Math.floor(m/N)][m%N*W]<=i)lo=m;else hi=m;
      }
      const a=this.pages[Math.floor(lo/N)],b=lo%N*W;
      return {x:a[b+1],y:a[b+2],dx:a[b+3],dy:a[b+4],stride:a[b+5]};
    }
    snapshot(){
      const pages=this.pages.slice();
      pages[pages.length-1]=pages.at(-1).slice();
      return {...this,pages};
    }
    static load(data){return Object.assign(Object.create(Track.prototype),data);}
  }
  Paradox.Track=Track;
})();

'use strict';
(() => {
  const {Track}=Paradox;
  class Timeline {
    constructor(p){
      Object.assign(this,{now:0,steps:0,copies:[],active:new Track(0,1,p,0),turns:[],min:0,max:0});
    }
    get dir(){return this.active.dir;}
    get seconds(){return this.now/60;}
    tick(p){
      this.now+=this.dir;this.steps++;
      this.min=Math.min(this.min,this.now);this.max=Math.max(this.max,this.now);
      this.active.append(p);
    }
    invert(ring){
      this.turns.push({ring,time:this.now,personal:this.steps});
      this.copies.push(this.active);
      this.active=new Track(this.now,-this.dir,this.active.last,this.copies.length);
    }
    echoes(){
      const live=[];
      for(const track of this.copies){
        if(this.now===track.end)continue;
        const pose=track.at(this.now);
        if(pose)live.push({pose,track});
      }
      return live;
    }
    snapshot(){return {...this,copies:this.copies.slice(),turns:this.turns.slice(),active:this.active.snapshot()};}
    static load(d){
      return Object.assign(Object.create(Timeline.prototype),d,{copies:d.copies.map(Track.load),
        turns:d.turns.slice(),active:Track.load(Track.load(d.active).snapshot())});
    }
  }
  Object.assign(Paradox,{Timeline,HZ:60});
})();

'use strict';
(() => {
  // Closest separation during a tick in the actors' shared frame. This also
  // catches grazing contacts between two integer samples.
  function separation(a,b,p,q){
    const x=a.x-p.x,y=a.y-p.y,dx=b.x-q.x-x,dy=b.y-q.y-y;
    const u=Math.max(0,Math.min(1,-(x*dx+y*dy)/(dx*dx+dy*dy||1)));
    return Math.hypot(x+dx*u,y+dy*u);
  }
  class TemporalCollision {
    constructor(level){
      this.rings=level.rings.map(id=>level[id]);
      this.reset();
    }
    reset(){
      this.distance=Infinity;
      this.closest=null;
      this.protected=0;
      this.danger=0;
      this.hit=null;
    }
    scan(g,previous){
      this.reset();
      const p=g.p,t=g.time;
      for(const {track,pose} of g.state.echoes){
        // Only a shared machine chamber shelters overlapping versions. Its
        // physical rim includes the player radius. No timer or world-wide grace.
        if(!track.future&&this.rings.some(r=>[p,pose].every(a=>Math.hypot(a.x-r.x,a.y-r.y)<=r.r+15))){
          this.protected++;continue;
        }
        const old=track.at(t.now-t.dir);
        const d=old?separation(previous,p,old,pose):Math.hypot(pose.x-p.x,pose.y-p.y);
        if(d<this.distance){
          this.distance=d;
          this.closest=track.id;
          this.danger=Math.min(1,Math.max(0,(108-d)/78));
          if(d<=30+1e-7)this.hit=track;
        }
      }
      return this.hit;
    }
  }
  Object.assign(Paradox,{TemporalCollision,separation});
})();

'use strict';
(() => {
  // The only visible stretch is between the two blind sections of the scanner.
  class FutureEcho {
    constructor(epoch){
      Object.assign(this,{future:true,id:-1,dir:-1,start:epoch+240,end:epoch+120,length:121});
    }
    at(t){
      if(t<this.end||t>this.start)return;
      const d=(this.start-t)*5/6;
      return {x:570-d,y:230,dx:-1,dy:0,stride:d/6};
    }
  }
  class Anchors {
    constructor(){
      Object.assign(this,{epoch:null,observed:{},armed:null,locked:null,actual:{},print:null,verified:null});
    }
    get A(){return this.epoch+180;}
    get B(){return this.epoch+660;}
    get complete(){return this.actual.A===this.A&&this.actual.B===this.B;}
    update(g){
      const t=g.time.now;
      if(this.epoch===null)return;
      if(!g.time.copies.length){
        if(t===this.A)this.observed.A=t;
        if(t===this.A+30)this.observed.door=t;
        if(t===this.B)this.observed.B=t;
      }else if(g.time.copies.length===1){
        if(t===this.B&&this.armed!==null)this.actual.B=t;
        if(t===this.A&&this.locked!==null&&this.actual.B===this.B)this.actual.A=t;
      }else if(t===this.print){
        const p=g.time.copies[0].at(t);
        if(p&&Paradox.near(p,g.level.core))this.verified=t;
      }
    }
  }
  function detect(g){
    const a=g.link,t=g.time.now;
    if(g.time.copies.length!==1)return;
    if(t<=a.B&&a.actual.B!==a.B)return 'Relais B blieb stumm. Nimm den Nordausgang im Labor und aktiviere B vor Ablauf der Frist.';
    if(t<=a.epoch+262&&a.locked===null)return 'Der Scanner war leer. Gehe nach B weiter nach Westen und starte A rechtzeitig.';
    if(t<=a.epoch+240){
      const pose=g.future.at(t);
      if(pose&&(g.p.x!==pose.x||g.p.y!==pose.y))return 'Die Bewegung hinter der Scheibe stimmt nicht mit der Aufnahme überein.';
    }
  }
  Object.assign(Paradox,{Anchors,FutureEcho,detect});
})();

'use strict';
(() => {
  function objects(g){
    const {time:t,level:l,link:a,story:s}=g;
    const age=a.epoch===null?-Infinity:t.now-a.epoch;
    const echoes=t.echoes();
    if(g.future&&!t.copies.length){
      const pose=g.future.at(t.now);
      if(pose)echoes.push({track:g.future,pose});
    }
    // A buffered pulse reaches A 30 ticks after the read head. The lab's
    // external relay B releases at a fixed tick, independent of crane power.
    const open={A:age>=210,B:age>=660,C:t.dir<0||s.done,D:a.armed!==null,
      H:t.dir<0||s.done,R:s.returned,G:s.returned,E:s.archive,
      F:s.archive&&a.verified!==null,J:s.reactor};
    const broken=age>=480;
    const phase=((t.now%240)+240)%240;
    const fixed=a.print!==null&&t.now>=a.print;
    const cell={x:fixed?1200:1200-144*Math.sin(phase*Math.PI/120),y:1180};
    const doors=l.doors.map(d=>!!open[d.id]);
    const barriers=l.doors.filter((d,i)=>!doors[i]);
    if(!broken)barriers.push(l.pane);
    return {doors,barriers,solids:l.walls.concat(barriers),echoes,broken,cell,fixed,power:a.complete,plate:fixed};
  }
  Paradox.objects=objects;
})();

'use strict';
(() => {
  const chapters=['THE ANOMALY','INVERSION'];
  class Story {
    constructor(){
      Object.assign(this,{chapter:1,seen:[3],returned:false,archive:false,reactor:false,done:false,
        note:'',until:0,bannerUntil:180,log:[]});
    }
    say(g,msg,seconds=4){
      this.note=msg;this.until=g.time.steps+seconds*60;
      if(this.log.at(-1)!==msg)this.log.push(msg);
      if(this.log.length>20)this.log.shift();
    }
    visit(g){
      const room=g.level.room(g.p);
      if(!this.seen.includes(room.id))this.seen.push(room.id);
      if(room.id===5&&this.chapter===1){
        this.chapter=2;this.bannerUntil=g.time.steps+175;
        this.say(g,'Ring I dreht die Zeit um. Wer war hinter dem Glas?',5);
        g.checkpoint();
      }
    }
    read(g,id){
      const a=g.link;
      return ({
        desk:this.done?'ABSENDER 07  //  Übertragung läuft noch.':a.epoch!==null&&g.time.now>=a.A?
          'Zutritt A bestätigt. Personen im Gebäude — 01.':'„Betritt den Reaktor nicht. Du weißt schon, warum.“',
        note:'Schicht 07 · Die blaue Zelle fällt nach oben. Der Kran fängt sie nur in der Mitte.',
        record:'Protokoll I · Blau läuft rückwärts. Meide deine rote Spur. Nur die Ringe schirmen dich ab.',
        reactor:'Die Warnung kam von dir. Doch wem gehört die zweite Stimme?'
      })[id];
    }
  }
  Object.assign(Paradox,{Story,chapters});
})();

'use strict';
(() => {
  // Everything here is derived from the current save, including old v3 saves.
  function target(g){
    const a=g.link,s=g.story;
    if(s.done)return '';
    if(a.epoch===null)return 'desk';
    if(g.mode==='watch')return 'desk';
    if(a.print===null)return 'core';
    if(!g.time.copies.length)return 'machine';
    if(a.armed===null)return 'relay';
    if(!a.complete||g.mode==='scan')return 'scanner';
    if(!s.returned)return 'returnRing';
    if(!s.archive||a.verified===null)return 'archive';
    return 'reactor';
  }
  const steps={
    desk:['LOG 01 lesen','Du wachst ohne Erinnerung auf. Im Empfang leuchtet ein Bildschirm. Vielleicht weiß das System, wer du bist.',
      'Geh zum gelben Bildschirm mit der Aufschrift LOG 01.'],
    core:['Magnetkran starten','Die Gestalt hinter der Scheibe hat Tür A mit deiner Kennung geöffnet. Im Labor lassen sich die Aufnahmen prüfen. Dafür braucht der Ring Strom.',
      'Geh durch Tür A ins Atrium. Im Süden führt der Durchgang in die Versorgung. Der Kran fängt die blaue Zelle selbst.'],
    machine:['Ring I benutzen','Die blaue Zelle versorgt Ring I mit Strom. Er dreht die Zeit für dich um. So kannst du herausfinden, wer hinter der Scheibe war.',
      'Geh durchs Atrium und durch Tür B ins Labor. Stell dich in den rot-blauen Ring I und aktiviere ihn.'],
    relay:['Relais B aktivieren','Du läufst jetzt rückwärts durch die Zeit. Die rote Figur wiederholt deinen Hinweg. Nur im Ring dürft ihr euch berühren.',
      'Geh oben durch C und dann nach links zum Bildschirm B. Aktiviere ihn vor Ablauf der Frist, damit sich die Labortür bei deinem ersten Besuch öffnet.'],
    scanner:['Scanner A starten','Das Relais steuert die Labortür. Jetzt fehlt der Scan, der dir am Empfang Tür A geöffnet hat.',
      'Geh durch D nach links. Stell dich auf das gelbe Feld A und starte den Scan. Die Anlage übernimmt die Bewegung hinter dem Glas.'],
    returnRing:['Ring II benutzen','Du warst die Gestalt hinter der Scheibe. Dein Scan hat deinem früheren Ich Tür A geöffnet.',
      'Geh nach links in Ring II. Er dreht deine Zeit wieder vorwärts. Danach geh nach unten, damit du deiner Kopie ausweichst.'],
    archive:['Archivterminal lesen','Du bist wieder vorwärts unterwegs. Im Archiv steht, woher die Warnung vom Empfang kam. Meide beide Kopien.',
      'Geh durch R zurück zum Empfang und unten durch G ins Archiv. Das Terminal sucht deinen früheren Besuch beim Kran.'],
    reactor:['Speicher 07 lesen','Das Archiv hat deine Spur am Kran erkannt. Die Warnung kam aus dem Reaktor. Dort liegt die Originalaufnahme.',
      'Geh nach rechts durch E und F. Lauf oben oder unten um die große Turbine und lies den Bildschirm 07.'],
    '':['Aufnahme gefunden','Die Warnung am Empfang kam von dir. Doch auf dem Band ist noch eine zweite Stimme zu hören.',
      'Du hast beide Kapitel geschafft. Du kannst die Anlage weiter erkunden.']
  };
  const automatic={
    watch:['Schau nach oben hinter das Glas.','„Betritt den Reaktor nicht. Du weißt schon, warum.“'],
    crane:['Warte, bis der Kran die Zelle greift.','Die blaue Zelle bewegt sich gegen die Zeit.'],
    spin:['Bleib im Ring.','Der Ring bereitet die Zeitumkehr vor.'],
    scan:['Schau durch das Glas zum Empfang.','Der Scanner führt dich automatisch über das Feld.'],
    verify:['Warte auf den Abgleich.','Dein früheres Ich erreicht gleich den Kran.']
  };
  function guidance(g,touch){
    const id=target(g),[task,why,how]=steps[id],r=g.room.id,device=g.available();
    const active=automatic[g.mode];
    const action=touch?'Aktion antippen':'E drücken';
    const routes={
      desk:touch?'Zieh den Joystick zum gelben LOG 01.':'Geh mit WASD oder den Pfeiltasten zu LOG 01.',
      core:r===3?'Geh rechts durch Tür A ins Atrium.':r===4?'Geh nach unten zur Versorgung.':r===7?'Stell dich unter die blaue Zelle auf 07.':'Geh links durch B ins Atrium.',
      machine:r===7?'Geh nach oben ins Atrium.':r===5?'Geh zum rot-blauen Ring I.':r===3?'Geh rechts durch Tür A.':'Geh rechts durch B ins Labor.',
      relay:r===5?'Geh oben durch C. Halte Abstand zu Rot.':r===2?'Lauf links in die Sicherheit.':r===1?'Geh zum Bildschirm B.':r===4?'Geh oben durch H zur Sicherheit.':'Suche Relais B in der Sicherheit.',
      scanner:r===1?'Geh links durch D zur Beobachtung.':r===0?'Stell dich auf das gelbe Feld A.':'Geh zum Scanner in der Beobachtung.',
      returnRing:r===0?'Geh nach links in Ring II.':'Kehre zur Beobachtung zurück.',
      archive:r===0?'Geh unten durch R zum Empfang.':r===3?'Geh unten durch G ins Archiv.':r===6?'Geh zum Bildschirm ARCHIV.':'Kehre zum Empfang zurück und geh durch G.',
      reactor:r===6?'Geh rechts durch Tür E.':r===7?'Geh rechts durch F zum Reaktor.':r===8?'Geh um die Turbine zum Bildschirm 07.':'Suche den Speicher im Reaktor.',
      '':'Beide Kapitel geschafft. Du kannst weiter erkunden.'
    };
    let next=routes[id],detail=task;
    if(id==='desk')detail='Du wachst ohne Erinnerung auf. Wer bist du?';
    if(device===id&&id){next=task+' · '+action;detail=id==='machine'?'Im Ring kehrt sich die Zeit um.':id==='returnRing'?'Danach läuft die Zeit vorwärts.':'Du bist am richtigen Gerät.';}
    if(device&&device!==id&&['note','record'].includes(device))detail='Optional · '+g.level[device].label+' · '+action;
    if(g.story.until>g.time.steps)detail=g.story.note;
    if(active)[next,detail]=active;
    if(g.contacts.danger>.38){next='Weiche deiner Kopie aus!';detail='Lauf seitlich weg. Kontakt ist nur im Ring sicher.';}
    return {id,task,why,how,next,detail};
  }

  // Optional illuminated floor dots. Build a reverse breadth-first field only
  // when the destination or a physical barrier changes. No effect on physics.
  const unit=20;
  class Trail {
    build(g,id,key){
      const l=g.level,w=l.width/unit,h=l.height/unit;
      this.key=key;this.width=w;
      const next=this.next=new Int32Array(w*h).fill(-1);
      const queue=new Int32Array(w*h);
      for(const b of g.state.solids){
        for(let y=Math.max(0,Math.floor((b.y-22)/unit));y<h&&y*unit<=b.y+b.h+22;y++)
          for(let x=Math.max(0,Math.floor((b.x-22)/unit));x<w&&x*unit<=b.x+b.w+22;x++){
            const dx=Math.max(b.x-x*unit,x*unit-b.x-b.w,0),dy=Math.max(b.y-y*unit,y*unit-b.y-b.h,0);
            if(dx*dx+dy*dy<=22*22)next[y*w+x]=-2;
          }
      }
      const root=this.cell(l[id]);next[root]=root;queue[0]=root;
      let end=1;
      for(let i=0;i<end;i++){
        const a=queue[i];
        for(const b of [a-1,a+1,a-w,a+w]){
          if(next[b]!==-1)continue;
          next[b]=a;queue[end++]=b;
        }
      }
    }
    cell(p){return Math.round(p.y/unit)*this.width+Math.round(p.x/unit);}
    point(i){return {x:i%this.width*unit,y:Math.floor(i/this.width)*unit};}
    path(g,id){
      if(!id)return [];
      const key=id+g.state.doors.map(Number).join('')+g.state.broken;
      if(key!==this.key)this.build(g,id,key);
      const start=this.cell(g.p),w=this.width;
      let i=start;
      if(this.next[i]<0){
        let best=Infinity;
        for(let y=-2;y<=2;y++)for(let x=-2;x<=2;x++){
          const j=start+x+y*w,p=this.point(j),d=Math.hypot(p.x-g.p.x,p.y-g.p.y);
          if(this.next[j]>=0&&d<best){best=d;i=j;}
        }
      }
      const path=[];
      while(i>=0&&this.next[i]>=0&&this.next[i]!==i){
        path.push(this.point(i));i=this.next[i];
      }
      path.push(g.level[id]);return path;
    }
  }
  Object.assign(Paradox,{target,guidance,Trail});
})();

'use strict';
(() => {
  const {lab,Timeline,TemporalCollision,Anchors,Story,FutureEcho,near,inside,slide}=Paradox;
  class World {
    constructor(data){
      this.level=lab;
      this.contacts=new TemporalCollision(lab);
      this.failure=null;
      this.p={...lab.start,dx:1,dy:0,stride:0};
      this.time=new Timeline(this.p);
      this.story=new Story();
      this.link=new Anchors();
      this.mode='';
      this.lastRing='machine';
      if(data){
        this.time=Timeline.load(data.time);this.p=this.time.active.last;
        Object.assign(this.story,structuredClone(data.story));
        Object.assign(this.link,structuredClone(data.link));
        this.mode=data.mode;this.lastRing=data.lastRing;
        if(this.link.epoch!==null)this.future=new FutureEcho(this.link.epoch);
      }
      this.state=Paradox.objects(this);
      this.safe=data||this.snapshot();
    }
    snapshot(){
      return {time:this.time.snapshot(),story:structuredClone({...this.story}),
        link:structuredClone({...this.link}),mode:this.mode,lastRing:this.lastRing};
    }
    checkpoint(){this.safe=this.snapshot();}
    get room(){return lab.room(this.p);}
    get rush(){
      const n=this.time.now,a=this.link;
      if(this.mode==='spin')return a.epoch+2880-n;
      if(this.mode==='scan')return n-a.epoch-300;
      if(this.mode==='verify')return a.print-n;
      return 0;
    }
    available(){return this.mode?'':lab.devices.find(id=>near(this.p,lab[id]))||'';}
    say(msg,d){this.story.say(this,msg,d);}
    use(id){
      const a=this.link,t=this.time,s=this.story,n=t.now;
      switch(id){
        case 'desk':
          if(a.epoch===null){
            a.epoch=n;this.future=new FutureEcho(n);this.mode='watch';
          }
          this.say(s.read(this,id));break;
        case 'record':case 'note':this.say(s.read(this,id),6);break;
        case 'core':
          if(a.print===null){this.mode='crane';this.say('Magnet aktiv · Warte auf die blaue Zelle.',2);}
          else this.say('Kran 07 · Der Drucksensor hat deine Spur gespeichert.');
          break;
        case 'machine':
          if(a.print===null)return this.say('Keine Energie · Starte den Magnetkran in der Versorgung.');
          if(t.copies.length&&!s.done)return this.say('Ring I ist belegt. Die Rückkehr erfolgt über Ring II.');
          if(!t.copies.length){
            this.checkpoint();
            if(n<a.epoch+2880){this.mode='spin';return;}
          }
          this.turn(id);break;
        case 'relay':
          if(t.dir>0||a.armed!==null)return this.say('Impuls B · im Zeitspeicher hinterlegt.');
          a.armed=n;this.say('B öffnet die Labortür für dein früheres Ich.',4);break;
        case 'scanner':
          if(a.armed===null||t.dir>0||a.complete)return this.say('A · Die Spur hinter der Scheibe gehört dir.');
          a.locked=n;this.mode='scan';break;
        case 'returnRing':
          if(!a.complete||s.returned&&!s.done)return this.say('Ring II wartet auf die Bestätigung von A und B.');
          this.turn(id);break;
        case 'archive':
          if(!s.returned)return;
          s.archive=true;
          if(a.verified===null){this.mode='verify';this.say('Suche den ursprünglichen Druckimpuls am Magnetkran.');}
          else this.unlock();
          break;
        case 'reactor':
          s.reactor=s.done=true;
          s.endingUntil=t.steps+180;
          this.say(s.read(this,id),11);this.checkpoint();break;
      }
    }
    turn(id){
      this.lastRing=id;this.time.invert(id);
      if(this.time.copies.length===2)this.story.returned=true;
      this.say(this.time.dir<0?'Zeit läuft zurück. Weiche deiner roten Spur aus.':'Zeit läuft vorwärts. Der Empfang ist wieder zugänglich.',3);
    }
    unlock(){
      this.say('Deine Spur am Kran hat Tür F entriegelt.',5);
      if(!this.story.done)this.checkpoint();
    }
    automate(){
      const t=this.time,n=t.now,a=this.link;
      switch(this.mode){
        case 'watch':
          if(n>=a.epoch+246){this.mode='';this.say('Die Gestalt hat deine Kennung benutzt. Wer war das?',6);this.checkpoint();}
          break;
        case 'spin':
          if(this.rush<=0){this.mode='';this.turn('machine');}
          break;
        case 'crane':
          if(n%120===0){
            this.mode='';a.print=n;this.say('Zelle fixiert · Ring I im Osten erhält Strom.',3);this.checkpoint();
          }
          break;
        case 'scan':
          if(n===a.epoch+120){
            this.mode='';this.say('Du warst die Gestalt hinter dem Glas.',6);this.checkpoint();
          }
          break;
        case 'verify':
          if(a.verified!==null){this.mode='';this.unlock();}
          break;
      }
    }
    move(x,y){
      const p={...this.p},t=this.time;
      if(this.mode==='scan'){
        const f=this.future.at(t.now-1);
        if(f)return f;
        const d=Math.hypot(570-p.x,230-p.y);
        if(d<=4)return {...p,x:570,y:230,dx:-1,dy:0,stride:0};
        x=570-p.x;y=230-p.y;
      }else if(this.mode)return p;
      const len=Math.hypot(x,y);
      if(len){
        const scale=200/60/len;
        for(const [axis,delta] of [['x',x*scale],['y',y*scale]]){
          slide(p,this.state.solids,axis,delta);
        }
        const d=Math.hypot(p.x-this.p.x,p.y-this.p.y);
        if(d>0){p.dx=x/len;p.dy=y/len;p.stride+=d/6;}
      }
      return p;
    }
    step(x=0,y=0,action=false){
      if(this.failure)return;
      const previous=this.p;
      if(action&&this.available())this.use(this.available());
      this.p=this.move(x,y);this.time.tick(this.p);
      this.link.update(this);
      this.state=Paradox.objects(this);
      const hit=this.contacts.scan(this,previous);
      const reason=Paradox.detect(this);
      if(hit)this.failure={kind:'collision',reason:'Kontakt mit einer anderen Version. Weiche seitlich aus oder warte im Ring.'};
      else if(reason)this.failure={kind:'paradox',reason};
      else if(this.state.barriers.some(b=>inside(this.p,b))){
        this.failure={kind:'paradox',reason:'Die Schleuse schließt sich in dieser Sekunde. Warte vor der Schwelle.'};
      }
      if(this.failure)return;
      this.story.visit(this);
      if(this.mode){this.automate();this.state=Paradox.objects(this);}
    }
  }
  Paradox.World=World;
})();

'use strict';
(() => {
  // One transaction replaces both views of the run. A crash cannot pair an
  // earlier checkpoint with a different campaign's latest position.
  class Storage {
    constructor(){
      this.ready=new Promise(resolve=>{
        try{
          const req=indexedDB.open('paradox-one-timeline',1);
          req.onupgradeneeded=()=>req.result.createObjectStore('games');
          req.onerror=req.onblocked=()=>resolve(null);
          req.onsuccess=()=>{this.db=req.result;resolve(this.db);};
        }catch{resolve(null);}
      });
    }
    async read(){
      const db=await this.ready;
      if(!db)return null;
      return new Promise(resolve=>{
        const req=db.transaction('games').objectStore('games').get('current');
        req.onsuccess=()=>resolve(req.result?.version===3?req.result:null);
        req.onerror=()=>resolve(null);
      });
    }
    write(data){
      return new Promise((resolve,reject)=>{
        if(!this.db)return reject();
        const tx=this.db.transaction('games','readwrite');
        tx.oncomplete=resolve;tx.onabort=tx.onerror=reject;
        tx.objectStore('games').put(data,'current');
      });
    }
  }
  Paradox.Storage=Storage;
})();

'use strict';
(() => {
  class Sound {
    constructor(){this.enabled=true;try{this.enabled=localStorage.getItem('paradox-audio')!=='0';}catch{}}
    unlock(){
      if(!this.enabled)return;
      try{
        this.ctx??=new (window.AudioContext||window.webkitAudioContext)();
        if(this.ctx.state==='suspended')this.ctx.resume().catch(()=>{});
      }catch{}
    }
    toggle(){
      this.enabled=!this.enabled;
      try{localStorage.setItem('paradox-audio',this.enabled?'1':'0');}catch{}
      this.unlock();this.tone(720,460);
    }
    tone(hz,end,len=.23){
      const c=this.ctx;if(!this.enabled||!c||c.state!=='running')return;
      const o=c.createOscillator(),v=c.createGain(),t=c.currentTime;
      o.frequency.setValueAtTime(hz,t);o.frequency.exponentialRampToValueAtTime(end,t+len);
      v.gain.setValueAtTime(0,t);v.gain.linearRampToValueAtTime(.055,t+.016);
      v.gain.exponentialRampToValueAtTime(.0001,t+len);
      o.connect(v);v.connect(c.destination);o.start();o.stop(t+len);
    }
    observe(g,prev,dir){
      if(g.failure)this.tone(180,32,.8);
      else if(dir!==g.time.dir)this.tone(dir>0?820:100,dir>0?100:820,1);
      else if(g.contacts.danger>.33&&g.time.steps%17===0)this.tone(280,480,.14);
      else if(g.state.doors.some((v,i)=>v!==prev.doors[i])||g.state.fixed!==prev.fixed)this.tone(430,820);
    }
  }
  Paradox.Sound=Sound;
})();

'use strict';
(() => {
  class Controls {
    constructor(canvas, joystick, use, callbacks) {
      this.keys = new Set();
      this.knob = joystick.firstElementChild;
      this.reset();
      const {playing,command,worldPoint,touch} = callbacks;
      const moves = ['KeyW','KeyS','KeyA','KeyD','ArrowLeft','ArrowUp','ArrowDown','ArrowRight'];
      window.addEventListener('keydown', e => {
        if (e.altKey || e.ctrlKey || e.metaKey) return;
        if (playing() && (moves.includes(e.code) || e.code==='KeyE')) {
          e.preventDefault();
          if (e.code==='KeyE') { if (!e.repeat) this.action = true; }
          else this.keys.add(e.code);
        } else if (!e.repeat && command(e.code,e.target)) e.preventDefault();
      });
      window.addEventListener('keyup', e => this.keys.delete(e.code));
      window.addEventListener('pointerdown', e => {
        if (e.pointerType==='touch') touch();
      },true);
      canvas.addEventListener('contextmenu',e=>e.preventDefault());
      canvas.addEventListener('pointerdown',e=>{
        if (!playing() || e.button!==0 || this.pointer!==null) return;
        const point = worldPoint(e.clientX,e.clientY);
        if (callbacks.onDevice(point)) { this.action=true; return; }
        if (e.pointerType==='touch') return;
        this.pointer = e.pointerId;
        canvas.setPointerCapture(e.pointerId);
        this.aim = point;
      });
      canvas.addEventListener('pointermove',e=>{
        if (e.pointerId===this.pointer) this.aim = worldPoint(e.clientX,e.clientY);
      });
      const move = e => {
        const rect = joystick.getBoundingClientRect();
        const x = e.clientX-rect.x-rect.width/2, y = e.clientY-rect.y-rect.height/2;
        const max = rect.width*.31;
        const len = Math.hypot(x,y);
        const scale = 1/Math.max(max,len);
        this.stick = len<max*.13 ? [0,0] : [x*scale,y*scale];
        this.knob.style.transform = 'translate('+x*scale*max+'px,'+y*scale*max+'px)';
      };
      joystick.addEventListener('pointerdown',e=>{
        if (!playing() || this.finger!==null) return;
        e.preventDefault();
        this.finger=e.pointerId;
        joystick.setPointerCapture(e.pointerId);
        move(e);
      });
      joystick.addEventListener('pointermove',e=>{ if (e.pointerId===this.finger) move(e); });
      for (const type of ['pointerup','pointercancel','lostpointercapture']) {
        joystick.addEventListener(type,e=>{if(e.pointerId===this.finger) this.center();});
        canvas.addEventListener(type,e=>{if(e.pointerId===this.pointer) this.pointer=this.aim=null;});
      }
      use.addEventListener('pointerdown',e=>{
        if(playing()) { e.preventDefault(); this.action=true; }
      });
      use.addEventListener('click',e=>{ if(playing() && e.detail===0) this.action=true; });
      document.addEventListener('gesturestart',e=>e.preventDefault(),{passive:false});
    }
    center() {
      this.finger=null;
      this.stick=[0,0];
      this.knob.style.transform='';
    }
    reset() {
      this.keys.clear();
      this.action=false;
      this.pointer=this.aim=null;
      this.center();
    }
    sample(p,portrait) {
      const down = (...keys) => +keys.some(k=>this.keys.has(k));
      let x = down('KeyD','ArrowRight')-down('KeyA','ArrowLeft') + this.stick[0];
      let y = down('KeyS','ArrowDown')-down('KeyW','ArrowUp') + this.stick[1];
      if (portrait) [x,y]=[y,-x];
      if (this.aim && !x && !y) {
        const dx = this.aim.x-p.x, dy = this.aim.y-p.y;
        if (Math.hypot(dx,dy)>3) { x=dx; y=dy; }
      }
      const action = this.action;
      this.action = false;
      return [x,y,action];
    }
  }
  Paradox.Controls = Controls;
})();

'use strict';
(() => {
  const tau=Math.PI*2;
  const ivory='#fffbde', mint='#51ffcb', gold='#ffc466', cool='#76faff';
  const ease=f=>1-(1-f)**3;
  const tint=d=>d===1?'#ff4334':'#239fff';

  // This layer observes completed ticks. Effects never change a hitbox or the clock.
  class Feedback {
    constructor() {
      this.reduce=matchMedia('(prefers-reduced-motion: reduce)');
      this.bursts=[];
      this.panels=[0,0];
      this.playerPop=0;
      this.arrival=0;
      this.shock=0;
      this.lock=0;
    }
    reset(game) {
      this.bursts=[];
      this.panels=game.state.doors.map(Number);
      this.before=game.state;
      this.wasReady='';
      this.hasCore=false;
      this.direction=game.time.dir;
      this.playerPop=this.shock=this.lock=this.arrival=0;
    }
    emit(pos,col,radius,duration,number=12,style='out') {
      this.bursts.push({x:pos.x,y:pos.y,col,radius,duration,number,style,age:0});
    }
    observe(game) {
      const {state:s,level:l,time:t,p}=game;
      const prev=this.before;
      this.bursts=this.bursts.filter(b=>++b.age<b.duration);
      this.shock=Math.max(0,this.shock-1/41);
      this.playerPop=Math.max(0,this.playerPop-1/15);
      this.arrival=Math.max(0,this.arrival-1/24);
      this.lock=Math.max(0,this.lock-1/19);
      const ready=game.available();
      if(ready!==this.wasReady && ready) {
        this.lock=1;
        this.emit(l[ready],ivory,43,15,4,'in');
      }
      this.wasReady=ready;
      s.doors.forEach((open,i)=>{
        const gate=l.doors[i];
        if(open!==prev.doors[i]){
          const center={x:gate.x+gate.w/2,y:gate.y+gate.h/2};
          this.emit(center,open?mint:'#ff6d49',open?66:34,open?22:14,open?15:6);
        }
        const u=this.panels[i]+(open?1:-1)/10;
        this.panels[i]=Math.max(0,Math.min(1,u));
      });
      if(s.fixed&&!prev.fixed)this.emit(l.core,cool,105,24,16,'in');
      if(s.broken!==prev.broken)this.emit({x:1200,y:920},cool,136,28,30,s.broken?'out':'in');
      if(s.power&&!prev.power)this.emit(l.scanner,mint,95,25,18);
      if(t.dir!==this.direction) {
        this.shock=1;
        this.playerPop=1;
        this.emit(l[game.lastRing],tint(t.dir),239,39,48);
        this.emit(l[game.lastRing],tint(-t.dir),125,17,28,'in');
        this.direction=t.dir;
      }
      this.before=s;
    }
    opening(id) {
      return this.reduce.matches?+this.before.doors[id]:ease(this.panels[id]);
    }
    draw(view,g) {
      const c=view.c;
      const reduced=this.reduce.matches;
      for(const b of this.bursts) {
        const f=b.age/b.duration, s=ease(f);
        const radius=b.radius*(b.style==='in'?1-f*f:s);
        c.save();
        c.globalAlpha=(1-f)**1.5;
        view.glow(b.x,b.y,b.radius*1.35,b.col,.34);
        if(!reduced) {
          view.circle(b.x,b.y,radius,null,b.col,1+3*(1-f));
          for(let j=0;j<b.number;j++){
            const angle=tau*j/b.number+Math.sin(j*55)*.17;
            const size=radius*(.54+.63*(Math.sin(j*74)+1)*.5);
            const x=Math.cos(angle),y=Math.sin(angle);
            const len=2+14*(1-f);
            view.poly([b.x+x*size,b.y+y*size,b.x+x*(size+len),b.y+y*(size+len)],null,j%4?b.col:ivory,1+j%3);
          }
        }
        c.restore();
      }
      if(this.shock>0) {
        const {x,y}=g.level[g.lastRing], k=this.shock, col=tint(g.time.dir);
        c.save();
        c.globalAlpha=k;
        view.glow(x,y,830,col,reduced?.22:.49);
        if (!reduced) {
          const r=60+(1-k)*837;
          view.circle(x,y,r,null,col,21*k);
          view.circle(x,y,r+3,null,'#ffffff',3*k);
          view.circle(x,y,r-14,null,tint(-g.time.dir),3);
          for(let j=0;j<20;j++){
            const a=j*2.894-(1-k)*1.4;
            view.circle(x,y,r*(.5+.45*(j%3)/2),null,col,3*k,a,a+.18);
          }
        }
        c.restore();
      }
    }
  }
  Paradox.Feedback=Feedback;
})();

'use strict';
(() => {
  const fonts={
    A:'0e11111f111111',B:'1e11111e11111e',C:'0f10101010100f',D:'1e11111111111e',
    E:'1f10101e10101f',F:'1f10101e101010',G:'0f10101311110f',H:'1111111f111111',
    I:'1f04040404041f',J:'0702020212120c',K:'11121418141211',L:'1010101010101f',
    M:'111b1515111111',N:'11191513111111',O:'0e11111111110e',P:'1e11111e101010',
    Q:'0e11111115120d',R:'1e11111e141211',S:'0f10100e01011e',T:'1f040404040404',
    U:'1111111111110e',V:'11111111110a04',W:'1111111515150a',X:'11110a040a1111',
    Y:'11110a04040404',Z:'1f01020408101f',
    0:'0e11131519110e',1:'040c040404040e',2:'0e11010204081f',3:'1e01010e01011e',
    4:'02060a121f0202',5:'1f10101e01011e',6:'0e10101e11110e',7:'1f010204080808',
    8:'0e11110e11110e',9:'0e11110f01010e',':':'00040400040400','.':'00000000000606',
    '-':'0000001f000000','>':'10080402040810','<':'01020408040201'
  };
  const bits={};
  for(const [key,hex] of Object.entries(fonts)){
    bits[key]=[];
    hex.match(/../g).forEach((row,y)=>{
      for(let x=0;x<5;x++)if(parseInt(row,16)&(16>>x))bits[key].push([x,y]);
    });
  }
  const tau=Math.PI*2;
  class Pixels {
    box(x,y,w,h,fill){
      this.c.fillStyle=fill;
      this.c.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h));
    }
    text(str,x,y,col,scale=1){
      let left=x-(str.length*6-1)*scale/2;
      for(const ch of str){
        for(const [u,v] of bits[ch]||[])this.box(left+u*scale,y+(v-3.5)*scale,scale,scale,col);
        left+=scale*6;
      }
    }
    sprite(rows,x,y,palette){
      rows.forEach((row,i)=>{
        for(let j=0;j<row.length;j++){
          const fill=palette[row[j]];
          if(fill)this.box(x+j,y+i,1,1,fill);
        }
      });
    }
    line(x,y,X,Y,col,w=1){
      const size=Math.max(1,Math.ceil(Math.max(Math.abs(x-X),Math.abs(y-Y))));
      for(let j=0;j<=size;j++)this.box(x+(X-x)*j/size,y+(Y-y)*j/size,w,w,col);
    }
    oval(x,y,rx,ry,col){
      for(let j=-ry;j<=ry;j++){
        const d=Math.floor(rx*Math.sqrt(1-(j/(ry+.25))**2));
        this.box(x-d,y+j,2*d+1,1,col);
      }
    }
    ring(x,y,r,col,w=1,a=0,b=tau,ratio=1){
      const n=Math.max(1,Math.ceil(r*(b-a)*1.3));
      const off=Math.floor(w/2);
      for(let i=0;i<=n;i++){
        const t=a+(b-a)*i/n;
        this.box(x+r*Math.cos(t)-off,y+r*ratio*Math.sin(t)-off,w,w,col);
      }
    }
    halo(x,y,r,color,strength){
      const c=this.c;
      c.save();c.globalAlpha*=strength;c.globalCompositeOperation='lighter';
      const gradient=c.createRadialGradient(x,y,0,x,y,r);
      gradient.addColorStop(0,color);gradient.addColorStop(.44,color+'5c');gradient.addColorStop(1,color+'00');
      this.box(x-r,y-r,2*r,2*r,gradient);c.restore();
    }
    // Camera transforms are applied to anchors only. Sprites and type stay upright.
    at({x,y}){
      return this.portrait ? [Math.round((this.level.height-y)/2),Math.round(x/2)+this.sky]
                           : [Math.round(x/2),Math.round(y/2)+this.sky];
    }
    bounds(b){
      const [x,y]=this.at(b);
      return this.portrait?[x-b.h/2,y,b.h/2,b.w/2]:[x,y,b.w/2,b.h/2];
    }
    // Interface for the existing effects, which use world units.
    glow(x,y,r,col,p){this.halo(...this.at({x,y}),r/2,col,p);}
    circle(x,y,r,fill,col,w,a=0,b=tau){
      const turn=this.portrait?Math.PI/2:0;
      this.ring(...this.at({x,y}),r/2,col,Math.max(1,Math.round(w/2)),a+turn,b+turn);
    }
    poly([x,y,X,Y],fill,col,w){
      this.line(...this.at({x,y}),...this.at({x:X,y:Y}),col,Math.max(1,Math.round(w/2)));
    }
  }
  Object.assign(Paradox,{Pixels,tau,ink:'#070914',paper:'#fff4d8',gold:'#ffbe4d',mint:'#56ffd1',
    ice:'#7afcff',red:'#ff4938',blue:'#289fff'});
})();

'use strict';
(() => {
  const {Pixels,ink,ice,mint,paper,red,gold,blue,tau}=Paradox;
  const black='#050711', shade='#111128', slate='#282642', steel='#434367', edge='#797997';
  const sunset=['#371b43','#c83a54','#ff7542','#ffd36b','#ffe9a8','#d74541','#71304b','#371a36','#ff7352'];
  const night=['#191c48','#323797','#217ee2','#67e3ff','#bcffff','#236cb2','#1b3d82','#151e46','#399fff'];
  class Laboratory extends Pixels {
    cable(path,col,width) {
      for(let i=1;i<path.length;i++){
        const [x,y]=this.at(path[i-1]),[X,Y]=this.at(path[i]);
        const d=Math.floor(width/2);
        this.line(x-d,y-d,X-d,Y-d,col,width);
      }
    }
    windows(W,bottom) {
      const n=this.rand,p=this.palette,c=this.c;
      c.save();c.beginPath();c.rect(0,0,W,bottom);c.clip();
      const g=c.createLinearGradient(0,0,0,bottom-5);
      [0,.28,.59,1].forEach((stop,i)=>g.addColorStop(stop,p[i]));
      this.box(0,0,W,bottom,g);
      const mid=268;
      this.halo(mid,bottom-17,75,p[3],.3);
      this.oval(mid,bottom-16,22,22,p[4]);
      for(let i=0;i<43;i++){
        const x=n(W),y=n(bottom-11);
        this.box(x,y,9+n(42),1,p[1]+'66');
        this.box(x+6,y-1,n(23),1,p[1]+'55');
      }
      for(let i=0;i<1700;i++)this.box(n(W),n(bottom),1,1,i%2?'#ffe9be18':'#210d3214');
      for(let layer=0;layer<3;layer++){
        for(let x=0;x<W;){
          const w=3+n(9+layer*2),d=Math.min(1,Math.abs(x-mid)/73);
          const height=7+Math.round((1-.22*layer)*(n(9)+d**1.5*(5+n(16))));
          const y=bottom-height, fill=p[layer+5];
          this.box(x,y,w,height,fill);this.box(x+1,y-n(4),w-2,5,fill);
          if(n(3)===0){
            const tip=y-3-n(8);
            this.box(x+2,tip,1,12,fill);
            if(layer===1)this.lights.push([x+2,tip]);
          }
          for(let j=2;j<height;j+=3)for(let k=1;k<w-2;k+=3)
            if(!n(4))this.box(x+k,y+j,n(2)+1,1,layer===2?p[3]:p[2]);
          x+=w+n(3);
        }
      }
      const posts=[3,71,146,209,342,407,484,554,620,702,780,860,944,1014,1104,1184,1254,1316];
      for(let i=0;i<posts.length;i++){
        const x=posts[i];
        if(i>0){
          const a=posts[i-1];
          for(let k=a;k<x;k++){
            const t=(k-a)/(x-a);
            this.box(k,1+Math.round(4*t*(1-t)*(i%3===0?13:7)),1,1,ink);
            if(i%2)this.box(k,1+Math.round(t*5+4*t*(1-t)*7),1,1,ink);
          }
          if(x-a<86){
            this.box((x+a)/2,0,2,bottom,shade);
            this.box((x+a)/2+1,0,1,bottom,p[7]);
          }
        }
        this.box(x-3,0,8,bottom,black);
        this.box(x-2,4,4,bottom-6,shade);this.box(x+3,4,1,bottom-6,p[7]);
        for(let j=0;j<10;j++)this.box(x-j-3,0,2*j+8,12-j,black);
        this.box(x-4,bottom-11,10,9,ink);
        this.box(x-2,bottom-10,6,1,p[5]);
      }
      this.box(0,0,W,4,black);this.box(0,1,W,1,slate);
      for(let k=15;k<W;k+=46){
        this.box(k,1,28,3,shade);this.box(k+2,2,20,1,steel);
      }
      c.restore();
    }
    spill(W,top){
      const p=this.palette;
      const openings=this.portrait?[[56,34],[100,86],[194,27]]:[[62,28],[167,44],[213,55],[278,55],[353,38],[449,33],[493,43]];
      for(const [x,w] of openings){
        const slope=(x-W/2)/272;
        const height=58+this.rand(60);
        for(let j=0;j<height;j++){
          const a=x+slope*j, f=(1-j/height)**1.85;
          this.c.globalAlpha=f;
          this.box(a,top+j,w,1,p[8]+'68');
          this.box(a+w*.22,top+j,Math.max(1,w*.05),1,p[3]+'2a');
          this.box(a+w*.78,top+j,6,1,p[3]+'1d');
          if(j%2===0)this.box(a,top+j,w,1,p[2]+'1f');
        }
        this.c.globalAlpha=1;
        this.halo(x+w/2,top,70,p[2],.22);
      }
    }

    wall(x,y,w,h){
      this.box(x,y,w,h,black);
      const vertical=h>w;
      this.c.save();
      if(!vertical){this.c.translate(x+w,y);this.c.rotate(Math.PI/2);[w,h]=[h,w];x=y=0;}
      this.box(x+1,y+1,w-2,h-2,slate);
      this.box(x+2,y+2,w-4,h-4,shade);
      this.box(x+4,y+2,w-8,h-4,black);
      for(const a of [x+5,x+w-8]){
        this.box(a,y+2,3,h-4,'#34334b');
        this.box(a,y+2,1,h-4,steel);
        this.box(a+2,y+2,1,h-4,shade);
      }
      for(let j=0;j<h-9;j+=28) {
        this.box(x,y+j,w,10,black);this.box(x+1,y+j+1,w-2,6,steel);
        this.box(x+2,y+j+2,w-4,6,slate);
        this.box(x+3,y+j+3,2,2,shade);this.box(x+w-5,y+j+3,2,2,shade);
        if(j%56===0)this.box(x+6,y+j+4,w-12,1,'#b2554b');
      }
      this.box(x,y+h-5,w,5,ink);this.box(x+1,y+h-4,w-2,2,steel);
      this.c.restore();
    }
    rack(x,y,w,h,id){
      const large=w>43&&h>=38;
      const p=this.palette;
      this.box(x,y,w,h,black);this.box(x+1,y+1,w-2,h-3,slate);
      this.box(x+2,y+2,w-4,h-10,steel);this.box(x+2,y+2,w-4,1,edge);
      this.box(x+3,y+4,w-6,h-13,shade);
      this.box(x+1,y+h-9,w-2,8,ink);this.box(x+1,y+h-9,w-2,1,steel);
      for(let j=3;j<w-9;j+=10){
        this.box(x+j,y+h-7,8,4,slate);
        this.box(x+j+1,y+h-6,5,2,black);
      }
      for(let j=0;j<3;j++)this.box(x+w-8+j*2,y+h-5,1,2,j?gold:red);
      if(id===8||id===12||id===14||id===16){
        // Reinforced cargo cases.
        const h1=h-14,w1=w-8;
        this.box(x+4,y+4,w1,h1,slate);
        for(let i=1;i<=3;i++){
          const col=i===1?'#5c5264':i===2?'#38364b':'#1c1c30';
          this.line(x+5,y+4+i,x+w-7,y+h-14+i,col,2);
          this.line(x+w-7,y+4+i,x+5,y+h-14+i,col,2);
        }
        for(const a of [x+3,x+w-9]){
          this.box(a,y+2,5,h-10,ink);this.box(a+1,y+2,3,h-12,'#54516a');
          this.box(a+1,y+3,2,1,'#a19387');
        }
        this.box(x+w/2-5,y+h/2-6,10,5,ink);
        for(let j=0;j<3;j++)this.line(x+w/2-4+j*3,y+h/2-3,x+w/2-2+j*3,y+h/2-5,'#da9759');
      }else if(id===7||id===11||id===9||id===15){
        // CRTs, phosphor traces, console keys and side vents.
        const live=id===7||id===9;
        const col=live?'#49dec5':'#6aaaff', dark=live?'#12525c':'#233c78';
        const hh=h-22;
        this.box(x+4,y+4,w-8,h-14,black);
        this.box(x+6,y+6,w-17,hh,dark);
        this.box(x+7,y+7,w-19,hh-2,'#0b2138');
        for(let a=1;a<hh-2;a+=3) {
          this.box(x+8,y+7+a,4+this.rand(Math.max(1,w-25)),1,this.rand(4)?dark:col);
        }
        for(let a=6;a<h-15;a+=3)this.box(x+w-9,y+a,4,1,steel);
        this.box(x+5,y+h-15,w-10,4,slate);
        for(let a=6;a<w-12;a+=3)this.box(x+a,y+h-14,2,1,edge);
        this.box(x+w-10,y+h-14,3,2,col);
        this.halo(x+w/2,y+h/2,w*.72,col,.11);
      }else{
        const r=Math.floor(Math.min((w-10)/(large?4:2),(h-17)/2));
        for(const cx of large?[x+w/4,x+3*w/4]:[x+w/2]){
          const cy=y+h/2-4;
          this.oval(cx,cy,r+1,r+1,ink);
          this.ring(cx,cy,r+1,edge);
          this.fans.push({cx:Math.round(cx),cy:Math.round(cy),r});
        }
      }
      this.box(x+1,y+1,w-2,1,p[5]);this.box(x+2,y+1,Math.floor(w*.4),1,p[2]);
    }
    activity(t){
      for(const {cx,cy,r} of this.fans){
        if(!this.camera.visible({x:2*cx,y:2*cy}))continue;
        for(let j=0;j<5;j++){
          const a=j*tau/5+Math.floor(t*13)*.14;
          const dx=Math.cos(a),dy=Math.sin(a);
          this.line(cx-1,cy-1,cx+dx*(r-3)-1,cy+dy*(r-3)-1,steel,2);
          this.line(cx+dx*3,cy+dy*3,cx+dx*(r-2)-dy*2,cy+dy*(r-2)+dx*2,'#606183');
        }
        this.oval(cx,cy,2,2,shade);this.box(cx-1,cy-1,2,2,edge);
      }
      for(const [x,y] of this.lights){
        if(Math.sin(x+t*3)>.5){
          this.box(x,y,1,1,paper);
          this.halo(x,y,4,red,.44);
        }
      }
    }
  }
  Object.assign(Paradox,{Laboratory,sunset,night});
})();

'use strict';
(() => {
  const {Laboratory,ink,paper,ice,red,blue,tau}=Paradox;
  const hood=[
    '    ########    ',
    '  ##WWWWWWWW##  ',
    ' #WWWWWwwwWWww# ',
    ' #WWw##mmmmmmm##',
    '#WWw#mm#########',
    '#ww#m###RRRRRWW#',
    '#wm#m##RRWWWWW##',
    '#wm#m###########',
    ' #mm##bbbbbb### ',
    '  #mmmbbbbbb##  ',
    '  ##RRRRRRRRR#  ',
    ' ##SSRRRRSSSS#  '
  ];
  const back=[
    '    ########    ',
    '  ##WWWWWWWW##  ',
    ' #WWWWWWWWWWww# ',
    ' #Wwwwwwwwwwwm# ',
    '#Wwm#mmmmmm#mmw#',
    '#mm#mbbbbbbm#mm#',
    '#mm#mbbRRbbm#mm#',
    '#mmm########mmm#',
    ' #mmmmmmmmmmmm# ',
    '  #bbbbbbbbbb#  ',
    '  #RRRRRRRRRR#  ',
    '  #SSSRRRRSSS#  '
  ];
  const face=[
    '    ########    ',
    '  ##WWWWWWWW##  ',
    ' #WWWwwwwwwwwW# ',
    ' #Wm########mm# ',
    '#wm##########mw#',
    '#m##RWWWWWWRR#m#',
    '#m##RRRRRRRRR#m#',
    '#m############m#',
    ' ##mbbbbbbbbmm# ',
    '  #mmmmmmmmmm#  ',
    '  ##RRRRRRRR##  ',
    '  #SSRRRRRRSS#  '
  ];
  const jacket=[
    ' #bbRRSRRRRR# ',
    ' #mm#bbmbbw###',
    '#bmm#bb#bbm#w#',
    '#bmm#wbb#bm#m#',
    '#bmm#mbb#bb#b#',
    ' #bb#bWWbmm## ',
    '  ##mm#RRbm#  ',
    '   #bbbbbbb#  '
  ];
  const crystal=[
    '      W      ',
    '     WAW     ',
    '    WAAAW    ',
    '   WAAABAW   ',
    '  WAAAABBAW  ',
    ' WAAAABBBBAW ',
    'WAAWWWWBBBBAW',
    'WBBBAAABCCCBW',
    ' WBBBAABCCBW ',
    '  WBBABCCBW  ',
    '   WBABCBW   ',
    '    WBBCW    ',
    '     WBW     ',
    '      W      '
  ];
  const mix=(a,b,u)=>a+(b-a)*u;
  const clamp=x=>Math.max(0,Math.min(1,x));
  const wrap=x=>x-Math.floor(x);

  // Local coordinates of the near leg and its opposing arm. At full speed
  // a planted foot travels back exactly 40 pixels per cycle in body space.
  //       boot     knee     elbow    glove
  const poses=[
    [ 20/3,6,    5,0,     -8,-4,   -5, 0], // contact
    [ 10/3,6,    5,1,     -7,-2,   -3, 1],
    [    0,6,    4,2,     -5,-1,    0, 1], // compression
    [-10/3,6,    1,2,     -3,-1,    3, 0],
    [-20/3,5,   -2,1,      0,-2,    5,-3], // toe-off
    [   -9,2,   -3,0,      3,-2,    8,-6],
    [   -9,-1,  -3,-1,     4,-2,    9,-7], // heel folds
    [   -6,-2,  -1,0,      3,-1,    8,-6],
    [   -2,-1,   3,0,      1,-1,    6,-3],
    [    2,0,    5,-1,    -2,-1,    3,-1],
    [    6,1,    6,-2,    -5,-2,    0, 0], // knee drive
    [    8,3,    6,-2,    -8,-4,   -4, 0]
  ];
  function limb(phase) {
    const t=wrap(phase)*12, i=Math.floor(t), f=t-i;
    return poses[i].map((v,k)=>{
      const b=poses[(i+1)%12][k];
      if(k===0 && i<4)return mix(v,b,f);
      const a=poses[(i+11)%12][k], d=poses[(i+2)%12][k];
      return v+.5*f*(b-a+f*(2*a-5*v+4*b-d+f*(3*(v-b)+d-a)));
    });
  }

  // Sample an actor's own path, including the few ticks preceding an inversion.
  // The same lookup drives echoes in both directions. No wall clock or RNG.
  function sample(time,track,tick,lag=0) {
    let i=(tick-track.start)*track.dir-lag;
    while(i<0 && track.id>0){
      track=time.copies[track.id-1];
      i+=track.length-1;
    }
    i=Math.max(0,Math.min(track.length-1,i));
    const a=track.at(track.start+Math.floor(i)*track.dir);
    if(Number.isInteger(i))return a;
    const b=track.at(track.start+Math.ceil(i)*track.dir), f=i%1;
    return {
      x:mix(a.x,b.x,f),y:mix(a.y,b.y,f),stride:mix(a.stride,b.stride,f),
      dx:mix(a.dx,b.dx,f),dy:mix(a.dy,b.dy,f)
    };
  }
  function motion(time,track,tick,portrait,reduced) {
    const path=Array.from({length:16},(_,i)=>sample(time,track,tick,i));
    const p=path[0];
    const speed=i=>clamp((path[i].stride-path[i+1].stride)*1.8);
    // A fast pickup and a short settle after braking. Actual travel, not key
    // state, ensures the runner also settles against a closed door.
    const pace=speed(0)*.33+speed(1)*.25+speed(2)*.18+speed(3)*.12+speed(4)*.08+speed(5)*.04;
    const amount=Math.sqrt(pace);
    const delta=pace-speed(5);
    const sx=(v)=>portrait?-v.dy:v.dx, sy=(v)=>portrait?v.dx:v.dy;
    const dx=sx(p)*.62+sx(path[1])*.26+sx(path[2])*.12;
    const dy=sy(p)*.62+sy(path[1])*.26+sy(path[2])*.12;
    const flip=dx<-.18?-1:1;
    const side=clamp((Math.abs(dx)-.13)/.54);
    const phase=wrap(p.stride*3/40+.16);
    const stride=tau*phase;
    const beat=2*stride;
    const spring=Math.cos(beat-1.82);
    const air=clamp(-spring)*amount;
    const breath=reduced?0:Math.sin(tick*.069)*.65;
    const dip=reduced?0:delta>0?delta*1.1:-delta*1.7;
    const hip=(reduced?.35:1)*amount*(1.55*spring-.35)+dip;
    const head=(reduced?.35:1)*amount*(1.32*Math.cos(beat-2.27)-.4)+dip+breath*(1-amount);
    const lean=side*(pace*2.9+delta*1.6);
    return {path,p,pace,amount,phase,flip,side,dy,dx,hip,head,air,lean,stride,delta};
  }

  class Runner extends Laboratory {
    // Stretch a tapered scarf along the path. Each section keeps the
    // direction it had at that point, so the tip follows a turn last.
    cloth(m,swatch,tick,portrait,reduced) {
      const {path,p,side,flip,amount,head,lean}=m;
      const startX=flip*(lean-3*side);
      const startY=-9+head;
      const points=[[startX,startY]];
      let wind=0;
      for(let j=1;j<=15;j++) {
        const f=j/15,q=path[j];
        const moveX=(portrait?p.y-q.y:q.x-p.x)*.5;
        const moveY=(portrait?q.x-p.x:q.y-p.y)*.5;
        const d=portrait?-q.dy:q.dx;
        const fx=portrait?-path[j-1].dy:path[j-1].dx;
        const axis=mix(fx,d,.5);
        // Keep the ribbon visible to the side when seen from the front.
        wind+=(axis*.9+(1-Math.abs(axis))*1.13)/15;
        const u=reduced?0:tick*(.155)-f*6.6;
        const flutter=reduced?0:Math.sin(u)*(2.2+amount*1.5)+Math.cos(u*1.7)*.8;
        const x=startX*(1-f)+moveX*.66-wind*(18-amount*5)+(1-side)*flutter*f;
        const y=startY*(1-f)-9*f+moveY*.48+f*(1.5-amount*4+flutter);
        points.push([x,y]);
      }
      // Draw the whole hem before filling it so adjoining pixels don't stripe.
      for(let layer=0;layer<=2;layer++){
        for(let j=1;j<points.length;j++){
          const thickness=j<5?4:j<12?3:2;
          if(layer===2 && !(j<5 || j>9&&j<13))continue;
          const col=layer===0?swatch.S:layer===1?swatch.R:swatch.H;
          this.line(...points[j-1],...points[j],col,layer===2?1:thickness-layer);
        }
      }
    }
    leg(m,values,sign,swatch,far){
      const {amount,side,hip,dy,phase}=m;
      const [x,y,kx,ky]=values;
      const ground=dy<0?-1:1;
      const f=wrap(phase+(sign<0?.5:0));
      const reach=amount*side;
      const vertical=ground*x*.47-(6-y)*.34;
      const footX=Math.round(mix(sign*(3+.55*amount),x,reach));
      const footY=Math.round(6+mix(vertical,y-6,side)*amount);
      const kneeX=Math.round(mix(sign*3,kx,reach));
      const kneeY=Math.round(mix(2,ky,reach)+hip*.65+(1-side)*amount*vertical*.45);
      const rootX=Math.round(sign*(2-reach*1.6)), rootY=Math.round(hip-2);
      const cloth=far?'#2a2941':swatch.b, trim=far?'#4c4866':swatch.m;
      const edge=far?swatch.m:swatch.w;
      // Trousers have separate thigh, articulated knee and shin.
      this.line(rootX-2,rootY-2,kneeX-2,kneeY-2,ink,5);
      this.line(kneeX-2,kneeY-1,footX-2,footY-1,ink,4);
      this.line(rootX-1,rootY-1,kneeX-1,kneeY-1,cloth,3);
      this.line(kneeX-1,kneeY,footX-1,footY,trim,2);
      this.box(kneeX-1,kneeY-1,3,2,trim);
      this.box(kneeX+1,kneeY-1,1,1,edge);
      const toe=Math.round(reach*2);
      const kicked=f>.32&&f<.71&&reach>.45;
      if(kicked){
        this.box(footX-2,footY-2,4,5,ink);
        this.box(footX-1,footY-1,2,3,trim);
        this.box(footX,footY+1,3,2,ink);
        this.box(footX-2,footY-1,1,3,far?cloth:swatch.S);
      }else{
        this.box(footX-2,footY-1,5,4,ink);
        this.box(footX,footY,3+toe,3,ink);
        this.box(footX-1,footY,3+toe,1,trim);
        this.box(footX+1+toe,footY,1,1,edge);
      }
    }
    arm(m,values,sign,swatch,far){
      const {amount,side,hip,dy,lean}=m;
      const [,,,,elbowX,elbowY,handX,handY]=values;
      const lateral=amount*side;
      const front=dy>0?1:-1;
      const swing=-Math.cos(m.stride+.35)*sign*front*(1-side)*amount;
      const shoulder=Math.round(mix(sign*5,-sign,lateral)+lean*.55);
      const height=Math.round(-6+hip);
      const elbow=Math.round(mix(sign*(6+amount),elbowX,lateral));
      const v=Math.round(mix(-3,elbowY,lateral)+hip+swing);
      const fist=Math.round(mix(sign*(6-Math.abs(swing)*2),handX,lateral));
      const y=Math.round(mix(0,handY,lateral)+hip-3.1*swing-1.1*Math.abs(swing));
      const shade=far?swatch.b:swatch.m;
      this.line(shoulder-2,height-2,elbow-2,v-2,ink,5);
      this.line(elbow-2,v-2,fist-2,y-2,ink,5);
      this.line(shoulder-1,height-1,elbow-1,v-1,shade,3);
      this.line(elbow-1,v-1,fist-1,y-1,swatch.b,3);
      this.box(shoulder-1,height-1,3,2,far?swatch.m:swatch.w);
      if(!far)this.box(shoulder,height-1,2,1,swatch.W);
      this.box(fist-2,y-1,5,4,ink);
      this.box(fist-1,y-1,3,2,shade);
      this.box(fist-1,y-1,3,1,far?swatch.S:swatch.R);
    }
    dust(m,col,portrait){
      const {path,p}=m;
      for(let j=0;j<10;j++){
        const q=path[j],prev=path[j+1];
        const interval=v=>Math.floor((v.stride*3/40+.16-1/3)*2);
        if(interval(q)===interval(prev)||q.stride-prev.stride<.27)continue;
        // A brief, world-space puff at the departing heel.
        const dx=portrait?-q.dy:q.dx,dy=portrait?q.dx:q.dy;
        const x=(portrait?p.y-q.y:q.x-p.x)*.5-dx*6;
        const y=(portrait?q.x-p.x:q.y-p.y)*.5+7-dy*3;
        this.c.save();
        for(let i=0;i<3;i++){
          const k=(j+i*.75)/10;
          this.c.globalAlpha=Math.max(0,.6-k*.6);
          this.box(x-dx*k*(6+i*3)+dy*i*2,y-k*(4+i)-i-dy*k*7,
            k<.45?3:2,k<.55?2:1,i===0?col:'#ddc7ba');
        }
        this.c.restore();
      }
    }
    actor(track,m,tick,game,id) {
      const t=game.time,echo=id!==undefined,dir=track.dir,c=this.c;
      const reduced=this.fx.reduce.matches;
      const {side,flip,amount,head,hip,lean,phase,stride,dy}=m;
      const col=dir>0?red:blue, hot=dir>0?'#ff8145':'#58dcff', shadow=dir>0?'#a42236':'#1559ce';
      const palette={'#':ink,W:echo?hot:paper,w:echo?col:'#c6b7b9',m:echo?shadow:'#746e8f',
        b:echo?'#251d44':'#35314f',R:col,S:shadow,H:hot};
      const near=limb(phase),far=limb(phase+.5);
      const [x,y]=this.at(m.p);
      if(echo){
        for(let i=1;i<=5;i++){
          const a=track.at(t.now-t.dir*i*2);
          if(a)this.oval(...this.at(a),6,4,col+'35');
        }
      }
      c.save();c.translate(x,y);
      const air=reduced?0:m.air;
      this.oval(0,7,11-Math.round(air*2),3,air>.6?'#08081769':'#08081799');
      this.halo(0,-4,32,col,.24);
      if(echo)c.globalAlpha=.72;
      if(!echo&&!reduced)this.dust(m,col,this.portrait);
      const pop=echo||reduced?0:Math.round(Math.sin(Math.PI*this.fx.playerPop)*3);
      c.translate(0,-pop);
      this.cloth(m,palette,tick,this.portrait,reduced);
      c.scale(flip,1);
      const profile=side>.52;
      if(profile)this.arm(m,far,-1,palette,true);
      this.leg(m,far,-1,palette,profile);
      this.leg(m,near,1,palette,false);
      // The torso leans from the hips. Shoulders rotate with the arm drive.
      const sway=amount*(1-side)*Math.sin(stride+.32);
      const bodyX=Math.round(lean*.53+sway);
      const chestY=Math.round(hip)-9;
      this.sprite(jacket,bodyX-7,chestY,palette);
      if(profile){
        this.box(bodyX-7,chestY+1,3,6,ink);
        this.box(bodyX-6,chestY+2,1,3,palette.m);
      }else if(dy<0){
        this.box(bodyX-4,chestY,9,7,ink);
        this.box(bodyX-3,chestY+1,7,5,palette.b);
        this.box(bodyX-1,chestY+2,3,1,col);
      }
      if(!profile)this.arm(m,far,-1,palette,false);
      this.arm(m,near,1,palette,false);
      const helmetX=Math.round(lean+sway*.8+side*amount*Math.sin(stride*2)*.5);
      const helmetY=Math.round(head);
      this.sprite(profile?hood:dy<0?back:face,helmetX-8,helmetY-19,palette);
      c.restore();
      if(echo&&!track.future) {
        const w=track.future?16:id>8?12:9;
        const labelY=y+(this.portrait&&track.future?19:-28);
        this.box(x-w,labelY-5,w*2+1,10,ink);
        this.text(track.future?'ECHO':'K'+(id+1),x,labelY,hot);
        for(let j=0;j<8;j++)this.ring(x,y+4,14,col,1,j*tau/8,j*tau/8+.43,.5);
      }
      if(!echo&&game.collected){
        this.halo(x,y-31,14,ice,.38);
        this.sprite(crystal,x-6,y-39+(reduced?0:Math.sin(tick*.13)),{W:paper,A:ice,B:'#28aec9',C:'#1966a6'});
      }
    }
  }
  Object.assign(Paradox,{Runner,crystal,runnerMotion:motion,runnerLimb:limb});
})();

'use strict';
(() => {
  const {Runner,crystal,ink,paper,ice,red,blue,mint,gold,tau}=Paradox;
  const dark='#15152b',iron='#363653',rim='#737796',white='#fffcde';
  class Sprites extends Runner {
    portal(g,t,id="machine") {
      // Reuse a single pixel layer across both machines, including on mobile.
      const [x,y]=this.at(this.level[id]), frame=this.fx.reduce.matches?0:Math.floor(t*30);
      if(!this.ringLayer){
        this.ringLayer=document.createElement('canvas');
        this.ringLayer.width=this.ringLayer.height=136;
      }
      if(frame!==this.ringFrame){
        const scene=this.c;
        this.c=this.ringLayer.getContext('2d');
        this.c.clearRect(0,0,136,136);
        this.paintRing(68,68,frame/30);
        this.c=scene;
        this.ringFrame=frame;
      }
      this.c.drawImage(this.ringLayer,x-68,y-68);
      if(g.available()===id){
        this.halo(x-21,y-6,45,red,.26);
        this.halo(x+21,y-6,45,blue,.26);
      }
    }
    paintRing(x,y,n){
      this.oval(x,y+10,38,21,'#060617b0');
      this.oval(x,y+8,37,20,ink);this.oval(x,y+6,35,18,iron);
      this.oval(x,y+6,31,16,dark);
      for(let i=-2;i<=2;i++)this.box(x+i*7-2,y+22,5,2,i<0?red:i>0?blue:paper);
      const Y=y-6;
      this.oval(x,Y,33,33,ink);
      this.ring(x,Y,30,iron,4);
      this.ring(x,Y,32,rim);
      for(let i=0;i<32;i++){
        const a=i/32*tau;
        this.ring(x,Y,30,i%4?dark:'#9094b1',i%4?3:5,a,a+.045);
      }
      this.oval(x,Y,23,23,'#0e1028');
      this.halo(x,Y,27,'#7148ed',.31);
      for(let j=1;j<=27;j++){
        const a=j*7+n*.74, r=8+((j*9+n*6)%14+14)%14;
        this.box(x+Math.cos(a)*r,Y+Math.sin(a)*r,1,1,j%3?rim:paper);
      }
      for(const sign of [-1,1]){
        const a=sign<0?Math.PI/2:-Math.PI/2;
        const col=sign<0?red:blue;
        this.ring(x,Y,25,col,4,a+.05,a+Math.PI-.05);
        this.ring(x,Y,25,sign<0?'#ffc472':'#a2ffff',1,a+.05,a+Math.PI-.05);
        this.ring(x,Y,20,col,1,a+n*2,a+n*2+2.35);
        this.halo(x+sign*21,Y,45,col,.42);
        for(let j=0;j<3;j++){
          const v=a+.15+((j+((n*.8)%1+1)%1)*.92);
          this.box(x+Math.cos(v)*25-1,Y+Math.sin(v)*25-1,3,3,white);
        }
        this.box(x+sign*31-4,y+7,9,13,ink);
        this.box(x+sign*31-3,y+8,7,9,iron);
        this.box(x+sign*31-2,y+10,5,2,col);
        this.box(x+sign*31-2,y+13,5,2,col);
      }
      // Hourglass glyph echoed in the game's mark.
      for(const i of [-1,1]){
        this.box(x-7,Y+i*9-1,15,2,white);
        this.line(x-6,Y+i*7,x,Y,white,2);
        this.line(x+5,Y+i*7,x-1,Y,white,2);
        this.box(x-3,Y+i*6,7,1,i<0?red:blue);
      }
      this.halo(x,Y,12,'#dad9ff',.23);
    }
    door(g,id,t){
      const [x,y,w,h]=this.bounds(this.level.doors[id]);
      const open=g.state.doors[id], col=open?mint:red;
      const a=x+w/2,b=y+h/2;
      const lift=Math.round(this.fx.opening(id)*28);
      const c=this.c;c.save();c.translate(a,b);
      if(this.level.doors[id].horizontal)c.rotate(Math.PI/2);
      if(open){
        for(let j=-1;j<2;j++){
          const v=j*7-1;
          const clr=Math.sin(t*7-j)>0?paper:mint;
          this.line(v-2,-5,v+2,0,clr,2);this.line(v+2,0,v-2,5,clr,2);
        }
      }
      for(const s of [1,-1]){
        c.save();c.scale(1,s);c.beginPath();c.rect(-15,0,30,28);c.clip();
        this.box(-11,lift,22,28,ink);
        this.box(-9,lift+2,18,24,iron);
        this.box(-7,lift+4,14,23,dark);
        for(let j=6;j<28;j+=5)this.box(-6,lift+j,12,2,iron);
        this.box(-10,lift,20,2,col);
        for(const z of [-1,1]){
          this.box(z*9-1,lift,2,28,col);
          this.box(z*9,lift,1,28,open?paper:'#ff9671');
        }
        c.restore();
        this.box(-14,s*28-3,28,6,ink);this.box(-12,s*28-2,24,4,iron);
        this.box(-9,s*28-1,18,2,col);
        this.halo(0,s*27,22,col,.24);
      }
      c.restore();
      this.halo(a,b,39,col,open?.23:.35);
      const u=w>h?x-12:a,v=w>h?b:y-13;
      this.box(u-9,v-9,19,18,ink);this.box(u-8,v-8,17,16,iron);
      this.box(u-7,v-7,15,15,dark);
      this.text(this.level.doors[id].id,u,v,paper,2);
    }

    terminal(g,key,live){
      const [x,y]=this.at(this.level[key]);
      const col=live?mint:gold;
      this.oval(x,y+6,15,7,'#09051aab');
      this.box(x-10,y+1,20,10,ink);this.box(x-7,y+6,14,3,iron);
      this.box(x-13,y-17,26,23,ink);this.box(x-12,y-16,24,20,rim);
      this.box(x-11,y-15,22,18,dark);this.box(x-10,y-14,20,15,ink);
      this.box(x-9,y-13,18,14,live?'#12333d':'#3e2524');
      this.ring(x,y-6,5,col,2,-1,Math.PI+1);this.box(x-1,y-13,2,7,col);
      this.box(x-8,y+5,16,2,col);
      for(let j=0;j<4;j++)this.box(x-10+j*3,y+2,2,1,rim);
      this.halo(x,y-6,30,col,.27);
    }
    pickup(g,t){
      const [x,y]=this.at(g.state.cell);
      this.oval(x,y+5,17,10,ink);this.oval(x,y+3,16,9,rim);
      this.oval(x,y+2,15,9,iron);this.oval(x,y+2,12,7,dark);
      
      this.ring(x,y+2,13,ice,1,0,tau,.53);
      this.halo(x,y-7,37,ice,.32);
      const bob=this.fx.reduce.matches?0:Math.round(2.4*Math.sin(t*3));
      const c=this.c;c.save();c.translate(x,y-10+bob);c.scale(1.5,1.5);
      this.sprite(crystal,-6,-7,{W:white,A:ice,B:'#19b3d2',C:'#2965ce'});
      c.restore();
      for(let i=0;i<7;i++){
        const a=i*tau/7+t*.7;
        this.box(x+15*Math.cos(a),y-9+13*Math.sin(a),1,i%3?1:2,paper);
      }
    }
    prompt(g) {
      const ready=g.available();
      if(!ready || (ready==='machine'&&(this.fx.shock>0)))return;
      const [x,y]=this.at(this.level[ready]);
      const v=y-(this.level.rings.includes(ready)?56:42)+Math.round(this.fx.lock*3);
      this.box(x-9,v-9,19,18,ink);this.box(x-8,v-8,17,16,white);
      for(let i=0;i<5;i++)this.box(x-4+i,v+8+i,9-2*i,1,white);
      if(this.touch){
        for(const s of [-1,1])for(const j of [-1,1])this.line(x,v+s*5,x+j*5,v,ink,2);
        this.box(x-1,v-1,3,3,ink);
      }else this.text('E',x,v,ink,2);
    }
  }
  Paradox.Sprites=Sprites;
})();


'use strict';
(() => {
  const {Sprites,ink,paper,ice,red,blue,mint,gold,tau}=Paradox;
  class Scenery extends Sprites {
    backdrop(inverse){
      const l=this.level,layer=document.createElement('canvas'),W=layer.width=l.width/2,H=layer.height=l.height/2;
      const c=this.c=layer.getContext('2d',{alpha:false});
      this.fans=[];this.lights=[];
      this.palette=inverse?Paradox.night:Paradox.sunset;
      let seed=7629;
      const n=this.rand=k=>Math.floor((seed=seed*16807%2147483647)/2147483647*k);
      this.box(0,0,W,H,ink);
      for(const r of l.rooms){
        const [x,y,w,h]=this.bounds(r);
        this.box(x,y,w,h,inverse?'#141c39':'#221d37');
        this.box(x,y,w,h,r.tint+'15');
        const glow=c.createLinearGradient(x,y,x,y+h);
        glow.addColorStop(0,r.tint+'26');glow.addColorStop(.52,r.tint+'04');glow.addColorStop(1,'#05081b90');
        this.box(x,y,w,h,glow);
        for(let j=0;j<h;j+=32)for(let i=0;i<w;i+=40){
          const X=i+x,Y=y+j;
          this.box(X,Y,40,1,'#080d2088');this.box(X,Y,1,32,'#08091888');
          this.box(X+1,Y+1,39,1,'#ffd7fa13');this.box(X+1,Y+2,1,30,'#ffd7fa0f');
          this.box(X+2,Y+2,38,30,n(2)?'#ffe1f009':'#08061913');
          this.box(X+3,Y+3,1,1,'#aba3c559');this.box(X+37,Y+29,1,1,'#aba3c559');
          for(let k=0;k<6;k++)this.box(X+4+n(31),Y+3+n(26),1+n(3),1,'#08071934');
          if(n(7)===0)for(let k=0;k<4;k++)this.box(X+27,Y+4+2*k,9,1,'#08081c90');
        }
        for(const a of [y+20,y+h-22]){
          this.box(x,a,w,3,ink);this.box(x,a+1,w,1,r.tint+'66');
          for(let j=x+24;j<x+w-20;j+=44){
            this.box(j,a-1,18,5,ink);this.box(j+1,a,16,2,r.tint);
            this.halo(j+9,a,30,r.tint,.32);
          }
        }
        for(let i=0;i<22;i++)this.box(x+n(w),y+n(h),2,1,'#fdfbd848');
      }
      for(const [X,Y,w,h,col] of [[43,266,1020,18,gold],[590,282,19,338,blue],[254,613,938,16,red],[125,107,990,16,ice],[241,386,16,243,gold],[1062,113,16,155,blue]]){
        this.box(X,Y,w,h,'#1010225a');
        for(const z of [0,1])this.box(X+(w<h?z*w:0),Y+(w<h?0:z*h),w<h?1:w,w<h?h:1,col+'68');
        for(let i=6;i<Math.max(w,h)-3;i+=19)this.box(X+(w<h?0:i),Y+(w<h?i:0),w<h?3:6,w<h?6:3,col+'83');
      }
      for(const [x,y,label,col] of [[208,403,'RECEPTION',gold],[327,245,'A >',gold],[568,317,'SUPPLY',ice],[715,243,'LAB >',ice],
        [952,326,'INVERSION',blue],[1010,194,'C  NORTH',ice],[665,88,'SECURITY',gold],[167,87,'OPTICS',ice],
        [233,536,'ARCHIVE',gold],[541,673,'MAGNET',ice],[868,674,'REACTOR',red],[1160,564,'07',red]]){
        this.text(label,x,y,col+'83',2);
      }
      this.windows(W,60);this.spill(540,60);
      this.box(0,55,W,5,ink);this.box(0,57,W,1,'#82759a');
      for(const b of l.walls.slice(1)){
        const [x,y,w,h]=this.bounds(b);
        this.box(x+3,y+6,w+1,h+1,'#0305107c');
        this.box(x+1,y+3,w,h,'#030510a0');
        if(b.x===1878||l.glass.includes(b)||l.racks.some(r=>b.x===r.x&&b.y===r.y))continue;
        this.wall(x,y,w,h);
      }
      for(const [i,b] of l.racks.entries()){
        const [x,y,w,h]=this.bounds(b);
        this.rack(x,y,w,h,[7,9,8,2,11,8,4,0,1,12,11,9,3,0,3,8,11,11,11,14,9,1,8,14,0,8,7,12][i]);
        if(i>=16&&i<=18){
          for(let k=0;k<17;k++){
            this.box(x+7+k*6,y+5,4,15,'#2d2545');this.box(x+8+k*6,y+6,1,7,k%4?gold:paper);
          }
        }
      }
      for(const d of l.glass)this.glassPanel(d);
      for(let j=0;j<2;j++){
        this.box(507,581+j*9,186,4,ink);this.box(507,582+j*9,186,1,ice);
        for(let i=0;i<20;i++)this.box(510+9*i,581+j*9,3,3,'#554f76');
      }
      for(let k=0;k<5;k++){
        this.box(211,106+k*4,87,2,'#0b1329');this.box(211,106+k*4,87,1,'#62f9ff66');
      }
      return layer;
    }
    glassPanel(b){
      const [x,y,w,h]=this.bounds(b);
      const c=this.c;c.save();c.translate(x,y);
      const len=Math.max(w,h);
      if(h>w){c.translate(w,0);c.rotate(Math.PI/2);}
      this.box(0,0,len,22,'#06182a');this.box(1,2,len-2,18,'#225374');
      this.box(1,3,len-2,4,'#4084a0');this.box(1,3,len-2,1,ice);
      for(let j=9;j<len-17;j+=32){
        this.line(j,18,j+9,4,'#70e1f86e',3);this.line(j+7,18,j+16,4,'#70e1f86e');
      }
      for(let i=0;i<=len;i+=Math.floor(len/3)){
        this.box(i-3,0,7,22,ink);this.box(i-2,1,4,18,'#4a5171');
        this.box(i-1,3,2,4,ice);this.box(i-1,18,2,2,ice);
      }
      this.box(0,20,len,1,'#51bfd7');this.halo(len/2,11,65,ice,.13);c.restore();
    }
    turbine(t){
      const x=995,y=620;
      this.oval(x,y,78,78,ink);
      for(const [r,col,w] of [[76,'#545470',3],[72,'#302b47',5],[65,red,2],[57,'#624256',4],[27,red,3]])this.ring(x,y,r,col,w);
      for(let i=0;i<24;i++){
        const a=tau*i/24;
        this.ring(x,y,71,i%3?ink:gold,6,a,a+.13);
        const b=a+t*.65;
        this.line(x+30*Math.cos(b),y+30*Math.sin(b),x+54*Math.cos(b+.38),y+54*Math.sin(b+.38),i%3?'#ae534a':'#ffa251',3);
      }
      this.oval(x,y,21,21,red);this.oval(x,y,15,15,gold);this.oval(x,y,11,11,paper);
      this.halo(x,y,120,red,.65+.12*Math.cos(t*2));
    }
  }
  Paradox.Scenery=Scenery;
})();

'use strict';
(() => {
  class Camera {
    constructor(level){this.level=level;this.x=this.y=0;}
    resize(w,h){
      const zoom=Math.max(1.38,w/544,h/364);
      this.w=Math.max(1,Math.round(w/zoom));
      this.h=Math.max(1,Math.round(h/zoom));
      this.jump=true;
    }
    follow(g,dt){
      const watching=g.mode==='watch';
      const p=watching?{x:502,y:350}:g.p;
      const k=this.jump?1:1-Math.exp(-dt*8.6);
      this.jump=false;
      for(const [key,span,limit] of [['x',this.w,this.level.width],['y',this.h,this.level.height]]){
        const target=Math.max(0,Math.min(limit/2-span,(p[key]-span)/2));
        const prop=key+'Float';
        this[prop]=(this[prop]||0)*(1-k)+target*k;
        this[key]=Math.round(this[prop]);
      }
    }
    visible(p,r=160){return p.x>=2*this.x-r&&p.x<=2*(this.x+this.w)+r&&p.y>=2*this.y-r&&p.y<=2*(this.y+this.h)+r;}
    point(x,y,b){return {x:2*(this.x+(x-b.left)*this.w/b.width),y:2*(this.y+(y-b.top)*this.h/b.height)};}
  }
  function map(canvas,g,mini=false){
    const l=g.level,c=canvas.getContext('2d'),scale=canvas.width/l.width;
    const rect=(x,y,w,h,col)=>{c.fillStyle=col;c.fillRect(x,y,w,h);};
    c.setTransform(scale,0,0,scale,0,0);
    rect(0,0,l.width,l.height,'#090d1d');
    const seen=p=>g.story.seen.includes(l.room(p)?.id);
    const compact=!mini&&canvas.clientWidth<600;
    const names=[];
    for(const id of g.story.seen){
      const r=l.rooms[id],here=g.room===r;
      rect(r.x+5,r.y+5,r.w-10,r.h-10,r.tint+(here?'4c':'20'));
      names.push([r,here]);
    }
    for(const b of l.racks)if(seen(b))rect(b.x,b.y,b.w,b.h,'#0c1128aa');
    if(!mini)for(const [r,here] of names){
      c.fillStyle=here?'#fff5dc':'#d9e3f2';c.textAlign='center';
      c.font=compact?'bold 88px monospace':'bold 54px monospace';
      c.fillText(r.name.toUpperCase(),r.x+r.w/2,r.y+(compact?104:80),r.w-50);
    }
    if(seen(l.turbine)){
      c.beginPath();c.arc(l.turbine.x,l.turbine.y,123,0,Math.PI*2);
      c.fillStyle='#ff59495c';c.fill();
    }
    for(const [x,y,w,h] of [[1532,164,136,132],[1424,898,112,44],[1112,898,176,44]]){
      if((x!==1112||g.state.broken)&&(seen({x:x-5,y:y-5})||seen({x:x+w+5,y:y+h+5})))rect(x,y,w,h,'#51ffcb77');
    }
    for(const [i,d] of l.doors.entries()){
      const a={x:d.x-5,y:d.y-5},b={x:d.x+d.w+5,y:d.y+d.h+5};
      if(seen(a)||seen(b))rect(d.x,d.y,d.w,d.h,g.state.doors[i]?'#51ffcb':'#f76b57');
    }
    for(const id of l.devices){
      const p=l[id];if(!seen(p))continue;
      if(l.rings.includes(id)){
        c.lineWidth=mini?29:16;
        for(let i=0;i<2;i++){
          c.beginPath();c.arc(p.x,p.y,51,Math.PI*(i-.5),Math.PI*(i+.5));c.strokeStyle=i?'#ff5949':'#4cbcff';c.stroke();
        }
      }else if(!mini)rect(p.x-18,p.y-18,36,36,'#ffcb71');
      if(!mini){
        c.font=compact?'bold 76px monospace':'bold 41px monospace';c.fillStyle='#ffe0a2';c.textAlign='center';
        const short={machine:'I',returnRing:'II',relay:'B',scanner:'A',reactor:'07',core:'Kran',record:'Log',note:'Log'};
        if(!compact||short[id])c.fillText(compact?short[id]:p.label,p.x,p.y+(compact?96:l.rings.includes(id)?87:62));
      }
    }
    c.beginPath();c.arc(g.p.x,g.p.y,mini?66:34,0,Math.PI*2);
    c.fillStyle='#fff';c.fill();c.strokeStyle=g.time.dir>0?'#ff5036':'#249aff';c.lineWidth=mini?25:14;c.stroke();
  }
  Object.assign(Paradox,{Camera,map});
})();

'use strict';
(() => {
  const {Scenery,red,blue,mint,paper,ice,gold,ink,HZ}=Paradox;
  const color=d=>d===1?red:blue;
  class Renderer extends Scenery {
    constructor(canvas,field,tape,level){
      super();
      Object.assign(this,{canvas,scene:canvas.parentElement,field,tape,level,layers:[],
        camera:new Paradox.Camera(level),fx:new Paradox.Feedback(),sky:0,fade:0,portrait:false});
    }
    resize(){
      const W=this.field.clientWidth,H=this.field.clientHeight;
      this.camera.resize(W,H);
      const width=this.canvas.width=this.width=this.camera.w;
      const height=this.canvas.height=this.height=this.camera.h;
      this.canvas.style.width=W+'px';this.canvas.style.height=H+'px';
      this.scaleX=W/width;this.scaleY=H/height;
      const dpr=Math.min(2,devicePixelRatio||1);
      this.tape.width=Math.round((this.tapeW=this.tape.clientWidth)*dpr);
      this.tape.height=Math.round((this.tapeH=this.tape.clientHeight)*dpr);
      this.day??=this.backdrop(false);this.night??=this.backdrop(true);
      this.c=this.canvas.getContext('2d',{alpha:false});
      this.c.imageSmoothingEnabled=false;
    }
    point(x,y){return this.camera.point(x,y,this.canvas.getBoundingClientRect());}
        runner(track,game,slot,id) {
      const time=game.time;
      const tick=time.now-(track.at(time.now-time.dir)?this.lag*time.dir:0);
      const m=Paradox.runnerMotion(time,track,tick,this.portrait,this.fx.reduce.matches);
      let layer=this.layers[slot];
      if(!layer){
        const sprite=document.createElement('canvas');
        sprite.width=sprite.height=96;
        sprite.className='runner';
        sprite.setAttribute('aria-hidden','true');
        this.scene.appendChild(sprite);
        layer=this.layers[slot]={sprite,context:sprite.getContext('2d')};
      }
      const {sprite,context}=layer;
      const left=(this.portrait?this.level.height-m.p.y:m.p.x)*.5-48-this.camera.x;
      const top=(this.portrait?m.p.x:m.p.y)*.5+this.sky-48-this.camera.y;
      sprite.hidden=false;
      sprite.style.width=(96*this.scaleX)+'px';
      sprite.style.height=(96*this.scaleY)+'px';
      sprite.style.transform='translate3d('+left*this.scaleX+'px,'+top*this.scaleY+'px,0)';
      const lab=this.c,[x,y]=this.at(m.p);
      this.c=context;
      context.setTransform(1,0,0,1,48-x,48-y);
      context.clearRect(x-48,y-48,96,96);
      this.actor(track,m,tick,game,id);
      this.c=lab;
    }

    devices(g,t){
      const l=this.level,see=p=>this.camera.visible(p);
      const live={desk:g.link.epoch!==null,relay:g.link.armed!==null,
        scanner:g.link.complete,archive:g.story.archive,reactor:g.story.done,core:g.state.fixed};
      for(const id of l.devices){
        const p=l[id];if(!see(p))continue;
        const [x,y]=this.at(p);
        if(l.rings.includes(id)){
          this.portal(g,t,id);
          this.box(x-13,y+27,27,13,ink);
          this.text(id==='machine'?'I':'II',x,y+34,paper);continue;
        }
        if(id==='scanner'||id==='core'){
          this.oval(x,y,21,14,ink);
          this.ring(x,y,19,live[id]?mint:id==='core'?blue:gold,2,0,Math.PI*2,.68);
          this.text(id==='scanner'?'A':'07',x,y,paper);
          if(id==='scanner'&&g.mode==='scan'){
            this.halo(x-25,y,76,ice,.35);this.box(259,95,2,40,ice);
          }
        }else{
          this.terminal(g,id,live[id]);
          const label={desk:'LOG 01',relay:'B',note:'LOG 02',record:'LOG 03',archive:'ARCHIV',reactor:'07'}[id];
          this.box(x-23,y+14,46,12,ink);
          this.text(label,x,y+20,live[id]?mint:gold);
        }
      }
      if(see(g.state.cell))this.pickup(g,-t);
      if(this.camera.visible(l.turbine,190))this.turbine(t);
      if(this.camera.visible({x:1200,y:920},210)){
        if(!g.state.broken)this.glassPanel(l.pane);
        else for(let i=0;i<36;i++){
          const x=557+i*37%86,y=448+i*13%27;
          this.line(x,y,x+i%4,y-2,i%3?'#3f7b99':ice);
        }
      }
      l.doors.forEach((d,i)=>{if(see(d))this.door(g,i,t);});
    }
    draw(g,dt,lag=0){
      const c=this.c,cam=this.camera,time=g.time,t=time.seconds,reduce=this.fx.reduce.matches;
      this.lag=Math.min(1,lag);
      cam.follow(g,reduce?1:dt);
      const kick=reduce?0:this.fx.shock**4,danger=reduce?0:g.contacts.danger;
      const shift=danger*danger*Math.sin(time.steps*1.72)*3;
      this.scene.style.transform=kick>.001||danger?'translateX('+shift+'px) scale('+(1+.036*kick)+')':'';
      const goal=time.dir<0?1:0;
      this.fade+=Math.sign(goal-this.fade)*Math.min(Math.abs(goal-this.fade),dt*2.7);
      c.setTransform(1,0,0,1,-cam.x,-cam.y);
      const paint=layer=>c.drawImage(layer,cam.x,cam.y,cam.w,cam.h,cam.x,cam.y,cam.w,cam.h);
      if(this.fade<1)paint(this.day);
      if(this.fade>0){c.globalAlpha=this.fade;paint(this.night);c.globalAlpha=1;}
      const anim=reduce?0:t;
      this.activity(anim);
      for(let i=0;i<165;i++){
        const x=i*83.3%1320+Math.cos(anim+i)*2,y=((i*33.1-anim*(3+i%5))%800+800)%800;
        if(!cam.visible({x:x*2,y:y*2},2))continue;
        c.globalAlpha=.31+.23*Math.cos(anim+i);this.box(x,y,1,1,i%3?paper:color(time.dir));
      }
      c.globalAlpha=1;this.devices(g,anim);
      // The privacy glass is transparent only for the logged scan. Outside
      // that interval, any approach to the scanner remains unobserved.
      const age=g.link.epoch===null?0:time.now-g.link.epoch;
      const shutter=g.p.y>=362&&cam.y<160;
      if(shutter&&cam.x<390){
        const f=Math.min(1,Math.max(0,(age-104)/16),Math.max(0,(256-age)/16));
        c.save();c.globalAlpha=1-f;
        this.box(18,60,371,99,'#0c1731f0');
        for(let i=61;i<158;i+=5){
          this.box(18,i,371,1,'#36516b');this.box(18,i+1,371,1,'#1b2b47');
        }
        for(let i=20;i<389;i+=74){
          this.box(i,60,4,99,ink);this.box(i+1,60,1,99,'#476080');
        }
        this.box(211,98,90,20,ink);this.text('OPTICS  :  07',256,108,ice);
        c.restore();
        if(f>0)this.halo(259,109,66,ice,.13*f);
      }
      this.drawTrail(g);
      let slot=0;
      for(const {track,pose} of g.state.echoes){
        if(shutter&&pose.y<318&&pose.x<778&&(age<120||age>240))continue;
        if(cam.visible(pose))this.runner(track,g,slot++,track.id);
      }
      this.runner(time.active,g,slot++);
      for(;slot<this.layers.length;slot++)this.layers[slot].sprite.hidden=true;
      this.fx.draw(this,g);
      if(this.suggestAction)this.prompt(g);
      if(g.contacts.danger)this.interference(g);
      this.timeline(g);
    }
    drawTrail(g){
      const id=this.destination;
      if(!id||g.mode||g.available()===id)return;
      this.trail??=new Paradox.Trail();
      const path=this.trail.path(g,id),pulse=this.fx.reduce.matches?0:Math.floor(g.time.steps/10);
      for(const [i,p] of path.entries()){
        if(!this.camera.visible(p,10)||Math.hypot(p.x-g.p.x,p.y-g.p.y)<28)continue;
        const [x,y]=this.at(p),hot=(i-pulse)%5===0;
        this.box(x-2,y-2,5,5,'#291729');this.box(x-1,y-1,3,3,hot?paper:gold);
        if(hot)this.halo(x,y,9,gold,.4);
      }
      const p=g.level[id];
      if(!this.camera.visible(p))return;
      const [x,y]=this.at(p),d=g.level.rings.includes(id)?40:24;
      for(const u of [-1,1])for(const v of [-1,1]){
        this.box(x+u*d,y+v*d,-u*7,-v*2,gold);
        this.box(x+u*d,y+v*d,-u*2,-v*7,gold);
      }
    }
    interference(g){
      const {danger:d,closest}=g.contacts, c=this.c;
      const violet='#c783ff',t=this.fx.reduce.matches?0:g.time.steps;
      const pulse=.5+.5*Math.sin(t*(.13+.16*d));
      const other=g.state.echoes.find(v=>v.track.id===closest);
      c.save();
      for(const pose of [g.p,other?.pose]){
        if(!pose)continue;
        const [x,y]=this.at(pose);
        c.globalAlpha=.35+.6*d;
        this.ring(x,y-5,16+3*pulse,violet,d>.6?2:1,0,Math.PI*2,1.1);
        this.halo(x,y,38,violet,d*.48);
      }
      if(!this.fx.reduce.matches){
        c.globalAlpha=d*.53;
        for(let i=0;i<Math.floor(d*10);i++){
          const y=(i*53+t*7)%this.height;
          c.setTransform(1,0,0,1,0,0);c.drawImage(this.canvas,0,y,this.width,2,Math.round(d*8*(i%2?1:-1)),y,this.width,2);
          this.box((t*37+i*173)%this.width,y,14+i*4,1,violet);
        }
      }
      c.restore();
    }
    timeline(g) {
      const time=g.time;
      const c=this.tape.getContext('2d'), w=this.tapeW,h=this.tapeH;
      if(!w||!h)return;
      c.setTransform(this.tape.width/w,0,0,this.tape.height/h,0,0);
      c.clearRect(0,0,w,h);
      const y=Math.floor(h*.55), col=color(time.dir);
      const span=Math.max(12,(Math.max(time.max,g.future?.start||0)-time.min)/HZ+4),start=Math.min(-2,time.min/HZ-2);
      const pos=t=>((t/HZ-start)/span)*(w-8)+4;
      const tick=Math.pow(2,Math.ceil(Math.log2(50*span/w)));
      c.fillStyle='#414f61';c.fillRect(0,y,w,1);
      for(let i=Math.ceil(start/tick*5);i<=(start+span)/tick*5;i++){
        const x=Math.floor(pos(i*tick*HZ/5));
        c.fillStyle=i%5?'#38485a':'#748699';c.fillRect(x,y+3,1,i%5?4:8);
      }
      if(g.link.epoch!==null){for(const key of ["A","B"]){const x=pos(g.link[key]);c.fillStyle=g.link.actual[key]!==undefined?mint:"#ffcb59";c.fillRect(x,1,2,h-3);c.font="bold 11px monospace";c.fillText(key,x+3,10);}}
      for(const track of [...time.copies,time.active]){
        const a=pos(track.start), b=pos(track.end);
        c.fillStyle=color(track.dir);
        c.fillRect(a,y+(track.dir===1?-3:0),b-a,3);
      }
      for(const e of time.turns){
        const x=pos(e.time);
        c.save(); c.translate(x,y); c.rotate(Math.PI/4);c.fillStyle=paper;c.fillRect(-4,-4,8,8);c.restore();
      }
      const x=pos(time.now);
      if(g.contacts.danger){c.fillStyle='#be75ff';c.fillRect(x-6,0,12,h);}
      c.fillStyle=col;c.fillRect(x-1,2,2,h-4);
      c.beginPath();c.moveTo(x,1);c.lineTo(x+9*time.dir,5);c.lineTo(x,9);c.fill();
    }
  }
  Paradox.Renderer=Renderer;
})();



'use strict';
(() => {
  // A low-resolution, two-sided landscape painted in integer pixels.
  // Distances are measured upwards from the bridge in both copies.
  const ink='#070911', tau=2*Math.PI;
  const palettes=[
    ['#111023','#2f192e','#682339','#ca3844','#ff904f',
     '#fa3c38','#ff6842','#ffad58','#ffe69c','#ff493e',
     '#b53a44','#69233c','#321a31','#171324'],
    ['#0b1124','#13244c','#1d4b8a','#2289d8','#56d6fe',
     '#0872f2','#1b9fff','#43d2ff','#afffff','#32bcff',
     '#1b68b4','#17396a','#112344','#0d1729']
  ];
  const make=()=>document.createElement('canvas');
  function mix(a,b,x) {
    const k=Math.max(0,Math.min(x,1));
    return 'rgb('+[1,3,5].map(i=>Math.round(parseInt(a.slice(i,i+2),16)*(1-k)+parseInt(b.slice(i,i+2),16)*k)).join(',')+')';
  }
  function ramp(cols,v) {
    const t=Math.max(0,Math.min(.99999,v))*(cols.length-1);
    return mix(cols[Math.floor(t)],cols[Math.floor(t)+1],t%1);
  }
  function brush(ctx) {
    return (x,y,w,h,fill)=>{
      ctx.fillStyle=fill;
      ctx.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h));
    };
  }
  function random(seed) {
    return ()=>((seed=seed*16807%2147483647)/2147483647);
  }
  // The solitary observer on the span, facing the other way across the seam.
  const sprite=[
    '       +++++    ',
    '      +#####+   ',
    '     +#####@@+  ',
    '     ######***  ',
    '     ########+  ',
    '      #######   ',
    '     ********   ',
    '    *########+  ',
    '  @@##@######+  ',
    '  +###@######+  ',
    '  +###@######+  ',
    '  ####@###+##+  ',
    '  #######@###   ',
    '  ######@####   ',
    '  ######@####   ',
    '   ####@@####   ',
    '    ###@#####+  ',
    '    #######@#+  ',
    '   ###### #@#+  ',
    '   ###### ####  ',
    '    ###@#####+  ',
    '    #### ####+  ',
    '    ####  ###+  ',
    '   +###   ####  ',
    '   ####    ###+ ',
    '   ###     ###+ ',
    '  +###     ###  ',
    '  ###      ###  ',
    '  ###       ##+ ',
    '  ###       ### ',
    '  ####      ####',
    ' ######     ####'
  ];
  class Artwork {
    constructor(canvas) {
      this.canvas=canvas;
      this.plates=[make(),make()];
      this.last=-1;
    }
    resize() {
      const w=this.canvas.clientWidth, h=this.canvas.clientHeight;
      if(!w||!h)return;
      const portrait=innerWidth<=innerHeight;
      const px=Math.min(w/(portrait?307:620),h/354);
      this.w=this.canvas.width=Math.round(w/px);
      this.h=this.canvas.height=Math.round(h/px);
      this.x=Math.round(this.w*(portrait?.50:.722));
      this.y=Math.round(this.h*.5);
      this.radius=portrait?117:Math.min(149,Math.round(this.w*.197));
      this.eyes=[];
      this.plates.forEach((canvas,i)=>{
        canvas.width=this.w;
        canvas.height=Math.ceil(this.h/2)+1;
        const c=canvas.getContext('2d');
        c.translate(this.x,canvas.height);c.scale(1,-1);
        this.paint(c,i);
      });
      this.last=-1;
      this.draw(0);
    }
    paint(c,side) {
      const rand=random(324+side*7), n=k=>Math.floor(rand()*k);
      const p=palettes[side], R=this.radius;
      const box=brush(c);
      const H=c.canvas.height, W=this.w;
      // Backlit horizon and a stepped, dithered solar disc.
      for(let y=0;y<H;y++){
        const depth=Math.max(0,1-y/(R*1.48));
        const sky=ramp([ink,p[0],p[1],p[2],p[3],p[4]],depth**1.8);
        box(-this.x,y,W,1,sky);
        if(y>=R)continue;
        const u=Math.round(Math.sqrt(R*R-y*y));
        const f=(R-y)/R;
        const cols=p.slice(5,9);
        const tone=ramp(cols,Math.floor(f*24)/24);
        box(-u,y,2*u,1,tone);
        const next=ramp(cols,(Math.floor(f*24)+1)/24);
        if((f*24)%1>.6)for(let x=-u+(y%2);x<u;x+=2)box(x,y,1,1,next);
      }
      for(let i=0;i<320;i++) {
        const x=n(600)-300, y=n(H);
        if(x*x+y*y<(R+7)**2)continue;
        box(x,y,1,1,[p[3],p[2],'#dfa9a377','#d4e4ff99'][n(4)]);
        if(i%27===0){box(x-1,y,3,1,p[3]);box(x,y-2,1,5,p[3]);box(x,y,1,1,'#fff6dd');}
      }
      // Narrow windswept cloud bands running in from the two edges.
      for(const sign of [-1,1]) {
        c.save();c.scale(sign,1);
        for(let j=0;j<13;j++){
          const x=22+n(111), y=36+n(94), size=1+n(5);
          const shade=y>111?p[1]:p[2];
          c.globalAlpha=.4+rand()*.45;
          box(x,y,40+n(120),1,shade);
          for(let k=0;k<15;k++){
            const start=x+6+n(110);
            box(start,y+n(size),8+n(55),1+n(size),shade);
          }
          box(x-12,y-2,7+n(21),1,p[4]);
        }
        c.restore();
      }
      // Three atmospheric silhouettes, with roofs, maintenance masts and lit windows.
      for(let layer=0;layer<3;layer++) {
        const col=p[10+layer];
        for(let x=-255;x<270;){
          const width=3+n(10+layer*7);
          const edge=Math.min(1,Math.abs(x+width/2)/127);
          const y=Math.round((8+edge**1.5*(44+n(38)))*(1-layer*.22))+n(9);
          if(Math.abs(x+width/2)<25 && layer===2){x+=width;continue;}
          box(x,0,width,y,col);
          if(n(4))box(x+1,y,width-2,n(5),col);
          if(n(3)===0)box(x+width-2,y,1,4+n(19),col);
          for(let j=1;j<y-3;j+=3)for(let k=2;k<width-1;k+=3)
            if(n(7)<2)box(x+k,j,n(2)+1,1,p[3]);
          if(n(2))box(x,y-3,1,2,p[8]);
          x+=width+n(3);
        }
      }
      const cable=(x1,y1,x2,y2,slack,col)=>{
        for(let x=x1;x<x2;x++){
          const t=(x-x1)/(x2-x1);
          const y=y1+(y2-y1)*t-slack*4*t*(1-t);
          box(x,y,1,1,col);
        }
      };
      for(const sign of [-1,1]){
        c.save();c.scale(sign,1);
        // Finer details on the nearer rooftops.
        for(const [x,y,w] of [[82,29,17],[99,50,24],[117,90,25],[141,65,21],[172,144,36],[200,76,51]]) {
          const top=y+n(10)+(sign>0?7:0);
          box(x,0,w,top,p[13]);box(x+4,top,w-8,5,p[13]);
          box(x,1,1,top-1,p[11]);
          for(let k=0;k<w;k+=5)box(x+k,1,2,top-4,ink);
          for(let k=3;k<top;k+=5)if(n(5)<3)box(x+2,k,2+n(5),1,p[3]);
          for(let k=0;k<3;k++){
            const X=x+3+n(w-4), Y=top+7+n(19);
            box(X,top,1,Y-top,p[13]);
            box(X,Y,1,1,p[9]);
          }
          box(x-1,top-4,w+2,2,ink);
        }
        cable(85,36,151,108,20,p[13]);
        cable(86,37,151,113,16,p[13]);
        // Towers framing the opening. The overlap changes on the inverse side.
        const pier=132+(sign>0?4:-6);
        for(const [x,y,w] of [[pier,88,26],[pier+22,155,28],[pier+46,134,48],[pier+85,H,80]]) {
          box(x,0,w,y,ink);
          box(x-2,y-2,w+4,3,ink);
          box(x+1,y+1,w-4,3,ink);
          box(x+4,y+2,7,9,ink);
          box(x+4,y+7,1,30,ink);
          box(x-2,y+21,13,1,ink);
          box(x+1,y+17,10,1,ink);
          box(x+1,0,1,y-3,p[12]);
          for(let j=6;j<y-12;j+=15) {
            box(x-2,j,w+2,1,p[13]);
            for(let k=3;k<w-2;k+=3)if(n(4)===1)box(x+k,j+3,1,n(5)+1,p[n(2)?3:12]);
          }
          this.eyes.push({x:sign*(x+4),y:y+37,side});
          box(x+4,y+37,1,1,p[9]);
        }
        for(const [x,y] of [[64,27],[106,63],[156,118]]) {
          box(x,0,2,y,ink);
          box(x-4,y-5,10,1,ink);box(x-3,y-8,9,1,ink);
          box(x+1,y,1,1,p[8]);
          for(const j of [4,7])cable(x,y-j,x+53,y+35-j,j+5,ink);
        }
        for(let i=0;i<62;i++) {
          const x=42+n(130), y=n(15)+(x-42)*.08;
          box(x,0,3+n(7),y,ink);
        }
        for(let j=0;j<7;j++){
          const h=10+n(3);
          box(32+j*5,5,1,h-4,ink);box(32,10,35,1,ink);
        }
        c.restore();
      }
      // Silhouette contrast on the skyline, just below the scarf.
      const mist=c.createRadialGradient(0,5,0,0,5,58);
      mist.addColorStop(0,p[7]+'be');mist.addColorStop(1,p[7]+'00');
      box(-58,0,116,65,mist);
      // The seam shared by both walkers.
      box(-this.x,0,W,5,ink);
      box(-118,4,236,1,p[12]);box(-57,4,114,1,ink);
      for(let x=-200;x<200;x+=17){
        box(x,1,8,1,p[12]);box(x,2,3,1,p[13]);
        if(Math.abs(x)>46)box(x,4,3,1,p[8]);
      }
      // A printed grain and a soft falloff into the menu's negative space.
      c.globalAlpha=.072;
      for(let i=0;i<12000;i++)box(n(430)-215,n(H),1,1,n(2)?ink:'#ffefe0');
      c.globalAlpha=1;
      const left=c.createLinearGradient(-271,0,-103,0);
      left.addColorStop(0,ink);left.addColorStop(.43,ink+'dc');left.addColorStop(1,ink+'00');
      box(-this.x,0,this.x,H,left);
    }

    observer(c,side,t) {
      const p=palettes[side], box=brush(c);
      c.save();
      c.scale(side?-1:1,1);
      c.translate(-11,5);
      const wind=side?-t:t;
      for(let x=0;x<37;x++){
        const f=x/37;
        const y=25+f*(3+3*Math.sin(wind*4-f*6)+1.4*Math.cos(wind*6-f*14));
        box(-x-3,y,1,1,p[10]);box(-x-3,y+1,1,f>.8?1:2,p[5]);
        if(x<24)box(-x-3,24+f*3*Math.sin(wind*5-f*8),1,1,p[9]);
      }
      sprite.forEach((row,i)=>{
        for(let x=0;x<row.length;x++){
          const col=({'#':ink,'@':p[12],'+':p[10],'*':i<5?'#fffbd9':p[5]})[row[x]];
          if(col)box(x-8,31-i,1,1,col);
        }
      });
      box(4,28,2,1,p[9]);box(-2,31,5,1,p[8]);box(-3,30,1,1,p[8]);
      c.restore();
    }
    draw(t) {
      if(this.last===Math.floor(t*24))return;
      this.last=Math.floor(t*24);
      const c=this.canvas.getContext('2d'),box=brush(c);
      c.imageSmoothingEnabled=false;
      for(let i=0;i<2;i++) {
        const p=palettes[i],plate=this.plates[i];
        c.save();c.translate(this.x,this.y);c.scale(1,i?1:-1);
        c.save();c.scale(1,-1);c.drawImage(plate,-this.x,-plate.height);c.restore();
        this.observer(c,i,t);
        for(const e of this.eyes)if(e.side===i&&Math.cos(t*2.7+e.x)>.6){
          box(e.x-1,e.y,3,1,p[3]);box(e.x,e.y-1,1,3,p[3]);box(e.x,e.y,1,1,'#fffae7');
        }
        for(let j=0;j<68;j++){
          const x=((j*123.8+t*4)%398)-199;
          const y=6+(j*33.5+t*(j%3+2))%(plate.height-6);
          c.globalAlpha=.5+.4*Math.sin(j+t*2);
          box(x,y,1,1,j%2?p[9]:p[8]);
        }
        c.globalAlpha=1;
        const lead=(t*54)%310-156;
        c.save();c.scale(i?-1:1,1);
        box(lead-9,1,9,1,p[2]);box(lead-4,1,4,1,p[9]);box(lead,1,1,1,p[8]);
        c.restore();c.restore();
      }
    }
  }
  Paradox.Artwork=Artwork;
})();

'use strict';
(() => {
  const {World,Renderer,Controls,lab,HZ}=Paradox;
  const $=s=>document.querySelector(s);
  const on=(id,fn)=>$('#'+id).addEventListener('click',fn);
  const setText=(el,str)=>{ if(el.textContent!==str)el.textContent=str; };
  const pad=n=>String(n).padStart(2,'0');
  function clock(t) {
    const n=Math.floor(Math.abs(t)*100/HZ);
    return (t<0?'−':'')+pad(Math.floor(n/6000))+':'+pad(Math.floor(n/100)%60)+'.'+pad(n%100);
  }
  let mode='home', game, previous=performance.now(), accumulator=0, fps=60;
  let touch=matchMedia('(pointer:coarse)').matches || navigator.maxTouchPoints>0;
  let debug=location.hash==='#debug';
  const world=$('#world'), area=$('#lab'), dialog=$('#overlay'), home=$('#home');
  const view=new Renderer(world,$('#field'),$('#line'),lab);
  const root=document.documentElement;
  const fullscreen=!!(document.fullscreenEnabled||document.webkitFullscreenEnabled);
  const playing=()=>mode==='play';
  const input=new Controls(world,$('#stick'),$('#use'),{
    playing,command,
    worldPoint:(x,y)=>view.point(x,y),
    onDevice:point=>{
      const id=game.available();
      return id && Paradox.near(point,lab[id]);
    },
    touch:()=>{if(!touch){touch=true;resize();}}
  });
  const artwork=new Paradox.Artwork($('#dust'));
  const reduced=matchMedia("(prefers-reduced-motion: reduce)");
  on('full',async()=>{
    try {
      if(document.fullscreenElement||document.webkitFullscreenElement) {
        await (document.exitFullscreen||document.webkitExitFullscreen).call(document);
      } else await (root.requestFullscreen||root.webkitRequestFullscreen).call(root);
    } catch { $('#full').hidden=true; }
  });
  const change=()=>{
    const active=document.fullscreenElement||document.webkitFullscreenElement;
    $('#full use').setAttribute('href',active?'#shrink':'#fullIcon');
    $('#full').title=active?'Vollbild beenden':'Vollbild';
    $('#full').setAttribute('aria-label',$('#full').title);
  };
  document.addEventListener('fullscreenchange',change);
  document.addEventListener('webkitfullscreenchange',change);
  window.addEventListener('resize',resize);
  function suspend(){if(playing())show('pause');}
  document.addEventListener('visibilitychange',()=>{if(document.hidden)suspend();});
  window.addEventListener('blur',suspend);
  function press(button) {
    if(!button||reduced.matches)return;
    button.classList.add('pressed');
    setTimeout(()=>button.classList.remove('pressed'),130);
    if(button.classList.contains('toggle'))return;
    const rect=button.getBoundingClientRect();
    for(let i=0;i<8;i++){
      const bit=document.createElement('i'),side=i%2?1:-1;
      bit.className='ui-bit';
      bit.setAttribute('aria-hidden','true');
      bit.style.left=(side<0?rect.left+6:rect.right-6)+'px';
      bit.style.top=(rect.top+rect.height*(.2+.18*Math.floor(i/2)))+'px';
      bit.style.setProperty('--color',i%3===0?'#fff5da':side===1?'#48bcff':'#ff6458');
      bit.style.setProperty('--size',(3+i%3)+'px');
      bit.style.setProperty('--x',side*(12+i%5*7)+'px');
      bit.style.setProperty('--y',(-29+Math.floor(i/2)*15)+'px');
      document.body.appendChild(bit);
      setTimeout(()=>bit.remove(),460);
    }
  }
  document.addEventListener('pointerdown',e=>{if(e.button===0)press(e.target.closest('button'));},true);
  document.addEventListener('click',e=>{if(e.detail===0)press(e.target.closest('button'));},true);
  window.addEventListener('keydown',e=>{
    if(playing()&&!e.repeat && !e.altKey&&!e.ctrlKey&&!e.metaKey){
      if(e.code==='KeyE'&&touch)press(use);
      if(e.code==='KeyR')press($('#mini'));
    }
  },true);
  const audio=new Paradox.Sound(),store=new Paradox.Storage();
  let guided='';
  const use=$('#use'),log=$('#debug');
  let saved=null,safe,writing=false,queued=null,available=false,lastSave=0,storageProblem=false;
  async function flush(){
    if(writing)return;
    writing=true;
    while(queued){
      const data=queued;queued=null;
      try{await store.write(data);storageProblem=false;}catch{storageProblem=true;}
    }
    writing=false;
  }
  function save(){
    if(!game||game.failure)return;
    lastSave=game.time.steps;safe=game.safe;
    saved=queued={version:3,current:game.snapshot(),safe};
    flush();
  }
  function start(data){
    game=new World(data?.current);
    guided=Paradox.target(game)==='desk'?'desk':'';
    if(data)game.safe=data.safe;
    view.fx.reset(game);view.fade=game.time.dir<0?1:0;
    show('play');save();
  }
  function reset(){
    start({current:game.safe,safe:game.safe});
  }
  function resize(){
    document.body.classList.toggle('touching',touch);
    area.classList.toggle('touch',touch);
    view.touch=touch;input.reset();
    if(!area.hidden){view.resize();render(0);}
    else {artwork.resize();artwork.draw(performance.now()/1000);}
  }
  function settings(){
    for(const [id,on] of [['audio',audio.enabled],['diagnostics',debug]]){
      $('#'+id).setAttribute('aria-checked',String(on));
      setText($('#'+id+' span'),on?'An':'Aus');
    }
  }
  function show(next){
    if(playing()&&next!=='play')save();
    mode=next;input.reset();accumulator=0;
    document.activeElement?.blur();
    home.hidden=!['home','help','confirm'].includes(next);
    area.hidden=!home.hidden;
    $('#full').hidden=next!=='home'||!fullscreen;
    dialog.hidden=playing()||next==='home';
    home.inert=area.inert=!dialog.hidden;
    $('#continue').disabled=!saved;
    $('#play').disabled=!available;
    setText($('#continue b'),saved?'0'+saved.current.story.chapter:'');
    if(!dialog.hidden){
      const info=next==='help'||next==='guide',lost=next==='lost',map=next==='map',confirm=next==='confirm';
      const briefing=next==='brief';
      dialog.classList.toggle('briefing',briefing);
      $('#brief').hidden=!briefing;
      $('#showWay').hidden=true;
      dialog.classList.toggle('lost',lost);
      dialog.classList.toggle('annihilation',lost&&game.failure.kind==='collision');
      dialog.classList.toggle('info',info);
      dialog.classList.toggle('mapping',map);
      $('#dismiss').hidden=lost;
      $('#guide').hidden=!info;$('#failure').hidden=!lost;$('#atlas').hidden=!map;
      if(lost)setText($('#failure p'),game.failure.reason);
      const n=game?.story.chapter||1;
      setText($('#chapter'),home.hidden?'Kapitel 0'+n:'PARADOX');
      setText($('#titleName'),home.hidden?Paradox.chapters[n-1]:'One Timeline');
      setText($('#heading'),info?'Einstellungen':map?'Anlage 07':confirm?'Neu beginnen?':lost?
        game.failure.kind==='collision'?'Selbstkontakt':'Zeitparadox':'Pause');
      $('#resume').hidden=lost||map||confirm;
      setText($('#resume span'),info?'Zurück':'Fortsetzen');
      if(briefing){
        const h=Paradox.guidance(game,touch);
        setText($('#heading'),h.task);
        setText($('#recap'),h.why);
        setText($('#routeInfo'),game.mode?h.next:h.how);
        setText($('#showWay span'),guided===h.id?'Weg ausblenden':'Weg zeigen');
        $('#showWay').hidden=!h.id||!!game.mode||game.available()===h.id;
        setText($('#resume span'),'Weiterspielen');
      }
      $('#confirm').hidden=!confirm;
      for(const id of ['audio','diagnostics'])$('#'+id).hidden=!info;
      $('#again').hidden=$('#menu').hidden=!lost&&next!=='pause';
      $('#instructions').hidden=next!=='pause';
      setText($('#status'),confirm?'Dein bisheriger Spielstand wird ersetzt.':storageProblem?'Lokales Speichern ist blockiert. Der Spielstand bleibt nur in diesem Tab.':
        next==='pause'?'Persönliche Zeit · '+clock(game.time.steps):'');
      if(map){
        Paradox.map($('#atlas canvas'),game);
        setText($('#atlas p'),Paradox.guidance(game,touch).next+' · '+game.story.seen.length+' / 9 Bereiche');
        $('#atlas ol').replaceChildren(...game.story.log.slice(-4).reverse().map(msg=>{
          const el=document.createElement('li');el.textContent=msg;return el;
        }));
      }
      settings();
    }
    resize();previous=performance.now();
  }
  function back(){
    if(mode==='lost')return reset();
    show(mode==='help'||mode==='confirm'?'home':mode==='guide'?'pause':'play');
  }
  function command(code,target){
    if(code==='KeyH'&&(playing()||mode==='brief'))show(playing()?'brief':'play');
    else if(code==='KeyM'&&(playing()||mode==='map'))show(playing()?'map':'play');
    else if(code==='KeyR'&&game&&['play','pause','lost'].includes(mode))reset();
    else if(code==='F3'){debug=!debug;settings();}
    else if(code==='Escape'&&mode!=='home')playing()?show('pause'):back();
    else if(code==='Enter'&&target.tagName!=='BUTTON'&&mode!=='confirm'&&!playing()){
      if(mode==='home'){if(available)start(saved);}else back();
    }else return false;
    return true;
  }
  on('help',()=>show('help'));on('play',()=>saved?show('confirm'):start());
  on('confirm',()=>start());on('continue',()=>start(saved));on('pause',()=>show('pause'));
  on('mini',()=>show('map'));on('menu',()=>show('home'));on('again',reset);
  on('assist',()=>show('brief'));
  on('showWay',()=>{
    const id=Paradox.target(game);
    guided=guided===id?'':id;
    show('play');
  });
  on('dismiss',back);on('resume',back);on('instructions',()=>show('guide'));
  on('diagnostics',()=>{debug=!debug;settings();});on('audio',()=>{audio.toggle();settings();});
  for(const name of ['pointerdown','keydown'])window.addEventListener(name,()=>audio.unlock(),true);
  window.addEventListener('pagehide',suspend);
  function render(dt){
    const t=game.time,a=game.link,s=game.story,device=game.available();
    area.classList.toggle('reverse',t.dir===-1);
    area.classList.toggle('unstable',game.contacts.danger>.42);
    setText($('#levelName'),game.room.name);setText($('#number'),'0'+s.chapter);
    setText($('#direction'),t.dir===1?'Vorwärts':'Invertiert');
    setText($('#copies'),String(t.copies.length));setText($('#time'),clock(t.now));
    const badge=$('#obligation');
    badge.hidden=t.copies.length!==1||a.locked!==null;
    const left=Math.max(0,Math.ceil((t.now-(a.armed===null?a.B:a.epoch+262))/60));
    badge.classList.toggle('urgent',left<=6);
    setText(badge,(a.armed===null?'B':'A')+' · '+left+' s');
    const banner=$('#banner');
    banner.hidden=t.steps>=s.bannerUntil||game.mode==='watch';
    if(!banner.hidden)setText(banner,'0'+s.chapter+'  /  '+Paradox.chapters[s.chapter-1]);
    const h=Paradox.guidance(game,touch);
    if(guided!==h.id)guided='';
    view.destination=guided;
    view.suggestAction=device===h.id||device==='record'||device==='note'||s.done;
    setText($('#prompt span'),h.next);
    setText($('#prompt small'),h.detail);
    const suggested=view.suggestAction?device:'';
    if(use.dataset.device!==suggested){
      use.dataset.device=suggested;
      const ring=lab.rings.includes(suggested);
      use.classList.toggle('ready',!!suggested);
      $('#use use').setAttribute('href',ring?'#hourglass':suggested?'#power':'#target');
      setText($('#use span'),'Aktion');
    }
    view.draw(game,dt,Math.max(0,1-accumulator*HZ));
    if(!dt||!view.mapStep||Math.abs(t.steps-view.mapStep)>=4){
      Paradox.map($('#mini canvas'),game,true);view.mapStep=t.steps;
    }
    log.hidden=!debug;
    if(debug)setText(log,[Math.round(fps)+' FPS · '+Math.round(game.p.x)+' / '+Math.round(game.p.y),
      'Welt '+t.now+' · Person '+t.steps+' · Spuren '+t.copies.length,
      'A '+(a.actual.A??'–')+' · B '+(a.actual.B??'–')+' · Kran '+(a.print??'–'),
      'Kontakt '+game.contacts.distance.toFixed(1)+' · '+game.mode].join('\n'));
  }
  function frame(now){
    const elapsed=Math.max(0,(now-previous)/1000);previous=now;
    if(elapsed>0)fps+=(1/elapsed-fps)*.06;
    if(playing()){
      const before=game.time.copies.length;
      accumulator+=Math.min(.2,elapsed);
      while(accumulator>=1/HZ&&!game.failure){
        const prev=game.state,dir=game.time.dir;
        game.step(...input.sample(game.p,false));
        // Fast waiting advances the identical simulation including contacts.
        for(let i=0;i<240&&game.rush>0&&!game.failure;i++)game.step();
        view.fx.observe(game);audio.observe(game,prev,dir);
        accumulator-=1/HZ;
        if(before===0&&game.time.copies.length===1)break;
      }
      render(elapsed);
      if(game.failure)show('lost');
      else if(before===0&&game.time.copies.length===1)show('brief');
      else if(safe!==game.safe||game.time.steps-lastSave>=480)save();
    }else if(mode==='home'&&!reduced.matches)artwork.draw(now/1000);
    requestAnimationFrame(frame);
  }
  show('home');
  store.read().then(data=>{saved=data;}).catch(()=>{storageProblem=true;}).finally(()=>{
    available=true;$('#play').disabled=false;$('#continue').disabled=!saved;
    if(saved)setText($('#continue b'),'0'+saved.current.story.chapter);
  });
  requestAnimationFrame(frame);
})();
