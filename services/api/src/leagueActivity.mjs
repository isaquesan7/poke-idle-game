/** LIGA03B: candidate shared exclusion guard. For mutations call only after
 * acquiring the account save lock. Isolated homologation requires verified SQL031;
 * public release remains unchanged. */
import {leagueHomologationEnabled} from './homologation.mjs';
import {disposableOnlineDatabase} from './onlineFeatureGate.mjs';
export async function leagueActivityBlocks(client,accountId){
 if(!leagueHomologationEnabled()&&(process.env.NODE_ENV!=='test'||!disposableOnlineDatabase()))return false;
 const exists=await client.query("SELECT to_regclass('public.game_league_attempts') IS NOT NULL AS present");
 if(!exists.rows[0].present){if(leagueHomologationEnabled())throw Error('League schema missing');return false;}
 const active=await client.query("SELECT EXISTS(SELECT 1 FROM public.game_league_attempts WHERE account_id=$1 AND phase IN ('battle','between')) AS busy",[accountId]);
 return active.rows[0].busy;
}
