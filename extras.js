/* Appearance, provisional identity and comparative GPIO teaching lab. */
'use strict';
const X=id=>document.getElementById(id);
let themeChoice=null;
try{themeChoice=localStorage.getItem('silicium-theme')}catch(_){}
function refreshTheme(){
 let beginner=document.body.classList.contains('beginner-mode'),theme=themeChoice||(beginner?'light':'dark');
 document.body.classList.toggle('theme-dark',theme==='dark');
 document.body.classList.toggle('theme-light',theme==='light');
 X('themeToggle').textContent=theme==='dark'?'Mode clair':'Mode sombre';
 X('themeToggle').setAttribute('aria-pressed',String(theme==='dark'));
}
X('themeToggle').onclick=()=>{
 themeChoice=document.body.classList.contains('theme-dark')?'light':'dark';
 try{localStorage.setItem('silicium-theme',themeChoice)}catch(_){}
 refreshTheme();
};
let iconChoice='icon.svg';
try{let saved=localStorage.getItem('pucetrace-icon-v2');if(['icon.svg','icon-flat.svg'].includes(saved))iconChoice=saved}catch(_){}
function applyIcon(file){
 if(!['icon.svg','icon-flat.svg'].includes(file))return;
 iconChoice=file;X('brandIcon').src=file;X('appFavicon').href=file;
 try{localStorage.setItem('pucetrace-icon-v2',file)}catch(_){}
}
function identityDialog(){
 dialog('PuceTrace · identité visuelle',`<p>Le monogramme PT reprend les angles et les pistes du P initial.</p>
 <div class="iconOptions">
  <button data-icon="icon.svg" class="${iconChoice==='icon.svg'?'chosenIcon':''}"><img src="icon.svg" alt=""><b>PT lumineux</b><small>Halo bleu concentré sur le contact.</small></button>
  <button data-icon="icon-flat.svg" class="${iconChoice==='icon-flat.svg'?'chosenIcon':''}"><img src="icon-flat.svg" alt=""><b>PT sans lumière</b><small>Version plate pour les petites tailles.</small></button>
 </div>
 <p><a href="${iconChoice}" download>SVG choisi</a> · <a href="${iconChoice==='icon.svg'?'icon-512.png':'icon-flat-512.png'}" download>PNG 512 px</a> · <a href="icon-mono.svg" download>Monochrome</a></p>
 <p>Pour modifier les formes, ouvrez le SVG dans <a href="https://inkscape.org/" target="_blank" rel="noreferrer">Inkscape</a> ou <a href="https://penpot.app/" target="_blank" rel="noreferrer">Penpot</a>.</p>`);
}
X('identityOpen').onclick=identityDialog;
X('dialogBody').addEventListener('click',e=>{
 let b=e.target.closest('[data-icon]');if(b){applyIcon(b.dataset.icon);identityDialog()}
});
applyIcon(iconChoice);
const chipProfiles={
 '328':{name:'ATmega328P',family:'AVR · 8 bits',pin:'PB5',pins:['PB0','PB1','PB2','PB3','PB4','PB5'],kind:'avr',note:'Compilation et simulation AVR disponibles dans le mode complet.'},
 '2560':{name:'ATmega2560',family:'AVR · 8 bits',pin:'PB5',pins:['PB0','PB1','PB2','PB3','PB4','PB5','PB6','PB7'],kind:'avr',note:'Comparateur GPIO pédagogique. Compilation et exécution de cette puce à intégrer.'},
 f103:{name:'STM32F103C8',family:'Arm Cortex-M3 · 32 bits',pin:'PA5',pins:Array.from({length:8},(_,i)=>'PA'+i),kind:'stm',note:'Comparateur GPIO pédagogique. Le port doit être alimenté par son horloge RCC.'},
 esp32:{name:'ESP32 classique',family:'Xtensa · 32 bits',pin:'GPIO18',pins:['GPIO0','GPIO18','GPIO19','GPIO21','GPIO22','GPIO23','GPIO25','GPIO34','GPIO35'],kind:'esp',note:'Comparateur GPIO pédagogique. Le routage GPIO et l’entrée sont supposés configurés. GPIO34 et GPIO35 sont uniquement des entrées.'}
};
let chipId='328',chipPin='PB5',chipMode='input',chipLatch=0,chipExternal='free';
function refreshChipLab(focusId){
 const dialogElement=X('dialog'),scroll=dialogElement.scrollTop,bodyScroll=X('dialogBody').scrollTop;
 chipLab();dialogElement.scrollTop=scroll;X('dialogBody').scrollTop=bodyScroll;
 X(focusId)?.focus({preventScroll:true});
}
function chipLab(){
 let p=chipProfiles[chipId],n=Number(chipPin.replace(/\D/g,'')),inputOnly=p.kind==='esp'&&n>=34;
 let d=chipMode==='output',pull=chipMode==='up'?1:chipMode==='down'?0:null;
 let level=d?chipLatch:chipExternal==='free'?(pull??0):+chipExternal;
 const modes=[['input','Entrée libre'],['up','Entrée + rappel haut'],...(p.kind==='avr'||inputOnly?[]:[['down','Entrée + rappel bas']]),...(!inputOnly?[['output','Sortie']]:[])];
 if(!modes.some(([k])=>k===chipMode)){chipMode='input';d=false;pull=null;level=chipExternal==='free'?0:+chipExternal}
 const opt=(v,t,sel)=>`<option value="${v}" ${String(v)===String(sel)?'selected':''}>${t}</option>`;
 let regs=[],code='',control='',out='',read='',cv='',alt=false;
 const word=(v,width=32)=>((v>>>0).toString(2).padStart(width,'0').match(/.{1,4}/g)||[]).join(' ');
 const hx=v=>'0x'+(v>>>0).toString(16).toUpperCase().padStart(8,'0');
 if(p.kind==='avr'){
  let bit=1<<n,ddr=d?bit:0,port=d?(chipLatch?bit:0):chipMode==='up'?bit:0,inp=level?bit:0;
  regs=[['DDRB',ddr,8],['PORTB',port,8],['PINB',inp,8]];
  control='DDR '+n;out='PORTB['+n+']';read='PINB['+n+']';
  code='#include <avr/io.h>\n'+(d?`DDRB |= (1 << ${n});\nPORTB ${chipLatch?'|=':'&= ~'} (1 << ${n});`:
   `DDRB &= ~(1 << ${n});\nPORTB ${chipMode==='up'?'|=':'&= ~'} (1 << ${n});`)+`\nuint8_t niveau = (PINB >> ${n}) & 1;`;
 }else if(p.kind==='stm'){
  let cfg=d?2:(pull===null?4:8),shift=4*n,cr=((0x44444444&~(15<<shift))|(cfg<<shift))>>>0;
  let odr=(d?chipLatch:pull??0)?1<<n:0,idr=level?1<<n:0;
  regs=[['GPIOA_CRL',cr,32],['GPIOA_ODR',odr,32],['GPIOA_IDR',idr,32]];
  control='CRL '+n;out='ODR['+n+']';read='IDR['+n+']';
  code='#include "stm32f1xx.h"\nRCC->APB2ENR |= RCC_APB2ENR_IOPAEN;\n'+
   `GPIOA->CRL = (GPIOA->CRL & ~(0xFu << ${shift}))\n           | (${cfg}u << ${shift});\n`+
   (d?`GPIOA->BSRR = 1u << ${n+(chipLatch?0:16)};`:
    pull===null?'// Entrée flottante':`GPIOA->BSRR = 1u << ${n+(pull?0:16)};`)+`\nuint32_t niveau = (GPIOA->IDR >> ${n}) & 1u;`;
 }else{
  let group=n>=32?'1':'',bit=n%32,mask=(1<<bit)>>>0;
  if(!inputOnly)regs.push(['GPIO_ENABLE_REG',d?mask:0,32],['GPIO_OUT_REG',chipLatch?mask:0,32]);
  regs.push(['GPIO_IN'+group+'_REG',level?mask:0,32]);
  control=inputOnly?'Entrée seule':'ENABLE '+bit;out=inputOnly?'Aucune sortie':'OUT['+bit+']';read='IN'+group+'['+bit+']';
  let pullUp=chipMode==='up'?'GPIO_PULLUP_ENABLE':'GPIO_PULLUP_DISABLE',pullDown=chipMode==='down'?'GPIO_PULLDOWN_ENABLE':'GPIO_PULLDOWN_DISABLE';
  code=`#include "driver/gpio.h"\ngpio_config_t cfg = {\n  .pin_bit_mask = 1ULL << ${n},\n  .mode = ${d?'GPIO_MODE_INPUT_OUTPUT':'GPIO_MODE_INPUT'},\n  .pull_up_en = ${pullUp},\n  .pull_down_en = ${pullDown},\n  .intr_type = GPIO_INTR_DISABLE\n};\ngpio_config(&cfg);\n`+
   (d?`gpio_set_level(${n}, ${chipLatch});\n`:'')+`int niveau = gpio_get_level(${n});`;
 }
 dialog('Comparateur · GPIO',`<p>Choisissez une puce et une broche pour explorer leurs registres.</p>
 <div class="chipLabControls"><label>Puce <select id="labChip">${Object.entries(chipProfiles).map(([id,c])=>opt(id,c.name,chipId)).join('')}</select></label>
 <label>Broche <select id="labPin">${p.pins.map(v=>opt(v,v,chipPin)).join('')}</select></label>
 <label>Configuration <select id="labMode">${modes.map(([k,t])=>opt(k,t,chipMode)).join('')}</select></label>
 ${d?`<label>Niveau de sortie <select id="labLatch">${opt(0,'0 · Bas',chipLatch)}${opt(1,'1 · Haut',chipLatch)}</select></label>`:
 `<label>Signal externe <select id="labExternal">${opt('free','Déconnecté',chipExternal)}${opt(0,'0',chipExternal)}${opt(1,'1',chipExternal)}</select></label>`}</div>
 <p><b>${p.family}</b> · ${p.note}</p>
 <div class="sharedCircuit" id="labCircuit"></div>
 <p>${d?'Le pilote de sortie impose le niveau '+level+'.':'Le pilote de sortie est désactivé. '+(pull===null?'Le niveau dépend du signal externe.':'Le rappel interne tire doucement la broche vers '+pull+'.')} La lecture vaut ${level}.</p>
 <div class="chipRegs">${regs.map(([name,v,w])=>`<div><b>${name}</b> · ${w===8?byte(v):hx(v)}\n${word(v,w)}</div>`).join('')}</div>
 <details><summary>Exemple de code pour cette configuration</summary><pre class="chipRegs">${esc(code)}</pre></details>
 <p>Le comparateur illustre les registres d’un seul port ou d’une seule broche. Il ne compile pas ce code sur les cibles non AVR.</p>`);
 let latchValue=p.kind==='esp'?chipLatch:d?chipLatch:chipMode==='up'?1:0;
 X('labCircuit').classList.add('sharedCircuit');
 drawSharedCircuit(X('labCircuit'),{port:p.kind==='avr'?'B':p.kind==='stm'?'A':'',bit:n,direction:+d,latch:latchValue,level,
  controlLabel:p.kind==='avr'?'DDRB['+n+']':p.kind==='stm'?'CRL['+(4*n+3)+':'+4*n+']':inputOnly?'Entrée seule':'EN['+n+']',
  dataLabel:p.kind==='avr'?'PORTB['+n+']':out,readLabel:p.kind==='avr'?'PINB['+n+']':read,pinLabel:chipPin,
  controlValue:p.kind==='stm'?(d?'0x2':pull===null?'0x4':'0x8'):+d,dataValue:latchValue,
  pullActive:!d&&pull!==null,pullText:!d&&pull!==null?'Rappel vers '+pull:'Rappel désactivé',showPullWire:p.kind==='avr'});
 X('labChip').onchange=()=>{chipId=X('labChip').value;chipPin=chipProfiles[chipId].pin;chipMode='input';chipLatch=0;chipExternal='free';refreshChipLab('labChip')};
 X('labPin').onchange=()=>{chipPin=X('labPin').value;chipMode='input';chipLatch=0;chipExternal='free';refreshChipLab('labPin')};
 X('labMode').onchange=()=>{chipMode=X('labMode').value;chipExternal='free';refreshChipLab('labMode')};
 if(X('labLatch'))X('labLatch').onchange=()=>{chipLatch=+X('labLatch').value;refreshChipLab('labLatch')};
 if(X('labExternal'))X('labExternal').onchange=()=>{chipExternal=X('labExternal').value;refreshChipLab('labExternal')};
}
X('chipLabOpen').onclick=chipLab;
refreshTheme();
