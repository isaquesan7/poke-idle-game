import {useLayoutEffect,useRef} from 'react';
import type {RefObject} from 'react';
/** Follow the actual stage, never the diary. Do not steal keyboard focus on each event. */
export function useBattleCamera(ref:RefObject<HTMLDivElement|null>,enabled:boolean,battleId:string,cue:string){
 const last=useRef('');
 useLayoutEffect(()=>{
  if(!enabled){last.current='';return;}
  const node=ref.current;if(!node)return;
  const frame=window.requestAnimationFrame(()=>{
   const rect=node.getBoundingClientRect(),height=window.innerHeight;
   const first=last.current!==battleId;
   // If the stage is taller than the viewport, keep its top visible.
   const visible=rect.top>=0&&rect.bottom<=height;
   const tall=rect.height>height;
   if(first||(!tall&&!visible)||(tall&&(rect.top< -24||rect.top>80))){
    node.scrollIntoView({block:tall?'start':'center',behavior:'instant'});
   }
   last.current=battleId;
  });
  return()=>window.cancelAnimationFrame(frame);
 },[ref,enabled,battleId,cue]);
}
