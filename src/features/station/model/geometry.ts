import { Vector } from 'matter-js';
import type { Car, Point, StationSpec, Track } from '../../../shared/race';

const rotate90 = (p:Point):Point => ({x:-p.y,y:p.x});

/** 补给站局部坐标系：u 沿主道行进方向，v 从主道边缘指向站内。 */
export interface StationFrame {
 spec:StationSpec;
 from:Point; to:Point;
 along:Point; normal:Point;
 entry:Point; exit:Point;
 span:number;             // 入站门到离站口的沿路距离
 berth:Point;             // 泊位中心
 angle:number;            // along 的方向（弧度）
 apronDepth:number;       // 站台可用横向深度
}

export function stationFrame(track:Track):StationFrame|null {
 const spec=track.station;
 if(!spec)return null;
 const n=track.marks.length;
 const from=track.marks[spec.afterMark%n],to=track.marks[(spec.afterMark+1)%n];
 const seg=Vector.sub(to,from);
 const length=Vector.magnitude(seg);
 if(!length)return null;
 const along=Vector.normalise(seg);
 const normal=Vector.mult(rotate90(along),spec.side);
 const edge=(t:number)=>Vector.add(Vector.add(from,Vector.mult(seg,t)),Vector.mult(normal,track.width));
 const entry=edge(spec.entryT),exit=edge(spec.exitT);
 const span=Vector.dot(Vector.sub(exit,entry),along);
 if(span<=0)return null;
 const berth=Vector.add(entry,Vector.add(Vector.mult(along,span/2),Vector.mult(normal,spec.berthDepth)));
 return {spec,from,to,along,normal,entry,exit,span,berth,angle:Math.atan2(along.y,along.x),
  apronDepth:spec.berthDepth+spec.berthWidth/2};
}

export function seatOf(point:Point,frame:StationFrame) {
 const delta=Vector.sub(point,frame.entry);
 return {u:Vector.dot(delta,frame.along),v:Vector.dot(delta,frame.normal)};
}

export function worldOf(u:number,v:number,frame:StationFrame):Point {
 return Vector.add(frame.entry,Vector.add(Vector.mult(frame.along,u),Vector.mult(frame.normal,v)));
}

export function headingError(car:Car,frame:StationFrame) {
 let error=car.angle-frame.angle;
 while(error>Math.PI)error-=2*Math.PI;
 while(error<-Math.PI)error+=2*Math.PI;
 return error;
}

export const inBerth = (point:Point,frame:StationFrame) => {
 const {u,v}=seatOf(point,frame);
 return Math.abs(u-frame.span/2)<=frame.spec.berthLength/2
  && Math.abs(v-frame.spec.berthDepth)<=frame.spec.berthWidth/2;
};

export const inMouth = (u:number,frame:StationFrame,offset=0) => Math.abs(u-offset)<=frame.spec.mouth/2;


/** 车头是否从规定侧朝站内。 */
export const headingInto = (car:Car,frame:StationFrame) =>
 Math.cos(car.angle)*frame.normal.x+Math.sin(car.angle)*frame.normal.y>0.05;

/** 车头是否从离站口朝主道。 */
export const headingOut = (car:Car,frame:StationFrame) =>
 Math.cos(car.angle)*frame.normal.x+Math.sin(car.angle)*frame.normal.y<-0.05;
