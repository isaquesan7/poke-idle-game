import test from 'node:test';
import assert from 'node:assert/strict';
import {ONLINE_ROUTES,CI_FEATURE_FLAGS,onlineRoute,webOnlineRoute,signedOnlineRoute} from '../services/api/src/onlineRoutePolicy.mjs';
import {ciOnlineFeatureEnabled} from '../services/api/src/onlineFeatureGate.mjs';
test('D6J: manifest preserves exact production and CI route boundaries',()=>{
 const base=['status','me','save','auth/register','auth/verify','auth/login','auth/logout','auth/request-reset','auth/confirm-reset','adventure/start','trainer/invest'].map(p=>'/api/v1/'+p);
 const extra=['collection/team','region/current','region/reserve','region/start','region/turn','region/certify','region/settle','region/finish','expedition/current','expedition/start','expedition/claim','expedition/stop','shop/current','shop/purchase','moves/current','moves/equip','moves/upgrade','evolution/current','evolution/evolve','pokemon-training/current','pokemon-training/train','pokedex/current','inventory/current','inventory/loadout','inventory/reforge','tm/current','tm/teach','mega/current','mega/challenge','mega/evolve','arena/current','arena/start','arena/challenge','arena/abandon','arena/purchase','ranked/current','ranked/challenge','ranked/replay','ranked/ack','ranked/claim','mastery/current','mastery/research','league/current','league/start','league/turn','league/continue','league/abandon','gym/current','gym/reserve','gym/start','gym/turn','gym/certify','gym/settle'].map(p=>'/api/v1/'+p);
 const flags=Object.fromEntries(CI_FEATURE_FLAGS.map(f=>[f,'true']));
 const paths=ONLINE_ROUTES.map(r=>r.path);
 assert.deepEqual([...paths].sort(),[...base,...extra].sort());
 assert.equal(new Set(paths).size,paths.length);
 for(const NODE_ENV of ['production','development',undefined]){
  assert.deepEqual(paths.filter(p=>webOnlineRoute(p,{NODE_ENV,...flags})).sort(),base.sort());
 }
 for(const route of ONLINE_ROUTES){
  assert.equal(route.method,route.path.endsWith('/current')||['/api/v1/status','/api/v1/me','/api/v1/save'].includes(route.path)?'GET':'POST');
  assert.equal(webOnlineRoute(route.path,{NODE_ENV:'test',...flags}),route);
  if(route.flag){
   assert.equal(webOnlineRoute(route.path,{NODE_ENV:'test'}),null);
   assert.equal(ciOnlineFeatureEnabled(route.flag,{NODE_ENV:'production',...flags,ONLINE_REGISTRATION_ENABLED:'true'}),false);
  }
 }
 assert.deepEqual(paths.filter(signedOnlineRoute).sort(),['register','verify','login','request-reset','confirm-reset'].map(s=>'/api/v1/auth/'+s).sort());
 for(const path of ['/api/v1/account/export','/api/v1/admin','/api/v1/region/seed','/api/v1/mega/grant','/api/v1/mega/victory','/api/v1/arena/grant','/api/v1/arena/settle','/api/v1/save/','/api/v1/status?x=1','__proto__']){
  assert.equal(onlineRoute(path),null);assert.equal(webOnlineRoute(path,{NODE_ENV:'test',...flags}),null);
 }
});

test('League never follows reviewed release or private homologation proxy catch-all',()=>{
 const flag={ONLINE_LEAGUE_CI_ONLY:'true',NODE_ENV:'production',ONLINE_RELEASE_MODE:'reviewed',ONLINE_PUBLIC_SAVES_ENABLED:'true',ONLINE_GATEWAY_FORWARD_MODE:'reviewed'};
 for(const r of ONLINE_ROUTES.filter(r=>r.group==='league')){
  assert.equal(webOnlineRoute(r.path,flag),null);
  assert.equal(webOnlineRoute(r.path,{...flag,ONLINE_RELEASE_MODE:undefined,ONLINE_PUBLIC_SAVES_ENABLED:'false',ONLINE_HOMOLOGATION_ENABLED:'true',RAILWAY_ENVIRONMENT_NAME:'homologacao',RAILWAY_PROJECT_ID:'5e70b6da-2aaa-4d6b-add7-3c69ac44b986',RAILWAY_ENVIRONMENT_ID:'41df5039-d980-437a-ab9c-66b827695c67',RAILWAY_SERVICE_ID:'53c40d91-e1b5-453f-8950-c43efdac694c'}),null);
 }
});

test('League private Web opt-in requires exact role and closed public access',()=>{
 const env={NODE_ENV:'production',ONLINE_LEAGUE_HOMOLOGATION_ENABLED:'true',ONLINE_HOMOLOGATION_ENABLED:'true',ONLINE_PUBLIC_SAVES_ENABLED:'false',ONLINE_REGISTRATION_ENABLED:'false',ONLINE_GATEWAY_FORWARD_MODE:'reviewed',RAILWAY_ENVIRONMENT_NAME:'homologacao',RAILWAY_PROJECT_ID:'5e70b6da-2aaa-4d6b-add7-3c69ac44b986',RAILWAY_ENVIRONMENT_ID:'41df5039-d980-437a-ab9c-66b827695c67',RAILWAY_SERVICE_ID:'53c40d91-e1b5-453f-8950-c43efdac694c'};
 for(const r of ONLINE_ROUTES.filter(r=>r.group==='league')){
  assert.equal(webOnlineRoute(r.path,env),r);
  for(const patch of [{ONLINE_LEAGUE_HOMOLOGATION_ENABLED:'false'},{ONLINE_HOMOLOGATION_ENABLED:'false'},{ONLINE_PUBLIC_SAVES_ENABLED:'true'},{ONLINE_REGISTRATION_ENABLED:'true'},{ONLINE_RELEASE_MODE:'reviewed'},{RAILWAY_SERVICE_ID:'other'},{RAILWAY_ENVIRONMENT_NAME:'production'},{ONLINE_GATEWAY_FORWARD_MODE:undefined}])assert.equal(webOnlineRoute(r.path,{...env,...patch}),null);
 }
});
