import { Vector } from 'matter-js';
import type { Point,Track } from '../../../shared/race';

/** 通过检查点：需要沿行进方向从 gate 前侧穿到后侧，且横向误差不超过路宽。 */
export function hitGate(before:Point,after:Point,track:Track,target:number) {
 const gate=track.marks[target];
 const origin=track.marks[(target+track.marks.length-1)%track.marks.length];
 const direction=Vector.normalise(Vector.sub(gate,origin));
 const from=Vector.dot(Vector.sub(before,gate),direction),to=Vector.dot(Vector.sub(after,gate),direction);
 if(from>=0||to<0)return false;
 const at=Vector.add(before,Vector.mult(Vector.sub(after,before),-from/(to-from)));
 return Math.abs(Vector.cross(Vector.sub(at,gate),direction))<=track.width;
}
