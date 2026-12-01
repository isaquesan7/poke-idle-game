/** Explicit Railway homologation operator command. Never an HTTP endpoint. */
import pg from 'pg';
import {assertHomologationApiScope,assertHomologationAccounts,HOMOLOGATION_GUESTS} from './homologation.mjs';
import {validateTrainerName} from './auth.mjs';

assertHomologationApiScope();
if(process.env.ONLINE_HOMOLOGATION_ENABLED!=='true')throw Error('Private homologation required');
const guests=HOMOLOGATION_GUESTS.map((email,i)=>({
 email,
 hash:process.env['ONLINE_HOMOLOGATION_GUEST_'+(i+1)+'_PASSWORD_HASH'],
 name:validateTrainerName('Treinador Teste '+(i+1))
}));
if(guests.some(g=>!/^scrypt-v1\$[a-f0-9]{48}\$[a-f0-9]{128}$/.test(g.hash??''))||
 guests[0].hash===guests[1].hash)throw Error('Two distinct guest password hashes required');

const client=new pg.Client({connectionString:process.env.DATABASE_URL,connectionTimeoutMillis:5000});
await client.connect();
try{
 await client.query('BEGIN');
 await client.query('SELECT pg_advisory_xact_lock(77491001)');
 const {rows}=await client.query(`SELECT a.id,a.email,a.password_hash,a.email_verified_at,a.disabled_at,p.account_id
 FROM game_accounts a LEFT JOIN game_profiles p ON p.account_id=a.id LIMIT 4 FOR UPDATE OF a`);
 assertHomologationAccounts(rows);
 for(const guest of guests){
  const existing=rows.find(row=>row.email===guest.email);
  if(existing){
   if(existing.disabled_at||existing.password_hash!==guest.hash)throw Error('Existing guest differs; no overwrite');
   continue;
  }
  const {rows:[account]}=await client.query(
   'INSERT INTO game_accounts(email,password_hash,email_verified_at) VALUES($1,$2,now()) RETURNING id',
   [guest.email,guest.hash]);
  await client.query('INSERT INTO game_profiles(account_id,trainer_name) VALUES($1,$2)',[account.id,guest.name]);
 }
 await client.query('COMMIT');
 console.log('Two invited homologation accounts provisioned');
}catch{
 await client.query('ROLLBACK');
 throw Error('Guest provisioning refused; no changes committed');
}finally{await client.end();}
