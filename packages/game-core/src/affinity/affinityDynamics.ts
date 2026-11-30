/**
 * D064BG — afinidade individual por UID.
 * Após 24h sem participar de uma batalha, perde 5 pontos por dia completo.
 * O cálculo é puro: leituras/reloads não gastam afinidade novamente.
 */
export const AFFINITY_IDLE_DAY_MS=24*60*60*1000;
export const AFFINITY_IDLE_GRACE_DAYS=1;
export const AFFINITY_IDLE_LOSS_PER_DAY=5;
export const AFFINITY_LOSS_ON_DEFEAT=3;
export const AFFINITY_LOSS_ON_DRAW=1;

export function affinityAfterInactivity(
  currentAffinity:number,lastBattleAt:number,nowMs:number
):number {
  if(!Number.isSafeInteger(currentAffinity)||currentAffinity<0||currentAffinity>100
    ||!Number.isSafeInteger(lastBattleAt)||lastBattleAt<0
    ||!Number.isSafeInteger(nowMs)||nowMs<0)
    throw new RangeError('Afinidade ou horário inválido.');
  const elapsedDays=Math.floor(Math.max(0,nowMs-lastBattleAt)/AFFINITY_IDLE_DAY_MS);
  const penalty=Math.max(0,elapsedDays-AFFINITY_IDLE_GRACE_DAYS+1);
  return Math.max(0,currentAffinity-penalty*AFFINITY_IDLE_LOSS_PER_DAY);
}

/** Para guardar referência sem recalcular o mesmo desconto diariamente.
 * A âncora individual é o instante da última batalha; o escritor persiste
 * uma contagem de dias descontados e só aplica a diferença.
 */
export function affinityIdlePenaltyDays(lastBattleAt:number,nowMs:number):number{
  if(!Number.isSafeInteger(lastBattleAt)||lastBattleAt<0
    ||!Number.isSafeInteger(nowMs)||nowMs<0)
    throw new RangeError('Horário inválido.');
  return Math.max(0,Math.floor(Math.max(0,nowMs-lastBattleAt)/AFFINITY_IDLE_DAY_MS)
    -AFFINITY_IDLE_GRACE_DAYS+1);
}

/** Server-side lazy reconciliation; historic paid battles repair pre-fix anchors.
 * Only the server supplies time and evidence. Never subtract an already applied day twice.
 */
export function reconcileOnlineAffinity(raw:string,nowMs:number,lastPaid:Readonly<Record<string,number>>={}):string|null{
 if(!Number.isSafeInteger(nowMs)||nowMs<0)return null;
 let state;try{state=JSON.parse(raw);}catch{return null;}
 if(!state||state.mode!=='normal'||!Array.isArray(state.roster))return null;
 let changed=false;
 for(const p of state.roster){
  if(!p||!Number.isSafeInteger(p.uid)||!Number.isSafeInteger(p.affinity)||p.affinity<0||p.affinity>100)return null;
  if(p.affinity===0)continue;
  const paid=lastPaid[String(p.uid)];
  const validAnchor=Number.isSafeInteger(p.affinityLastUsedAt)&&p.affinityLastUsedAt>=0;
  const validPaid=typeof paid==='number'&&Number.isSafeInteger(paid)&&paid>=0&&paid<=nowMs;
  const anchor=validAnchor?p.affinityLastUsedAt:validPaid?paid:nowMs;
  if(!validAnchor||(validPaid&&paid>anchor)){
   p.affinityLastUsedAt=validPaid?Math.max(anchor,paid):anchor;p.affinityIdleDaysApplied=0;changed=true;
  }
  const applied=Number.isSafeInteger(p.affinityIdleDaysApplied)&&p.affinityIdleDaysApplied>=0?p.affinityIdleDaysApplied:0;
  const due=affinityIdlePenaltyDays(p.affinityLastUsedAt,nowMs);
  if(due>applied){p.affinity=Math.max(0,p.affinity-(due-applied)*AFFINITY_IDLE_LOSS_PER_DAY);p.affinityIdleDaysApplied=due;changed=true;}
  else if(p.affinityIdleDaysApplied!==applied){p.affinityIdleDaysApplied=applied;changed=true;}
 }
 return changed?JSON.stringify(state):raw;
}
