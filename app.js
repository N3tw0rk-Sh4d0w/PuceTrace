'use strict';
const $=id=>document.getElementById(id);
const {Machine,bin,hex,ioNames}=AvrMachine;
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const samples={
 bits:`#include <avr/io.h>

int main(void) {
  DDRB |= _BV(DDB5);
  PORTB |= _BV(PORTB5);
  PORTB &= ~_BV(PORTB5);
  return 0;
}
`,
 input:`#include <avr/io.h>

int main(void) {
  DDRB &= ~_BV(DDB0);
  PORTB |= _BV(PORTB0);
  DDRB |= _BV(DDB5);
  while (1) {
    if (!(PINB & _BV(PINB0)))
      PORTB |= _BV(PORTB5);
    else
      PORTB &= ~_BV(PORTB5);
  }
}
`,
 alu:`#include <avr/io.h>

int main(void) {
  volatile uint8_t valeur = 0x12;
  volatile uint8_t masque = 0x20;
  DDRB |= _BV(DDB5);
  valeur = valeur | masque;
  PORTB = valeur;
  return 0;
}
`,
 memory:`#include <avr/io.h>

volatile uint8_t valeurInitiale = 0x20;

int main(void) {
  DDRB |= _BV(DDB5);
  PORTB = valeurInitiale;
  while (1) { }
}
`,
 pwm:`#include <avr/io.h>

int main(void) {
  DDRD |= _BV(DDD6);
  TCCR0A = _BV(COM0A1)
         | _BV(WGM01)
         | _BV(WGM00);
  OCR0A = 64;
  TCCR0B = _BV(CS00);
  while (1) { }
}
`};
const allPins=['B','C','D'].flatMap(p=>Array.from({length:p==='C'?7:8},(_,i)=>p+i));
let image=null,machine=null,phase=0,event=null,pending=null,history=[],running=false,clock=null,pin='B5',dirty=false,compiling=false;
let builds={};
let seeking=false,seekToken=0,pulseTimer=null;
function pulseMotion(){
 document.body.classList.remove('signal-pulse');
 // Restart the brief signal animation when the learner changes a value.
 void document.body.offsetWidth;
 document.body.classList.add('signal-pulse');
 clearTimeout(pulseTimer);
 pulseTimer=setTimeout(()=>document.body.classList.remove('signal-pulse'),1100);
}
function syncExecutionControls(){
 for(const id of ['reset','micro','run','gpio'])$(id).disabled=!machine||dirty||compiling;
 if(machine?.halted){for(const id of ['micro','run','gpio'])$(id).disabled=true;}
 $('stopSeek').hidden=!seeking;
 $('archJump').disabled=!machine||machine.halted||dirty||compiling||(typeof canSeekArchitecture==='function'&&!canSeekArchitecture());
}
function cancelSeek(){
 seekToken++;seeking=false;
 $('stopSeek').hidden=true;$('seekStatus').textContent='';
}
function seekExecution(match,found){
 pause();
 if(!machine||dirty||compiling)return;
 seeking=true;let token=++seekToken,count=0,checkedCurrent=false;
 $('stopSeek').hidden=false;$('seekStatus').textContent='Recherche en cours…';
 function finish(e){
  seeking=false;$('stopSeek').hidden=true;phase=3;render();pulseMotion();
  let message=e?found+' à '+addr(e.pc)+'.':machine.halted?machine.reason:'Aucun échange dans les 50 000 instructions suivantes.';
  $('seekStatus').textContent=message;
 }
 function batch(){
  if(token!==seekToken||!seeking)return;
  // Yield regularly so playback controls and scrolling remain responsive.
  for(let i=0;i<400&&count<50000&&!machine.halted;i++){
   let e;
   if(!checkedCurrent&&phase>=2&&event){checkedCurrent=true;e=event;phase=3}
   else {e=execute();count++;phase=3}
   if(!e){finish(null);return}
   if(match(e)){finish(e);return}
  }
  if(count>=50000||machine.halted){finish(null);return}
  $('seekStatus').textContent='Recherche · '+count.toLocaleString('fr-FR')+' instructions';
  setTimeout(batch,0);
 }
 setTimeout(batch,0);
}
const phases=['Lecture Flash','Décodage','Exécution','Circuit'];
function bits(n){return bin(n).split('').map(b=>`<span class="bit ${b==='1'?'one':''}">${b}</span>`).join('')}
function byte(n){return '0x'+hex(n)}
function addr(n){return '0x'+hex(n,4)}
function selectedPin(){return {p:pin[0],b:+pin[1]}}
function regAddr(p){return {B:0x23,C:0x26,D:0x29}[p]}
function gpioAccess(e){return e&&e.access.find(a=>a.addr>=0x23&&a.addr<=0x2b)}
function selectAccess(e){
 let a=gpioAccess(e);if(!a||!$('follow').checked)return;
 let p=a.addr<=0x25?'B':a.addr<=0x28?'C':'D';
 let bit=['sbi','cbi','sbic','sbis'].includes(e.op)?Number(e.args.split(';')[0].split(',')[1]):null;
 if(bit===null&&a.type==='écriture'){let diff=a.before^a.after;for(let i=0;i<8;i++)if(diff>>i&1){bit=i;break}}
 if(bit!==null&&bit<(p==='C'?7:8)){pin=p+bit;$('pin').value=pin}
 if(typeof mapPort!=='undefined'){mapPort=p;mapBit=pin[0]===p?+pin[1]:0;}
}
function pause(){
 running=false;clearInterval(clock);clock=null;
 document.body.classList.remove('motion-live');
 cancelSeek();$('run').textContent='▶ Lecture';
 if(machine&&!machine.halted)$('status').textContent=dirty?'Code modifié · compilation requise':'En pause · '+machine.count+' instructions';
}
function reset(){
 if(typeof leaveBench==='function')leaveBench();
 pause();if(!image)return;
 let inputs=machine?{...machine.inputs}:{};
 machine=new Machine(image);machine.inputs=inputs;phase=0;event=null;history=[];prepare();render();
}
function prepare(){
 pending=machine?image.instructions[machine.pc]:null;
 if(machine&&!pending&&!machine.halted){machine.halted=true;machine.reason='Aucune instruction décodée à '+addr(machine.pc)}
}
function execute(){
 let e=machine.step();event=e;
 if(e){history.unshift(e);history=history.slice(0,12);selectAccess(e)}
 return e;
}
function advance(){
 if(seeking)cancelSeek();
 if(dirty||compiling)return;
 if(typeof leaveBench==='function')leaveBench();
 if(!machine||machine.halted)return;
 if(phase===3){phase=0;event=null;prepare()}
 else {phase++;if(phase===2)execute()}
 render();
 if(!running)pulseMotion();
 if(machine.halted)pause();
}
function jumpGPIO(){
 if(typeof leaveBench==='function')leaveBench();
 seekExecution(e=>!!gpioAccess(e),'Accès GPIO trouvé');
}
function toggleRun(){
 if(running){pause();render();return}
 if(!machine||machine.halted||dirty||compiling)return;
 cancelSeek();
 if(typeof leaveBench==='function')leaveBench();
 running=true;document.body.classList.add('motion-live');$('run').textContent='Ⅱ Pause';
 clock=setInterval(advance,Number($('speed').value));
}
function gutter(){
 let n=$('source').value.split('\n').length;
 let line=event?.line??pending?.line;
 $('lines').innerHTML=Array.from({length:n},(_,i)=>`<div class="line ${!dirty&&line===i+1?'active':''}">${i+1}</div>`).join('');
}
function render(){
 syncExecutionControls();
 if(!machine)return;
 let shown=phase>=2&&event?event:pending,pc=shown?.pc??machine.pc;
 $('pc').textContent='PC '+addr(pc);
 $('phases').innerHTML=phases.map((p,i)=>`<div class="phase ${i===phase?'active':i<phase?'done':''}">${i+1} · ${p}</div>`).join('');
 let raw=shown?.bytes||[],values=raw.map(x=>parseInt(x,16));
 $('opcode').innerHTML=values.map(x=>`<div style="width:100%;display:flex;gap:2px">${bits(x)}</div>`).join('');
 $('flashAddr').textContent='Adresse '+addr(pc)+' · octets en mémoire';
 $('mnemonic').textContent=(shown?.op||'—').toUpperCase();
 $('operands').textContent=(shown?.args||'').split(';')[0].trim()||'Sans opérande explicite';
 let operand=phase>=2?event?.operands?.[0]:null;
 if(phase>=2&&shown&&['ldi','ori','andi','subi','sbci','cpi'].includes(shown.op)){
  let imm=shown.args.split(';')[0].split(',')[1];if(imm!==undefined&&!operand)operand={reg:'Immédiat',value:Number(imm.trim())};
 }
 let mask=null;
 if(shown&&['sbi','cbi'].includes(shown.op)){let b=Number(shown.args.split(';')[0].split(',')[1]);mask=1<<b}
 $('cpuBits').innerHTML=mask!==null?bits(mask):operand?bits(operand.value):'';
 $('flags').textContent=mask!==null?'Masque du bit':operand?operand.reg+' · '+byte(operand.value):'SREG '+bin(machine.sr);
 let access=phase>=2?event?.access?.findLast(a=>a.type==='écriture')||event?.access?.at(-1):null;
 let stream=phase>=2&&access?access.value:values[0]??0;
 $('streamLabel').textContent=phase>=2&&access?(access.type==='lecture'?'Données → CPU':'CPU → données'):'Flash → CPU';
 $('streamBits').innerHTML=bits(stream);
 $('streamBits').parentElement.classList.toggle('reverse',phase>=2&&access?.type==='lecture');
 $('ioName').textContent=access?(ioNames[access.addr]||'Données'):'Espace de données';
 $('ioAddr').textContent=access?'Adresse '+addr(access.addr):'En attente d’accès';
 $('ioBits').innerHTML=access?bits(access.value):'';
 $('ioType').textContent=access?access.type+(access.before!==undefined?' · '+byte(access.before)+' → '+byte(access.after):''):'';
 ['flashNode','cpuNode','ioNode'].forEach((id,i)=>$(id).classList.toggle('active',i===(phase===0?0:phase===1?1:2)));
 $('conn1').classList.toggle('live',phase<=1);
 $('conn2').classList.toggle('live',phase>=2&&!!access);
 $('conn2').querySelector('span').textContent=access?.type==='lecture'?'←':'→';
 let title,text;
 if(phase===0){title='Lecture de l’instruction';text='Le compteur de programme désigne une adresse en Flash. Les octets affichés sont ceux du fichier AVR, dans l’ordre des adresses.'}
 else if(phase===1){title='Décodage de '+(shown?.op||'').toUpperCase();text='Le décodeur identifie l’opération et ses opérandes dans le mot d’instruction. Les valeurs des bits de l’opcode sont affichées à gauche.'}
 else if(phase===2){title='Exécution de '+(event?.op||'').toUpperCase();text=explainOp(event)||event?.detail}
 else {title='Effet sur le circuit';text=gpioAccess(event)?'L’accès au registre est relié au circuit du port. Suivez le bit sélectionné dans le schéma ci-dessous.':'L’instruction est terminée. Le circuit de la broche conserve son état jusqu’à une nouvelle modification.'}
 if(machine.halted){title='Exécution arrêtée';text=machine.reason;pause()}
 $('exTitle').textContent=title;$('exText').textContent=text||'Les registres internes évoluent selon l’opération décodée.';
 $('status').textContent=dirty?'Code modifié · compilation requise':machine.halted?'Arrêt du modèle':running?'Lecture en cours':'Prêt · '+machine.count+' instructions';
 $('stats').textContent=machine.count+' instr. · '+machine.cycles+' cycles modélisés';
 $('trace').innerHTML=history.length?history.map(e=>`<div class="traceRow"><span>${addr(e.pc)}</span><span>${esc(e.op.toUpperCase())}</span><span>${esc(e.access.map(a=>a.type+' '+(ioNames[a.addr]||addr(a.addr))+' '+bin(a.value)).join(' · ')||e.args||'—')}</span></div>`).join(''):'<div class="traceRow">Aucune instruction exécutée.</div>';
 gutter();
 if(!dirty&&shown?.line){let t=$('source'),y=10+(shown.line-1)*19.8;if(y<t.scrollTop||y+20>t.scrollTop+t.clientHeight)t.scrollTop=Math.max(0,y-t.clientHeight/3);$('lines').scrollTop=t.scrollTop}
 renderCircuit();
 if(typeof renderMaps==='function')renderMaps();
}
function explainOp(e){
 if(!e)return '';
 if(['or','ori','and','andi','eor'].includes(e.op)&&e.operands.length){
  let x=e.operands[0].value,y=e.operands[1]?.value??Number(e.args.split(';')[0].split(',')[1]);
  if(Number.isFinite(y)){let op=e.op.startsWith('or')?'|':e.op.startsWith('and')?'&':'^',v=op==='|'?x|y:op==='&'?x&y:x^y;
   return 'Calcul logique : '+bin(x)+' '+op+' '+bin(y)+' = '+bin(v)+'. Le résultat est écrit dans '+e.operands[0].reg+'.';}
 }
 if(['sbi','cbi'].includes(e.op)){
  let a=e.access.findLast(x=>x.type==='écriture'),b=Number(e.args.split(';')[0].split(',')[1]),mask=1<<b;
  if(a&&[0x23,0x26,0x29].includes(a.addr))return e.op==='sbi'?'Écrire 1 dans '+ioNames[a.addr]+' bascule le bit '+b+' du verrou PORT correspondant.':'Écrire 0 dans PIN ne bascule aucun verrou.';
  if(a)return (ioNames[a.addr]||addr(a.addr))+' : '+bin(a.before)+' '+(e.op==='sbi'?'|':'& ~')+' '+bin(mask)+' → '+bin(a.after)+'. Le bit '+b+' est '+(e.op==='sbi'?'mis à 1.':'mis à 0.');
 }
 if(e.busFlash)return 'Lecture d’un octet en Flash à '+addr(e.busFlash.addr)+' : '+bin(e.busFlash.value)+'.';
 if(e.access.length){let a=e.access.at(-1);return (a.type==='lecture'?'Lecture':'Écriture')+' de '+bin(a.value)+' à l’adresse '+addr(a.addr)+'.'}
 if(e.changes.length){let c=e.changes[0];return c.reg+' reçoit '+bin(c.after)+' (avant '+bin(c.before)+').'}
 return 'Le processeur met à jour son état et poursuit à '+addr(e.next)+'.';
}
function renderCircuit(){
 if(!machine)return;
 let {p,b}=selectedPin(),base=regAddr(p),ddr=machine.peek(base+1),port=machine.peek(base+2),input=machine.peek(base);
 let d=ddr>>b&1,l=port>>b&1,v=input>>b&1,pull=!d&&!!l,alt=p==='D'&&b===6&&!!machine.pwmDiv()&&!!d;
 $('portLabel').textContent=p;
 replaceDiagramHTML($('regRows'),[[ 'DDR'+p,ddr,'Direction'],['PORT'+p,port,'Verrou / rappel'],['PIN'+p,input,'Lecture']].map(([name,value,role])=>{
  let last=event?.access?.findLast(a=>a.addr===({['DDR'+p]:base+1,['PORT'+p]:base+2,['PIN'+p]:base}[name]));
  return `<div class="regRow"><div class="reglabel"><b>${name}</b><span>${role} · ${byte(value)}</span></div><div class="regbits">${Array.from({length:8},(_,i)=>7-i).map(i=>`<button class="${value>>i&1?'one':''} ${i===b?'chosen':''} ${last?.before!==undefined&&((last.before^last.after)>>i&1)?'changed':''}" data-bit="${i}" data-regfocus="${name}-${i}" ${p==='C'&&i===7?'disabled':''} aria-label="Observer ${name} bit ${i}">${value>>i&1}</button>`).join('')}</div></div>`;
 }).join(''),'data-regfocus');
 $('external').value=machine.inputs[pin]===undefined?'free':String(machine.inputs[pin]);
 $('logicDiagram').classList.add('sharedCircuit');
 drawSharedCircuit($('logicDiagram'),{port:p,bit:b,direction:d,latch:l,level:v,alternate:alt});
 let state=d?(alt?'Sortie pilotée par Timer0':l?'Sortie haute':'Sortie basse'):pull?'Entrée avec rappel interne':'Entrée haute impédance';
 let high=!!d&&!!v,low=!!d&&!v;
 const sw=(y,on)=>`<circle cx="240" cy="${y-12}" r="3" fill="#a2b6cb"/><circle cx="240" cy="${y+12}" r="3" fill="#a2b6cb"/>
 <path d="M240 ${y+12} L${on?240:256} ${y-12}" stroke="${on?'#62dfa9':'#6c8198'}" stroke-width="3" fill="none"/>`;
 $('transistorView').innerHTML=`<svg viewBox="0 0 520 168" role="img" aria-label="Pilote équivalent à deux interrupteurs">
 <text x="240" y="14" text-anchor="middle" class="label">VCC</text>
 <path d="M240 19 V30 M240 54 V84 M240 108 V132" class="wire"/>
 <path d="M240 19 V30 M240 54 V76" class="wire ${high?'on':''}"/>
 <path d="M240 76 V84 M240 108 V132" class="wire ${low?'on':''}"/>
 ${sw(42,high)}${sw(96,low)}
 <circle cx="240" cy="76" r="4" fill="#56d9ee"/>
 <path d="M240 76 H357" class="wire ${v?'on':''}"/>
 <text x="368" y="80">P${pin} = ${v}</text>
 <text x="20" y="38" class="label">Transistor haut</text><text x="20" y="54" class="value">${high?'Fermé':'Ouvert'}</text>
 <text x="20" y="92" class="label">Transistor bas</text><text x="20" y="108" class="value">${low?'Fermé':'Ouvert'}</text>
 <path d="M226 132 H254 M231 137 H249 M236 142 H244" stroke="#94aac0" stroke-width="2"/>
 <text x="240" y="158" text-anchor="middle" class="label">GND</text>
 <text x="368" y="100" class="label">${d?'Pilote autorisé':'Pilote désactivé'}</text>
 </svg><p class="muted">Interrupteurs équivalents aux transistors. ${d?'DDR = 1 autorise le pilote ; le niveau de commande ferme le chemin vers VCC ou GND.':'DDR = 0 ouvre les deux chemins du pilote.'} ${pull?'Le rappel faible vers VCC reste actif.':''}</p>`;
 if(alt){
  let counter=machine.peek(0x46),compare=machine.peek(0x47),duty=(compare+1)/256,period=256*machine.pwmDiv()/16000000;
  let x=28,w=170,h=24,path='M'+x+' 35';
  for(let i=0;i<3;i++){let t=x+i*w;path+=' H'+(t+w*duty)+' V59 H'+(t+w)+' V35'}
  let cursor=x+(counter/256)*w;
  $('pwmView').innerHTML=`<div class="pwmBox"><div class="reglabel"><b>Timer0 · OC0A</b><span>TCNT0 ${bin(counter)} · OCR0A ${bin(compare)}</span></div>
  <svg viewBox="0 0 560 85" aria-label="Signal PWM idéal"><path d="${path}" fill="none" stroke="#62dfa9" stroke-width="2.5"/><path d="M${cursor} 24 V68" stroke="#ffc47a" stroke-width="2"/><text x="8" y="39" class="label">1</text><text x="8" y="63" class="label">0</text></svg>
  <div class="muted">Signal idéal · ${(1/period).toLocaleString('fr-FR')} Hz · rapport ${(100*duty).toFixed(1)} %</div></div>`;
 }else $('pwmView').innerHTML='';
 $('pinTitle').textContent='P'+pin+' · '+state;
 let text=d?(alt?'Le multiplexeur de fonction alternative donne le contrôle de la sortie à OC0A. Le pilote reste autorisé par DDR.':`DDR = 1 autorise le pilote de sortie. Le verrou PORT = ${l} commande son niveau logique. Le circuit d’entrée permet de lire le niveau via PIN.`):
 pull?'DDR = 0 désactive le pilote de sortie. PORT = 1 active le rappel faible vers VCC, si le rappel global est autorisé. Un signal externe bas peut maintenir la broche à 0.':
 'DDR = 0 désactive le pilote et PORT = 0 désactive le rappel. Le signal externe fixe le niveau ; sans connexion, la lecture est conventionnellement 0 dans ce modèle.';
 if(['B6','B7','C6'].includes(pin))text+=' Cette broche a une fonction spéciale (horloge ou reset) sur le boîtier DIP courant. Son usage GPIO dépend de la configuration matérielle, non simulée ici.';
 if(event&&phase>=2){
  let a=event.access.findLast(x=>x.type==='écriture'&&x.addr>=base&&x.addr<=base+2)||event.access.find(x=>x.addr>=base&&x.addr<=base+2);
  if(a?.type==='lecture')text+=' Lecture de '+ioNames[a.addr]+' : '+bin(a.value)+'.';
  if(a?.type==='écriture'){
   if(['sbi','cbi'].includes(event.op))text+=' '+explainOp(event);
   text+=' Octet écrit '+bin(a.value)+'. '+(a.addr===base?'Écrire un 1 dans PIN bascule le verrou PORT correspondant.':'Valeur du registre : '+bin(a.before)+' → '+bin(a.after)+'.');
  }
 }
 $('pinText').textContent=text;
}
$('pin').innerHTML=allPins.map(p=>`<option value="${p}">P${p}</option>`).join('');
$('pin').value=pin;
$('pin').onchange=()=>{
 pin=$('pin').value;
 if(typeof mapSelect==='function')mapSelect(pin[0],+pin[1]);else renderCircuit();
};
$('regRows').onclick=e=>{let b=e.target.closest('[data-bit]');if(b){pin=pin[0]+b.dataset.bit;$('pin').value=pin;renderCircuit()}};
$('external').onchange=()=>{if(!machine)return;let v=$('external').value;if(v==='free')delete machine.inputs[pin];else machine.inputs[pin]=+v;renderCircuit();if(typeof renderMaps==='function')renderMaps()};
function dialog(title,body){$('dialogTitle').textContent=title;$('dialogBody').innerHTML=body;if(!$('dialog').open)$('dialog').showModal()}
$('close').onclick=()=>$('dialog').close();
$('flashView').onclick=()=>{
 if(!image)return;
 let pc=event&&phase>=2?event.pc:machine.pc;
 let rows=[];for(let i=0;i<image.flash.length;i+=8){
  let cells=image.flash.slice(i,i+8).map((v,j)=>`<div class="flashByte ${pc===i+j?'current':''}"><b>${hex(v)}</b><small>${bin(v)}</small></div>`).join('');
  rows.push(`<div class="flashLine"><span class="address">${addr(i)}</span>${cells}</div>`);
 }
 dialog('Flash · '+image.size+' octets', '<p>Chaque case montre un octet réel du programme compilé, en hexadécimal puis en binaire. Les cases suivent les adresses de gauche à droite. La case colorée correspond au compteur de programme.</p><div style="overflow:auto">'+rows.join('')+'</div>');
};
$('help').onclick=()=>dialog('Guide de l’atelier',`<p><b>1. Écrire et compiler.</b> Saisissez un programme C AVR complet avec ses fonctions et ses fichiers d’en-tête disponibles dans avr-libc. Compiler &amp; charger produit un ELF et un fichier HEX pour l’ATmega328P.</p>
 <p><b>2. Suivre les bits.</b> Étape suivante parcourt la lecture Flash, le décodage, l’exécution et l’effet sur le circuit. Sauter à une E/S avance jusqu’au prochain accès GPIO. Le schéma et les octets proviennent de l’état simulé.</p>
 <p><b>3. Explorer la broche.</b> Sélectionnez un bit ou une broche. DDR autorise le pilote, PORT commande le verrou ou le rappel et PIN lit le niveau logique. Le signal externe permet de simuler un bouton.</p>
 <p><b>4. Exporter.</b> HEX télécharge le fichier compilé pour un programmateur compatible. Vérifiez le modèle et la fréquence de votre carte avant de le programmer.</p>
 <p><b>Limites.</b> Émulation pédagogique d’un sous-ensemble d’instructions AVR, avec arrêt explicite si une instruction manque. GPIO et Timer0 PWM rapide non inversé sur OC0A sont modélisés. Interruptions, UART, ADC, EEPROM, autres périphériques, fusibles, bootloader et comportement électrique ne sont pas émulés. Les cycles sont approximatifs. Une compilation réussie ne garantit pas une exécution complète dans ce modèle.</p>`);
$('download').onclick=()=>{
 if(!image||dirty)return;
 let url=URL.createObjectURL(new Blob([image.hex],{type:'text/plain'})),a=document.createElement('a');
 a.href=url;a.download='programme-atmega328p.hex';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
};
async function compile(){
 if(compiling)return;pause();compiling=true;syncExecutionControls();$('compile').disabled=true;
 $('compileMsg').className='message';$('compileMsg').textContent='Compilation AVR en cours…';
 let source=$('source').value;
 try{
  let response=await fetch('/compile',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({source,optimization:$('optimization').value})});
  let data=await response.json();if(!response.ok)throw Error(data.error||'Compilation impossible.');
  if(!builds.source||builds.source!==source)builds={source};
  builds[data.optimization]={size:data.size,ram:data.ram};
  image=data;dirty=$('source').value!==source;machine=null;reset();
  $('compileMsg').className='message ok';$('compileMsg').textContent='Binaire chargé · '+data.size+' octets Flash · '+data.ram+' octets SRAM statique · '+data.optimization+'.'+(data.warnings?'\n'+data.warnings:'');
  let comparisons=Object.entries(builds).filter(([k])=>k!=='source').map(([k,v])=>k+' '+v.size+' o Flash / '+v.ram+' o SRAM');
  if(comparisons.length>1)$('compileMsg').textContent+='\nComparaison · '+comparisons.join(' · ');
  $('download').disabled=dirty;
 }catch(e){
  $('compileMsg').className='message error';$('compileMsg').textContent=e.message+'\nPour démarrer le serveur local, lancez python3 server.py dans le dossier atelier-avr.';
 }finally{compiling=false;syncExecutionControls();$('compile').disabled=false}
}
function remember(){try{localStorage.setItem('silicium-avr-source',$('source').value)}catch(_){}}
$('openSource').onclick=()=>$('sourceFile').click();
$('sourceFile').onchange=async()=>{
 let file=$('sourceFile').files[0];if(!file)return;
 if(file.size>48000){$('compileMsg').textContent='Fichier trop volumineux (48 000 octets maximum).';return}
 $('source').value=await file.text();$('source').dispatchEvent(new Event('input'));$('sourceFile').value='';
};
$('saveSource').onclick=()=>saveFile($('source').value,'programme.c','text/plain');
function saveFile(content,name,type){
 let url=URL.createObjectURL(new Blob([content],{type})),a=document.createElement('a');
 a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
$('example').onchange=()=>{$('source').value=samples[$('example').value];remember();dirty=true;pause();gutter();compile()};
$('optimization').onchange=()=>{dirty=true;pause();syncExecutionControls();$('download').disabled=true;$('compileMsg').textContent='Optimisation modifiée · recompilez pour actualiser.'};
$('source').oninput=()=>{remember();dirty=true;pause();syncExecutionControls();$('download').disabled=true;$('compileMsg').className='message';$('compileMsg').textContent='Code modifié · compilez pour actualiser la simulation.';gutter()};
$('source').onscroll=()=>{$('lines').scrollTop=$('source').scrollTop};
$('source').onkeydown=e=>{
 if(e.key==='Tab'){e.preventDefault();let t=e.target;t.setRangeText('  ',t.selectionStart,t.selectionEnd,'end');t.dispatchEvent(new Event('input'))}
 if((e.ctrlKey||e.metaKey)&&e.key==='Enter'){e.preventDefault();compile()}
};
$('stopSeek').onclick=()=>{cancelSeek();render();$('seekStatus').textContent='Recherche annulée.'};
$('compile').onclick=compile;$('reset').onclick=reset;$('micro').onclick=()=>{pause();advance()};$('run').onclick=toggleRun;$('gpio').onclick=jumpGPIO;
$('speed').onchange=()=>{if(running){pause();toggleRun()}};
let saved=null;try{saved=localStorage.getItem('silicium-avr-source')}catch(_){}
$('source').value=saved||samples.bits;gutter();$('download').disabled=true;compile();
