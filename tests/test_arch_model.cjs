const test=require('node:test');
const assert=require('node:assert/strict');
const A=require('../arch-model.js');
function run(s){let frames=[];while(!s.halted)frames.push(A.tick(s));return frames}
test('STM32 refuse les accès avant activation du port',()=>{
 const s=A.create('stm','PA5',['out','high']);const f=run(s);
 assert.equal(f[2].warning,true);assert.equal(s.regs.GPIOA_ODR,0);
});
test('STM32 configure quatre bits par broche et utilise BSRR',()=>{
 const s=A.create('stm','PA5',['prepare','out','high','low']);const f=run(s);
 assert.equal(s.regs.RCC_APB2ENR&4,4);
 assert.equal((s.regs.GPIOA_CRL>>>20)&15,2);
 assert.equal(s.regs.GPIOA_ODR&32,0);
 assert.equal(f[10].changes.find(c=>c.name==='GPIOA_BSRR').value,32);
 assert.equal(f[14].changes.find(c=>c.name==='GPIOA_BSRR').value,0x200000);
});
test('STM32 rappel et signal externe',()=>{
 const s=A.create('stm','PA2',['prepare','pull','read']);A.setExternal(s,'0');run(s);
 assert.equal((s.regs.GPIOA_CRL>>>8)&15,8);assert.equal(s.regs.GPIOA_ODR&4,4);assert.equal(s.acc,0);
 A.setExternal(s,'free');assert.equal(s.regs.GPIOA_IDR&4,4);
});
test('ESP32 commande de sortie et lecture',()=>{
 const s=A.create('esp','GPIO18',['prepare','out','high','read','low']);const f=run(s);
 assert.equal(f[10].changes.find(c=>c.name==='GPIO_OUT_W1TS').value,1<<18);
 assert.equal(s.acc,1);assert.equal(s.regs.GPIO_OUT,0);assert.equal(s.regs.GPIO_ENABLE,1<<18);
});
test('ESP32 entrée seule et absence de rappel',()=>{
 const s=A.create('esp','GPIO34',['prepare','out','pull','in','read']);A.setExternal(s,'1');const f=run(s);
 assert.equal(f[6].warning,true);assert.equal(f[10].warning,true);assert.equal(s.acc,1);
 assert.equal(s.regs.GPIO_IN1,4);assert.equal('GPIO_OUT' in s.regs,false);
});
test('Lecture Flash et copie en RAM passent par le CPU',()=>{
 const s=A.create('stm','PA0',['flash','store','load']);const f=run(s);
 assert.equal(s.ram,32);assert.equal(s.acc,32);
 assert.deepEqual(f[2].route,['flash','cpu']);assert.deepEqual(f[6].route,['cpu','ram']);
 assert.deepEqual(f[10].route,['ram','cpu']);
});
test('Les étapes et la fin sont cohérentes',()=>{
 const s=A.create('stm','PA0',['prepare']);const f=run(s);
 assert.deepEqual(f.map(x=>x.stage),['Lecture','Décodage','Exécution','Résultat']);
 assert.equal(s.halted,true);assert.equal(A.tick(s),null);
 assert.throws(()=>A.create('stm','PA15',[]));
 assert.throws(()=>A.create('esp','GPIO18',['inconnu']));
});
