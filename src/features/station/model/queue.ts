/**
 * 单泊位补给站的排队模型。
 *
 * 规则:
 * - 泊位资格按“到站时刻”排序, 一旦生成就不会因谁先停稳而改变;
 * - 先到车车姿不合格时, 后车可以安全先停, 但后车的停靠只记在后车名下,
 *   既不会顶替先到车的资格, 也不会把先到车标记为完成;
 * - 等待时长从越过主道入站门开始, 一直占用总用时。
 */
export interface PitCall {
 id:string;
 arrival:number;       // 到达入站门的时刻(毫秒)
 settle:number;        // 入站后完成真实停稳所需的操作时间
 poseOk:boolean;       // 当前车姿是否允许进入泊位
 hold:number;          // 真实停稳后占用泊位的时长(离开前)
}
export interface QueueSlot {
 id:string;
 ticket:number;        // 到站次序, 1 为最先到站
 arrival:number;
 dock:number|null;     // 真实停稳时刻
 depart:number|null;   // 离开时刻
 reason:string|null;   // 未能停稳的原因
 completed:boolean;    // 只有本车自己真实停稳才算完成
 waiting:number;       // 到离站/回看时刻为止的等待毫秒数
 owner:string;         // 记录归属的车, 永远不会变成别人的资格
 claim:string|null;    // 该车申请继承的资格编号
 inherited:boolean;    // 继承是否成立(按规格恒为 false)
}
export function queueTimeline(calls:PitCall[],departures:Record<string,number>={},reviewAt:number|null=null):QueueSlot[] {
 const ordered=calls.slice().sort((a,b)=>a.arrival-b.arrival||a.id.localeCompare(b.id));
 let bayFree=-Infinity;
 return ordered.map((call,index)=>{
  const slot:QueueSlot={id:call.id,ticket:index+1,arrival:call.arrival,
   dock:null,depart:null,reason:call.poseOk?null:'车姿不符',completed:false,waiting:0,
   owner:call.id,claim:null,inherited:false};
  if(call.poseOk) {
   const ready=call.arrival+call.settle;
   slot.dock=Math.max(ready,bayFree);
   slot.depart=departures[call.id]??slot.dock+call.hold;
   slot.completed=true;
   bayFree=slot.depart;
  }
  const until=slot.depart??reviewAt;
  slot.waiting=until===null?0:Math.max(0,until-call.arrival);
  return slot;
 });
}

/**
 * 后车申请继承先到车的队首资格。
 * 即使后车已经安全停稳, 资格也不转交: 返回的时间线中该车的
 * inherited 恒为 false, claim 记录它申请过的资格编号。
 */
export function inheritTicket(calls:PitCall[],taker:string,wanted:string,
 departures:Record<string,number>={},reviewAt:number|null=null):QueueSlot[] {
 return queueTimeline(calls,departures,reviewAt)
  .map(slot=>slot.id===taker?{...slot,claim:wanted,inherited:false}:slot);
}

/** 泊位是否被真实停稳且尚未离开的车占着。 */
export function bayBusy(slots:QueueSlot[],time:number) {
 return slots.some(slot=>slot.completed&&slot.dock!==null&&slot.dock<=time&&(!slot.depart||slot.depart>time));
}

export interface QueueEntry { id:string; label:string; log:{events:{kind:string;time:number}[];waits:{start:number}[];completed:boolean} }

/**
 * 由两辆车的补给记录还原到站次序。预览幽灵与实跑车同时显示时，
 * 谁先越过入站门谁的票号就靠前，与谁先停稳无关。
 */
export function queueFromLogs(entries:QueueEntry[],reviewAt:number|null=null):(QueueSlot&{label:string})[] {
 const departures:Record<string,number>={};
 const calls:PitCall[]=entries.flatMap(entry=>{
  const wait=entry.log.waits[0];
  if(wait===undefined)return [];
  const park=entry.log.events.find(event=>event.kind==='park')??null;
  const leave=entry.log.events.find(event=>event.kind==='leave')??null;
  if(leave)departures[entry.id]=leave.time;
  return [{id:entry.id,arrival:wait.start,
   settle:park?Math.max(0,park.time-wait.start):0,
   poseOk:!!park,
   hold:park&&leave?Math.max(0,leave.time-park.time):0}];
 });
 return queueTimeline(calls,departures,reviewAt)
  .map(slot=>{const entry=entries.find(e=>e.id===slot.id)!;return {...slot,label:entry.label};});
}

