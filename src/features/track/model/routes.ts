import type { StationSpec, Track } from '../../../shared/race';
const valleyPit:StationSpec={id:'valley-pit',name:'松谷补给站',afterMark:0,entryT:.46,exitT:.62,side:1,
 mouth:34,berthDepth:30,berthLength:44,berthWidth:22,poseTolerance:.4,dwell:400};
const ridgePit:StationSpec={id:'ridge-pit',name:'北岭补给站',afterMark:0,entryT:.48,exitT:.66,side:1,
 mouth:30,berthDepth:28,berthLength:40,berthWidth:20,poseTolerance:.4,dwell:400};
export const tracks:Track[]=[
 {id:'valley',name:'松谷环线',width:38,gravel:[2,3],station:valleyPit,
  marks:[{x:220,y:320},{x:630,y:320},{x:710,y:220},{x:602,y:104},{x:250,y:105},{x:120,y:220}]},
 {id:'ridge',name:'北岭碎石场',width:33,gravel:[0,2,4],station:ridgePit,
  marks:[{x:225,y:330},{x:595,y:330},{x:700,y:263},{x:585,y:140},{x:374,y:211},{x:230,y:92},{x:110,y:223}]}
];
export function spawn(track:Track) {
 const [a,b]=track.marks;
 return {...a,angle:Math.atan2(b.y-a.y,b.x-a.x),speed:0};
}
