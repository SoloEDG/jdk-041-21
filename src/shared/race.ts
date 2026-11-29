export interface Point { x:number; y:number }
export interface StationSpec {
 id:string; name:string;
 afterMark:number;            // 补给站位于该检查点之后的赛段
 entryT:number;               // 入站门在赛段上的比例位置
 exitT:number;                // 唯一离站口在赛段上的比例位置
 side:1|-1;                   // 1=行进方向右侧，-1=左侧（规定侧）
 mouth:number;                // 门口宽度（沿主道方向）
 berthDepth:number;           // 主道边缘到泊位中心的横向距离
 berthLength:number;          // 泊位沿主道方向的长度
 berthWidth:number;           // 泊位横向宽度
 poseTolerance:number;        // 停稳时允许的车头角度误差（弧度）
 dwell:number;                // 真实停稳所需持续时间（毫秒）
}
export interface Track { id:string; name:string; marks:Point[]; width:number; gravel:number[]; station?:StationSpec }
export interface Car extends Point { angle:number; speed:number }
export interface Sample extends Car { time:number }
export type PitEventKind='attempt'|'park'|'leave'|'miss';
export interface PitEvent { kind:PitEventKind; time:number; note?:string }
/** 一段从越过主道入站门开始的等待；end 为空表示仍未结束。 */
export interface PitWait { start:number; end:number|null; unfinished?:boolean }
export interface PitLog { events:PitEvent[]; waits:PitWait[]; completed:boolean }
export interface Run { time:number; samples:Sample[]; pit?:PitLog }
export type Surface = 'tarmac'|'gravel'|'grass';
export interface Controls { throttle:boolean; brake:boolean; left:boolean; right:boolean }
