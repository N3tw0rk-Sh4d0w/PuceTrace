'use strict';
const A=PuceArch,$a=id=>document.getElementById(id);
let type='stm',pin=A.profiles.stm.defaultPin,program=[...A.presets.led],state=A.create(type,pin,program);
let selectedNode='cpu',timer=null,pulseTimer=null,playing=false,preset='led';
const nodeOrder=['flash','cpu','ram','control','gpio','pin'];
const registerHelp={
 RCC_APB2ENR:'Horloges des périphériques · IOPAEN est le bit 2.',
 GPIOA_CRL:'Configuration de PA0 à PA7 · quatre bits par broche.',
 GPIOA_ODR:'Valeur mémorisée pour les sorties et choix du rappel en entrée.',
 GPIOA_IDR:'Niveaux lus sur les broches.',
 GPIOA_BSRR:'Commande temporaire de mise à 1 ou à 0 des bits ODR.',
 GPIO_ENABLE:'Autorisation de sortie par broche.',
 GPIO_OUT:'Valeur mémorisée de la sortie.',
 GPIO_IN:'Niveaux lus sur les broches 0 à 31.',
 GPIO_IN1:'Niveaux lus sur les broches 32 à 39.',
 GPIO_OUT_W1TS:'Commande temporaire de mise à 1 des sorties.',
 GPIO_OUT_W1TC:'Commande temporaire de mise à 0 des sorties.'
};
const escapeHTML=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function stop(){playing=false;clearInterval(timer);timer=null;$a('archPlay').textContent='▶ Lecture'}
function resetArch(){
 stop();state=A.create(type,pin,program);A.setExternal(state,$a('archExternal').value);renderArch();
}
function inputOnly(){return type==='esp'&&Number(pin.replace(/\D/g,''))>=34}
function applyPreset(){
 if(inputOnly()&&preset!=='custom'&&preset!=='button')preset='button';
 if(preset!=='custom')program=[...A.presets[preset]].map(op=>inputOnly()&&op==='pull'?'in':op);
 $a('archPreset').value=preset;
 $a('archPreset').querySelectorAll('option').forEach(o=>{
  if(o.value==='led'||o.value==='output')o.disabled=inputOnly();
 });
 $a('archPinHint').textContent=inputOnly()?'Cette broche accepte uniquement les entrées, sans rappel interne. Utilisez un signal extérieur.':'';
}
function pinOptions(){
 $a('archPin').innerHTML=A.profiles[type].pins.map(p=>'<option value="'+p+'">'+p+'</option>').join('');
 $a('archPin').value=pin;
}
function graphBuild(){
 const nodes=A.profiles[type].nodes;
 $a('archGraph').innerHTML=nodeOrder.map((id,i)=>
  (i===3?'<div class="archLink" id="archLink">Bus et circuits · sélectionnez un bloc</div>':'')+
  '<button class="archNode" data-node="'+id+'" aria-pressed="false">'+nodes[id][0]+'<small>'+({flash:'Programme',cpu:'Calcul',ram:'Données',control:'Commande',gpio:'Registres',pin:'Signal'}[id])+'</small></button>').join('');
}
function renderGraph(){
 const nodes=A.profiles[type].nodes,route=state.frame?.route||[];
 $a('archGraph').querySelectorAll('[data-node]').forEach(b=>{
  const id=b.dataset.node;b.classList.toggle('active',route.includes(id));
  b.classList.toggle('selected',id===selectedNode);b.setAttribute('aria-pressed',String(id===selectedNode));
 });
 const link=$a('archLink');link.classList.toggle('active',route.length>0);
 link.textContent=route.length?route.map(id=>nodes[id][0]).join(' → '):'Bus et circuits · sélectionnez un bloc';
 $a('archNodeInfo').textContent=nodes[selectedNode][0]+' · '+nodes[selectedNode][1];
}
function regBits(v,selected=()=>false){
 return (v>>>0).toString(2).padStart(32,'0').split('').map((x,i)=>
  '<span class="'+(x==='1'?'one ':'')+(selected(31-i)?'field':'')+'">'+x+'</span>'+((i+1)%4===0&&i<31?' ':'')).join('');
}
function selectedField(k){
 const n=A.pinNumber(state);
 if(k==='RCC_APB2ENR')return b=>b===2;
 if(k==='GPIOA_CRL')return b=>b>=4*n&&b<4*n+4;
 if(k==='GPIOA_BSRR')return b=>b===n||b===n+16;
 return b=>b===n%32;
}
function renderRegisters(){
 const changed=new Map((state.frame?.changes||[]).map(c=>[c.name,c]));
 $a('archRegList').innerHTML=Object.entries(state.regs).map(([k,v])=>{
  const c=changed.get(k),hex=(v>>>0).toString(16).toUpperCase().padStart(8,'0');
  return '<div class="archReg '+(c?'changed':'')+'"><b>'+k+'</b> · 0x'+hex+
   '<code aria-label="'+A.bits(v)+'">'+regBits(v,selectedField(k))+'</code><small>'+registerHelp[k]+
   (c?' · '+(c.signal?'Niveau lu':'Écriture')+' de 0x'+(c.before>>>0).toString(16).toUpperCase()+' vers 0x'+hex+'.':'')+'</small></div>';
 }).join('')+'<div class="archReg"><b>CPU · valeur de travail</b><code>'+regBits(state.acc)+'</code></div>'+
 '<div class="archReg"><b>RAM · variable</b><code>'+regBits(state.ram)+'</code></div>';
}
function cExample(){
 const n=Number(pin.replace(/\D/g,'')),stm=type==='stm',shift=4*n;
 let lines=stm?['#include "stm32f1xx.h"','#include <stdint.h>','static volatile const uint32_t constante = 0x20u;']:
 ['#include "driver/gpio.h"','#include <stdint.h>','static volatile const uint32_t constante = 0x20u;'];
 lines.push(stm?'int main(void) {':'void app_main(void) {','  uint32_t valeur = 0;','  volatile uint32_t variable = 0;');
 const cfg=v=>'GPIOA->CRL = (GPIOA->CRL & ~(0xFu << '+shift+')) | ('+v+'u << '+shift+');';
 for(const op of program){
  let line='';
  if(op==='prepare')line=stm?'RCC->APB2ENR |= RCC_APB2ENR_IOPAEN;':'{ gpio_config_t c = { .pin_bit_mask = 1ULL << '+n+', .mode = GPIO_MODE_DISABLE }; gpio_config(&c); }';
  if(op==='out')line=stm?cfg(2):'gpio_set_direction(GPIO_NUM_'+n+', GPIO_MODE_INPUT_OUTPUT);';
  if(op==='in')line=stm?cfg(4):'gpio_set_direction(GPIO_NUM_'+n+', GPIO_MODE_INPUT);';
  if(op==='pull')line=stm?cfg(8)+'\n  GPIOA->ODR |= 1u << '+n+';':'gpio_set_direction(GPIO_NUM_'+n+', GPIO_MODE_INPUT);\n  gpio_set_pull_mode(GPIO_NUM_'+n+', GPIO_PULLUP_ONLY);';
  if(op==='high'||op==='low')line=stm?'GPIOA->BSRR = 1u << '+(n+(op==='low'?16:0))+';':'gpio_set_level(GPIO_NUM_'+n+', '+(op==='high'?1:0)+');';
  if(op==='read')line=stm?'valeur = (GPIOA->IDR >> '+n+') & 1u;':'valeur = gpio_get_level(GPIO_NUM_'+n+');';
  if(op==='flash')line='valeur = constante;';
  if(op==='store')line='variable = valeur;';
  if(op==='load')line='valeur = variable;';
  lines.push('  '+line);
 }
 lines.push('  (void)valeur; (void)variable;');if(stm)lines.push('  for (;;) {}');lines.push('}');
 return lines.join('\n');
}
function renderProgram(){
 $a('archProgramList').innerHTML=program.map((op,i)=>'<li data-index="'+i+'"><span>'+A.ops[op][0]+'</span>'+
 '<button data-action="up" aria-label="Monter la ligne '+(i+1)+'" '+(i===0?'disabled':'')+'>↑</button>'+
 '<button data-action="down" aria-label="Descendre la ligne '+(i+1)+'" '+(i===program.length-1?'disabled':'')+'>↓</button>'+
 '<button data-action="remove" aria-label="Supprimer la ligne '+(i+1)+'">×</button></li>').join('');
 $a('archC').textContent=cExample();$a('archAdd').disabled=program.length>=24;
}
function renderArch(){
 const frame=state.frame;
 document.body.classList.toggle('archPlaying',playing);
 $a('archExplanation').setAttribute('aria-live',playing?'off':'polite');
 $a('archTitle').textContent=A.profiles[type].name;
 $a('archPhase').textContent=frame?frame.stage:'Prêt';
 $a('archStatus').textContent=state.halted?'Terminé':(playing?'Lecture · ':'Pause · ')+(frame?'Ligne '+(frame.index+1)+' / ':'')+program.length+' opérations';
 $a('archExplanation').textContent=frame?(frame.warning?'Attention · ':'')+frame.message:'Commencez par Étape suivante. Chaque opération passe par lecture, décodage, exécution et résultat.';
 $a('archStep').disabled=state.halted;$a('archPlay').disabled=state.halted;
 $a('archExternal').disabled=state.mode==='output';
 renderGraph();renderRegisters();
 $a('archProgramList').querySelectorAll('li').forEach(li=>li.classList.toggle('current',!!frame&&+li.dataset.index===frame.index));
}
function stepArch(){
 if(state.halted){stop();return}
 A.tick(state);if(state.halted)stop();renderArch();
 document.body.classList.add('archPulse');clearTimeout(pulseTimer);
 pulseTimer=setTimeout(()=>document.body.classList.remove('archPulse'),850);
}
function start(){
 if(state.halted)return;
 playing=true;$a('archPlay').textContent='Ⅱ Pause';
 timer=setInterval(stepArch,+$a('archSpeed').value);renderArch();
}
function custom(){preset='custom';$a('archPreset').value='custom';renderProgram();resetArch()}
$a('archChip').innerHTML=Object.entries(A.profiles).map(([k,p])=>'<option value="'+k+'">'+p.name+'</option>').join('');
$a('archChip').value=type;pinOptions();applyPreset();graphBuild();
$a('archOp').innerHTML=Object.entries(A.ops).map(([k,v])=>'<option value="'+k+'">'+v[0]+'</option>').join('');
$a('archChip').onchange=()=>{type=$a('archChip').value;pin=A.profiles[type].defaultPin;pinOptions();applyPreset();graphBuild();renderProgram();resetArch()};
$a('archPin').onchange=()=>{pin=$a('archPin').value;applyPreset();renderProgram();resetArch()};
$a('archPreset').onchange=()=>{preset=$a('archPreset').value;applyPreset();renderProgram();resetArch()};
$a('archExternal').onchange=()=>{A.setExternal(state,$a('archExternal').value);renderArch()};
$a('archReset').onclick=resetArch;
$a('archStep').onclick=()=>{stop();stepArch()};
$a('archPlay').onclick=()=>{if(playing){stop();renderArch()}else start()};
$a('archSpeed').onchange=()=>{if(playing){stop();start()}};
$a('archGraph').onclick=e=>{const b=e.target.closest('[data-node]');if(b){selectedNode=b.dataset.node;renderGraph()}};
$a('archAdd').onclick=()=>{if(program.length<24){program.push($a('archOp').value);custom()}};
$a('archProgramList').onclick=e=>{
 const b=e.target.closest('[data-action]');if(!b)return;
 const i=+b.closest('[data-index]').dataset.index,a=b.dataset.action;
 if(a==='remove')program.splice(i,1);
 else if(a==='up'&&i>0)[program[i-1],program[i]]=[program[i],program[i-1]];
 else if(a==='down'&&i<program.length-1)[program[i+1],program[i]]=[program[i],program[i+1]];
 custom();
 const next=$a('archProgramList').querySelector('li[data-index="'+Math.min(a==='up'?i-1:a==='down'?i+1:i,program.length-1)+'"] button');
 (next||$a('archAdd')).focus({preventScroll:true});
};
renderProgram();resetArch();
