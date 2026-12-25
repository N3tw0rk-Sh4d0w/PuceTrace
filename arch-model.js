/* Modèle pédagogique. Les opérations ne sont pas des instructions machine. */
(function(root,factory){
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.PuceArch=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
 'use strict';
 const profiles={
  stm:{name:'STM32F103C8',pins:['PA0','PA1','PA2','PA3','PA4','PA5','PA6','PA7'],defaultPin:'PA5',
   nodes:{flash:['Flash','Programme et constantes. Le cœur Cortex-M3 lit les instructions par le bus d’instructions.'],
    cpu:['Cortex-M3','Le cœur lit les instructions et effectue les calculs. Les accès GPIO passent par les bus de données et le pont APB2.'],
    ram:['SRAM','Mémoire de travail volatile. Une variable peut être écrite puis relue par le CPU.'],
    control:['RCC · APB2','Le bit IOPAEN de RCC_APB2ENR active l’horloge du port A avant son utilisation.'],
    gpio:['GPIOA','CRL contient quatre bits de configuration par broche PA0 à PA7. ODR mémorise la sortie, IDR lit le niveau et BSRR permet de modifier des bits.'],
    pin:['PA · broche','Le pilote de sortie agit sur la broche selon sa configuration. IDR permet de lire le niveau présent.']}},
  esp:{name:'ESP32 classique',pins:['GPIO18','GPIO19','GPIO21','GPIO22','GPIO23','GPIO25','GPIO34','GPIO35'],defaultPin:'GPIO18',
   nodes:{flash:['Flash externe · cache','Le code et les constantes peuvent être lus en Flash via le cache et la MMU. Certaines parties peuvent résider en IRAM ou DRAM.'],
    cpu:['Cœurs Xtensa LX6','Le modèle suit un seul cœur logique. Il effectue les opérations et accède aux périphériques via les bus de données.'],
    ram:['SRAM interne','La DRAM contient des données de travail. Une partie de la SRAM peut servir à la mémoire d’instructions IRAM.'],
    control:['IO MUX · matrice GPIO','Le routage choisit la fonction GPIO et relie les signaux aux pastilles. La configuration simplifiée suppose les horloges disponibles.'],
    gpio:['GPIO','Les registres de sortie, de validation et de lecture sont distincts. Les entrées et sorties peuvent être activées séparément.'],
    pin:['GPIO · broche','La pastille reçoit le signal de sortie si elle est autorisée. GPIO34 et GPIO35 sont uniquement des entrées, sans rappel interne.']}}
 };
 const ops={
  prepare:['Préparer le port','RCC pour STM32, routage GPIO pour ESP32.'],
  out:['Configurer en sortie','Autorise le circuit de sortie.'],
  in:['Configurer en entrée','Désactive la sortie et autorise la lecture.'],
  pull:['Activer le rappel haut','Place une résistance faible vers l’alimentation.'],
  high:['Écrire 1','Demande un niveau haut sur une sortie configurée.'],
  low:['Écrire 0','Demande un niveau bas sur une sortie configurée.'],
  read:['Lire la broche','Copie le niveau lu dans le registre de travail du CPU.'],
  flash:['Lire une constante Flash','Charge la constante pédagogique 0x00000020 dans le CPU.'],
  store:['Écrire en RAM','Copie la valeur du CPU dans une variable en RAM.'],
  load:['Lire la RAM','Copie la variable RAM dans le CPU.']
 };
 const presets={led:['prepare','out','flash','store','load','high','low'],button:['prepare','pull','read','store','load'],output:['prepare','out','high','low']};
 const u32=n=>n>>>0,mask=b=>u32(1<<b);
 function create(type,pin,program){
  if(!profiles[type]||!profiles[type].pins.includes(pin))throw Error('Puce ou broche inconnue');
  const code=Array.from(program||presets.led);
  if(code.some(x=>!Object.hasOwn(ops,x)))throw Error('Opération inconnue');
  return {type,pin,program:code,pc:0,phase:0,acc:0,ram:0,external:'free',ready:false,mode:'input',pull:false,latch:0,inputEnabled:type==='stm',
   regs:type==='stm'?{RCC_APB2ENR:0,GPIOA_CRL:0x44444444,GPIOA_ODR:0,GPIOA_IDR:0,GPIOA_BSRR:0}:
   (Number(pin.replace(/\D/g,''))>=32?{GPIO_IN1:0}:{GPIO_ENABLE:0,GPIO_OUT:0,GPIO_IN:0,GPIO_OUT_W1TS:0,GPIO_OUT_W1TC:0}),
   frame:null,halted:!code.length};
 }
 function pinNumber(s){return Number(s.pin.replace(/\D/g,''))}
 function level(s){return s.mode==='output'?s.latch:s.external==='free'?(s.pull?1:0):+s.external}
 function updateInput(s){
  const n=pinNumber(s),v=level(s);
  if(s.type==='stm')s.regs.GPIOA_IDR=u32((s.regs.GPIOA_IDR&~mask(n))|(v?mask(n):0));
  else {let b=n%32,m=mask(b),k=n>=32?'GPIO_IN1':'GPIO_IN';s.regs[k]=u32((s.regs[k]&~m)|(s.inputEnabled&&v?m:0))}
 }
 function setExternal(s,v){if(!['free','0','1'].includes(v))throw Error('Signal invalide');s.external=v;updateInput(s)}
 function execute(s,op){
  const n=pinNumber(s),b=n%32,m=mask(b),only=s.type==='esp'&&n>=34;
  const regs=s.regs,previous={...s.regs};let changes=[],route=[],message='',warning=false;
  const write=(k,v)=>{v=u32(v);changes.push({name:k,before:regs[k],value:v});regs[k]=v};
  const fail=t=>{message=t;warning=true};
  // Les registres de commande impulsionnels valent 0 en dehors de leur écriture.
  if(s.type==='stm')regs.GPIOA_BSRR=0;
  else if('GPIO_OUT_W1TS' in regs){regs.GPIO_OUT_W1TS=0;regs.GPIO_OUT_W1TC=0}
  if(op==='flash'){s.acc=0x20;route=['flash','cpu'];message='Le CPU lit la constante 0x00000020 en mémoire programme.'}
  else if(op==='store'){s.ram=s.acc;route=['cpu','ram'];message='Le CPU écrit sa valeur de travail dans la variable RAM.'}
  else if(op==='load'){s.acc=s.ram;route=['ram','cpu'];message='La variable RAM est copiée dans le registre de travail du CPU.'}
  else if(op==='prepare'){
   s.ready=true;route=['cpu','control'];
   if(s.type==='stm'){write('RCC_APB2ENR',regs.RCC_APB2ENR|4);message='IOPAEN passe à 1. L’horloge du port A est activée.'}
   else {
    s.mode='input';s.inputEnabled=false;s.pull=false;
    const k='GPIO_ENABLE';
    if(k in regs)write(k,regs[k]&~m);
    message='Le routage GPIO est sélectionné dans IO MUX et la matrice. Configurez ensuite la direction. Les horloges sont supposées disponibles.';
   }
  }else if(!s.ready)fail('Préparez le port avant de lire ou modifier ses registres.');
  else if((op==='out'||op==='pull')&&only)fail('Cette broche ESP32 accepte uniquement les entrées, sans rappel interne.');
  else if(op==='high'||op==='low'){
   if(s.mode!=='output')fail('Configurez d’abord la broche en sortie.');
   else{
    s.latch=op==='high'?1:0;route=['cpu','gpio','pin'];
    if(s.type==='stm'){
     const pulse=s.latch?m:mask(n+16);write('GPIOA_BSRR',pulse);
     write('GPIOA_ODR',s.latch?regs.GPIOA_ODR|m:regs.GPIOA_ODR&~m);
    }else{
     write(s.latch?'GPIO_OUT_W1TS':'GPIO_OUT_W1TC',m);
     write('GPIO_OUT',s.latch?regs.GPIO_OUT|m:regs.GPIO_OUT&~m);
    }
    message='Le CPU écrit un masque de commande. Le verrou de sortie reçoit '+s.latch+' et le pilote agit sur la broche.';
   }
  }else if(['out','in','pull'].includes(op)){
   s.mode=op==='out'?'output':'input';s.pull=op==='pull';s.inputEnabled=true;route=['cpu','gpio','pin'];
   if(s.type==='stm'){
    const shift=4*n,cfg=op==='out'?2:op==='pull'?8:4;
    write('GPIOA_CRL',(regs.GPIOA_CRL&~(15<<shift))|(cfg<<shift));
    if(op==='pull'){write('GPIOA_ODR',regs.GPIOA_ODR|m);s.latch=1}
    if(op==='out')s.latch=(regs.GPIOA_ODR>>>n)&1;
   }else{
    if(!only)write('GPIO_ENABLE',op==='out'?regs.GPIO_ENABLE|m:regs.GPIO_ENABLE&~m);
   }
   message=op==='out'?'Le pilote de sortie est autorisé.':op==='pull'?'Le rappel faible maintient l’entrée à 1 en l’absence de signal contraire.':'La sortie est désactivée et la lecture est autorisée.';
  }else if(op==='read'){
   if(!s.inputEnabled){fail('Configurez d’abord l’entrée.');return {route,message,warning,changes}}
   updateInput(s);s.acc=s.inputEnabled?level(s):0;route=['pin','gpio','cpu'];
   message='Le CPU lit le niveau de la broche : '+s.acc+'.';
  }
  updateInput(s);
  for(const k of ['GPIOA_IDR','GPIO_IN','GPIO_IN1']){
   if(k in regs&&regs[k]!==previous[k]&&!changes.some(c=>c.name===k))
    changes.push({name:k,before:previous[k],value:regs[k],signal:true});
  }
  return {route,message,warning,changes};
 }
 function tick(s){
  if(s.halted)return null;
  const op=s.program[s.pc],p=s.phase;
  let frame;
  if(p===0){if(s.type==='stm')s.regs.GPIOA_BSRR=0;else if('GPIO_OUT_W1TS' in s.regs){s.regs.GPIO_OUT_W1TS=0;s.regs.GPIO_OUT_W1TC=0}}
  if(p===0)frame={op,stage:'Lecture',route:['flash','cpu'],message:'Le CPU lit la prochaine opération pédagogique en mémoire programme.',changes:[]};
  else if(p===1)frame={op,stage:'Décodage',route:['cpu'],message:'Le CPU prépare l’opération « '+ops[op][0]+' ».',changes:[]};
  else if(p===2)frame={op,stage:'Exécution',...execute(s,op)};
  else frame={...s.frame,op,stage:'Résultat',message:s.frame.message,changes:s.frame.changes};
  frame.index=s.pc;s.frame=frame;
  if(p===3){s.pc++;s.phase=0;if(s.pc>=s.program.length)s.halted=true}
  else s.phase++;
  return frame;
 }
 function bits(v){return u32(v).toString(2).padStart(32,'0').match(/.{4}/g).join(' ')}
 return {profiles,ops,presets,create,tick,setExternal,level,bits,pinNumber};
});
