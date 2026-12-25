/* Guided, isolated teaching model. It never changes the compiled program. */
'use strict';
const L=id=>document.getElementById(id);
const lessonNames=['Un bit, une broche','Entrée ou sortie','Niveau logique','Lire un bouton','Un octet, plusieurs broches','Du code à la puce'];
let lesson=0,stage=0,selectedBit=5,learnDdr=0,learnLatch=0,learnInputs={},done=new Set(),freeExploring=false;
const learnBinary=v=>(v&255).toString(2).padStart(8,'0');
const learnMask=()=>1<<selectedBit;
function learnLevel(b){
 let d=learnDdr>>b&1,l=learnLatch>>b&1;
 return d?l:(learnInputs[b]??l);
}
function setupLesson(n,bit=5){
 lesson=n;stage=0;freeExploring=false;selectedBit=bit;learnDdr=0;learnLatch=0;learnInputs={};
 if(n===2)learnDdr=1<<bit;
 if(n===3)learnLatch=1<<bit;
 renderLesson();
}
function mark(){done.add(lesson);try{localStorage.setItem('silicium-lessons',JSON.stringify([...done]))}catch(_){}}
function finished(){return !freeExploring&&stage>=(lesson===0||lesson===1||lesson===2?1:lesson===3||lesson===4?2:3)}
function codeLines(lines,current=-1){
 const escape=s=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
 return lines.map((line,i)=>i===current?`<span class="codeCurrent">${escape(line)}</span>`:escape(line)).join('\n');
}
const learnHTMLCache=new WeakMap();
function updateLearnHTML(id,html,attribute){
 const target=L(id);
 if(learnHTMLCache.get(target)===html)return;
 learnHTMLCache.set(target,html);
 const active=document.activeElement;
 const value=active&&target.contains(active)?active.getAttribute(attribute):null;
 target.innerHTML=html;
 if(value!==null)target.querySelector('['+attribute+'="'+value+'"]')?.focus({preventScroll:true});
}
function matrix(){
 let b=selectedBit;
 let heads='<div class="mLabel">Broche</div>'+Array.from({length:8},(_,i)=>7-i).map(i=>`<button class="mHead ${i===b?'sel':''}" data-learn-bit="${i}" ${i>=6?'disabled title="Broche spéciale"':''}>PB${i}</button>`).join('');
 let row=(name,fn)=>'<div class="mLabel">'+name+'</div>'+Array.from({length:8},(_,i)=>7-i).map(i=>{
  let v=fn(i);return `<div class="mCell ${v?'one':''} ${i===b?'sel':''}">${i>=6?'—':v}</div>`;
 }).join('');
 updateLearnHTML('learnMatrix',heads+row('DDRB',i=>learnDdr>>i&1)+row('PORTB',i=>learnLatch>>i&1)+row('PINB',learnLevel),'data-learn-bit');
}
function circuit(){
 let b=selectedBit,d=learnDdr>>b&1,l=learnLatch>>b&1,v=learnLevel(b),pull=!d&&l;
 drawSharedCircuit(L('learnCircuit'),{port:'B',bit:b,direction:d,latch:l,level:v});
 let state=d?(l?'sortie haute (1)':'sortie basse (0)'):pull?'entrée avec rappel vers 1':'entrée libre';
 let explanation=explainSharedPin('B',b,d,l,v);
 if(!d&&learnInputs[b]===undefined&&!l)explanation+=' Dans ce modèle, une entrée sans connexion est lue à 0.';
 if(!d&&learnInputs[b]!==undefined)explanation+=' Le signal externe impose ici '+learnInputs[b]+'.';
 L('learnResult').innerHTML=`<b>PB${b} · ${state}</b><br>${explanation}`;
 L('learnPinBadge').textContent='PB'+b;
}
function syncFree(){
 L('learnDir').value=String(learnDdr>>selectedBit&1);
 L('learnPort').value=String(learnLatch>>selectedBit&1);
 L('learnExt').value=learnInputs[selectedBit]===undefined?'free':String(learnInputs[selectedBit]);
 L('learnExt').disabled=!!(learnDdr>>selectedBit&1);
 L('learnFreeHint').textContent=L('learnExt').disabled?'En sortie, le pilote commande la broche. Passez en entrée pour essayer un signal externe.':'En entrée, essayez 0 ou 1 pour voir la lecture PIN changer.';
}
function route(){
 let nodes=['Flash · programme','CPU · calcul','GPIO · registres','Broche · signal'];
 return '<div class="learnRoute">'+nodes.map((n,i)=>`<div class="routeNode ${i===stage?'active':i<stage?'passed':''}">${i+1} · ${n}</div>`).join('')+'</div>';
}
function renderLesson(){
 let b=selectedBit,mask=learnMask(),complete=finished();
 updateLearnHTML('lessonNav',lessonNames.map((name,i)=>`<button data-lesson="${i}" class="${i===lesson?'active':''} ${done.has(i)?'done':''}" ${i===lesson?'aria-current="step"':''}><span class="n">${done.has(i)?'✓':i+1}</span><span>${name}</span></button>`).join(''),'data-lesson');
 L('learnProgressBar').style.width=(done.size/6*100)+'%';
 L('learnProgressText').textContent=done.size+' / 6 leçons terminées';
 L('lessonNumber').textContent='LEÇON '+(lesson+1)+' / 6';
 L('lessonTitle').textContent=lessonNames[lesson];
 let intro,goal,action,feedback,lines,codeText,current=-1;
 if(lesson===0){
  intro='Un registre du port B contient plusieurs bits. À une position donnée, les bits de DDRB, PORTB et PINB correspondent à la même broche.';
  goal='Sélectionnez PB2 dans la ligne des broches. Regardez quelle colonne se colore.';
  action='Observer PB2';
  feedback=complete?'Vous avez sélectionné PB2. Le bit 2 correspond à PB2.':'La colonne colorée indique la broche observée.';
  lines=['uint8_t masque = (1 << '+b+');'];
  codeText='Décaler 1 de '+b+' positions donne le masque '+learnBinary(mask)+'. Seul le bit '+b+' vaut 1.';
 }else if(lesson===1){
  intro='Le bit de direction décide si le circuit de sortie peut piloter la broche.';
  goal='Configurez PB'+b+' en sortie. Observez le passage de DDRB['+b+'] de 0 à 1.';
  action='Mettre PB'+b+' en sortie';
  feedback=complete?'Le pilote est maintenant autorisé. Le niveau reste déterminé par PORTB.':'Au départ, la broche est une entrée.';
  lines=['DDRB |= (1 << '+b+');'];current=complete?0:-1;
  codeText='Le symbole |= fait un OU bit par bit. Il met le bit '+b+' à 1 et conserve les autres bits de DDRB.';
 }else if(lesson===2){
  intro='Quand la broche est en sortie, le verrou PORTB commande son niveau logique.';
  goal='Écrivez 1 dans PORTB['+b+'] pour placer PB'+b+' au niveau haut.';
  action='Mettre PB'+b+' à 1';
  feedback=complete?'Le bit PORTB vaut 1 et le pilote présente un niveau haut.':'DDRB vaut déjà 1 pour cette broche. PORTB vaut 0.';
  lines=['PORTB |= (1 << '+b+');'];current=complete?0:-1;
  codeText='Le masque '+learnBinary(mask)+' contient un seul 1. Le OU (|=) met ce bit à 1 sans modifier les autres. Pour le remettre à 0, on peut utiliser PORTB &= ~(1 << '+b+');';
 }else if(lesson===3){
  intro='En entrée, un bouton peut relier la broche à 0. Le rappel interne maintient normalement la broche à 1.';
  goal='Appuyez puis relâchez le bouton virtuel. Observez la valeur lue dans PINB.';
  action=stage===0?'Appuyer sur le bouton':'Relâcher le bouton';
  feedback=stage===0?'PB'+b+' est en entrée avec rappel. PINB lit 1.':stage===1?'Le bouton impose 0. PINB lit 0.':'Le rappel ramène la lecture à 1.';
  lines=['uint8_t niveau = (PINB >> '+b+') & 1;'];current=stage>0?0:-1;
  codeText='PINB fournit le niveau lu. >> '+b+' place le bit choisi tout à droite. Ensuite, & 1 garde uniquement ce bit et efface les autres.';
 }else if(lesson===4){
  intro='Un octet contient huit positions. Chaque position des registres du port B correspond à une broche du port. Une seule écriture peut donc configurer plusieurs broches.';
  goal='Configurez PB5 et PB2 en sorties, puis placez seulement PB5 à 1.';
  action=stage===0?'Configurer les deux sorties':'Écrire les niveaux';
  feedback=stage===0?'Les autres bits valent 0 dans cette expérience.':stage===1?'DDRB vaut 00100100 : PB5 et PB2 sont des sorties.':'PB5 est haute et PB2 est basse.';
  lines=['DDRB = 0b00100100;','PORTB = 0b00100000;'];current=stage===0?-1:stage===1?0:1;
  codeText='Le bit 5 vaut 32 et le bit 2 vaut 4. 32 + 4 = 36, soit 00100100 en binaire.';
 }else{
  intro='Le programme est conservé en Flash. Le CPU lit les instructions et écrit dans les registres du port. La SRAM sert aux données de travail.';
  goal='Suivez la lecture, la configuration de PB5 et l’écriture du niveau.';
  action=['Lire le programme','Configurer la sortie','Écrire le niveau'][Math.min(stage,2)];
  feedback=['Le CPU peut lire le programme en Flash.','Le CPU prépare les opérations du programme.','DDRB autorise le pilote de PB5.','PORTB commande maintenant PB5 à 1.'][Math.min(stage,3)];
  lines=['DDRB |= (1 << 5);','PORTB |= (1 << 5);'];current=stage===2?0:stage===3?1:-1;
  codeText='Le compilateur traduit ces lignes en instructions machine. Le parcours illustre les étapes principales. Le mode complet montre les octets réellement compilés.';
 }
 L('lessonIntro').textContent=intro;L('lessonGoal').textContent=goal;
 L('lessonAction').textContent=freeExploring?'Reprendre la leçon':complete?'Expérience terminée ✓':action;
 L('lessonAction').disabled=complete;
 L('lessonFeedback').textContent=freeExploring?'Vous explorez librement. Reprenez la leçon pour retrouver son état de départ.':feedback;L('lessonFeedback').classList.toggle('success',complete);
 L('lessonNext').disabled=!complete;
 L('dockAction').textContent=L('lessonAction').textContent;L('dockAction').disabled=complete;
 L('dockNext').disabled=!complete;L('dockNext').textContent=lesson===5?'Mode complet →':'Suite →';
 L('lessonNext').textContent=lesson===5?'Ouvrir l’atelier complet →':'Leçon suivante →';
 L('learnCode').innerHTML=codeLines(lines,current);
 L('learnCodeText').textContent=codeText;
 matrix();circuit();syncFree();
 if(lesson===5)L('learnResult').insertAdjacentHTML('beforeend',route());
}
L('lessonNav').onclick=e=>{
 let b=e.target.closest('[data-lesson]');if(b){setupLesson(+b.dataset.lesson);pulseMotion()}
};
L('learnMatrix').onclick=e=>{
 let b=e.target.closest('[data-learn-bit]');if(!b||b.disabled)return;
 let bit=+b.dataset.learnBit;
 if(lesson>=1&&lesson<=3){setupLesson(lesson,bit);pulseMotion();return}
 selectedBit=bit;
 if(lesson===0){stage=bit===2?1:0;if(stage)mark()}
 renderLesson();pulseMotion();
};
L('lessonAction').onclick=()=>{
 if(freeExploring){setupLesson(lesson,selectedBit);return}
 if(finished())return;
 let m=learnMask();
 if(lesson===0){selectedBit=2;stage=1}
 else if(lesson===1){learnDdr|=m;stage=1}
 else if(lesson===2){learnDdr|=m;learnLatch|=m;stage=1}
 else if(lesson===3){
  learnDdr&=~m;learnLatch|=m;
  if(stage===0)learnInputs[selectedBit]=0;else delete learnInputs[selectedBit];stage++;
 }
 else if(lesson===4){selectedBit=stage===0?5:selectedBit;if(stage===0)learnDdr=0x24;else learnLatch=0x20;stage++}
 else {selectedBit=5;if(stage===1)learnDdr|=1<<5;if(stage===2)learnLatch|=1<<5;stage++}
 if(finished())mark();renderLesson();pulseMotion();
};
L('lessonNext').onclick=()=>{if(!finished())return;if(lesson===5)advanced(true);else setupLesson(lesson+1)};
L('dockAction').onclick=()=>L('lessonAction').onclick();
L('dockNext').onclick=()=>{L('lessonNext').onclick();window.scrollTo({top:0,behavior:'auto'})};
function changeFree(){
 freeExploring=true;
 let m=learnMask(),d=+L('learnDir').value,l=+L('learnPort').value,v=L('learnExt').value;
 learnDdr=(learnDdr&~m)|(d?m:0);learnLatch=(learnLatch&~m)|(l?m:0);
 if(v==='free')delete learnInputs[selectedBit];else learnInputs[selectedBit]=+v;
 renderLesson();pulseMotion();
}
for(const id of ['learnDir','learnPort','learnExt'])L(id).onchange=changeFree;
L('learnReset').onclick=()=>{done.clear();try{localStorage.removeItem('silicium-lessons')}catch(_){}setupLesson(0)};
function advanced(on){
 if(!on){pause();if(machine)render();}
 document.body.classList.toggle('beginner-mode',!on);
 L('modeSwitch').textContent=on?'Parcours débutant':'Mode complet';
 if(typeof refreshTheme==='function')refreshTheme();
 window.scrollTo({top:0,behavior:'auto'});
}
L('modeSwitch').onclick=()=>advanced(document.body.classList.contains('beginner-mode'));
L('openAdvanced').onclick=()=>advanced(true);
const fullHelp=L('help').onclick;
L('help').onclick=()=>{
 if(!document.body.classList.contains('beginner-mode')){if(fullHelp)fullHelp();return}
 dialog('Aide du parcours',`<p>Commencez par la première leçon. Le bouton « À vous de jouer » vous guide dans chaque expérience. La colonne colorée indique la broche observée.</p>
 <p>DDRB règle la direction, PORTB commande le niveau ou le rappel et PINB permet de lire la broche. Chaque position correspond à une broche du port.</p>
 <p>« Explorer librement » permet de modifier la broche sélectionnée. Le mode complet conserve l’éditeur C et la simulation AVR.</p>`);
};
try{let saved=JSON.parse(localStorage.getItem('silicium-lessons')||'[]');done=new Set(saved.filter(n=>Number.isInteger(n)&&n>=0&&n<6))}catch(_){}
let first=Array.from({length:6},(_,i)=>i).find(i=>!done.has(i))??0;
setupLesson(first);
