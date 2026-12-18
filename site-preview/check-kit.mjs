import assert from 'node:assert/strict';
import {TASKS,taskPrompt} from '../skills/oslo/app/public/agent.js';
import {agentTask} from '../skills/oslo/app/public/tools.js';
import {examples,people,peopleFor,sampleEvents} from '../skills/oslo/app/public/kit/examples.js';
import {contactTable,signalFeed} from '../skills/oslo/app/public/kit/index.js';
globalThis.location = {origin:'http://127.0.0.1:4865'};
const prompts = new Set();
for(const sample of Object.values(examples)){
  const events = sampleEvents(sample);
  if(sample.team){
    // Hyperliquid mirrors the app's demo shortlist: same names, stages, owners and trade sizes.
    const team=peopleFor(sample);
    assert.equal(team.length,sample.team.length);
    assert.equal(events.length,sample.team.reduce((n,row)=>n+row[3].length,0));
    assert.equal(events.filter(e=>e.first).length,1);
    assert.equal(events.find(e=>e.first).person.name,'Lyra Delta');
    assert.equal(events.find(e=>e.first).usd,200000);
    assert.ok(events.every((e,i)=>!i||events[i-1].hours<=e.hours));
  }else{
    assert.equal(new Set(events.map(e=>e.person.key)).size,people.length);
    assert.equal(events.filter(e=>e.person===events[0].person).length,1);
    assert.equal(events.length,30);
  }
  assert.ok(!prompts.has(sample.prompt));
  prompts.add(sample.prompt);
  const refs = {Perpetuals:'partial fills',Spot:'cancelled orders',Lending:'borrowed principal'};
  assert.ok(taskPrompt('events',{workspace:{kind:sample.product}}).includes(refs[sample.product]));
  for(const [key] of TASKS) {
    const value = taskPrompt(key,{workspace:{name:'Pilot',kind:sample.product},firstEvent:{event:sample.action}});
    assert.ok(value.includes(sample.product) && value.includes(sample.action));
    assert.ok(!prompts.has(value),key);
    prompts.add(value);
  }
}
for(const [key] of TASKS){
  const value = taskPrompt(key,{simulated:true});
  assert.ok(!prompts.has(value),key);
  prompts.add(value);
}
for (const simulated of [true,false]) {
  for (const provider of ['Blockscout','Arkham','Nansen']) {
    const value = agentTask({simulated},'other',provider);
    assert.ok(value.includes(provider) && !prompts.has(value));
    prompts.add(value);
  }
}
const input={name:'<img src=x>',key:'"><script>',stage:'<input>'};
for (const component of [contactTable,signalFeed]) assert.doesNotMatch(component([input]),/<img|<script|<input/);
console.log(prompts.size,'unique requests across products, task types and demo mode. Fixtures and escaping passed.');
