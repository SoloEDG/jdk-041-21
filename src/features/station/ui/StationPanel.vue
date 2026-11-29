<script setup lang="ts">
import { computed } from 'vue';
import { formatTime } from '../../timing/model/clock';
import type { PitLog, PitWait } from '../../../shared/race';
import type { PitState } from '../model/pit';
import { queueFromLogs } from '../model/queue';
const props=defineProps<{ pit:PitState; preview?:PitLog|null; review?:PitLog|null; elapsed:number; required:boolean; blocked?:boolean }>();
const labels:Record<string,string>={attempt:'尝试入站',park:'真实停稳',leave:'离开',miss:'未完成'};
const phase:Record<string,string>={approach:'接近补给站',queued:'排队等待',berthing:'正在入泊',parked:'停稳待离',done:'已离站',missed:'补给未完成'};
const waitText=(wait:PitWait)=>{
 const end=wait.end??props.elapsed;
 const span=formatTime(Math.max(0,end-wait.start));
 return wait.end===null||wait.unfinished?`等待 ${span} · 未完成`:`等待 ${span}`;
};
const sections=computed(()=>{
 const list=[{key:'run',label:props.review?'回看':'实跑',log:props.review??(props.pit as PitLog)}];
 if(props.preview)list.push({key:'preview',label:'预览',log:props.preview});
 return list;
});
const waitingNow=computed(()=>{
 const wait=(props.review??props.pit).waits.find(w=>w.end===null);
 return wait?Math.max(0,props.elapsed-wait.start):null;
});
const activeWait=computed(()=>props.pit.waits.find(wait=>wait.end===null)??null);
const reviewOpen=computed(()=>!!props.review?.waits.some(wait=>wait.end===null||wait.unfinished));
const anyUnfinished=computed(()=>!!(props.review??props.pit).waits.some(w=>w.unfinished));
const queue=computed(()=>{
 const run=props.review??props.pit;
 const entries=[{id:'run',label:props.review?'回看车':'本车',log:run}];
 if(props.preview)entries.push({id:'preview',label:'预览幽灵',log:props.preview});
 if(!entries.some(e=>e.log.waits.length))return [];
 return queueFromLogs(entries,props.elapsed);
});
</script>
<template><section class="pit" aria-label="强制补给站" data-testid="station-panel" :data-review="!!review">
 <div class="head"><span>补给站</span>
  <b data-testid="pit-phase" :data-phase="pit.phase">{{required?phase[pit.phase]:'无需补给'}}</b></div>
 <div v-if="waitingNow!==null" class="wait-now" data-testid="pit-waiting-now" data-waiting="true">
  等待 {{formatTime(waitingNow)}}（计入总用时）</div>
 <div v-if="blocked&&activeWait" class="blocked" data-testid="station-blocked" data-waiting="true">泊位未空 · 排队等待中</div>
 <div v-if="reviewOpen" class="blocked" data-testid="pit-review-unfinished" data-unfinished="true">整段等待未完成</div>
 <article v-for="section in sections" :key="section.key" class="log" :data-section="section.key" :data-testid="'pit-' + section.key">
  <h3>{{section.label}}</h3>
  <ol v-if="section.log.events.length" data-testid="pit-events"><li v-for="(event,i) in section.log.events" :key="i"
    :data-kind="event.kind" :data-testid="'pit-event-'+event.kind">
   <span>{{formatTime(event.time)}}</span>{{labels[event.kind]}}<em v-if="event.note">（{{event.note}}）</em></li></ol>
  <p v-else class="hint" data-testid="pit-events-empty">尚未尝试入站</p>
  <ul v-if="section.log.waits.length" class="waits" data-testid="pit-waits">
   <li v-for="(wait,i) in section.log.waits" :key="i" :data-unfinished="wait.end===null||!!wait.unfinished"
    :data-start="wait.start" :data-end="wait.end===null?'':wait.end" :data-testid="'pit-wait-'+i">
    {{formatTime(wait.start)}} → {{wait.end===null?'进行中':formatTime(wait.end)}} · {{waitText(wait)}}
   </li></ul>
  <p v-if="section.log.waits.length" class="total" data-testid="pit-wait-total">等待合计 {{formatTime(section.log.waits.reduce((sum,w)=>sum+Math.max(0,(w.end??elapsed)-w.start),0))}}</p>
 </article>
 <ol v-if="queue.length" class="queue-list" aria-label="到站次序" data-testid="pit-queue" :data-count="queue.length">
  <li v-for="slot in queue" :key="slot.id" :data-ticket="slot.ticket" :data-owner="slot.owner"
   :data-dock="slot.dock===null?'':slot.dock" :data-inherited="slot.inherited">
   第 {{slot.ticket}} 到 · {{slot.label}}{{slot.reason?' · '+slot.reason:''}}{{slot.completed?' · 已真实停稳':' · 未完成'}}
  </li>
 </ol>
 <p class="note">到站先后固定泊位资格，后车先停也不继承；等待计入总用时，途经门口不算停靠。</p>
</section></template>
<style scoped>.pit{display:grid;gap:5px;font-size:13px;background:#223c3a;border:1px solid #58786f;border-radius:5px;padding:8px 10px;}.head{display:flex;justify-content:space-between;align-items:center;gap:8px;}.head b{color:#ffd098;}.log{display:grid;gap:3px;}.log h3{margin:0;font-size:12px;color:#9fb9ae;font-weight:600;}.blocked{color:#ffb08a;font-size:12px;}.pit ol,.waits{margin:0;padding-left:18px;display:grid;gap:2px;font-size:12px;}li span{color:#93caba;margin-right:6px;font-variant-numeric:tabular-nums;}em{color:#9fb9ae;font-style:normal;}.waits li[data-unfinished=true]{color:#ffb08a;}.hint,.note,.total{margin:0;color:#9fb9ae;font-size:12px;}.total{color:#e8d3a4;}.queue-list{margin:0;padding-left:18px;display:grid;gap:2px;font-size:12px;color:#cfe1d6;}.queue-list li[data-inherited=true]{color:#ffb08a;}.wait-now{color:#e8d3a4;font-variant-numeric:tabular-nums;font-size:12px;}</style>
