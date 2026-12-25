/* Interactive logical wiring views. All displayed levels come from the AVR model. */
'use strict';
let bench=null,mapPort='B',mapBit=5;
const portBase={B:0x23,C:0x26,D:0x29};
function mapState(){return bench||machine}
function leaveBench(){bench=null}
function startBench(){
 if(!machine)return;
 pause();$('status').textContent='Banc libre · programme en pause';
 bench=new Machine(image);
 bench.mem.set(machine.mem);bench.inputs={...machine.inputs};bench.pc=machine.pc;
 bench.cycles=machine.cycles;bench.count=machine.count;bench.divRemainder=machine.divRemainder;
 bench.access=[];
 renderMaps();
}
function mapSelect(p,b){
 mapPort=p;mapBit=b;pin=p+b;$('pin').value=pin;
 renderMaps();renderCircuit();
}
function mapWord(m,addr){return m.peek(addr)}
function drawLane(p,b,m){
 if(p==='C'&&b===7)return '<div class="lane absent"><div class="laneNum">7</div><div class="emptyLane">—</div></div>';
 let base=portBase[p],ddr=m.peek(base+1),port=m.peek(base+2),input=m.peek(base);
 let d=ddr>>b&1,l=port>>b&1,v=input>>b&1,pull=!d&&l,selected=mapPort===p&&mapBit===b;
 const accesses=bench?bench.access:(phase>=2?event?.access:[])||[];
 const changed=(kind)=>{
  let addr=base+({PIN:0,DDR:1,PORT:2}[kind]);
  return accesses.some(a=>a.type==='écriture'&&
   (a.addr===addr&&a.before!==undefined&&((a.before^a.after)>>b&1) || kind==='PORT'&&a.addr===base&&(a.value>>b&1)));
 };
 const bitBtn=(kind,val,addr)=>`<button class="laneBit ${val?'high':''} ${bench?'editable':''} ${changed(kind)?'changed':''} data-kind="${kind}" data-b="${b}" data-focus="${kind}-${b}" ${kind==='PIN'?'title="Lecture du niveau de la broche"':bench?'title="Basculer ce bit"':'title="Bit du programme"'} aria-label="${kind+p} bit ${b} vaut ${val}">${val}</button>`;
 let style=d?'drive':pull?'pull':'floating';
 let alt=p==='D'&&b===6&&!!m.pwmDiv()&&!!d;
 return `<div class="lane ${selected?'selected':''}" data-lane="${b}">
 <button class="laneNum" data-select="${b}" aria-label="Observer P${p}${b}">b${b}</button>
 ${bitBtn('DDR',d)}${bitBtn('PORT',l)}
 <div class="laneCircuit ${style}" aria-label="Pilote ${d?'autorisé':'désactivé'}">
  <svg viewBox="0 0 54 58" aria-hidden="true">
   <path d="M12 0 V12 H22 V21 M38 0 V12 H32 V21" class="laneWire ${d?'lit':''}"/>
   <rect x="12" y="21" width="30" height="19" rx="5" class="laneGate"/>
   <text x="27" y="34" text-anchor="middle">${alt?'PWM':d?'DRV':pull?'PU':'Hi-Z'}</text>
   <text x="12" y="9" text-anchor="middle" class="laneHint">D</text><text x="38" y="9" text-anchor="middle" class="laneHint">P</text>
   <path d="M27 40 V58" class="laneWire ${d&&v?'signal':''}"/>
   
  </svg>
 </div>
 <button class="lanePin ${v?'high':''}" data-select="${b}">P${p}${b}</button>
 <div class="feedbackLine"><span>↓</span></div>
 ${bitBtn('PIN',v)}
 </div>`;
}
function renderMaps(){
 let m=mapState();if(!m)return;
 const p=mapPort,b=mapBit,base=portBase[p],d=m.peek(base+1)>>b&1,l=m.peek(base+2)>>b&1,v=m.peek(base)>>b&1;
 $('mapMode').textContent=bench?'Quitter le banc libre':'Banc libre';
 $('mapMode').classList.toggle('primary',!!bench);
 $('mapModeStatus').textContent=bench?'Banc libre · les modifications restent séparées du programme.':'État du programme · sélectionnez une colonne pour suivre une broche.';
 document.querySelectorAll('[data-port]').forEach(x=>x.classList.toggle('active',x.dataset.port===p));
 replaceDiagramHTML($('lanes'),Array.from({length:8},(_,i)=>drawLane(p,7-i,m)).join(''),document.activeElement?.hasAttribute('data-focus')?'data-focus':'data-select');
 let ddr=m.peek(base+1),port=m.peek(base+2),input=m.peek(base);
 $('mapWords').innerHTML=[['DDR'+p,ddr],['PORT'+p,port],['PIN'+p,input]].map(([n,x])=>`<span><b>${n}</b> <code>${bin(x)}</code></span>`).join('');
 let state=d?(v?'sortie haute':'sortie basse'):l?'entrée avec rappel interne':'entrée haute impédance';
 let alt=p==='D'&&b===6&&!!m.pwmDiv()&&!!d;
 let why=explainSharedPin(p,b,d,l,v,alt);
 if(!d&&!l)why+=' Une entrée déconnectée est lue à 0 par convention dans ce modèle.';
 $('mapExplain').innerHTML=`<strong>P${p}${b} · ${state}</strong><p>${why}</p>`;
 drawSharedCircuit($('fullSharedCircuit'),{port:p,bit:b,direction:d,latch:l,level:v,alternate:alt});
 $('fullSharedText').textContent=why;
 $('writePin').disabled=!bench;
 $('writePin').textContent='Écrire 1 dans PIN'+p+'['+b+']';
 $('mapBenchHelp').hidden=!bench;
 if(bench){$('benchDDR').value=bin(ddr);$('benchPORT').value=bin(port)}
}
function toggleMapBit(kind,b){
 if(kind==='PIN'){mapSelect(mapPort,b);return}
 if(!bench){mapSelect(mapPort,b);return}
 let a=portBase[mapPort]+(kind==='DDR'?1:2);
 bench.access=[];bench.write(a,bench.peek(a)^(1<<b));pulseMotion();mapBit=b;pin=mapPort+b;$('pin').value=pin;
 renderMaps();
}
$('mapMode').onclick=()=>{if(bench){leaveBench();render()}else startBench()};
$('writePin').onclick=()=>{
 if(!bench)return;bench.access=[];bench.write(portBase[mapPort],1<<mapBit);renderMaps();pulseMotion();
};
$('mapPorts').onclick=e=>{
 let x=e.target.closest('[data-port]');if(!x)return;
 let p=x.dataset.port;mapSelect(p,p==='C'&&mapBit===7?6:mapBit);
};
$('lanes').onclick=e=>{
 let x=e.target.closest('[data-kind],[data-select]');if(!x)return;
 if(x.dataset.kind)toggleMapBit(x.dataset.kind,+x.dataset.b);
 else mapSelect(mapPort,+x.dataset.select);
};
$('mapExternal').onchange=()=>{
 if(!bench)return;
 let v=$('mapExternal').value;if(v==='free')delete bench.inputs[mapPort+mapBit];else bench.inputs[mapPort+mapBit]=+v;
 renderMaps();
};
let mapView='bits',archSelection='cpu';
const archInfo={
 flash:['Flash','Mémoire du programme. Le compteur PC adresse les instructions. L’instruction LPM permet aussi au CPU de lire des octets de Flash. Le saut cherche une lecture LPM.'],
 cpu:['CPU AVR','Le cœur décode les instructions et réalise les opérations. Ses registres r0 à r31 servent aux calculs. Le bus de données donne accès à la SRAM et aux E/S.'],
 ram:['SRAM','Mémoire volatile de 2 Ko pour les variables et la pile. Au démarrage, le code d’initialisation peut copier des données de Flash vers la SRAM en passant par le CPU.'],
 gpio:['GPIO','Les registres DDRx, PORTx et PINx sont mappés dans l’espace de données. Le circuit du port relie chaque bit à la commande et à la lecture de la broche correspondante.'],
 timer:['Timer0','Le compteur avance avec son horloge. En mode PWM pris en charge, OC0A peut prendre le contrôle du pilote de PD6.'],
 pins:['Broches','Les pastilles relient les circuits internes à l’extérieur. Les niveaux affichés sont logiques.'],
 eeprom:['EEPROM','Mémoire non volatile distincte de la Flash et de la SRAM. Son contrôleur est accessible par des registres d’E/S. Son fonctionnement n’est pas simulé ici.'],
 other:['Autres périphériques','USART, ADC, SPI et TWI disposent de registres dans l’espace de données. Ils sont présentés ici pour situer leurs liaisons et ne sont pas simulés.']
};
function canSeekArchitecture(){return !['eeprom','other','pins'].includes(archSelection)}
function renderArchitecture(){
 if(!machine)return;
 let e=phase>=2?event:null,access=e?.access?.findLast(a=>a.addr>=0x20),a=access?.addr;
 let isGPIO=a>=0x23&&a<=0x2b,isTimer=a>=0x44&&a<=0x47,isRam=a>=0x100;
 let flashLive=phase<=1||!!e?.busFlash;
 let active={flash:flashLive,cpu:true,ram:isRam,gpio:isGPIO,timer:isTimer,pins:isGPIO||isTimer&&!!machine.pwmDiv()};
 const node=(id,x,y,w,h,title,sub)=>`<g class="archNode ${active[id]?'live':''} ${archSelection===id?'selected':''}" data-arch="${id}" role="button" tabindex="0" aria-label="Explorer ${title}">
  <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="11"/>
  <text x="${x+w/2}" y="${y+26}" text-anchor="middle" class="archTitle">${title}</text>
  <text x="${x+w/2}" y="${y+45}" text-anchor="middle" class="archSub">${sub}</text></g>`;
 const line=(d,on,arrow='')=>`<path d="${d}" class="archWire ${on?'live':''}" ${arrow==='end'?'marker-end="url(#arrow)"':arrow==='start'?'marker-start="url(#arrowBack)"':''}/>`;
 let read=access?.type==='lecture';
 replaceDiagramHTML($('archDiagram'),`<svg viewBox="0 0 960 332" role="group" aria-label="Architecture Harvard simplifiée de l’ATmega328P">
 <defs><marker id="arrow" markerWidth="7" markerHeight="7" refX="6" refY="3" orient="auto"><path d="M0 0 L6 3 L0 6Z" fill="#56d9ee"/></marker>
 <marker id="arrowBack" markerWidth="7" markerHeight="7" refX="1" refY="3" orient="auto"><path d="M6 0 L0 3 L6 6Z" fill="#56d9ee"/></marker></defs>
 ${line('M200 56 H270 V115 H335',flashLive,'end')}
 <text x="267" y="42" class="archSub" text-anchor="middle">Bus programme</text>
 ${line('M425 172 V215 H740',!!access,read?'start':'end')}
 ${line('M425 215 H100 V242',false)}
 ${line('M300 215 V242',false)}
 ${line('M515 215 V242',isTimer,read?'start':'end')}
 ${line('M740 215 V242',isGPIO,read?'start':'end')}
 ${line('M740 90 V215',isRam,read?'end':'start')}
 <text x="424" y="205" text-anchor="end" class="archSub">Bus de données</text>
 ${line('M595 281 H622 V281 H650',!!machine.pwmDiv(),'end')}
 ${line('M830 281 H865',isGPIO||!!machine.pwmDiv(),isGPIO&&read?'start':'end')}
 ${node('flash',20,22,180,68,'Flash','32 Ko · programme')}
 ${node('cpu',335,82,180,90,'CPU AVR','PC · ALU · r0–r31')}
 ${node('ram',650,22,180,68,'SRAM','2 Ko · données')}
 ${node('other',20,242,160,65,'USART · ADC','Autres E/S')}
 ${node('eeprom',220,242,160,65,'EEPROM','Contrôleur E/S')}
 ${node('timer',435,242,160,65,'Timer0','Compteur · PWM')}
 ${node('gpio',650,242,180,65,'GPIO','DDR · PORT · PIN')}
 ${node('pins',865,242,80,65,'Broches','B · C · D')}
 </svg>`,'data-arch');
 let [name,description]=archInfo[archSelection];
 let liveText=access?'Dernier accès · '+(ioNames[a]||('Données '+addr(a)))+' · '+bin(access.value)+'.':e?.busFlash?'Lecture Flash · '+bin(e.busFlash.value)+'.':'Lecture du programme à '+addr(e?.pc??machine.pc)+'.';
 $('archJump').disabled=!canSeekArchitecture()||machine.halted||dirty||compiling;
 $('archExplain').innerHTML=`<strong>${name}</strong><p>${description}</p><p class="archLive">${liveText}</p>`;
}
function chooseArch(e){
 let b=e.target.closest('[data-arch]');if(!b)return;
 archSelection=b.dataset.arch;renderArchitecture();
}
$('archDiagram').onclick=chooseArch;
$('archDiagram').onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();chooseArch(e)}};
document.querySelectorAll('[data-map]').forEach(b=>b.onclick=()=>{
 mapView=b.dataset.map;$('bitsMap').hidden=mapView!=='bits';$('archMap').hidden=mapView!=='arch';
 document.querySelectorAll('[data-map]').forEach(x=>x.classList.toggle('active',x===b));
 if(mapView==='arch')renderArchitecture();else renderMaps();
});
document.querySelectorAll('[data-case]').forEach(b=>b.onclick=()=>{
 if(!bench)startBench();if(!bench)return;
 let [d,l]=b.dataset.case.split('').map(Number),base=portBase[mapPort],mask=1<<mapBit;
 bench.access=[];bench.write(base+1,(bench.peek(base+1)&~mask)|(d<<mapBit));
 bench.write(base+2,(bench.peek(base+2)&~mask)|(l<<mapBit));renderMaps();pulseMotion();
});
const originalRenderMaps=renderMaps;
renderMaps=function(){
 originalRenderMaps();
 if(bench||machine){
  let m=mapState(),v=m?.inputs[mapPort+mapBit];
  $('mapExternal').value=v===undefined?'free':String(v);
  $('mapExternal').disabled=!bench;
 }
 if(mapView==='arch')renderArchitecture();
};
renderMaps();

function applyByte(kind){
 if(!bench)return;
 let raw=$('bench'+kind).value.trim(),v;
 if(/^[01]{8}$/.test(raw))v=parseInt(raw,2);
 else if(/^0x[\da-f]{1,2}$/i.test(raw)||/^0b[01]{1,8}$/i.test(raw)||/^\d{1,3}$/.test(raw))v=Number(raw);
 if(!Number.isInteger(v)||v<0||v>255){$('byteError').textContent='Saisissez 8 bits, un hexadécimal (0x20) ou un nombre de 0 à 255.';return}
 $('byteError').textContent=mapPort==='C'&&(v&128)?'Le bit 7 du port C est réservé et sera ignoré.':'';
 bench.access=[];bench.write(portBase[mapPort]+(kind==='DDR'?1:2),v);renderMaps();
}
$('applyDDR').onclick=()=>applyByte('DDR');
$('applyPORT').onclick=()=>applyByte('PORT');

function matchesBlock(e,id){
 if(!e)return false;
 if(id==='flash')return !!e.busFlash;
 if(id==='cpu')return true;
 return e.access.some(a=>id==='ram'?a.addr>=0x100:id==='gpio'?a.addr>=0x23&&a.addr<=0x2b:id==='timer'?a.addr>=0x44&&a.addr<=0x47:false);
}
$('archJump').onclick=()=>{
 if(!machine)return;
 leaveBench();
 const selected=archSelection;
 seekExecution(e=>matchesBlock(e,selected),'Échange trouvé');
};
