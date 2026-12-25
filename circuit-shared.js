/* Shared teaching schematic. The electrical drawing is a logical equivalent. */
const sharedCircuitCache=new WeakMap(),diagramHTMLCache=new WeakMap();
// Keep keyboard focus on the same control when a diagram is refreshed.
function replaceDiagramHTML(target,html,attribute){
 if(diagramHTMLCache.get(target)===html)return;
 diagramHTMLCache.set(target,html);
 const active=document.activeElement;
 let key=active&&target.contains(active)?active.getAttribute(attribute):null;
 target.innerHTML=html;
 if(key!==null&&/^[a-zA-Z0-9_-]+$/.test(key))
  target.querySelector('['+attribute+'="'+key+'"]')?.focus({preventScroll:true});
}
function drawSharedCircuit(target,{port='B',bit=5,direction=0,latch=0,level=0,alternate=false,controlLabel=null,dataLabel=null,readLabel=null,pinLabel=null,controlValue=null,dataValue=null,pullActive=null,pullText=null,showPullWire=true}){
 const signature=JSON.stringify([port,bit,direction,latch,level,alternate,controlLabel,dataLabel,readLabel,pinLabel,controlValue,dataValue,pullActive,pullText,showPullWire]);
 if(sharedCircuitCache.get(target)===signature)return;
 sharedCircuitCache.set(target,signature);
 const b=bit,d=direction,l=latch,v=level,pull=pullActive??(!d&&l);
 const wire=(path,on,back=false)=>`<path d="${path}" class="lWire ${on?(back?'return':'active'):''}"/>`;
 const box=(x,y,w,h,on)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="9" class="lBox ${on?'on':''}"/>`;
 const txt=(x,y,s,cls='lText',anchor='start')=>`<text x="${x}" y="${y}" class="${cls}" text-anchor="${anchor}">${s}</text>`;
 target.innerHTML=`<svg viewBox="0 0 640 205" role="img" aria-label="Circuit de P${port}${b} : direction ${d}, verrou ${l}, lecture ${v}">
 ${wire('M146 40 H225 V67 H263',!!d)}
 ${wire('M146 120 H210 V91 H263',!!d&&!alternate)}
 ${showPullWire?wire('M146 120 H188 V167 H245 M291 167 H425 V109 H445',!!pull):''}
 ${showPullWire?`<path d="M245 167 l5 -6 7 12 7 -12 7 12 7 -12 7 12 6 -6" class="lResistor ${pull?'on':''}"/>`:''}
 ${wire('M379 82 H445',!!d)}
 ${alternate?wire('M321 133 V111',true):''}
 ${wire('M492 106 V163 H525',true,true)}
 ${d?'<path d="M253 63 L263 67 L253 71 Z M435 78 L445 82 L435 86 Z" class="flowTip"/>':''}
 <path d="M515 159 L525 163 L515 167 Z" class="returnTip"/>
 ${box(12,16,134,49,!!d)}${txt(24,35,controlLabel||'DDR'+port+'['+b+']')}${txt(24,55,'= '+(controlValue??d),'lValue')}
 ${box(12,96,134,49,!!l)}${txt(24,115,dataLabel||'PORT'+port+'['+b+']')}${txt(24,136,'= '+(dataValue??l),'lValue')}
 ${box(263,53,116,58,!!d)}${txt(321,74,alternate?'Timer':'Pilote','lText','middle')}${txt(321,94,d?'autorisé':'désactivé','lSmall','middle')}
 ${alternate?box(270,133,102,27,true)+txt(321,151,'OC0A','lSmall','middle'):''}
 ${txt(216,32,'Direction','lSmall')}${txt(212,130,'Niveau','lSmall')}
 ${showPullWire?txt(268,155,'R','lSmall','middle'):''}
 ${txt(280,184,pullText||(pull?'Rappel actif':'Rappel désactivé'),'lSmall','middle')}
 ${box(445,55,94,54,!!v)}${txt(492,76,pinLabel||'P'+port+b,'lText','middle')}${txt(492,98,String(v),'lValue','middle')}
 ${box(525,139,105,47,!!v)}${txt(577,157,readLabel||'PIN'+port+'['+b+']','lText','middle')}${txt(577,178,'= '+v,'lValue','middle')}
 ${txt(452,130,'Lecture','lSmall')}
 </svg>
 <div class="circuitLegend"><span><i></i> Chemin de commande autorisé</span><span><i></i> Retour de lecture</span><small>Les chiffres indiquent les niveaux logiques.</small></div>
 <div class="compactCircuit" aria-label="Circuit de la broche">
  <div><small>Direction</small><b>${controlLabel||'DDR'+port+'['+b+']'} = ${controlValue??d}</b></div>
  <div><small>Niveau mémorisé</small><b>${dataLabel||'PORT'+port+'['+b+']'} = ${dataValue??l}</b></div>
  <div class="compactFlow"><span class="flowArrow">↓</span> ${alternate?'Timer0 → pilote':'Commande du pilote'} · ${d?'autorisé':'désactivé'}</div>
  <div><small>Broche</small><b>${pinLabel||'P'+port+b} = ${v}</b></div>
  <div><small>Lecture</small><b>${readLabel||'PIN'+port+'['+b+']'} = ${v}</b></div>
  <div class="compactFlow">${pullText||(pull?'Rappel actif':'Rappel désactivé')}</div>
 </div>`;
}
function explainSharedPin(port,bit,d,l,v,alternate=false){
 const pin='P'+port+bit,ddr='DDR'+port+'['+bit+']',out='PORT'+port+'['+bit+']',input='PIN'+port+'['+bit+']';
 if(d&&alternate)return `${ddr} = 1 autorise la sortie. Le périphérique, par exemple un minuteur, choisit alors le signal envoyé au pilote de ${pin}. ${input} indique le niveau présent sur la broche.`;
 if(d)return `${ddr} = 1 ouvre le chemin de commande vers le circuit de sortie. Le bit ${out} vaut ${l} : le circuit cherche donc à placer ${pin} au niveau ${l?'haut, proche de la tension d’alimentation':'bas, proche de 0 volt'}. Le circuit de lecture rapporte actuellement ${input} = ${v}.`;
 if(l)return `${ddr} = 0 coupe la commande de sortie : la broche peut recevoir un signal. Avec ${out} = 1, une petite résistance interne relie faiblement la broche à l’alimentation. Sans signal extérieur contraire, la lecture ${input} vaut 1. Un bouton relié à 0 volt peut la faire passer à 0 ; ici elle vaut ${v}.`;
 return `${ddr} = 0 coupe la commande de sortie et ${out} = 0 désactive la résistance de rappel. Un appareil extérieur peut alors fixer la tension de ${pin}. Le circuit de lecture observe cette tension : ${input} vaut ici ${v}.`;
}
