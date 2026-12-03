import test from 'node:test';
import assert from 'node:assert/strict';
import { GenerationQueue } from '../generation.js';

const tick=()=>new Promise(resolve=>setTimeout(resolve,0));
test('serializes host generation and discards cancelled result',async()=>{
    const started=[];let complete,stopped=0;
    const queue=new GenerationQueue(async prompt=>{started.push(prompt);if(prompt==='first')await new Promise(r=>complete=r);return prompt;},()=>{stopped++;complete();});
    const first=queue.run('a','first').catch(e=>e.name),second=queue.run('b','second');
    await tick();assert.deepEqual(started,['first']);queue.cancel('a');
    assert.equal(await first,'AbortError');assert.equal(await second,'second');
    assert.equal(stopped,1);assert.deepEqual(started,['first','second']);
});
test('queued cancellation never stops active generation',async()=>{
    let complete,stopped=0;const started=[];
    const queue=new GenerationQueue(async prompt=>{started.push(prompt);if(prompt==='first')await new Promise(r=>complete=r);return prompt;},()=>stopped++);
    const first=queue.run('a','first'),second=queue.run('b','second').catch(e=>e.name);
    await tick();queue.cancel('b');assert.equal(await second,'AbortError');assert.equal(stopped,0);
    complete();assert.equal(await first,'first');await tick();assert.deepEqual(started,['first']);
});
test('blocks requests while another host generation is running',async()=>{
    const queue=new GenerationQueue(()=>{throw Error('must not run');},()=>{},()=>true);
    await assert.rejects(queue.run('a','request'),/其他生成/);
});
