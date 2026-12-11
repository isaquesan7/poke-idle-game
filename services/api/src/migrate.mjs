/** ONLINE-01: migration SQL transactionnelle + checksum.
 * Exécuter exclusivement à partir de l'API avec DATABASE_URL privé.
 * Jamais déclenché par une requête HTTP ou un navigateur.
 */
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import pg from 'pg';
import {approvedReleaseEvidence,RELEASE_MIGRATIONS,RANKED_MIGRATIONS,LEAGUE_MIGRATIONS} from './releaseActivation.mjs';
import {assertHomologationApiScope,rankedHomologationEnabled,leagueHomologationEnabled} from './homologation.mjs';

if(!process.env.DATABASE_URL)throw new Error('DATABASE_URL ausente.');
const client=new pg.Client({connectionString:process.env.DATABASE_URL,
  connectionTimeoutMillis:5000});
const migrations=['001_online_foundation.sql','002_auth_limits_verification.sql',
  '003_password_reset.sql','004_encounter_reservations.sql','005_encounter_materialization.sql','006_battle_snapshot.sql','007_canonical_battle_preview.sql','008_battle_outcome_seal.sql','009_battle_reward_quote.sql','010_battle_payout.sql','011_capture_finalization.sql','012_wild_turn_session.sql','013_wild_turn_receipts.sql','014_wild_turn_certificate.sql','015_wild_turn_payout.sql','016_wild_turn_finalization.sql','017_pokemon_move_loadouts.sql','018_collection_team_receipts.sql','019_gym_reservations.sql','020_gym_turn_start.sql','021_gym_turn_receipts.sql','022_gym_terminal_certificate.sql','023_gym_settlement.sql','024_gym_entropy_keyring.sql','025_account_mail_outbox.sql'];
// Explicit maintenance command only, never the API startup or default migration.
if(process.argv.includes('--league-homologation')){
  if(['--release','--homologation','--ranked-homologation'].some(a=>process.argv.includes(a))||!leagueHomologationEnabled())
    throw Error('League migrations require explicit private homologation scope');
  migrations.push(...RELEASE_MIGRATIONS,...(rankedHomologationEnabled()?RANKED_MIGRATIONS:[]),...LEAGUE_MIGRATIONS);
}else if(process.argv.includes('--ranked-homologation')){
  if(process.argv.includes('--release')||process.argv.includes('--homologation')||!rankedHomologationEnabled())
    throw Error('Ranked migrations require explicit private homologation scope');
  migrations.push(...RELEASE_MIGRATIONS,...RANKED_MIGRATIONS);
}else if(process.argv.includes('--homologation')){
  assertHomologationApiScope();
  if(process.argv.includes('--release')||process.env.ONLINE_HOMOLOGATION_ENABLED!=='false')
    throw Error('Private homologation migrations require closed access');
  migrations.push(...RELEASE_MIGRATIONS);
}else if(process.argv.includes('--release')){
  if(process.env.NODE_ENV!=='production'||process.env.ONLINE_RELEASE_MODE!=='reviewed'||
     process.env.ONLINE_RELEASE_MIGRATIONS_APPROVED!=='true'||
     process.env.ONLINE_REGISTRATION_ENABLED!=='false'||process.env.ONLINE_PUBLIC_SAVES_ENABLED!=='false')
    throw Error('Release migration requires explicit approval and closed registration/saves');
  await approvedReleaseEvidence();
  migrations.push(...RELEASE_MIGRATIONS);
}
await client.connect();
try{
  await client.query('BEGIN');
  // Exclusion mutuelle même si deux déploiements exécutent la migration.
  await client.query('SELECT pg_advisory_xact_lock(77491001)');
  await client.query(`CREATE TABLE IF NOT EXISTS game_schema_migrations(
    name text PRIMARY KEY,
    checksum char(64) NOT NULL,
    applied_at timestamptz NOT NULL DEFAULT now())`);
  for(const file of migrations){
    const sql=await readFile(new URL('../sql/'+file,import.meta.url),'utf8');
    const checksum=createHash('sha256').update(sql).digest('hex');
    const applied=await client.query(
      'SELECT checksum FROM game_schema_migrations WHERE name=$1 FOR UPDATE',[file]);
    if(applied.rowCount){
      if(applied.rows[0].checksum!==checksum)
        throw new Error('Migration alterada após aplicação: '+file);
      console.log('ONLINE-01 migration já aplicada: '+file);
    }else{
      await client.query(sql);
      await client.query(
        'INSERT INTO game_schema_migrations(name,checksum) VALUES($1,$2)',
        [file,checksum]);
      console.log('ONLINE-01 migration aplicada: '+file);
    }
  }
  await client.query('COMMIT');
}catch(error){
  await client.query('ROLLBACK');
  throw error;
}finally{await client.end();}
