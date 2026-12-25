/* Educational ATmega328P instruction runner. Disassembly is produced by avr-objdump.
   Unsupported instructions stop execution explicitly. */
(function(root){
'use strict';
const ioNames={0x23:'PINB',0x24:'DDRB',0x25:'PORTB',0x26:'PINC',0x27:'DDRC',0x28:'PORTC',0x29:'PIND',0x2a:'DDRD',0x2b:'PORTD',0x35:'TIFR0',0x44:'TCCR0A',0x45:'TCCR0B',0x46:'TCNT0',0x47:'OCR0A',0x5d:'SPL',0x5e:'SPH',0x5f:'SREG'};
const bin=n=>(n&255).toString(2).padStart(8,'0');
const hex=(n,w=2)=>(n>>>0).toString(16).toUpperCase().padStart(w,'0');
class Machine{
 constructor(image){
  this.image=image;this.mem=new Uint8Array(0x900);this.mem[0x5d]=0xff;this.mem[0x5e]=8;
  this.pc=0;this.cycles=0;this.count=0;this.inputs={};this.access=[];this.halted=false;this.reason='';this.divRemainder=0;
 }
 get sp(){return this.mem[0x5d]|this.mem[0x5e]<<8}
 set sp(v){this.mem[0x5d]=v&255;this.mem[0x5e]=(v>>8)&15}
 get sr(){return this.mem[0x5f]}
 set sr(v){this.mem[0x5f]=v&255}
 flag(b){return this.sr>>b&1}
 flags(mask,v){this.sr=(this.sr&~mask)|(v&mask)}
 pin(p,b){
  let base={B:0x23,C:0x26,D:0x29}[p],d=this.mem[base+1]>>b&1,l=this.mem[base+2]>>b&1;
  if(d&&p==='D'&&b===6&&this.pwmDiv())return +(this.mem[0x46]<=this.mem[0x47]);
  return d?l:(this.inputs[p+b]??l);
 }
 pwmDiv(){let a=this.mem[0x44],b=this.mem[0x45];return (a&3)===3&&!(b&8)&&(a&0xc0)===0x80?[0,1,8,64,256,1024,0,0][b&7]:0}
 peek(a){
  if([0x23,0x26,0x29].includes(a)){
   let p=({35:'B',38:'C',41:'D'})[a],v=0;
   for(let b=0;b<(p==='C'?7:8);b++)v|=this.pin(p,b)<<b;
   return v;
  }
  return this.mem[a]??0;
 }
 checkPeripheral(a){
  const known=[0x23,0x24,0x25,0x26,0x27,0x28,0x29,0x2a,0x2b,0x35,0x44,0x45,0x46,0x47,0x5d,0x5e,0x5f];
  if(a>=0x20&&a<0x100&&!known.includes(a))throw Error('Périphérique non modélisé à l’adresse de données 0x'+hex(a,4)+'.');
 }
 read(a){
  if(a<0||a>=this.mem.length)throw Error('Adresse de données hors modèle : 0x'+hex(a,4));
  this.checkPeripheral(a);let v=this.peek(a);if(a>=0x20)this.access.push({type:'lecture',addr:a,value:v});return v;
 }
 write(a,v){
  if(a<0||a>=this.mem.length)throw Error('Adresse de données hors modèle : 0x'+hex(a,4));
  this.checkPeripheral(a);v&=255;if([0x26,0x27,0x28].includes(a))v&=0x7f;let before=this.peek(a);
  if([0x23,0x26,0x29].includes(a))this.mem[a+2]^=v;
  else if(a===0x35)this.mem[a]&=~v;
  else this.mem[a]=v;
  if(a>=0x20)this.access.push({type:'écriture',addr:a,value:v,before,after:this.peek(a)});
 }
 push(v){let s=this.sp;if(s<0x100||s>0x8ff)throw Error('Pile hors SRAM.');this.mem[s]=v&255;this.access.push({type:'écriture',addr:s,value:v&255});this.sp=s-1}
 pop(){let s=this.sp+1;if(s<0x100||s>0x8ff)throw Error('Pile hors SRAM.');this.sp=s;let v=this.mem[s];this.access.push({type:'lecture',addr:s,value:v});return v}
 call(addr,next){let w=next>>1;this.push(w&255);this.push(w>>8);return addr}
 ret(){let hi=this.pop(),lo=this.pop();return ((hi<<8)|lo)<<1}
 tick(n){
  this.cycles+=n;
  let a=this.mem[0x44],b=this.mem[0x45],cs=b&7,mode=(a&3)|((b>>1)&4);
  if(!cs)return;
  if(cs>5||![0,2,3].includes(mode))throw Error('Mode ou horloge Timer0 non modélisé.');
  let div=[0,1,8,64,256,1024][cs],total=this.divRemainder+n,inc=Math.floor(total/div);
  this.divRemainder=total%div;
  for(let i=0;i<inc;i++){
   let old=this.mem[0x46],v=mode===2&&old===this.mem[0x47]?0:(old+1)&255;
   this.mem[0x46]=v;if(old===255&&mode!==2)this.mem[0x35]|=1;
   if(v===this.mem[0x47])this.mem[0x35]|=2;
  }
 }
 step(){
  if(this.halted)return null;
  this.access=[];let pc=this.pc,ins=this.image.instructions[pc];
  if(!ins){this.halted=true;this.reason='Aucune instruction décodée à 0x'+hex(pc,4);return null}
  let op=ins.op,args=ins.args.split(';')[0].trim().split(',').map(x=>x.trim()).filter(Boolean);
  let next=pc+ins.bytes.length,cycles=1,old=this.mem.slice(0,32),sreg=this.sr,detail='',busFlash=null;
  const ri=x=>{let m=/^r(\d+)$/.exec(x);if(!m||+m[1]>31)throw Error('Registre invalide : '+x);return +m[1]};
  let operands=[];const R=x=>{let v=this.mem[ri(x)];operands.push({reg:x,value:v});return v},W=(x,v)=>{this.mem[ri(x)]=v&255};
  const num=x=>{let n=Number(x);if(!Number.isFinite(n))throw Error('Opérande invalide : '+x);return n};
  const target=()=>{let m=/;\s*0x([\da-f]+)/i.exec(ins.args);if(m)return parseInt(m[1],16);if(/^0x/i.test(args[0]||''))return num(args[0]);throw Error('Cible inconnue : '+ins.args)};
  const logic=v=>{v&=255;let n=v>>7;this.flags(0x1e,(v===0?2:0)|(n<<2)|(n<<4));return v};
  const add=(a,b,c=0)=>{let t=a+b+c,v=t&255,n=v>>7,ov=(~(a^b)&(a^v)&128)?1:0,h=((a&15)+(b&15)+c>15)?1:0;this.flags(0x3f,(t>255?1:0)|(v===0?2:0)|(n<<2)|(ov<<3)|((n^ov)<<4)|(h<<5));return v};
  const sub=(a,b,c=0,chain=false)=>{let t=a-b-c,v=t&255,n=v>>7,ov=((a^b)&(a^v)&128)?1:0,h=((a&15)<((b&15)+c))?1:0,z=v===0&&(!chain||this.flag(1));this.flags(0x3f,(t<0?1:0)|(z?2:0)|(n<<2)|(ov<<3)|((n^ov)<<4)|(h<<5));return v};
  const ptr=x=>{
   let m=/^(-)?([XYZ])(?:\+(\d*)?)?$/.exec(x);if(!m)throw Error('Pointeur non pris en charge : '+x);
   let i={X:26,Y:28,Z:30}[m[2]],v=this.mem[i]|this.mem[i+1]<<8;
   const set=v=>{this.mem[i]=v&255;this.mem[i+1]=v>>8&255};
   if(m[1]){v=(v-1)&65535;set(v)}
   let q=m[3]?+m[3]:0,addr=(v+q)&65535;
   return {addr,post:()=>{if(x.endsWith('+'))set((v+1)&65535)}};
  };
  try{
   let a=args[0],b=args[1],x,y,v;
   switch(op){
    case 'nop':case 'wdr':break;
    case 'ldi':case 'ser':W(a,op==='ser'?255:num(b));break;
    case 'mov':W(a,R(b));break;
    case 'movw':{let d=ri(a),s=ri(b);this.mem[d]=this.mem[s];this.mem[d+1]=this.mem[s+1];break}
    case 'in':W(a,this.read(num(b)+0x20));detail='Lecture E/S vers le registre de travail.';break;
    case 'out':this.write(num(a)+0x20,R(b));detail='Écriture du registre de travail dans l’espace E/S.';break;
    case 'sbi':case 'cbi':{
     let addr=num(a)+0x20,bit=num(b),mask=1<<bit;
     // SBI/CBI on PIN uses the selected bit only.
     x=this.read(addr);
     if([0x23,0x26,0x29].includes(addr))this.write(addr,op==='sbi'?mask:0);
     else this.write(addr,op==='sbi'?x|mask:x&~mask);
     detail=(op==='sbi'?'Mise à 1':'Mise à 0')+' du bit '+bit+' à l’adresse E/S 0x'+hex(num(a))+'.';cycles=2;break;
    }
    case 'lds':W(a,this.read(num(b)));cycles=2;break;
    case 'sts':this.write(num(a),R(b));cycles=2;break;
    case 'ld':case 'ldd':{let p=ptr(b);W(a,this.read(p.addr));p.post();cycles=2;break}
    case 'st':case 'std':{let p=ptr(a);this.write(p.addr,R(b));p.post();cycles=2;break}
    case 'lpm':{let p=ptr(b||'Z');v=this.image.flash[p.addr]??255;busFlash={addr:p.addr,value:v};W(a||'r0',v);p.post();cycles=3;break}
    case 'push':this.push(R(a));cycles=2;break;
    case 'pop':W(a,this.pop());cycles=2;break;
    case 'jmp':case 'rjmp':next=target();cycles=op==='jmp'?3:2;break;
    case 'call':case 'rcall':next=this.call(target(),next);cycles=op==='call'?4:3;break;
    case 'ijmp':case 'icall':{let t=(this.mem[30]|this.mem[31]<<8)<<1;next=op==='icall'?this.call(t,next):t;cycles=op==='icall'?3:2;break}
    case 'ret':case 'reti':next=this.ret();if(op==='reti')this.sr|=128;cycles=4;break;
    case 'add':case 'adc':W(a,add(R(a),R(b),op==='adc'?this.flag(0):0));break;
    case 'lsl':case 'rol':x=R(a);W(a,add(x,x,op==='rol'?this.flag(0):0));break;
    case 'sub':case 'sbc':case 'cp':case 'cpc':case 'cpi':case 'subi':case 'sbci':{
     x=R(a);y=['cpi','subi','sbci'].includes(op)?num(b):R(b);
     v=sub(x,y,['sbc','cpc','sbci'].includes(op)?this.flag(0):0,['sbc','cpc','sbci'].includes(op));
     if(!['cp','cpc','cpi'].includes(op))W(a,v);break;
    }
    case 'and':case 'andi':case 'or':case 'ori':case 'eor':case 'clr':case 'tst':{
     x=R(a);y=b?(op==='andi'||op==='ori'?num(b):R(b)):x;
     v=op==='clr'?0:op==='tst'?x:op==='and'||op==='andi'?x&y:op==='or'||op==='ori'?x|y:x^y;
     v=logic(v);if(op!=='tst')W(a,v);break;
    }
    case 'com':v=logic(~R(a));W(a,v);this.sr|=1;break;
    case 'neg':x=R(a);v=sub(0,x);W(a,v);break;
    case 'inc':case 'dec':{
     x=R(a);v=(x+(op==='inc'?1:-1))&255;let n=v>>7,ov=+(op==='inc'?v===128:v===127);
     this.flags(0x1e,(v===0?2:0)|(n<<2)|(ov<<3)|((n^ov)<<4));W(a,v);break;
    }
    case 'lsr':case 'asr':case 'ror':{
     x=R(a);let c=x&1;v=(x>>1)|(op==='asr'?x&128:op==='ror'?this.flag(0)<<7:0);
     let n=v>>7,ov=n^c;this.flags(0x1f,(c)|(v===0?2:0)|(n<<2)|(ov<<3)|((n^ov)<<4));W(a,v);break;
    }
    case 'swap':x=R(a);W(a,(x<<4)|(x>>4));break;
    case 'adiw':case 'sbiw':{
     let d=ri(a),old=this.mem[d]|this.mem[d+1]<<8,k=num(b),res=(old+(op==='adiw'?k:-k))&65535;
     let n=res>>15,ov=op==='adiw'?+( !(old&0x8000)&&!!(res&0x8000)): +(!!(old&0x8000)&&!(res&0x8000));
     let c=op==='adiw'?+(!!(old&0x8000)&&!(res&0x8000)): +(!(old&0x8000)&&!!(res&0x8000));
     this.flags(0x1f,c|(res===0?2:0)|(n<<2)|(ov<<3)|((n^ov)<<4));this.mem[d]=res&255;this.mem[d+1]=res>>8;cycles=2;break;
    }
    case 'mul':case 'muls':case 'mulsu':{
     x=R(a);y=R(b);if(op==='muls'||op==='mulsu')x=(x<<24)>>24;if(op==='muls')y=(y<<24)>>24;
     v=(x*y)&65535;this.mem[0]=v&255;this.mem[1]=v>>8;this.flags(3,(v===0?2:0)|(v>>15));cycles=2;break;
    }
    case 'bst':this.flags(64,(R(a)>>num(b)&1)<<6);break;
    case 'bld':x=R(a);v=1<<num(b);W(a,(x&~v)|(this.flag(6)?v:0));break;
    case 'bset':this.sr|=1<<num(a);break;
    case 'bclr':this.sr&=~(1<<num(a));break;
    case 'cli':this.sr&=127;break;
    case 'sei':this.sr|=128;break;
    case 'clc':case 'clz':case 'cln':case 'clv':case 'cls':case 'clh':case 'clt':
    case 'sec':case 'sez':case 'sen':case 'sev':case 'ses':case 'seh':case 'set':{
     let map={c:0,z:1,n:2,v:3,s:4,h:5,t:6},bit=map[op[2]];if(op[0]==='s')this.sr|=1<<bit;else this.sr&=~(1<<bit);break;
    }
    case 'sbrc':case 'sbrs':case 'sbic':case 'sbis':case 'cpse':{
     let bit=op==='sbic'||op==='sbis'?(this.read(num(a)+32)>>num(b)&1):op==='cpse'?+(R(a)===R(b)):(R(a)>>num(b)&1);
     let skip=op==='sbrc'||op==='sbic'?!bit:!!bit;
     if(skip){let ni=this.image.instructions[next];if(!ni)throw Error('Instruction à ignorer inconnue.');next+=ni.bytes.length;cycles=1+ni.bytes.length/2}break;
    }
    default:{
     const cond={breq:[1,1],brne:[1,0],brcs:[0,1],brcc:[0,0],brlo:[0,1],brsh:[0,0],brmi:[2,1],brpl:[2,0],brvs:[3,1],brvc:[3,0],brlt:[4,1],brge:[4,0],brhs:[5,1],brhc:[5,0],brts:[6,1],brtc:[6,0],brie:[7,1],brid:[7,0]};
     if(cond[op]){let [bit,val]=cond[op];if(this.flag(bit)===val){next=target();cycles=2}}
     else if(op==='brbs'||op==='brbc'){if(this.flag(num(a))===(op==='brbs'?1:0)){next=target();cycles=2}}
     else throw Error('Instruction non prise en charge : '+op+' à 0x'+hex(pc,4));
    }
   }
   this.pc=next;this.tick(cycles);this.count++;
   if(!(sreg&128)&&(this.sr&128)){this.halted=true;this.reason='Interruptions activées : leur traitement n’est pas modélisé.'}
  }catch(e){this.halted=true;this.reason=e.message;return null}
  let changes=[];for(let i=0;i<32;i++)if(old[i]!==this.mem[i])changes.push({reg:'r'+i,before:old[i],after:this.mem[i]});
  return {pc,next:this.pc,op,args:ins.args,bytes:ins.bytes,line:ins.line,access:[...this.access],changes,sregBefore:sreg,sregAfter:this.sr,cycles,detail,busFlash,operands};
 }
}
root.AvrMachine={Machine,bin,hex,ioNames};
if(typeof module!=='undefined'&&module.exports)module.exports=root.AvrMachine;
})(typeof globalThis!=='undefined'?globalThis:this);
