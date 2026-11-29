import type { PitLog, Run } from '../../../shared/race';
const key=(id:string)=>'gravel-clock:best:1:'+id;
const KEY_VERSION='gravel-clock:best:2:';
const key2=(id:string)=>KEY_VERSION+id;

function validPit(pit:PitLog|undefined):boolean {
 if(pit===undefined)return true; // 兼容旧记录，无补给记录
 if(!pit||!Array.isArray(pit.events)||!Array.isArray(pit.waits))return false;
 return pit.events.every(event=>event&&['attempt','park','leave','miss'].includes(event.kind)&&Number.isFinite(event.time))
  && pit.waits.every(wait=>wait&&Number.isFinite(wait.start)&&(wait.end===null||Number.isFinite(wait.end)));
}
function validRun(run:Run):boolean {
 if(!run||!Number.isFinite(run.time)||run.time<=0||!Array.isArray(run.samples)||run.samples.length<2||run.samples.length>5000)return false;
 let previous=-1;
 for(const sample of run.samples) {
  if(!sample||![sample.x,sample.y,sample.angle,sample.speed,sample.time].every(Number.isFinite))return false;
  if(sample.time<previous||sample.time>run.time||sample.speed<0)return false;
  previous=sample.time;
 }
 return run.samples[0].time===0&&previous===run.time&&validPit(run.pit);
}
export function readBest(id:string):Run|null {
 try {
  const raw=localStorage.getItem(key2(id))??localStorage.getItem(key(id));
  const run:Run=JSON.parse(raw??'null');
  return validRun(run)?run:null;
 } catch {return null;}
}
export function storeBest(id:string,run:Run) {
 try {localStorage.setItem(key2(id),JSON.stringify(run));return true;}catch{return false;}
}
