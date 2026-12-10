/** LIGA03B: candidate shared exclusion guard. For mutations call only after
 * acquiring the account save lock. Production remains unchanged: SQL031 is
 * not registered and no production League activation is allowed. */
import {disposableOnlineDatabase} from './onlineFeatureGate.mjs';
export async function leagueActivityBlocks(client,accountId){
 if(process.env.NODE_ENV!=='test'||!disposableOnlineDatabase())return false;
 const exists=await client.query("SELECT to_regclass('public.game_league_attempts') IS NOT NULL AS present");
 if(!exists.rows[0].present)return false;
 const active=await client.query("SELECT EXISTS(SELECT 1 FROM public.game_league_attempts WHERE account_id=$1 AND phase IN ('battle','between')) AS busy",[accountId]);
 return active.rows[0].busy;
}
