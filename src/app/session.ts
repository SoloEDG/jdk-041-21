import { computed,onMounted,onUnmounted,ref,shallowRef } from 'vue';
import type { PitLog, Run, Sample } from '../shared/race';
import { tracks,spawn } from '../features/track';
import { drive,useControls } from '../features/drive';
import { surfaceAt } from '../features/surface';
import { hitGate,maxDuration,sampleInterval } from '../features/timing';
import { ghostAt,readBest,storeBest } from '../features/ghost';
import { createPit,finalizePit,inBerth,pitLogAt,pitStep,reviewLog,stationFrame } from '../features/station';

/** 补给站串在原有检查点顺序里：第一个检查点之前必须先完成补给。 */
const SUPPLY_GATE=1;

export function useRace() {
 const index=ref(0),track=computed(()=>tracks[index.value]),controls=useControls();
 const car=shallowRef(spawn(track.value)),next=ref(1),elapsed=ref(0),racing=ref(false),status=ref('');
 const best=shallowRef<Run|null>(readBest(track.value.id)),shown=ref(true);
 const surface=computed(()=>surfaceAt(track.value,car.value));
 const frame=computed(()=>stationFrame(track.value));
 /** 上一场比赛的补给记录：重赛/换车后仍可回看。 */
 const lastPit=shallowRef<PitLog|null>(null);
 const pit=shallowRef(createPit(track.value.station?.id??'none',!!track.value.station));
 const ghost=computed(()=>shown.value&&elapsed.value>0?ghostAt(best.value,elapsed.value):null);
 const preview=computed<PitLog|null>(()=>shown.value&&best.value?.pit?pitLogAt(best.value.pit,elapsed.value):null);
 /** 预览幽灵此刻仍真实占着泊位时，本车到站只能排队。 */
 const blocked=computed(()=>{
  const log=preview.value,station=frame.value,ghostCar=ghost.value;
  if(!station)return false;
  if(log) {
   const park=log.events.filter(event=>event.kind==='park').at(-1)??null;
   const leave=log.events.filter(event=>event.kind==='leave').at(-1)??null;
   if(park&&(!leave||park.time>leave.time))return true;
  }
  return !!(ghostCar&&inBerth(ghostCar,station));
 });
 const pitDone=computed(()=>pit.value.completed);
 let samples:Sample[]=[], request=0, last=0;
 function reset(i=index.value) {
  // 同一条赛道重赛时封存上一次记录供回看；换赛道则清空，避免串场。
  if(i===index.value) {
   if(pit.value.events.length||pit.value.waits.length)lastPit.value=reviewLog(finalizePit(pit.value,elapsed.value));
  } else lastPit.value=null;
  // 重赛也会重置 ghost 时间轴，预览记录随之重新从零开始。
  index.value=i;car.value=spawn(track.value);next.value=1;elapsed.value=0;racing.value=false;
  status.value='';samples=[];controls.reset();best.value=readBest(track.value.id);
  pit.value=createPit(track.value.station?.id??'none',!!track.value.station);
 }
 function start() {reset();racing.value=true;samples=[{...car.value,time:0}];}
 function tick(now:number) {
  const delta=last?Math.min(40,now-last):0;last=now;
  if(racing.value&&delta) {
   const before=car.value;
   car.value=drive(before,controls.state,surface.value,delta/16.667);
   elapsed.value+=delta;
   const station=frame.value;
   if(station)pit.value=pitStep(pit.value,{car:car.value,before,frame:station,track:track.value,
    time:elapsed.value,delta,blocked:blocked.value});
   if(elapsed.value-samples.at(-1)!.time>=sampleInterval)samples.push({...car.value,time:elapsed.value});
   if(hitGate(before,car.value,track.value,next.value)) {
    if(next.value===SUPPLY_GATE&&!pitDone.value) {
     status.value=pit.value.crossedGate?'泊位未空，补给未完成':'须先完成补给站';
     if(station)pit.value=pitStep(pit.value,{car:car.value,before,frame:station,track:track.value,
      time:elapsed.value,delta,blocked:blocked.value,gateSkip:true});
    } else if(next.value===0&&!pitDone.value) {
     status.value='须先完成补给站才能完赛';
    } else if(next.value===0) {
     const run={time:elapsed.value,samples:[...samples,{...car.value,time:elapsed.value}],pit:reviewLog(pit.value)};
     lastPit.value=run.pit;
     status.value='完赛';
     if(!best.value||run.time<best.value.time) {
      best.value=run;status.value=storeBest(track.value.id,run)?'新的个人最佳':'个人最佳未能保存';
     }
     racing.value=false;
    } else next.value=(next.value+1)%track.value.marks.length;
   }
   if(elapsed.value>maxDuration&&racing.value) {
    racing.value=false;status.value='计时结束';
    pit.value=finalizePit(pit.value,elapsed.value);
    lastPit.value=reviewLog(pit.value);
   }
  }
  request=requestAnimationFrame(tick);
 }
 onMounted(()=>{request=requestAnimationFrame(tick);});
 onUnmounted(()=>cancelAnimationFrame(request));
 return {index,track,controls,car,next,elapsed,racing,status,best,shown,surface,ghost,preview,pit,lastPit,blocked,frame,start,reset};
}
