import type { Car, PitEvent, PitLog, Track } from '../../../shared/race';
import { headingError, inBerth, inMouth, seatOf, type StationFrame } from './geometry';

export type PitPhase='approach'|'queued'|'berthing'|'parked'|'done'|'missed';

export interface PitState extends PitLog {
 id:string;
 required:boolean;
 phase:PitPhase;
 attempts:number;
 dwell:number;
 crossedGate:boolean;
 parkedAt:number|null;
 leftAt:number|null;
 finishedAt:number|null;
 waiting:number;
}

export interface PitStepInput {
 car:Car;
 before:Car;
 frame:StationFrame;
 track:Track;
 time:number;
 delta:number;
 blocked:boolean;    // 泊位被其他车真实占用，本车只能排队
 gateSkip?:boolean;  // 未完成补给就越过后续检查点
 poseOk?:boolean;    // 外部判定：本车当前车姿是否允许入泊
}

const SPEED_EPSILON=.02;
const inSpan=(u:number,frame:StationFrame)=>u>=0&&u<=frame.span;

export function createPit(id:string,required=true):PitState {
 return {id,required,phase:required?'approach':'done',attempts:0,dwell:0,crossedGate:false,
  parkedAt:null,leftAt:null,finishedAt:null,waiting:0,completed:!required,events:[],waits:[]};
}

/** 泊位已被前车占用：本车到站即进入排队，等待从此刻整段计入总用时。 */
export function createQueueingPit(id:string):PitState {
 return {...createPit(id,true),phase:'queued',crossedGate:true,attempts:1};
}

function clonePit(state:PitState):PitState {
 return {...state,events:[...state.events],waits:state.waits.map(wait=>({...wait}))};
}
function push(state:PitState,event:PitEvent) {state.events.push(event);}
function openWait(state:PitState,time:number) {
 if(state.waits.some(wait=>wait.end===null))return;
 state.waits.push({start:time,end:null});
}
function closeWait(state:PitState,time:number,unfinished:boolean) {
 const wait=state.waits.find(w=>w.end===null);
 if(!wait)return;
 wait.end=Math.max(wait.start,time);
 wait.unfinished=unfinished;
 state.waiting=wait.end-wait.start;
}

/** 从边线离开站区且没有走唯一离站口。 */
const exitsSide=(frame:StationFrame,beforeSeat:{u:number;v:number},seat:{u:number;v:number}) =>
 beforeSeat.v>0&&seat.v<=0&&!inMouth(seat.u,frame,frame.span);

export function pitStep(previous:PitState,input:PitStepInput):PitState {
 const state=clonePit(previous);
 const {car,before,frame,time,delta,blocked,gateSkip}=input;
 if(!state.required||state.phase==='done'||state.phase==='missed')return state;
 const seat=seatOf(car,frame),beforeSeat=seatOf(before,frame);
 const open=state.waits.find(w=>w.end===null);
 if(open)state.waiting=Math.max(0,time-open.start);

 if(gateSkip&&!state.completed)push(state,{kind:'miss',time,note:'未完成补给即越过检查点'});

 switch(state.phase) {
  case 'approach': {
   const entering=beforeSeat.v<=0&&seat.v>0;
   if(entering&&inSpan(seat.u,frame)) {
    if(inMouth(seat.u,frame,0)) {
     state.crossedGate=true;state.attempts+=1;
     openWait(state,time);
     push(state,{kind:'attempt',time,note:'入站口'});
     state.phase='queued';
    } else {
     // 规定侧但不是唯一入站口: 记一次未完成的尝试, 必须回主道重走门口。
     state.attempts+=1;
     push(state,{kind:'miss',time,note:'未从入站口进入'});
    }
   }
   break;
  }
  case 'queued':
  case 'berthing': {
   const inside=inBerth(car,frame);
   const poseOk=input.poseOk??Math.abs(headingError(car,frame))<=frame.spec.poseTolerance;
   const ready=inside&&!blocked&&poseOk;
   if(ready&&Math.abs(car.speed)<=SPEED_EPSILON) {
    if(state.phase==='queued')state.phase='berthing';
    state.dwell+=delta;
    if(state.dwell>=frame.spec.dwell) {
     closeWait(state,time,false);
     push(state,{kind:'park',time,note:'真实停稳'});
     state.phase='parked';state.parkedAt=time;
    }
   } else {
    state.dwell=0;
    if(state.phase==='berthing')state.phase='queued';
   }
   if(beforeSeat.v>0&&seat.v<=0) {
    // 没真实停稳就离开: 本次等待整段未完成, 返程后须重新从入站口进场。
    closeWait(state,time,true);
    const viaExit=inMouth(seat.u,frame,frame.span);
    push(state,{kind:'miss',time,note:viaExit?'途经离站口未停稳':'未从离站口驶离'});
    state.crossedGate=false;state.dwell=0;state.phase='approach';
   }
   break;
  }
  case 'parked': {
   if(beforeSeat.v>0&&seat.v<=0&&inMouth(seat.u,frame,frame.span)) {
    // 完成补给 = 真实停稳 + 从唯一离站口接回赛道，缺一不可。
    push(state,{kind:'leave',time,note:'离站口'});
    state.completed=true;
    state.phase='done';state.leftAt=time;state.finishedAt=time;
   } else if(exitsSide(frame,beforeSeat,seat)) {
    push(state,{kind:'miss',time,note:'非离站口接回赛道'});
    state.phase='missed';state.finishedAt=time;
   }
   break;
  }
 }
 return state;
}

/** 计时结束或换车：已越过入站门的等待整段保留，并标记未完成。 */
export function finalizePit(previous:PitState,time:number):PitState {
 if(!previous.required)return previous;
 if(previous.events.length===0&&previous.waits.length===0)return previous;
 const state=clonePit(previous);
 closeWait(state,time,true);
 return state;
}

/** 预览/回看的展示副本：绝不改动实跑记录。 */
export function reviewLog(state:PitState):PitLog {
 return {events:state.events.map(event=>({...event})),
  waits:state.waits.map(wait=>({...wait})),completed:state.completed};
}

/** 回看/预览：截取到指定时刻；进行中的等待显示为整段未完成等待。 */
export function pitLogAt(log:PitLog|null,time:number):PitLog|null {
 if(!log)return null;
 if(time<=0)return {events:[],waits:[],completed:false};
 if(!log)return null;
 const events=log.events.filter(event=>event.time<=time).map(event=>({...event}));
 const waits=log.waits.filter(wait=>wait.start<=time).map(wait=>{
  if(wait.end!==null&&wait.end<=time)return {...wait};
  return {start:wait.start,end:null,unfinished:true};
 });
 const parked=events.some(e=>e.kind==='park'),left=events.some(e=>e.kind==='leave');
 return {events,waits,completed:parked&&left&&!waits.some(w=>w.end===null)};
}

export function waitingFor(state:PitState,time:number) {
 const wait=state.waits.find(w=>w.end===null);
 return wait?Math.max(0,time-wait.start):null;
}

