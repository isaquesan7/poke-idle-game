/** ONLINE-01C-23E4 — real browser → web proxy → API → disposable PG18.
 * No Railway connection, real email, or public registrations.
 */
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createServer as createTlsServer} from 'node:https';
import {request as httpRequest} from 'node:http';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {chromium} from 'playwright';

const require=createRequire(new URL('../../services/api/package.json',import.meta.url));
const pg=require('pg');
const repoDir=new URL('../../',import.meta.url).pathname;
const apiPort=43220,webPort=43221,closedPort=43222,tlsPort=43223;
const origin='https://127.0.0.1:'+tlsPort;
const closedOrigin='http://127.0.0.1:'+closedPort;
if(process.env.NODE_ENV!=='test'||
  !/^postgres(?:ql)?:\/\/[^/]+@127\.0\.0\.1:55432\/kanto_ci$/.test(process.env.DATABASE_URL??''))
  throw new Error('Browser auth flow MUST use disposable local CI PostgreSQL');

const processes=[];
const pool=new pg.Pool({connectionString:process.env.DATABASE_URL,
  connectionTimeoutMillis:5000,query_timeout:15000,statement_timeout:15000,lock_timeout:5000});
let browser,registeredId=null,tlsGateway=null;
const sockets=new Set();
let phase='bootstrap';
function checkpoint(name){phase=name;console.log('[browser-ci] '+name);}
const watchdog=setTimeout(()=>{
  console.error('[browser-ci] global deadline reached during '+phase);
  for(const proc of processes)proc.kill('SIGTERM');
  for(const socket of sockets)socket.destroy();
  process.exit(1);
},10*60*1000);
async function newContext(options){
  const context=await browser.newContext(options);
  context.setDefaultTimeout(15000);
  context.setDefaultNavigationTimeout(20000);
  return context;
}
async function bounded(label,action,ms=15000){
  let timer;
  try{return await Promise.race([Promise.resolve().then(action),new Promise((_,reject)=>{
    timer=setTimeout(()=>reject(new Error('[browser-ci] '+label+' timed out during '+phase)),ms);
  })]);}finally{clearTimeout(timer);}
}
function launch(command,args,env){
  const child=spawn(command,args,{cwd:repoDir,
    env:{...process.env,...env},stdio:['ignore','pipe','pipe']});
  let error='';
  child.stdout.resume();
  child.stderr.on('data',part=>{error=(error+part.toString()).slice(-3000);});
  processes.push(child);
  return {child,get error(){return error;}};
}
async function ready(url,label,service){
  let last='no response';
  for(let i=0;i<160;i++){
    if(service?.child.exitCode!==null&&service?.child.exitCode!==undefined)break;
    try{const r=await fetch(url,{signal:AbortSignal.timeout(1000)});
      if(r.status===200)return;
      last='HTTP '+r.status;
    }catch(e){last=e.name;}
    await new Promise(resolve=>setTimeout(resolve,100));
  }
  // The stderr getter must be read AFTER polling, not at call time. This
  // harness is strictly isolated to disposable CI credentials.
  throw new Error(label+' unavailable ('+last+', exit '+String(service?.child.exitCode??'running')+')\n'+(service?.error??''));
}
async function expectFeedback(page,text){
  await page.locator('#feedback').getByText(text,{exact:false}).waitFor();
}
async function responseFor(page,route,click){
  console.log('[browser-ci] POST '+route);
  const [response]=await bounded('POST '+route+' click and headers',()=>Promise.all([
    page.waitForResponse(r=>r.url().endsWith(route)&&r.request().method()==='POST',{timeout:15000}).then(r=>{
      console.log('[browser-ci] response '+route+' HTTP '+r.status());return r;
    }),
    Promise.resolve().then(click).then(()=>console.log('[browser-ci] clicked '+route))
  ]),20000);
  assert.ok(response.ok(),route+' failed '+response.status());
  const receipt=await bounded('POST '+route+' response body',()=>response.json());
  console.log('[browser-ci] received body '+route);
  return receipt;
}
try{
  assert.equal(process.env.GITHUB_ACTIONS,'true');
  await pool.query(readFileSync(new URL('../../services/api/sql/027_regional_turn_binding.sql',import.meta.url),'utf8'));
  await pool.query(readFileSync(new URL('../../services/api/sql/031_league_attempts.sql',import.meta.url),'utf8'));
  const api=launch(process.execPath,['services/api/src/server.mjs'],{
    NODE_ENV:'test',ONLINE_REGISTRATION_ENABLED:'true',
    ACCOUNT_MAIL_MODE:'off',PORT:String(apiPort),APP_ORIGIN:origin,
    WILD_CI_ENTROPY_HEX:'42'.repeat(32),ONLINE_REGIONAL_EXPANSION_CI_ONLY:'true',ONLINE_GYM_PORTAL_CI_ONLY:'true',ONLINE_EXPEDITION_CI_ONLY:'true',ONLINE_SHOP_CI_ONLY:'true',ONLINE_MOVES_CI_ONLY:'true',ONLINE_POKEDEX_CI_ONLY:'true',ONLINE_TRAINER_LOADOUT_CI_ONLY:'true',ONLINE_EVOLUTION_CI_ONLY:'true',ONLINE_POKEMON_TRAINING_CI_ONLY:'true',ONLINE_TM_CI_ONLY:'true',ONLINE_MEGA_CI_ONLY:'true',ONLINE_ARENA_CI_ONLY:'true',ONLINE_LEAGUE_CI_ONLY:'true',ONLINE_MASTERY_CI_ONLY:'true',
    GYM_HMAC_ACTIVE_KEY_ID:'browser-ci',GYM_HMAC_KEYRING_JSON:JSON.stringify({'browser-ci':Buffer.alloc(32,91).toString('base64')})
  });
  const web=launch(process.execPath,['server.mjs'],{
    PORT:String(webPort),ONLINE_GYM_PORTAL_CI_ONLY:'true',ONLINE_EXPEDITION_CI_ONLY:'true',ONLINE_SHOP_CI_ONLY:'true',ONLINE_MOVES_CI_ONLY:'true',ONLINE_POKEDEX_CI_ONLY:'true',ONLINE_TRAINER_LOADOUT_CI_ONLY:'true',ONLINE_EVOLUTION_CI_ONLY:'true',ONLINE_POKEMON_TRAINING_CI_ONLY:'true',ONLINE_TM_CI_ONLY:'true',ONLINE_MEGA_CI_ONLY:'true',ONLINE_ARENA_CI_ONLY:'true',ONLINE_LEAGUE_CI_ONLY:'true',ONLINE_MASTERY_CI_ONLY:'true',ONLINE_API_INTERNAL_URL:'http://127.0.0.1:'+apiPort+'/'
  });
  const closed=launch(process.execPath,['server.mjs'],{
    PORT:String(closedPort),ONLINE_API_INTERNAL_URL:''
  });
  await ready('http://127.0.0.1:'+apiPort+'/health','API',api);
  await ready('http://127.0.0.1:'+webPort+'/','web',web);
  if(!process.env.BROWSER_TLS_CERT||!process.env.BROWSER_TLS_KEY)
    throw new Error('CI-only HTTPS certificate files required');
  tlsGateway=createTlsServer({
    cert:readFileSync(process.env.BROWSER_TLS_CERT),
    key:readFileSync(process.env.BROWSER_TLS_KEY)
  },(request,response)=>{
    const upstream=httpRequest({hostname:'127.0.0.1',port:webPort,
      method:request.method,path:request.url,headers:request.headers},res=>{
      response.writeHead(res.statusCode??502,res.headers);res.pipe(response);
    });
    upstream.on('error',()=>{
      if(!response.headersSent){response.writeHead(502);response.end();}
      else response.destroy();
    });
    upstream.setTimeout(15000,()=>upstream.destroy(new Error('CI upstream timeout')));
    request.on('aborted',()=>upstream.destroy());
    response.on('close',()=>{if(!response.writableFinished)upstream.destroy();});
    request.pipe(upstream);
  });
  tlsGateway.on('connection',socket=>{sockets.add(socket);socket.once('close',()=>sockets.delete(socket));});
  await bounded('TLS listen',()=>new Promise((resolve,reject)=>{
    tlsGateway.once('error',reject);tlsGateway.listen(tlsPort,'127.0.0.1',resolve);
  }));
  await ready(closedOrigin+'/','closed web',closed);
  browser=await chromium.launch({headless:true});

  checkpoint("closed public mode");
  // Closed public-facing mode: no browser can submit registration/login.
  const mobile=await newContext({viewport:{width:390,height:844}});
  const publicPage=await mobile.newPage();
  const browserErrors=[];
  publicPage.on('pageerror',err=>browserErrors.push(err.message));
  await publicPage.goto(closedOrigin+'/',{waitUntil:'domcontentloaded'});
  await publicPage.getByText('Cadastro e login online em preparação.',{exact:false}).waitFor();
  assert.equal(await publicPage.locator('#submit').isDisabled(),true);
  assert.equal(await publicPage.locator('#tab-register').isDisabled(),true,
    'closed registration must not allow switching to account creation');
  assert.equal(await publicPage.locator('#submit').isDisabled(),true);
  assert.equal((await publicPage.request.get(closedOrigin+'/api/v1/status')).status(),503);
  assert.equal((await publicPage.request.get(closedOrigin+'/play')).status(),200);
  assert.equal((await publicPage.request.get(closedOrigin+'/api/v1/evolution/current')).status(),404);
  assert.equal((await publicPage.request.get(closedOrigin+'/api/v1/pokemon-training/current')).status(),404);
  assert.equal((await publicPage.request.get(closedOrigin+'/api/v1/pokedex/current')).status(),404);
  assert.equal((await publicPage.request.get(closedOrigin+'/api/v1/inventory/current')).status(),404);
  assert.equal(await publicPage.locator('#online-panel').isHidden(),true);
  await mobile.close();

  checkpoint("registration, verification and login");
  const context=await newContext({viewport:{width:1365,height:768},
    ignoreHTTPSErrors:true});
  const page=await context.newPage();
  page.on('pageerror',err=>browserErrors.push(err.message));
  await page.goto(origin+'/',{waitUntil:'domcontentloaded'});
  await page.getByText('Acesso de testes habilitado.').waitFor();
  const email='browser-23e4-'+process.pid+'@example.test';
  const password='Poke-Browser-Auth-23E4-Strong!';
  const replacement='Poke-Recovered-23E4-Strong!';
  await page.locator('#tab-register').click();
  await page.locator('#name').fill('Treinador Browser');
  await page.locator('#email').fill(email);
  await page.locator('#password').fill(password);
  await page.locator('#confirm-password').fill('different secret');
  await page.locator('#submit').click();
  await expectFeedback(page,'As senhas informadas não coincidem');
  await page.locator('#confirm-password').fill(password);
  const registration=await responseFor(page,'/api/v1/auth/register',
    ()=>page.locator('#submit').click());
  assert.match(registration.verificationToken,/^[A-Za-z0-9_-]{43}$/);
  registeredId=registration.id;
  await expectFeedback(page,'Conta criada');
  const beforeVerify=await page.request.post(origin+'/api/v1/auth/login',{
    data:{email,password},headers:{Origin:origin}});
  assert.equal(beforeVerify.status(),403,'unverified login must be refused');

  await page.goto(origin+'/verify-email?token='+registration.verificationToken,
    {waitUntil:'domcontentloaded'});
  await page.getByText('Acesso de testes habilitado.').waitFor();
  assert.ok(!page.url().includes('token='),'URL must not retain bearer token');
  await responseFor(page,'/api/v1/auth/verify',()=>page.locator('#submit').click());
  await expectFeedback(page,'E-mail confirmado');
  await page.goto(origin+'/',{waitUntil:'domcontentloaded'});
  await page.getByText('Acesso de testes habilitado.').waitFor();
  await page.locator('#email').fill(email);
  await page.locator('#password').fill(password);
  await responseFor(page,'/api/v1/auth/login',()=>page.locator('#submit').click());
  await expectFeedback(page,'Autenticação concluída');
  const cookies=await context.cookies(origin);
  assert.ok(cookies.some(c=>c.name==='__Host-kanto_session'&&c.secure),
    'HTTPS must retain a Secure __Host- session cookie');
  assert.equal((await page.request.get(origin+'/api/v1/me')).status(),200);

  checkpoint("starter and persisted save");
  // First adventure is a server action, never an import of the /play save.
  await page.locator('#online-new').waitFor();
  assert.equal(await page.locator('#landing-hero').isHidden(),true);
  assert.ok(await page.locator('#online-panel').evaluate(el=>el.clientWidth>=700));
  assert.equal(await page.locator('#online-start').isDisabled(),true);
  await page.evaluate(()=>localStorage.setItem('online-portal-ci-sentinel','must-not-change'));
  await page.locator('[data-starter="4"]').click();
  const started=await responseFor(page,'/api/v1/adventure/start',()=>page.locator('#online-start').click());
  assert.deepEqual(started,{created:true,revision:0,starterId:4});
  await page.locator('#online-progress').waitFor();
  assert.equal(await page.locator('#online-level').textContent(),'1');
  assert.equal(await page.locator('#online-coins').textContent(),'0');
  assert.equal(await page.locator('#online-count').textContent(),'1');
  assert.match(await page.locator('#online-roster').textContent(),/Charmander · Nível 1/);
  await page.reload({waitUntil:'domcontentloaded'});
  await page.locator('#online-progress').waitFor();
  assert.equal(await page.locator('#online-new').isHidden(),true);
  assert.match(await page.locator('#online-roster').textContent(),/Charmander · Nível 1/);
  assert.equal(await page.evaluate(()=>localStorage.getItem('online-portal-ci-sentinel')),'must-not-change');
  checkpoint("Alpha overview, collection and bag");
  // Reuse the actual Alpha React UI against the same authenticated PostgreSQL save.
  const alpha=await context.newPage();
  alpha.on('pageerror',err=>browserErrors.push(err.message));
  await alpha.goto(origin+'/online',{waitUntil:'domcontentloaded'});
  await alpha.getByRole('heading',{name:'Seu centro de comando'}).waitFor();
  assert.equal(await alpha.getByTestId('play-root').count(),1);
  assert.equal(await alpha.getByTestId('play-root').getAttribute('data-theme'),'kanto-adventure');
  const theme=await alpha.evaluate(()=>{const s=getComputedStyle(document.documentElement);return Object.fromEntries(['--color-bg','--color-primary','--color-secondary','--color-success','--color-gold','--color-affinity'].map(k=>[k,s.getPropertyValue(k).trim()]));});
  assert.deepEqual(theme,{'--color-bg':'#091228','--color-primary':'#ff476c','--color-secondary':'#43d5ff','--color-success':'#15e3ad','--color-gold':'#ffc94d','--color-affinity':'#a875ff'});
  assert.equal(await alpha.locator('[data-tone="trainer"]').evaluate(el=>getComputedStyle(el).borderTopColor),'rgb(136, 98, 207)');
  const overview=alpha.getByTestId('adventure-overview');
  assert.equal(await overview.getByRole('region',{name:'Resumo da jornada'}).locator('article').count(),3);
  await overview.getByRole('heading',{name:'Pokémon principal'}).waitFor();
  assert.equal(await overview.locator('[data-stat]').count(),6);
  assert.ok(await overview.locator('[data-tone="collection"] > span').first().evaluate(el=>el.getBoundingClientRect().width>=40));
  await overview.getByRole('heading',{name:'Charmander'}).waitFor();
  const assertAccountBar=async(page)=>{
    const bar=page.getByRole('banner',{name:'Resumo da conta'});
    await bar.waitFor();
    assert.equal(await bar.count(),1);
    await bar.getByRole('button',{name:/Treinador Nv\./}).waitFor();
    await bar.getByLabel(/^Moedas: /).waitFor();
    assert.match(await bar.getByLabel('Horário local',{exact:true}).textContent(),/\d{2}:\d{2}:\d{2}/);
    await bar.getByRole('status').waitFor();
    assert.equal(await page.getByText('● Servidor Online',{exact:true}).count(),0);
  };
  await assertAccountBar(alpha);
  const accountButton=alpha.getByRole('button',{name:/Treinador Nv\./});
  await accountButton.click();
  await alpha.getByRole('banner',{name:'Resumo da conta'}).getByRole('button',{name:'Sair da conta'}).waitFor();
  await alpha.keyboard.press('Escape');
  assert.equal(await accountButton.getAttribute('aria-expanded'),'false');
  assert.equal(await overview.getByRole('button',{name:'Resgatar',exact:true}).isDisabled(),true);
  assert.equal(await overview.getByRole('button',{name:'Encerrar',exact:true}).isDisabled(),true);
  await overview.getByRole('button',{name:'Abrir expedição'}).click();
  await alpha.getByRole('heading',{name:'Expedição de Kanto'}).waitFor();
  await assertAccountBar(alpha);
  const alphaNav=alpha.getByRole('navigation',{name:'Navegação do jogo'});
  await alphaNav.getByRole('button',{name:'Visão geral',exact:true}).click();
  const expand=async(page,group)=>{const btn=page.getByRole('navigation',{name:'Navegação do jogo'}).getByRole('button',{name:group,exact:true});if(await btn.getAttribute('aria-expanded')!=='true')await btn.click();};
  // Navigation collapses the previous group in an effect after changing tabs.
  await alphaNav.locator('button[aria-expanded="true"]').waitFor({state:'detached'});
  assert.equal(await alphaNav.getByRole('button').count(),6);
  await expand(alpha,'Centro Pokémon');
  await alpha.getByRole('heading',{name:'Seu centro de comando'}).waitFor();
  await alphaNav.getByRole('button',{name:'Centro de Pesquisa',exact:true}).click();
  await alpha.getByRole('heading',{name:'Centro de Pesquisa',exact:true,level:1}).waitFor();
  await assertAccountBar(alpha);
  await alpha.getByTestId('mastery-pokemon-1').waitFor();
  await alpha.getByTestId('mastery-family-4').click();
  assert.equal(await alpha.getByTestId('mastery-family-4').getAttribute('aria-pressed'),'true');
  await alpha.getByRole('button',{name:'Todas as famílias',exact:true}).click();
  assert.equal(await alpha.getByRole('checkbox',{name:'Selecionar Pokémon 1'}).isDisabled(),true);
  assert.equal(await alpha.getByRole('button',{name:'Enviar para pesquisa',exact:true}).isDisabled(),true);
  await alpha.getByRole('textbox',{name:'Buscar família ou espécie'}).fill('zz-no-result');
  await alpha.getByText('Nenhuma família encontrada.',{exact:true}).waitFor();
  await alpha.getByRole('textbox',{name:'Buscar família ou espécie'}).fill('');
  await alpha.getByTestId('mastery-pokemon-1').waitFor();
  await alpha.getByRole('heading',{name:'Conquistas de pesquisa'}).waitFor();
  await alpha.getByText('Pesquisador de Kanto',{exact:true}).waitFor();
  await alphaNav.getByRole('button',{name:'Coleção',exact:true}).click();
  await alpha.getByTestId('pokemon-uid-1').getByText('Charmander',{exact:true}).waitFor();
  await assertAccountBar(alpha);
  await expand(alpha,'Treinador');
  await alpha.getByRole('navigation',{name:'Navegação do jogo'}).getByRole('button',{name:'Pokédex',exact:true}).click();
  assert.equal(await alpha.getByTestId('pokedex-grid').evaluate(el=>getComputedStyle(el).overflowY),'auto');
  await alpha.getByTestId('pokedex-4').click();
  const dexModal=alpha.getByTestId('pokedex-detail');
  await dexModal.getByTestId('pokedex-move-slash').waitFor();
  assert.match(await dexModal.getByTestId('pokedex-move-slash').textContent(),/Nv\. 37/);
  assert.match(await dexModal.getByTestId('pokedex-move-dragon-rage').textContent(),/40 HP/);
  assert.match(await dexModal.getByTestId('pokedex-tm10').textContent(),/Terra/);
  await dexModal.getByRole('button',{name:'Fechar detalhes'}).click();
  await assertAccountBar(alpha);
  await expand(alpha,'Abrir mapa');
  assert.equal(await alphaNav.getByRole('button',{name:'Treinador',exact:true}).getAttribute('aria-expanded'),'false');
  await alphaNav.getByRole('button',{name:'Regiões',exact:true}).click();
  assert.equal(await alpha.getByLabel('Seu estoque para capturar depois do combate').locator('img').count(),3);
  await assertAccountBar(alpha);
  await alpha.getByRole('button',{name:/ÁREA 09/}).click();
  const lockedDialog=alpha.getByRole('dialog',{name:'Detalhes da região'});
  assert.equal(await lockedDialog.getByRole('button',{name:/Entrar na região/}).isDisabled(),true);
  await alpha.keyboard.press('Escape');
  await alpha.getByRole('button',{name:/ÁREA 01/}).click();
  await alpha.getByRole('dialog',{name:'Detalhes da região'}).getByRole('button',{name:/Entrar na região/}).click();
  await alpha.getByRole('progressbar',{name:'XP do Pokémon líder'}).waitFor();
  await assertAccountBar(alpha);
  await alpha.getByRole('button',{name:'Voltar às regiões'}).click();
  await expand(alpha,'Treinador');
  assert.equal(await alphaNav.getByRole('button',{name:'Equipamentos',exact:true}).count(),0);
  await alphaNav.getByRole('button',{name:'Mochila',exact:true}).click();
  await alpha.getByRole('heading',{name:'Mochila',exact:true,level:1}).waitFor();
  await assertAccountBar(alpha);
  await accountButton.click();
  await alpha.getByRole('banner',{name:'Resumo da conta'}).getByRole('button',{name:'Sair da conta'}).waitFor();
  await alpha.keyboard.press('Escape');
  assert.equal(await accountButton.getAttribute('aria-expanded'),'false');
  await alphaNav.getByRole('button',{name:'Mochila',exact:true}).click();
  await alpha.getByTestId('inventory-item-poke-ball').waitFor();
  await assertAccountBar(alpha);
  assert.equal(await alpha.getByTestId('inventory-item-poke-ball').locator('img').getAttribute('src'),'/assets/poke-ball.webp');
  assert.equal(await alphaNav.getByRole('button',{name:'Mochila',exact:true}).getAttribute('aria-current'),'page');
  assert.equal(await alpha.getByRole('navigation',{name:'Seções do treinador'}).count(),0);
  const originalViewport=alpha.viewportSize();
  await alpha.setViewportSize({width:390,height:844});
  await assertAccountBar(alpha);
  assert.ok(await alpha.getByRole('banner',{name:'Resumo da conta'}).evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  const mobileMenu=alpha.getByRole('button',{name:'Abrir menu',exact:true});
  await mobileMenu.waitFor();
  await alphaNav.waitFor({state:'hidden'});
  await mobileMenu.click();
  await alphaNav.waitFor();
  const mobileBox=await alphaNav.boundingBox();assert.ok(mobileBox&&mobileBox.x>=0&&mobileBox.x+mobileBox.width<=391);
  await alpha.keyboard.press('Escape');
  await alphaNav.waitFor({state:'hidden'});
  await mobileMenu.click();
  await expand(alpha,'Pokémon');
  await alpha.getByRole('heading',{name:'Mochila',exact:true,level:1}).waitFor();
  await alphaNav.getByRole('button',{name:'Perfil',exact:true}).click();
  await alpha.getByRole('heading',{name:'Perfil do Pokémon',exact:true,level:1}).waitFor();
  await assertAccountBar(alpha);
  assert.equal(await alpha.getByRole('navigation',{name:'Seções do Pokémon'}).count(),0);
  await alphaNav.waitFor({state:'hidden'});
  await mobileMenu.click();
  assert.equal(await alphaNav.evaluate(el=>el.scrollWidth<=el.clientWidth+1),true);
  assert.equal(await alphaNav.getByRole('button',{name:'Perfil',exact:true}).getAttribute('aria-current'),'page');
  // Tap the brand area above the disclosure, not the heading covered by the menu.
  await alpha.mouse.click(8,8);
  await alphaNav.waitFor({state:'hidden'});
  if(originalViewport)await alpha.setViewportSize(originalViewport);
  await alpha.reload({waitUntil:'domcontentloaded'});
  await alpha.getByRole('heading',{name:'Seu centro de comando'}).waitFor();
  assert.equal(await alpha.evaluate(()=>localStorage.getItem('kanto-idle-play-v02')),null);
  await alpha.close();
  const duplicate=await page.request.post(origin+'/api/v1/adventure/start',{data:{starterId:7},headers:{Origin:origin}});
  assert.equal(duplicate.status(),409);
  const persisted=await pool.query('SELECT revision,state FROM game_saves WHERE account_id=$1',[registeredId]);
  assert.equal(persisted.rowCount,1);assert.equal(Number(persisted.rows[0].revision),0);
  assert.equal(JSON.parse(persisted.rows[0].state.journal.raw).roster[0].pokemonId,4);

  checkpoint("trainer batch and team");
  // Seed a disposable account-only fixture for actions that normally require
  // earning XP and captures. No UI/API path accepts this raw state.
  const fixture=persisted.rows[0].state;
  const raw=JSON.parse(fixture.journal.raw);
  raw.trainer.level=3;
  raw.roster.push({...structuredClone(raw.roster[0]),uid:2,pokemonId:25,level:30,moveName:'thunder-shock'});
  raw.roster.push({...structuredClone(raw.roster[0]),uid:3,pokemonId:7,moveName:'tackle'});
  raw.roster.push({...structuredClone(raw.roster[0]),uid:4,pokemonId:1,moveName:'tackle'});
  raw.nextUid=5;fixture.journal.raw=JSON.stringify(raw);
  await pool.query('UPDATE game_saves SET state=$2::jsonb WHERE account_id=$1',[registeredId,JSON.stringify(fixture)]);
  await page.locator('#online-refresh').click();
  await page.getByText('Pontos disponíveis: 4',{exact:true}).waitFor();
  // Alpha draft confirms multiple stats in one atomic server revision.
  const trainingAlpha=await context.newPage();
  await trainingAlpha.goto(origin+'/online',{waitUntil:'domcontentloaded'});
  await expand(trainingAlpha,'Treinador');
  await trainingAlpha.getByRole('navigation',{name:'Navegação do jogo'}).getByRole('button',{name:'Meu perfil',exact:true}).click();
  await trainingAlpha.getByRole('button',{name:'Pré-visualizar +1 em ATK',exact:true}).click();
  await trainingAlpha.getByRole('button',{name:'Pré-visualizar +1 em HP',exact:true}).click();
  assert.equal(Number((await pool.query('SELECT revision FROM game_saves WHERE account_id=$1',[registeredId])).rows[0].revision),0);
  const allocation=await responseFor(trainingAlpha,'/api/v1/trainer/invest',()=>trainingAlpha.getByRole('button',{name:'Confirmar distribuição',exact:true}).click());
  assert.equal(allocation.revision,1);assert.equal(allocation.allocated.attack,1);assert.equal(allocation.allocated.hp,1);
  checkpoint('trainer batch persisted and UI refresh');
  const committed=await pool.query('SELECT revision,state FROM game_saves WHERE account_id=$1',[registeredId]);
  assert.equal(Number(committed.rows[0].revision),1);
  const committedTrainer=JSON.parse(committed.rows[0].state.journal.raw).trainer;
  assert.equal(committedTrainer.manual.hp,1);assert.equal(committedTrainer.manual.attack,1);
  await bounded('trainer UI completed',()=>trainingAlpha.getByRole('button',{name:'Confirmando…',exact:true}).waitFor({state:'hidden'}));
  await bounded('trainer UI no pending draft',()=>trainingAlpha.getByText('ainda não aplicados.',{exact:false}).waitFor({state:'hidden'}));
  await bounded('trainer UI remaining points',()=>trainingAlpha.getByText('Pontos disponíveis: 2',{exact:true}).waitFor());
  await bounded('trainer tab close',()=>trainingAlpha.close());
  checkpoint('team refresh after trainer investment');
  await bounded('portal refresh',()=>page.locator('#online-refresh').click());
  await page.getByText('Pontos disponíveis: 2',{exact:true}).waitFor();
  await page.locator('[data-uid="2"]').click();
  await page.locator('[data-uid="3"]').click();
  assert.equal(await page.locator('[data-uid="4"]').isDisabled(),true);
  await page.locator('#online-team li').nth(1).getByRole('button',{name:'↑',exact:true}).click();
  await responseFor(page,'/api/v1/collection/team',()=>page.locator('#online-team-save').click());
  await page.getByText('Revisão do servidor: 2',{exact:true}).waitFor();
  await page.reload({waitUntil:'domcontentloaded'});
  await page.locator('#online-progress').waitFor();
  assert.match(await page.locator('#online-team li').first().textContent(),/Líder · Pikachu/);
  assert.equal(await page.locator('#online-team li').count(),3);
  assert.equal(await page.locator('#online-team [data-leader="true"]').count(),1);
  assert.equal(await page.locator('#online-roster .collection-card[data-selected="true"]').count(),3);
  assert.equal(await page.locator('#collection-team-count').textContent(),'3 / 3 Pokémon na equipe');
  const actionSave=await pool.query('SELECT revision,state FROM game_saves WHERE account_id=$1',[registeredId]);
  const afterActions=JSON.parse(actionSave.rows[0].state.journal.raw);
  assert.equal(Number(actionSave.rows[0].revision),2);
  assert.deepEqual(afterActions.team,[2,1,3]);assert.equal(afterActions.trainer.manual.attack,1);
  assert.equal(afterActions.coins,0);assert.equal(afterActions.roster.length,4);
  const stale=await page.request.post(origin+'/api/v1/collection/team',{data:{actionId:'stale-browser-test-01',expectedRevision:0,teamUids:[1]},headers:{Origin:origin}});
  assert.equal(stale.status(),409);

  checkpoint("regional API and Alpha resume");
  // Same authenticated browser context, real Web/API/PG18; UI battle controls
  // follow after the HTTP contract. Use the account's persisted selected leader.
  const callRegion=async(command,data)=>{
    const response=await page.request.post(origin+'/api/v1/region/'+command,{data,headers:{Origin:origin}});
    const result=await response.json();
    assert.equal(response.status(),200,command+' failed '+response.status()+' '+String(result.status??result.error??''));
    return result;
  };
  const readRegion=async()=>{const response=await page.request.get(origin+'/api/v1/region/current');assert.equal(response.status(),200);return response.json();};
  const none=await readRegion();assert.equal(none.encounter,null);assert.equal(none.revision,2);
  const reserved=await callRegion('reserve',{actionId:'browser-region-reserve-01',expectedRevision:2,regionId:1});
  const encounterId=reserved.encounter.id;
  const tamper=await page.request.post(origin+'/api/v1/region/start',{data:{encounterId,expectedRevision:reserved.revision,seed:1},headers:{Origin:origin}});
  assert.equal(tamper.status(),400);
  const blockedInvest=await page.request.post(origin+'/api/v1/trainer/invest',{data:{actionId:'browser-region-block-invest',expectedRevision:reserved.revision,stat:'attack'},headers:{Origin:origin}});
  assert.equal(blockedInvest.status(),409);
  const start=await callRegion('start',{encounterId,expectedRevision:reserved.revision});
  assert.equal(start.encounter.player.uid,2);assert.equal(start.encounter.player.speciesId,25);
  assert.equal(start.encounter.phase,'await-player');assert.equal(start.encounter.engine,undefined);
  assert.ok(start.encounter.actions.some(a=>JSON.stringify(a)===JSON.stringify(start.encounter.recommendedAction)));
  const regionalAlpha=await context.newPage();await regionalAlpha.goto(origin+'/online',{waitUntil:'domcontentloaded'});
  await regionalAlpha.getByTestId('online-region-battle').waitFor();
  await regionalAlpha.getByTestId('battle-hp-player-value').waitFor();
  assert.match(await regionalAlpha.getByTestId('battle-fighter-player').textContent(),/Pikachu/);
  await regionalAlpha.close();
  const turnCommand={encounterId,actionId:'browser-region-turn-01',expectedRevision:start.revision,action:{kind:'basic'}};
  let battle=await callRegion('turn',turnCommand);
  const replayTurn=await callRegion('turn',turnCommand);
  assert.equal(replayTurn.status,'replay');assert.equal(replayTurn.revision,battle.revision);
  const reloadState=await readRegion();assert.deepEqual(reloadState.encounter,battle.encounter);
  for(let i=2;battle.encounter.phase==='await-player'&&i<=30;i++)
    battle=await callRegion('turn',{encounterId,actionId:'browser-region-turn-'+String(i).padStart(2,'0'),expectedRevision:battle.revision,action:{kind:'basic'}});
  assert.equal(battle.encounter.phase,'resolved');
  // Reproduce actual persisted impact frames in Alpha, not invented browser damage.
  const impact=battle.encounter.frames.find(f=>['attack','residual'].includes(f.kind)&&f.amount>0);
  assert.ok(impact,'strong basic-attack fixture emits a damage frame');
  const effectAlpha=await context.newPage();
  await effectAlpha.goto(origin+'/online',{waitUntil:'domcontentloaded'});
  await effectAlpha.getByTestId('battle-impact-'+impact.target).waitFor({state:'visible'});
  assert.ok((await effectAlpha.getByTestId('battle-impact-'+impact.target).textContent()).includes('HP'));
  await effectAlpha.close();
  const certified=await callRegion('certify',{encounterId,actionId:'browser-region-certify-01',expectedRevision:battle.revision});
  const paid=await callRegion('settle',{encounterId,actionId:'browser-region-settle-01',expectedRevision:certified.revision});
  assert.equal(paid.encounter.phase,'paid');
  const finish=await callRegion('finish',{encounterId,actionId:'browser-region-finish-01',expectedRevision:paid.revision,choice:'skip'});
  assert.equal(finish.encounter,null);assert.equal(finish.capture,'skipped');
  assert.equal((await readRegion()).encounter,null);

  checkpoint("regional portal battle");
  // Actual UI journey: the previous HTTP encounter closed; a new battle
  // uses the same server-owned leader and canonical permitted actions.
  await page.locator('#online-refresh').click();
  await page.locator('#region-open').click();
  await page.locator('#region-phase[data-phase="await-player"]').waitFor();
  assert.match(await page.locator('#region-actors').textContent(),/Pikachu/);
  await page.reload({waitUntil:'domcontentloaded'});
  await page.locator('#region-phase[data-phase="await-player"]').waitFor();
  let uiTurn=0;
  while(await page.locator('#region-phase').getAttribute('data-phase')==='await-player'&&uiTurn<30){
    uiTurn++;
    await responseFor(page,'/api/v1/region/turn',()=>page.locator('[data-region-action="basic"]').click());
    await page.locator('#region-phase[data-turn="'+uiTurn+'"]').waitFor();
  }
  await page.locator('#region-phase[data-phase="resolved"]').waitFor();
  await page.locator('[data-region-action="reward"]').click();
  await page.locator('#region-phase[data-phase="paid"]').waitFor();
  const beforeCapture=await pool.query('SELECT state FROM game_saves WHERE account_id=$1',[registeredId]);
  const beforeBalls=JSON.parse(beforeCapture.rows[0].state.journal.raw).ballPocket.quantities['poke-ball'];
  const canCapture=await page.locator('[data-region-action="poke-ball"]').count();
  assert.equal(canCapture,1,'strong CI fixture should win');
  const capture=await responseFor(page,'/api/v1/region/finish',()=>page.locator('[data-region-action="poke-ball"]').click());
  assert.ok(['captured','failed'].includes(capture.capture));
  assert.equal(capture.rewardSummary.capture,capture.capture);
  for(const field of ['trainerXp','pokemonXp','coins'])assert.ok(Number.isSafeInteger(capture.rewardSummary[field])&&capture.rewardSummary[field]>=0);
  assert.ok(Array.isArray(capture.rewardSummary.loot.stored)&&Array.isArray(capture.rewardSummary.loot.pending));
  await page.locator('#region-open').waitFor();
  await page.waitForFunction(()=>document.activeElement?.id==='region-open');
  const afterCapture=await pool.query('SELECT state FROM game_saves WHERE account_id=$1',[registeredId]);
  const earnedBall=capture.rewardSummary.loot.stored.some(item=>item.kind==='ball'&&item.itemId==='poke-ball')?1:0;
  assert.equal(JSON.parse(afterCapture.rows[0].state.journal.raw).ballPocket.quantities['poke-ball'],beforeBalls-1+earnedBall,'capture spends old stock and releases the earned ball on finish');
  assert.equal((await readRegion()).encounter,null);

  checkpoint("second region");
  // Expanded selector uses server-provided access rules. R2 stays disabled
  // until the disposable fixture reaches its existing trainer threshold.
  assert.equal(await page.locator('#region-select option[value="2"]').isDisabled(),true);
  const expandedSave=afterCapture.rows[0].state;
  const expandedRaw=JSON.parse(expandedSave.journal.raw);expandedRaw.trainer.level=6;
  expandedSave.journal.raw=JSON.stringify(expandedRaw);
  await pool.query('UPDATE game_saves SET state=$2::jsonb WHERE account_id=$1',[registeredId,JSON.stringify(expandedSave)]);
  await page.locator('#online-refresh').click();
  await page.waitForFunction(()=>!document.querySelector('#region-select option[value="2"]')?.disabled&&document.querySelector('#region-select option[value="2"]')!==null);
  await page.locator('#region-select').selectOption('2');
  assert.equal(await page.locator('#region-heading').textContent(),'Colinas de Kanto');
  await page.locator('#region-open').click();
  await page.locator('#region-phase[data-phase="await-player"]').waitFor();
  assert.equal((await readRegion()).encounter.regionId,2);
  assert.equal(await page.locator('#region-select').isDisabled(),true);
  await page.reload({waitUntil:'domcontentloaded'});
  await page.locator('#region-phase[data-phase="await-player"]').waitFor();
  assert.equal(await page.locator('#region-select').inputValue(),'2');
  let secondTurn=0;
  while(await page.locator('#region-phase').getAttribute('data-phase')==='await-player'&&secondTurn<30){
    secondTurn++;
    await responseFor(page,'/api/v1/region/turn',()=>page.locator('[data-region-action="basic"]').click());
    await page.locator('#region-phase[data-turn="'+secondTurn+'"]').waitFor();
  }
  await page.locator('#region-phase[data-phase="resolved"]').waitFor();
  await page.locator('[data-region-action="reward"]').click();
  await page.locator('#region-phase[data-phase="paid"]').waitFor();
  const rewardAlpha=await context.newPage();
  await rewardAlpha.goto(origin+'/online',{waitUntil:'domcontentloaded'});
  const skip=rewardAlpha.getByRole('button',{name:'Seguir sem capturar'});
  // Reloading a paid encounter replays the full persisted diary. Longer
  // legal wild loadouts can exceed the default 15s browser timeout.
  // Exercise the actual skip control rather than waiting for all animations.
  const skipDiary=rewardAlpha.getByRole('button',{name:'Pular apresentação',exact:true}).and(rewardAlpha.locator('button:enabled'));
  await skip.or(skipDiary).first().waitFor();
  if(await skipDiary.isVisible()&&await skipDiary.isEnabled())await skipDiary.click();
  await skip.waitFor();
  const closedRegion=await responseFor(rewardAlpha,'/api/v1/region/finish',()=>skip.click());
  const summary=rewardAlpha.getByRole('dialog',{name:'Resultado da batalha'});
  await summary.waitFor();
  assert.ok((await summary.textContent()).includes('+'+closedRegion.rewardSummary.trainerXp));
  assert.ok((await summary.textContent()).includes('+'+closedRegion.rewardSummary.pokemonXp));
  assert.ok((await summary.textContent()).includes('+'+closedRegion.rewardSummary.coins));
  await summary.getByRole('button',{name:'Continuar'}).click();
  await rewardAlpha.getByTestId('online-battle-start').waitFor();
  const bush=rewardAlpha.getByTestId('encounter-presentation');
  await bush.waitFor();assert.equal(await bush.getAttribute('data-phase'),'idle');
  await rewardAlpha.emulateMedia({reducedMotion:'reduce'});
  await rewardAlpha.waitForFunction(()=>{const img=document.querySelector('[data-testid="encounter-presentation"] img');return img?.complete&&img.naturalWidth>0;});
  assert.equal(await bush.locator('img').getAttribute('src'),'/assets/encounter-bush.webp');
  await rewardAlpha.emulateMedia({reducedMotion:'no-preference'});
  assert.equal(await rewardAlpha.getByTestId('wild-caught').count(),0);
  await rewardAlpha.close();
  await page.locator('#online-refresh').click();
  await page.locator('#region-open').waitFor();
  assert.equal((await readRegion()).encounter,null);

  checkpoint("expedition");
  // Private expedition HTTP over the real authenticated browser proxy.
  const expeditionPath=origin+'/api/v1/expedition/';
  const expRead=async()=>{const response=await page.request.get(expeditionPath+'current');assert.equal(response.status(),200);return response.json();};
  const expPost=(kind,data)=>page.request.post(expeditionPath+kind,{data,headers:{Origin:origin}});
  const beforeExp=await expRead();assert.equal(beforeExp.expedition,null);assert.equal(beforeExp.leader.uid,2);
  assert.equal((await expPost('start',{actionId:'browser-expedition-clock-tamper',expectedRevision:beforeExp.revision,regionId:2,nowMs:1})).status(),400);
  await page.locator('#expedition-select').selectOption('2');
  await responseFor(page,'/api/v1/expedition/start',()=>page.locator('#expedition-start').click());
  await page.locator('#expedition-active').waitFor();
  assert.equal(await page.locator('#expedition-select').isDisabled(),true);
  assert.equal(await page.locator('#region-open').isDisabled(),true);
  assert.equal(await page.locator('#gym-open').isDisabled(),true);
  assert.equal(await page.locator('[data-shop-buy="poke-ball"]').isDisabled(),true);
  assert.equal(await page.locator('#online-team-save').isDisabled(),true);
  const openedExp=await expRead();assert.equal(openedExp.expedition.regionId,2);assert.equal(openedExp.expedition.leaderUid,2);
  assert.ok(openedExp.serverNowMs>=openedExp.expedition.startedAt);
  const expFixture=(await pool.query('SELECT state FROM game_saves WHERE account_id=$1',[registeredId])).rows[0].state;
  const expRaw=JSON.parse(expFixture.journal.raw);
  expRaw.expedition.startedAt-=9*3600000;expRaw.expedition.lastClaimAt=expRaw.expedition.startedAt;
  expFixture.journal.raw=JSON.stringify(expRaw);
  await pool.query('UPDATE game_saves SET state=$2::jsonb WHERE account_id=$1',[registeredId,JSON.stringify(expFixture)]);
  const readyExp=await expRead();assert.equal(readyExp.expedition.cycles,2880);
  assert.equal(readyExp.expedition.preview.cycles,2880);
  await page.locator('#expedition-sync').click();
  await page.getByText('2880 / 2880 ciclos',{exact:true}).waitFor();
  assert.match(await page.locator('#expedition-timer').textContent(),/^09:/);
  assert.match(await page.locator('#expedition-cap').textContent(),/Limite de 8h/);
  const claimRequest=page.waitForRequest(r=>r.url().endsWith('/api/v1/expedition/claim')&&r.method()==='POST');
  await responseFor(page,'/api/v1/expedition/claim',()=>page.locator('#expedition-claim').click());
  const claimArgs=(await claimRequest).postDataJSON();
  assert.equal((await expPost('claim',claimArgs)).status(),409);
  await page.getByText('Recompensas resgatadas.',{exact:true}).waitFor();
  assert.match(await page.locator('#expedition-timer').textContent(),/^09:/);
  await page.reload({waitUntil:'domcontentloaded'});
  const claimedExp=await expRead();assert.equal(claimedExp.expedition.startedAt,readyExp.expedition.startedAt);
  await page.locator('#expedition-active').waitFor();
  assert.match(await page.locator('#expedition-timer').textContent(),/^09:/);
  await responseFor(page,'/api/v1/expedition/stop',()=>page.locator('#expedition-stop').click());
  await page.locator('#expedition-start').waitFor();
  assert.equal(await page.locator('#expedition-active').isHidden(),true);
  assert.equal((await expRead()).expedition,null);

  checkpoint("shop");
  // Shop checkout through the real browser. Fund only in disposable PG fixture.
  const shopFixture=(await pool.query('SELECT state FROM game_saves WHERE account_id=$1',[registeredId])).rows[0].state;
  const shopRaw=JSON.parse(shopFixture.journal.raw);shopRaw.coins=15000;
  const ownedBefore=shopRaw.ballPocket.quantities['poke-ball']??0;
  shopFixture.journal.raw=JSON.stringify(shopRaw);
  await pool.query('UPDATE game_saves SET state=$2::jsonb WHERE account_id=$1',[registeredId,JSON.stringify(shopFixture)]);
  await page.locator('#online-refresh').click();
  await page.getByText('Saldo: 15.000 moedas',{exact:true}).waitFor();
  const shopRead=async()=>{const q=await page.request.get(origin+'/api/v1/shop/current');assert.equal(q.status(),200);return q.json();};
  const shopBefore=await shopRead();assert.equal(shopBefore.items.length,3);
  assert.equal((await page.request.post(origin+'/api/v1/shop/purchase',{data:{actionId:'shop-tamper-browser-01',ballId:'poke-ball',quantity:2,expectedRevision:shopBefore.revision,unitPrice:0},headers:{Origin:origin}})).status(),400);
  await page.locator('#shop-qty-poke-ball').fill('2');
  await page.getByText('Total: 1.200 moedas',{exact:true}).waitFor();
  const shopRequest=page.waitForRequest(q=>q.url().endsWith('/api/v1/shop/purchase')&&q.method()==='POST');
  await responseFor(page,'/api/v1/shop/purchase',()=>page.locator('[data-shop-buy="poke-ball"]').click());
  const purchaseArgs=(await shopRequest).postDataJSON();
  assert.equal((await page.request.post(origin+'/api/v1/shop/purchase',{data:purchaseArgs,headers:{Origin:origin}})).status(),409);
  await page.getByText('Saldo: 13.800 moedas',{exact:true}).waitFor();
  await page.reload({waitUntil:'domcontentloaded'});
  await page.getByText('Saldo: 13.800 moedas',{exact:true}).waitFor();
  const shopAfter=await shopRead();assert.equal(shopAfter.coins,13800);assert.equal(shopAfter.items.find(i=>i.id==='poke-ball').owned,ownedBefore+2);

  // Buy from both categories in one actual authenticated Alpha checkout.
  const cartAlpha=await context.newPage();
  await cartAlpha.goto(origin+'/online',{waitUntil:'domcontentloaded'});
  await cartAlpha.getByRole('navigation',{name:'Navegação do jogo'}).getByRole('button',{name:'Loja',exact:true}).click();
  await assertAccountBar(cartAlpha);
  await cartAlpha.getByTestId('shop-buy-poke-ball').click();
  await cartAlpha.getByRole('button',{name:'Equipamentos',exact:true}).click();
  for(const id of ['cap','visor','coat','battle-jacket','gloves','gloves-tech','pants','shoes','necklace','ring-a','ring-b','ring-c','ring-d','earrings']){
    const art=cartAlpha.getByTestId('shop-item-'+id).locator('img[src="/assets/gear-'+id+'.webp"]');
    await art.waitFor();
    assert.equal(await art.getAttribute('src'),'/assets/gear-'+id+'.webp');
    await art.evaluate(el=>el.decode());
  }
  await cartAlpha.getByTestId('shop-buy-cap').click();
  const openCart=cartAlpha.getByRole('button',{name:/Abrir carrinho/});
  assert.equal(await cartAlpha.getByRole('dialog',{name:'Carrinho de compras'}).count(),0);
  await openCart.click();
  const cart=cartAlpha.getByRole('dialog',{name:'Carrinho de compras'});
  await cart.waitFor();
  await cartAlpha.keyboard.press('Escape');
  await cart.waitFor({state:'hidden'});
  await openCart.click();
  await cart.waitFor();
  const cartViewport=cartAlpha.viewportSize();
  await cartAlpha.setViewportSize({width:390,height:844});
  assert.equal(await cart.evaluate(el=>{const rect=el.getBoundingClientRect();return rect.left>=0&&rect.right<=innerWidth+1;}),true);
  if(cartViewport)await cartAlpha.setViewportSize(cartViewport);
  assert.match(await cart.textContent(),/Poké Ball × 1/);
  assert.match(await cart.textContent(),/Boné de Kanto × 1/);
  assert.equal(await cart.locator('img[src="/assets/gear-cap.webp"]').count(),1);
  assert.match(await cart.textContent(),/Total: 1\.800 moedas/);
  await cart.getByRole('button',{name:'Detalhes de Boné de Kanto',exact:true}).click();
  const gearShopDetail=cartAlpha.getByRole('dialog',{name:'Boné de Kanto',exact:true});
  await gearShopDetail.getByText('Nível exigido',{exact:true}).waitFor();
  await gearShopDetail.getByRole('button',{name:'Fechar',exact:true}).click();
  await cart.getByRole('button',{name:'Detalhes de Poké Ball',exact:true}).click();
  const ballShopDetail=cartAlpha.getByRole('dialog',{name:'Poké Ball',exact:true});
  await ballShopDetail.getByText('Multiplicador de captura',{exact:true}).waitFor();
  await ballShopDetail.getByRole('button',{name:'Fechar',exact:true}).click();
  const cartPaid=await responseFor(cartAlpha,'/api/v1/shop/purchase',()=>cart.getByRole('button',{name:'Finalizar compra'}).click());
  assert.equal(cartPaid.purchase.cost,1800);assert.equal(cartPaid.purchase.items.length,2);
  assert.equal(cartPaid.revision,shopAfter.revision+1);
  await cartAlpha.getByText('Adicione itens para comprar de uma vez.').waitFor();
  assert.equal((await shopRead()).coins,12000);
  await cart.getByRole('button',{name:'Continuar comprando'}).click();
  await cart.waitFor({state:'hidden'});
  await cartAlpha.getByRole('button',{name:'Expansores',exact:true}).click();
  await cartAlpha.getByRole('heading',{name:'Expansor de mochila'}).waitFor();
  const expanderCard=cartAlpha.getByTestId('shop-item-bag-expander');
  const expanderArt=expanderCard.locator('img[src="/assets/bag-expander.webp"]');
  await expanderArt.waitFor();await expanderArt.evaluate(el=>el.decode());
  const beforeExpansion=await shopRead();assert.equal(beforeExpansion.bagExpander.price,10000);
  await cartAlpha.getByTestId('shop-buy-bag-expander').click();await openCart.click();await cart.waitFor();
  const expansionPaid=await responseFor(cartAlpha,'/api/v1/shop/purchase',()=>cart.getByRole('button',{name:'Finalizar compra'}).click());
  assert.equal(expansionPaid.purchase.cost,10000);assert.equal(expansionPaid.purchase.items[0].capacity,beforeExpansion.bagExpander.capacity+5);
  await cartAlpha.getByText('Adicione itens para comprar de uma vez.').waitFor();
  await cart.getByRole('button',{name:'Continuar comprando'}).click();await cart.waitFor({state:'hidden'});
  const afterExpansion=await shopRead();assert.equal(afterExpansion.coins,2000);assert.equal(afterExpansion.bagExpander.price,15000);assert.equal(afterExpansion.bagExpander.capacity,beforeExpansion.bagExpander.capacity+5);
  await cartAlpha.getByRole('button',{name:'Pokébolas',exact:true}).click();
  const directPaid=await responseFor(cartAlpha,'/api/v1/shop/purchase',()=>cartAlpha.getByTestId('shop-direct-poke-ball').click());
  assert.equal(directPaid.purchase.cost,600);assert.equal((await shopRead()).coins,1400);
  assert.equal(await cartAlpha.getByRole('dialog',{name:'Carrinho de compras'}).count(),0);
  assert.equal(await cartAlpha.getByRole('heading',{name:'Chances de encontrar Pokébolas'}).count(),0);
  await expand(cartAlpha,'Abrir mapa');
  await cartAlpha.getByRole('navigation',{name:'Navegação do jogo'}).getByRole('button',{name:'Ginásios',exact:true}).click();
  await cartAlpha.getByTestId('online-battle-start').waitFor();
  await assertAccountBar(cartAlpha);
  assert.equal(await cartAlpha.getByTestId('battle-stage').count(),0);
  await cartAlpha.close();

  checkpoint("gym API and Alpha switch replay");
  // Gym portal read contract via the real authenticated Web proxy.
  const gymPath=origin+'/api/v1/gym/';
  const gymRead=async()=>{const response=await page.request.get(gymPath+'current');assert.equal(response.status(),200);return response.json();};
  const gymPost=async(command,data)=>{const response=await page.request.post(gymPath+command,{data,headers:{Origin:origin}});assert.equal(response.status(),200,command+' failed '+response.status());return response.json();};
  // Strong disposable Gym fixture: keep Charmander at its earned level;
  // two teammates can safely defeat Brock without changing the core.
  const gymFixture=(await pool.query('SELECT state FROM game_saves WHERE account_id=$1',[registeredId])).rows[0].state;
  const gymRaw=JSON.parse(gymFixture.journal.raw);
  for(const p of gymRaw.roster)if([2,3].includes(p.uid))p.level=100;
  gymFixture.journal.raw=JSON.stringify(gymRaw);
  await pool.query('UPDATE game_saves SET state=$2::jsonb WHERE account_id=$1',[registeredId,JSON.stringify(gymFixture)]);
  await page.locator('#online-refresh').click();
  await page.locator('#gym-open').waitFor();
  const gymBefore=await gymRead();
  assert.equal(gymBefore.gym,null);assert.equal(gymBefore.canReserve,true);
  assert.equal(gymBefore.nextGym.leader,'Brock');assert.deepEqual(gymBefore.nextGym.teamUids,[2,1,3]);
  const anonymous=await newContext({ignoreHTTPSErrors:true});
  assert.equal((await anonymous.request.get(gymPath+'current')).status(),401);
  await anonymous.close();
  const gymReserved=await gymPost('reserve',{actionId:'browser-gym-reserve-01',expectedRevision:gymBefore.revision});
  const gymReservationId=gymReserved.gymReservationId;
  const reservedGym=await gymRead();assert.equal(reservedGym.gym.phase,'reserved');
  assert.equal(reservedGym.gym.id,gymReservationId);
  assert.equal(reservedGym.gym.player,null);
  await page.locator('#online-refresh').click();
  await page.getByRole('button',{name:'Retomar confronto',exact:true}).click();
  await page.locator('#gym-phase[data-phase="await-player"]').waitFor();
  const openedGym=await gymRead();assert.equal(openedGym.gym.phase,'await-player');
  assert.equal(openedGym.gym.player.fighters.length,3);assert.equal(openedGym.gym.opponent.fighters.length,3);
  assert.deepEqual(openedGym.gym.player.fighters.map(f=>f.uid),[2,1,3]);
  assert.ok(openedGym.gym.actions.some(a=>a.kind==='switch'&&a.toIndex===1));
  assert.equal(openedGym.gym.frozenPreparation,undefined);
  assert.equal(openedGym.gym.entropyProof,undefined);
  await gymPost('turn',{gymReservationId,actionId:'browser-gym-switch-01',expectedRevision:openedGym.revision,action:{kind:'switch',toIndex:1}});
  const switchedGym=await gymRead();assert.equal(switchedGym.gym.player.activeIndex,1);
  assert.equal(switchedGym.gym.actionNumber,1);assert.ok(switchedGym.gym.log.length>0);
  assert.equal(switchedGym.gym.presentation.events.length,switchedGym.gym.log.length);
  assert.equal(switchedGym.gym.presentation.before.player.activeIndex,0);
  assert.equal(switchedGym.gym.presentation.events.at(-1).display.player.activeIndex,1);
  assert.equal(switchedGym.gym.narration.length,switchedGym.gym.log.length);
  const gymAlpha=await context.newPage();await gymAlpha.goto(origin+'/online',{waitUntil:'domcontentloaded'});
  await gymAlpha.getByTestId('online-gym-battle').waitFor();
  await gymAlpha.getByTestId('battle-stage').waitFor();
  const skipGymPresentation=gymAlpha.getByRole('button',{name:'Pular apresentação',exact:true});
  if(await skipGymPresentation.isVisible()&&await skipGymPresentation.isEnabled())await skipGymPresentation.click();
  await gymAlpha.getByTestId('battle-fighter-player').getByText(/Charmander · Nv\./).waitFor();
  assert.match(await gymAlpha.getByTestId('battle-log').textContent(),/Treinador Browser substituiu Pikachu por Charmander/);
  await gymAlpha.close();
  assert.equal(switchedGym.gym.player.fighters[0].hp,openedGym.gym.player.fighters[0].hp);
  await page.reload({waitUntil:'domcontentloaded'});
  assert.deepEqual(await gymRead(),switchedGym);
  const gymLockedTeam=await page.request.post(origin+'/api/v1/collection/team',{data:{actionId:'browser-gym-lock-team',expectedRevision:switchedGym.revision,teamUids:[1,2,3]},headers:{Origin:origin}});
  assert.equal(gymLockedTeam.status(),409);
  await page.locator('#gym-phase[data-action-number="1"]').waitFor();
  assert.equal(await page.locator('#gym-parties [data-gym-slot]').count(),6);
  assert.match(await page.locator('#gym-match').textContent(),/Brock vs Treinador Browser/);
  assert.equal(await page.locator('#region-open').isDisabled(),true);
  assert.equal(await page.locator('#online-team-save').isDisabled(),true);
  assert.equal(await page.locator('#expedition-start').isDisabled(),true);
  assert.equal(await page.locator('[data-shop-buy="poke-ball"]').isDisabled(),true);
  checkpoint("gym portal battle and settlement");
  let gymNow=await gymRead();
  for(let i=0;gymNow.gym.phase==='await-player'&&i<140;i++){
    const g=gymNow.gym;
    const chosen=(g.player.activeIndex===1?g.actions.find(a=>a.kind==='switch'&&a.toIndex===2):null)
      ??g.actions.find(a=>a.kind==='basic')??g.actions[0];
    assert.ok(chosen);
    const tag=chosen.kind==='switch'?'switch:'+chosen.toIndex:chosen.kind==='move'?'move:'+chosen.moveName:chosen.kind;
    await responseFor(page,'/api/v1/gym/turn',()=>page.locator('[data-gym-action="'+tag+'"]').click());
    await page.locator('#gym-phase[data-action-number="'+(g.actionNumber+1)+'"]').waitFor();
    gymNow=await gymRead();
  }
  assert.equal(gymNow.gym.phase,'resolved');assert.equal(gymNow.gym.outcome,'player-win');
  const koAlpha=await context.newPage();await koAlpha.goto(origin+'/online',{waitUntil:'domcontentloaded'});
  await koAlpha.getByTestId('online-gym-battle').waitFor();
  const finalImpact=gymNow.gym.presentation?.events.find(event=>event.frame.target&&['attack','residual'].includes(event.frame.kind)&&event.frame.amount>0);
  if(finalImpact)await koAlpha.getByTestId('battle-impact-'+finalImpact.frame.target).waitFor({state:'visible'});
  const skipKo=koAlpha.getByRole('button',{name:'Pular apresentação',exact:true});
  if(await skipKo.isVisible()&&await skipKo.isEnabled())await skipKo.click();
  await koAlpha.getByRole('button',{name:'Finalizar confronto',exact:true}).waitFor();
  await koAlpha.getByTestId('battle-fainted-wild').waitFor();
  const opponentReserves=koAlpha.locator('[class*="reserveGroup"]').filter({hasText:'Reservas de Brock'});
  assert.equal(await opponentReserves.locator('[data-fainted="true"]').count(),2);
  for(const img of await opponentReserves.locator('[data-fainted="true"] img').all())assert.match(await img.evaluate(el=>getComputedStyle(el).filter),/grayscale/);
  await koAlpha.close();
  const beforeGymCoins=Number(await page.locator('#online-coins').textContent());
  const gymPaid=await responseFor(page,'/api/v1/gym/settle',()=>page.locator('[data-gym-action="reward"]').click());
  assert.equal(gymPaid.paid.badgeId,'boulder');assert.equal(gymPaid.paid.coins,1500);assert.equal(gymPaid.paid.trainerXp,120);
  await page.getByRole('button',{name:'Desafiar Misty',exact:true}).waitFor();
  assert.equal(Number(await page.locator('#online-coins').textContent()),beforeGymCoins+1500);
  assert.equal(await page.locator('#online-badges').textContent(),'1');
  assert.equal((await gymRead()).gym,null);
  assert.match(await page.locator('#gym-note').textContent(),/Insígnia conquistada/);

  checkpoint("moves");
  // Canonical FRLG learned moves through the real Collection UI.
  await page.locator('#moves-pokemon').selectOption('1');
  const moveRead=async()=>{const q=await page.request.get(origin+'/api/v1/moves/current');assert.equal(q.status(),200);return q.json();};
  const moveBefore=await moveRead();
  const char=moveBefore.pokemon.find(p=>p.uid===1);
  assert.ok(char.learned.some(m=>m.name==='scratch'));assert.ok(char.learned.some(m=>m.name==='growl'));
  const badMove=await page.request.post(origin+'/api/v1/moves/equip',{data:{actionId:'browser-move-forged-0001',expectedRevision:moveBefore.revision,pokemonUid:1,moveNames:['hyper-beam']},headers:{Origin:origin}});
  assert.equal(badMove.status(),409);
  const badUid=await page.request.post(origin+'/api/v1/moves/equip',{data:{actionId:'browser-move-other-0001',expectedRevision:moveBefore.revision,pokemonUid:999999,moveNames:['scratch']},headers:{Origin:origin}});
  assert.equal(badUid.status(),409);
  const supportOnly=await page.request.post(origin+'/api/v1/moves/equip',{data:{actionId:'browser-move-support-0001',expectedRevision:moveBefore.revision,pokemonUid:1,moveNames:['growl']},headers:{Origin:origin}});
  assert.equal(supportOnly.status(),409);
  assert.equal((await moveRead()).revision,moveBefore.revision);
  await page.locator('[data-move-name="growl"]').click();
  await page.locator('#moves-equipped .team-row').first().getByRole('button',{name:'Remover'}).click();
  assert.equal(await page.locator('#moves-save').isDisabled(),true);
  await page.locator('[data-move-name="scratch"]').click();
  await page.locator('#moves-equipped .team-row').nth(1).getByRole('button',{name:'↑'}).click();
  await responseFor(page,'/api/v1/moves/equip',()=>page.locator('#moves-save').click());
  await page.getByText('Golpes salvos.',{exact:true}).waitFor();
  await page.reload({waitUntil:'domcontentloaded'});
  await page.locator('#moves-pokemon').waitFor();
  assert.deepEqual((await moveRead()).pokemon.find(p=>p.uid===1).equipped,['scratch','growl']);

  // The React Alpha must show the exact server loadout and preserve offensive moves.
  const moveAlpha=await context.newPage();
  await moveAlpha.goto(origin+'/online',{waitUntil:'domcontentloaded'});
  await expand(moveAlpha,'Centro Pokémon');
  await moveAlpha.getByRole('navigation',{name:'Navegação do jogo'}).getByRole('button',{name:'Coleção',exact:true}).click();
  const teamTrain=moveAlpha.getByRole('button',{name:'Treinar UID 1 pelo slot da equipe'});
  if(await teamTrain.count())await teamTrain.click();else await moveAlpha.getByTestId('pokemon-uid-1').getByRole('button',{name:/Treinar/}).click();
  await expand(moveAlpha,'Pokémon');
  await moveAlpha.getByRole('navigation',{name:'Navegação do jogo'}).getByRole('button',{name:'Evolução',exact:true}).click();
  await moveAlpha.getByRole('heading',{name:'Evoluções disponíveis'}).waitFor();
  await moveAlpha.getByRole('navigation',{name:'Navegação do jogo'}).getByRole('button',{name:'Golpes',exact:true}).click();
  await moveAlpha.getByTestId('equipped-moves').getByText('growl',{exact:true}).waitFor();
  await responseFor(moveAlpha,'/api/v1/moves/equip',()=>moveAlpha.getByRole('button',{name:'Retirar golpe growl'}).click());
  await moveAlpha.getByRole('button',{name:'Adicionar golpe growl'}).waitFor();
  await responseFor(moveAlpha,'/api/v1/moves/equip',()=>moveAlpha.getByRole('button',{name:'Adicionar golpe growl'}).click());
  await moveAlpha.getByTestId('equipped-moves').getByText('growl',{exact:true}).waitFor();
  assert.deepEqual((await moveRead()).pokemon.find(p=>p.uid===1).equipped,['scratch','growl']);
  await moveAlpha.close();await page.reload({waitUntil:'domcontentloaded'});await page.locator('#moves-pokemon').waitFor();
  checkpoint("evolution");
  // Evolution via Collection, not an injected client save. Only fixture grants level.
  const evoRead=async()=>{const q=await page.request.get(origin+'/api/v1/evolution/current');assert.equal(q.status(),200);return q.json();};
  const evoPost=(data,headers={Origin:origin})=>page.request.post(origin+'/api/v1/evolution/evolve',{data,headers});
  const evoBefore=await evoRead();
  await page.locator('#evolution-pokemon').selectOption('1');
  assert.equal(await page.locator('[data-evolution-target="5"]').isDisabled(),true);
  const req={actionId:'browser-evolution-low-0001',expectedRevision:evoBefore.revision,pokemonUid:1,targetSpeciesId:5};
  assert.equal((await evoPost(req)).status(),409);
  assert.equal((await evoPost({...req,level:16})).status(),400);
  assert.equal((await evoPost(req,{Origin:'https://attacker.example'})).status(),400,'cross-site Origin rejected by existing API contract');
  assert.equal((await evoRead()).revision,evoBefore.revision);
  const evoFixture=(await pool.query('SELECT state FROM game_saves WHERE account_id=$1',[registeredId])).rows[0].state;
  const evoRaw=JSON.parse(evoFixture.journal.raw);
  evoRaw.roster.find(p=>p.uid===1).level=16;
  evoFixture.journal.raw=JSON.stringify(evoRaw);
  await pool.query('UPDATE game_saves SET state=$2::jsonb WHERE account_id=$1',[registeredId,JSON.stringify(evoFixture)]);
  await page.locator('#online-refresh').click();
  await page.locator('#evolution-pokemon').selectOption('1');
  const button=page.locator('[data-evolution-target="5"]');
  await button.waitFor({state:'visible'});
  assert.equal(await button.isEnabled(),true);
  const eligibleRevision=(await evoRead()).revision;
  assert.equal((await evoPost({actionId:'browser-evolution-csrf-0002',expectedRevision:eligibleRevision,pokemonUid:1,targetSpeciesId:5},{Origin:'https://attacker.example'})).status(),400);
  assert.equal((await evoRead()).revision,eligibleRevision,'eligible cross-site evolution must not mutate save');
  page.once('dialog',d=>d.dismiss());await button.click();
  assert.equal((await evoRead()).revision,evoBefore.revision);
  page.once('dialog',d=>d.accept());
  await responseFor(page,'/api/v1/evolution/evolve',()=>button.click());
  await page.getByText('Evolução concluída.',{exact:true}).waitFor();
  const evoAfter=await evoRead();
  assert.equal(evoAfter.revision,evoBefore.revision+1);
  assert.equal(evoAfter.pokemon.find(p=>p.uid===1).speciesId,5);
  assert.deepEqual((await moveRead()).pokemon.find(p=>p.uid===1).equipped,['scratch','growl']);
  const storedEvo=JSON.parse((await pool.query('SELECT state FROM game_saves WHERE account_id=$1',[registeredId])).rows[0].state.journal.raw);
  assert.deepEqual(storedEvo.team,evoRaw.team);
  assert.deepEqual(storedEvo.roster.find(p=>p.uid===1),{...evoRaw.roster.find(p=>p.uid===1),pokemonId:5,evolutionHistory:[{from:4,to:5,level:16,moves:['scratch','growl']}]});
  await page.reload({waitUntil:'domcontentloaded'});
  await page.locator('#evolution-pokemon').waitFor();
  assert.equal((await evoRead()).pokemon.find(p=>p.uid===1).speciesId,5);

  checkpoint("pokemon training");
  // Train the evolved UID through the actual browser; draft never mutates PG.
  const trainingRead=async()=>{const q=await page.request.get(origin+'/api/v1/pokemon-training/current');assert.equal(q.status(),200);return q.json();};
  await page.locator('#training-pokemon').selectOption('1');
  await page.locator('[data-profile-pokemon="1"]').click();
  assert.equal(await page.locator('#pokemon-profile').getAttribute('data-profile-uid'),'1');
  assert.match(await page.locator('#pokemon-profile').textContent(),/Charmeleon.*Nv. 16/);
  await page.locator('#profile-moves').click();
  assert.equal(await page.locator('#moves-pokemon').inputValue(),'1');
  await page.locator('#profile-evolution').click();
  assert.equal(await page.locator('#evolution-pokemon').inputValue(),'1');
  const trainBefore=await trainingRead(),trainedBefore=trainBefore.pokemon.find(p=>p.uid===1);
  assert.equal(trainedBefore.budget,30);assert.ok(trainedBefore.remaining>=2);
  assert.equal(trainedBefore.xpToNext,417);
  assert.equal(await page.locator('#pokemon-xp-bar').evaluate(el=>el.max),trainedBefore.xpToNext);
  assert.equal(await page.locator('#pokemon-xp-bar').evaluate(el=>el.value),trainedBefore.xp);
  await page.locator('#portal-navigation a[href="#collection-section"]').click();
  assert.equal(await page.evaluate(()=>document.activeElement.id),'collection-heading');
  assert.equal(await page.locator('#portal-motion').count(),0);
  assert.equal(await page.locator('#pokemon-profile img').getAttribute('src'),'/assets/pokemon-gifs/poke_5.gif');
  assert.equal((await trainingRead()).revision,trainBefore.revision);
  await page.locator('[data-training-plus="attack"]').click();
  await page.locator('[data-training-plus="hp"]').click();
  assert.equal(await page.locator('#training-stats [data-preview="true"]').count(),2);
  assert.equal(await page.locator('#training-budget-bar').evaluate(el=>el.value),trainedBefore.spent+2);
  assert.equal((await trainingRead()).revision,trainBefore.revision);
  await page.locator('#training-cancel').click();
  assert.equal(await page.locator('#training-save').isDisabled(),true);
  await page.locator('[data-training-plus="attack"]').click();
  await page.locator('[data-training-plus="hp"]').click();
  await responseFor(page,'/api/v1/pokemon-training/train',()=>page.locator('#training-save').click());
  await page.getByText('Distribuição confirmada.',{exact:true}).waitFor();
  const trained=await trainingRead(),trainedMember=trained.pokemon.find(p=>p.uid===1);
  assert.equal(trained.revision,trainBefore.revision+1);
  assert.deepEqual(trainedMember.manual,{...trainedBefore.manual,attack:trainedBefore.manual.attack+1,hp:trainedBefore.manual.hp+1});
  assert.deepEqual(trained.pokemon.filter(p=>p.uid!==1),trainBefore.pokemon.filter(p=>p.uid!==1));
  await page.reload({waitUntil:'domcontentloaded'});
  await page.locator('#training-pokemon').selectOption('1');
  assert.equal((await trainingRead()).pokemon.find(p=>p.uid===1).remaining,trainedMember.remaining);
  page.once('dialog',d=>d.dismiss());await page.locator('#training-reset').click();
  assert.equal((await trainingRead()).revision,trained.revision);
  page.once('dialog',d=>d.accept());
  await responseFor(page,'/api/v1/pokemon-training/train',()=>page.locator('#training-reset').click());
  await page.getByText('Pontos redistribuídos.',{exact:true}).waitFor();
  const redistributed=await trainingRead();assert.equal(redistributed.revision,trained.revision+1);
  assert.equal(redistributed.pokemon.find(p=>p.uid===1).remaining,30);
  assert.equal(redistributed.pokemon.find(p=>p.uid===1).spent,0);

  checkpoint("rank upgrades");
  // Rank upgrades use the real evolved UID and only equipped offensive moves.
  await page.locator('#moves-pokemon').selectOption('1');
  const rankBefore=await moveRead(),rankMember=rankBefore.pokemon.find(p=>p.uid===1);
  assert.equal(rankMember.skillPoints,3);assert.equal(rankMember.remaining,3);
  const rankButton=page.locator('[data-move-rank="scratch"]');
  assert.equal(await rankButton.isEnabled(),true);
  assert.equal(await page.locator('[data-move-rank="growl"]').count(),0);
  const rankArgs={actionId:'browser-rank-invalid-0001',expectedRevision:rankBefore.revision,pokemonUid:1,moveName:'growl'};
  assert.equal((await page.request.post(origin+'/api/v1/moves/upgrade',{data:rankArgs,headers:{Origin:origin}})).status(),409);
  assert.equal((await page.request.post(origin+'/api/v1/moves/upgrade',{data:{...rankArgs,moveName:'scratch',rank:10},headers:{Origin:origin}})).status(),400);
  page.once('dialog',d=>d.dismiss());await rankButton.click();
  assert.equal((await moveRead()).revision,rankBefore.revision);
  page.once('dialog',d=>d.accept());
  await responseFor(page,'/api/v1/moves/upgrade',()=>rankButton.click());
  await page.getByText('Golpe aprimorado.',{exact:true}).waitFor();
  const rankAfter=await moveRead();
  assert.equal(rankAfter.revision,rankBefore.revision+1);
  assert.equal(rankAfter.pokemon.find(p=>p.uid===1).ranks.scratch,1);
  assert.equal(rankAfter.pokemon.find(p=>p.uid===1).remaining,2);
  assert.deepEqual(rankAfter.pokemon.filter(p=>p.uid!==1),rankBefore.pokemon.filter(p=>p.uid!==1));
  await page.reload({waitUntil:'domcontentloaded'});
  await page.locator('#moves-pokemon').selectOption('1');
  assert.equal((await moveRead()).pokemon.find(p=>p.uid===1).ranks.scratch,1);

  checkpoint("pokedex");
  // Pokédex is read-only, reflects actual account discovery and evolution.
  const dexResponse=await page.request.get(origin+'/api/v1/pokedex/current');
  assert.equal(dexResponse.status(),200);
  const dex=await dexResponse.json();
  assert.equal(dex.entries.length,151);
  assert.equal(dex.entries.find(e=>e.id===4).status,'caught');
  assert.equal(dex.entries.find(e=>e.id===5).status,'caught');
  assert.deepEqual(dex.entries.find(e=>e.id===150),{id:150,status:'unknown'});
  assert.ok(!dex.details.some(e=>e.id===150));
  await page.locator('#pokedex-search').fill('Charmeleon');
  assert.equal(await page.locator('#pokedex-grid button').count(),1);
  assert.equal(await page.locator('[data-dex-id="5"] img').getAttribute('src'),'/assets/pokemon-gifs/poke_5.gif');
  assert.equal(await page.locator('#pokedex-progress').evaluate(el=>el.value),dex.caught);
  await page.locator('[data-dex-id="5"]').click();
  await page.locator('#pokedex-dialog[open]').waitFor();
  assert.match(await page.locator('#pokedex-detail-name').textContent(),/Charmeleon/);
  await page.locator('#pokedex-close').click();
  await page.locator('#pokedex-search').fill('150');
  assert.equal(await page.locator('[data-dex-id="150"]').isDisabled(),true);
  assert.equal(await page.locator('[data-dex-id="150"] img').count(),0);
  assert.equal(await page.locator('[data-dex-id="150"] .dex-placeholder').textContent(),'?');
  assert.ok(!(await page.locator('[data-dex-id="150"]').textContent()).includes('Mewtwo'));
  await page.locator('#pokedex-search').fill('zz-no-result');
  assert.equal(await page.locator('#pokedex-empty').isVisible(),true);
  await page.locator('#pokedex-search').fill('');
  assert.equal((await moveRead()).revision,dex.revision);

  checkpoint("inventory");
  // Inventory browser journey: only the disposable test fixture acquires gear.
  const inventoryRead=async()=>{const q=await page.request.get(origin+'/api/v1/inventory/current');assert.equal(q.status(),200);return q.json();};
  const invBefore=await inventoryRead();
  assert.equal(invBefore.bag.capacity,20);assert.equal(invBefore.bag.capacity,afterExpansion.bagExpander.capacity);assert.ok(Array.isArray(invBefore.equipment));
  const seededSave=(await pool.query('SELECT state FROM game_saves WHERE account_id=$1',[registeredId])).rows[0].state;
  const seededRaw=JSON.parse(seededSave.journal.raw);
  seededRaw.inventory={version:1,gear:[{"id":"gear-cap","source":"drop","templateId":"cap","slot":"hat","rarity":"common","regionId":1,"requiredLevel":1,"stats":{"hp":2}},{"id":"gear-visor","source":"drop","templateId":"visor","slot":"hat","rarity":"common","regionId":1,"requiredLevel":1,"stats":{"speed":2}}],extraBagSlots:seededRaw.inventory.extraBagSlots};
  seededRaw.wins=Math.max(4,seededRaw.wins);
  seededSave.journal.raw=JSON.stringify(seededRaw);
  await pool.query('UPDATE game_saves SET state=$2::jsonb WHERE account_id=$1',[registeredId,JSON.stringify(seededSave)]);
  await page.reload({waitUntil:'domcontentloaded'});
  await page.locator('[data-inventory-item="gear-cap"]').waitFor();
  const inv=await inventoryRead();assert.equal(inv.bag.capacity,20);
  assert.equal(await page.locator('#inventory-bag > .inv-tile').count(),20);
  assert.equal(await page.locator('#inventory-bag [data-empty="true"]').count(),inv.bag.available);
  assert.equal(await page.locator('#inventory-slots [data-equipment-slot]').count(),9);
  assert.equal(await page.locator('#inventory-capacity-track').evaluate(el=>el.value),inv.bag.used);
  await page.locator('[data-bag-gear="gear-cap"]').click();
  await page.locator('#inventory-dialog[open]').waitFor();
  assert.match(await page.locator('#inventory-detail-info').textContent(),/Comum.*Nível exigido: 1/);
  await page.keyboard.press('Escape');
  await page.locator('#inventory-dialog').waitFor({state:'hidden'});
  const stack=inv.bag.stacks[0];if(stack){await page.locator('[data-bag-stack="'+stack.id+'"]').click();await page.locator('#inventory-dialog[open]').waitFor();assert.match(await page.locator('#inventory-detail-info').textContent(),/Quantidade:/);await page.locator('#inventory-close').click();}
  for(const width of [320,390,768,1365]){
    await page.setViewportSize({width,height:844});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),'page overflow at '+width);
    for(const selector of ['#portal-navigation','#online-roster','#pokedex-grid','#inventory-slots','#training-stats','#moves-learned']){
      assert.ok(await page.locator(selector).evaluate(el=>el.scrollWidth<=el.clientWidth+1),selector+' overflow at '+width);
    }
  }
  await page.setViewportSize({width:390,height:844});
  assert.ok(await page.locator('#inventory-bag').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  assert.ok(await page.locator('#inventory-slots').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  assert.ok(await page.locator('#online-roster').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  assert.ok(await page.locator('#pokedex-grid').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  await page.setViewportSize({width:1365,height:768});
  assert.equal((await inventoryRead()).revision,inv.revision);
  const loadoutArgs={actionId:'browser-loadout-invalid-0001',expectedRevision:inv.revision,command:{kind:'equipment',slot:'hat',itemId:'gloves'}};
  assert.equal((await page.request.post(origin+'/api/v1/inventory/loadout',{data:loadoutArgs,headers:{Origin:origin}})).status(),409);
  assert.equal((await page.request.post(origin+'/api/v1/inventory/loadout',{data:{...loadoutArgs,command:{kind:'title',titleId:'gym-leader'}},headers:{Origin:origin}})).status(),400);
  assert.equal((await page.request.post(origin+'/api/v1/inventory/loadout',{data:loadoutArgs,headers:{Origin:'https://attacker.example'}})).ok(),false);
  await page.locator('[data-inventory-item="gear-cap"]').click();
  await page.locator('#inventory-dialog[open]').waitFor();
  await page.locator('#inventory-close').click();
  assert.equal((await inventoryRead()).revision,inv.revision);
  await page.locator('[data-inventory-item="gear-cap"]').click();
  await responseFor(page,'/api/v1/inventory/loadout',()=>page.locator('#inventory-item-action').click());
  await page.getByText('Equipamento ou título atualizado.',{exact:true}).waitFor();
  const equipped=await inventoryRead();assert.equal(equipped.revision,inv.revision+1);
  assert.equal(await page.locator('[data-bag-gear="gear-cap"]').count(),0);
  assert.equal(await page.locator('[data-equipment-slot="hat"] .inv-equipped').count(),1);
  assert.equal(await page.locator('#inventory-bag [data-empty="true"]').count(),equipped.bag.available);
  assert.equal(equipped.totals.hp,inv.totals.hp+2);assert.equal(equipped.equipment.find(e=>e.id==='gear-cap').equipped,true);
  await page.locator('#inventory-filter').selectOption('equipped');
  assert.equal(await page.locator('[data-inventory-item]').count(),1);
  await page.reload({waitUntil:'domcontentloaded'});
  await page.locator('[data-inventory-item="gear-cap"]').waitFor();
  assert.equal((await inventoryRead()).equipment.find(e=>e.id==='gear-cap').equipped,true);
  await page.locator('[data-inventory-item="gear-cap"]').click();
  await responseFor(page,'/api/v1/inventory/loadout',()=>page.locator('#inventory-item-action').click());
  await page.getByText('Equipamento ou título atualizado.',{exact:true}).waitFor();
  assert.equal((await inventoryRead()).equipment.find(e=>e.id==='gear-cap').equipped,false);
  page.once('dialog',d=>d.accept());
  await responseFor(page,'/api/v1/inventory/loadout',()=>page.locator('[data-inventory-title="veterano"]').click());
  await page.getByText('Equipamento ou título atualizado.',{exact:true}).waitFor();
  const finalInv=await inventoryRead();assert.equal(finalInv.titles.find(t=>t.id==='veterano').active,true);
  assert.ok(!finalInv.titles.some(t=>t.id==='gym-leader'));
  assert.equal(finalInv.badges.length,8);
  assert.deepEqual(finalInv.bag,inv.bag);
  checkpoint("Alpha dropped Ring 2 equip and removal");
  const ringsSave=(await pool.query('SELECT state FROM game_saves WHERE account_id=$1',[registeredId])).rows[0].state;
  const ringsRaw=JSON.parse(ringsSave.journal.raw);
  ringsRaw.inventory.gear.push(
   {id:'gear-ring1-ci',source:'drop',templateId:'ring-a',slot:'ring1',rarity:'common',regionId:1,requiredLevel:1,stats:{attack:2}},
   {id:'gear-ring2-ci',source:'drop',templateId:'ring-c',slot:'ring2',rarity:'common',regionId:1,requiredLevel:1,stats:{defense:2}});
  ringsSave.journal.raw=JSON.stringify(ringsRaw);
  await pool.query('UPDATE game_saves SET state=$2::jsonb WHERE account_id=$1',[registeredId,JSON.stringify(ringsSave)]);
  const ringsPage=await context.newPage();
  await ringsPage.setViewportSize({width:1365,height:768});
  await ringsPage.goto(origin+'/online',{waitUntil:'domcontentloaded'});
  await ringsPage.getByRole('heading',{name:'Seu centro de comando'}).waitFor();
  const ringsNav=ringsPage.getByRole('navigation',{name:'Navegação do jogo'});
  await expand(ringsPage,'Treinador');
  await ringsNav.getByRole('button',{name:'Mochila',exact:true}).click();
  const ringsBefore=await inventoryRead();
  for(const [id,label,slot] of [['gear-ring1-ci','Anel da Força','ring1'],['gear-ring2-ci','Anel da Defesa','ring2']]){
   await ringsPage.getByTestId('inventory-item-'+id).click();
   const dialog=ringsPage.getByRole('dialog',{name:label,exact:true});
   await dialog.getByText('Nível exigido do treinador: 1',{exact:true}).waitFor();
   assert.equal(await dialog.getByRole('button',{name:'Aprimorar',exact:true}).count(),0);
   const applied=await responseFor(ringsPage,'/api/v1/inventory/loadout',()=>dialog.getByRole('button',{name:'Equipar',exact:true}).click());
   assert.equal(applied.status,'applied');
   await ringsPage.getByRole('region',{name:'Equipamentos em uso'}).getByTestId('inventory-item-'+id).waitFor();
   assert.equal((await inventoryRead()).slots.find(x=>x.slot===slot).itemId,id);
  }
  const ringsAfter=await inventoryRead();
  assert.equal(ringsAfter.totals.attack,ringsBefore.totals.attack+2);
  assert.equal(ringsAfter.totals.defense,ringsBefore.totals.defense+2);
  assert.equal(ringsAfter.bag.available,ringsBefore.bag.available+2);
  const wrongSlot=await ringsPage.request.post(origin+'/api/v1/inventory/loadout',{headers:{Origin:origin},data:{actionId:'browser-ring2-wrong-slot',expectedRevision:ringsAfter.revision,command:{kind:'equipment',slot:'ring1',itemId:'gear-ring2-ci'}}});
  assert.equal(wrongSlot.status(),409);
  await ringsNav.getByRole('button',{name:'Mochila',exact:true}).click();
  for(const [id,label] of [['gear-ring1-ci','Anel da Força'],['gear-ring2-ci','Anel da Defesa']]){
   await ringsPage.getByTestId('inventory-item-'+id).click();
   const dialog=ringsPage.getByRole('dialog',{name:label,exact:true});
   await dialog.getByText('Equipado',{exact:true}).waitFor();
   const removed=await responseFor(ringsPage,'/api/v1/inventory/loadout',()=>dialog.getByRole('button',{name:'Remover',exact:true}).click());
   assert.equal(removed.status,'applied');
   await ringsPage.getByTestId('inventory-item-'+id).locator('[class*="equippedMarker"]').waitFor({state:'detached'});
  }
  assert.deepEqual((await inventoryRead()).totals,ringsBefore.totals);
  checkpoint('Reforja online: proteção, desmontagem e aprimoramento');
  const reforgeSave=(await pool.query('SELECT state FROM game_saves WHERE account_id=$1',[registeredId])).rows[0].state;
  const reforgeRaw=JSON.parse(reforgeSave.journal.raw);
  reforgeRaw.inventory.reforgeFragments=5;
  reforgeSave.journal.raw=JSON.stringify(reforgeRaw);
  await pool.query('UPDATE game_saves SET state=$2::jsonb WHERE account_id=$1',[registeredId,JSON.stringify(reforgeSave)]);
  await ringsPage.reload({waitUntil:'domcontentloaded'});
  await ringsPage.getByRole('heading',{name:'Seu centro de comando'}).waitFor();
  await expand(ringsPage,'Centro Pokémon');await ringsNav.getByRole('button',{name:'Reforja',exact:true}).click();
  await ringsPage.getByRole('heading',{name:'Reforja',exact:true,level:1}).waitFor();
  await ringsPage.getByTestId('reforge-workshop').waitFor();
  await ringsPage.getByTestId('forge-item-gear-ring1-ci').click();
  const forgeModal=ringsPage.getByTestId('forge-details');
  assert.equal(await forgeModal.getByRole('button',{name:'Aprimorar',exact:true}).isDisabled(),true);
  const favorited=await responseFor(ringsPage,'/api/v1/inventory/reforge',()=>forgeModal.getByRole('button',{name:'Favoritar',exact:true}).click());
  assert.equal(favorited.status,'applied');
  await forgeModal.getByRole('button',{name:'Remover dos favoritos'}).waitFor();
  await ringsPage.getByRole('navigation',{name:'Operação de Reforja'}).getByRole('button',{name:'Desmontar'}).click();
  await ringsPage.getByRole('button',{name:'Favoritos',exact:true}).click();
  await ringsPage.getByTestId('forge-item-gear-ring1-ci').waitFor();
  assert.equal(await ringsPage.getByTestId('forge-item-gear-ring2-ci').count(),0);
  await ringsPage.getByRole('button',{name:'Todos',exact:true}).click();
  assert.equal(await forgeModal.getByRole('button',{name:'Desmontar',exact:true}).isDisabled(),true);
  const protectedInv=await inventoryRead();
  assert.equal((await ringsPage.request.post(origin+'/api/v1/inventory/reforge',{headers:{Origin:origin},data:{actionId:'browser-reforge-protected',expectedRevision:protectedInv.revision,command:{kind:'salvage',itemId:'gear-ring1-ci'}}})).status(),409);
  await ringsPage.getByTestId('forge-item-gear-ring2-ci').click();
  const salvageModal=ringsPage.getByTestId('forge-details');
  await salvageModal.getByRole('button',{name:'Desmontar',exact:true}).click();
  const salvageRequest=responseFor(ringsPage,'/api/v1/inventory/reforge',()=>salvageModal.getByRole('button',{name:'Confirmar desmontagem'}).click());
  await salvageModal.getByRole('progressbar',{name:'Progresso da Reforja'}).waitFor();
  assert.equal((await inventoryRead()).reforge.fragments,5);
  assert.equal(await ringsPage.getByTestId('forge-item-gear-ring2-ci').isDisabled(),true);
  const salvaged=await salvageRequest;
  assert.equal(salvaged.reforge.gain,5);
  await ringsPage.getByTestId('forge-item-gear-ring2-ci').waitFor({state:'detached'});
  await ringsPage.getByTestId('forge-item-gear-ring1-ci').click();
  await ringsPage.getByRole('navigation',{name:'Operação de Reforja'}).getByRole('button',{name:'Aprimorar'}).click();
  await forgeModal.getByRole('button',{name:'Aprimorar',exact:true}).click();
  const upgradeRequest=responseFor(ringsPage,'/api/v1/inventory/reforge',()=>forgeModal.getByRole('button',{name:'Confirmar aprimoramento'}).click());
  await forgeModal.getByRole('progressbar',{name:'Progresso da Reforja'}).waitFor();
  assert.equal(await ringsPage.getByTestId('forge-item-gear-ring1-ci').isDisabled(),true);
  assert.equal((await inventoryRead()).reforge.fragments,10);
  const upgraded=await upgradeRequest;
  assert.equal(upgraded.reforge.rank,1);assert.equal(upgraded.reforge.outcome,'success');
  await forgeModal.getByRole('img',{name:'Aprimoramento +1'}).waitFor();
  await forgeModal.getByText(/Sucesso! Resultado: \+1/).waitFor();
  await ringsPage.setViewportSize({width:390,height:844});
  assert.equal(await ringsPage.getByTestId('reforge-workshop').evaluate(el=>el.scrollWidth<=el.clientWidth+1),true);
  await ringsPage.setViewportSize({width:1365,height:768});
  const reforged=await inventoryRead();assert.equal(reforged.reforge.fragments,0);assert.equal(reforged.equipment.find(x=>x.id==='gear-ring1-ci').enhancement,1);assert.equal(reforged.equipment.find(x=>x.id==='gear-ring1-ci').name,'Anel da Força +1');assert.equal(reforged.equipment.find(x=>x.id==='gear-ring1-ci').effectiveStats.attack,3);
  checkpoint('Centro Pokémon — Armazém e transferência de equipamento aprimorado');
  await ringsNav.getByRole('button',{name:'Armazém',exact:true}).click();
  const warehouse=ringsPage.getByTestId('warehouse-screen');await warehouse.waitFor();
  const storage=warehouse.getByRole('region',{name:'Itens guardados'}),carried=warehouse.getByRole('region',{name:'Itens disponíveis para guardar'});
  await storage.getByText('0 / 20',{exact:true}).waitFor();
  await carried.getByTestId('inventory-item-gear-ring1-ci').click();
  const transfer=warehouse.getByRole('region',{name:'Transferência de itens'});
  assert.equal((await responseFor(ringsPage,'/api/v1/inventory/loadout',()=>transfer.getByRole('button',{name:'Guardar',exact:true}).click())).status,'applied');
  await storage.getByTestId('inventory-item-gear-ring1-ci').waitFor();
  const stored=await inventoryRead();assert.equal(stored.warehouse.used,1);assert.equal(stored.warehouse.gear[0].enhancement,1);assert.equal(stored.warehouse.gear[0].favorite,true);assert.equal(stored.equipment.some(i=>i.id==='gear-ring1-ci'),false);
  // Verify actual pointer movement and both directions, with no synthetic drop.
  const dragGear=async(source,dest,heading)=>{
   const tile=source.locator('[data-transfer-id="gear-ring1-ci"]');await tile.waitFor({state:'visible'});
   const target=dest.getByRole('heading',{name:heading});
   await tile.scrollIntoViewIfNeeded();await target.scrollIntoViewIfNeeded();
   const from=await tile.boundingBox(),to=await target.boundingBox();assert.ok(from&&to);
   await ringsPage.mouse.move(from.x+from.width/2,from.y+from.height/2);
   await ringsPage.mouse.down();
   try{
    await ringsPage.mouse.move(to.x+to.width/2,to.y+to.height/2,{steps:12});
    assert.equal(await dest.getAttribute('data-drop-active'),'true');
   }finally{await ringsPage.mouse.up();}
  };
  const bagZone=ringsPage.getByTestId('warehouse-drop-bag'),storageZone=ringsPage.getByTestId('warehouse-drop-storage');
  assert.equal((await responseFor(ringsPage,'/api/v1/inventory/loadout',()=>dragGear(storage,bagZone,'Mochila'))).status,'applied');
  await carried.getByTestId('inventory-item-gear-ring1-ci').waitFor();
  assert.equal((await responseFor(ringsPage,'/api/v1/inventory/loadout',()=>dragGear(carried,storageZone,/Armazém ·/))).status,'applied');
  await storage.getByTestId('inventory-item-gear-ring1-ci').waitFor();
  assert.equal((await responseFor(ringsPage,'/api/v1/inventory/loadout',()=>dragGear(storage,bagZone,'Mochila'))).status,'applied');
  await carried.getByTestId('inventory-item-gear-ring1-ci').waitFor();
  assert.equal((await inventoryRead()).warehouse.used,0);
  // Reproduce the owner's Nv.22 vs Nv.28 report in the disposable DB only.
  const lockedSave=(await pool.query('SELECT state FROM game_saves WHERE account_id=$1',[registeredId])).rows[0].state;
  const originalRingRaw=lockedSave.journal.raw;
  const lockedRaw=JSON.parse(originalRingRaw);
  lockedRaw.trainer.level=22;lockedRaw.trainer.manual={hp:0,attack:0,defense:0,specialAttack:0,specialDefense:0,speed:0};
  lockedRaw.inventory.gear.push({id:'gear-ring2-locked-ci',source:'drop',templateId:'ring-d',slot:'ring2',rarity:'common',regionId:4,requiredLevel:28,stats:{speed:3}});
  lockedSave.journal.raw=JSON.stringify(lockedRaw);
  await pool.query('UPDATE game_saves SET state=$2::jsonb WHERE account_id=$1',[registeredId,JSON.stringify(lockedSave)]);
  await ringsPage.reload({waitUntil:'domcontentloaded'});
  await ringsPage.getByRole('heading',{name:'Seu centro de comando'}).waitFor();
  await expand(ringsPage,'Treinador');
  for(const section of ['Mochila']){
   await ringsNav.getByRole('button',{name:section,exact:true}).click();
   const tile=ringsPage.getByTestId('gear-level-gear-ring2-locked-ci');
   await tile.waitFor({state:'visible'});
   assert.equal(await tile.getAttribute('data-locked'),'true');
   assert.match(await tile.textContent(),/Nv\. 28/);
   await ringsPage.getByTestId('inventory-item-gear-ring2-locked-ci').click();
   const dialog=ringsPage.getByRole('dialog',{name:'Anel da Agilidade',exact:true});
   await dialog.getByText('Nível exigido do treinador: 28',{exact:true}).waitFor();
   await dialog.getByText('Seu nível: 22',{exact:true}).waitFor();
   await dialog.getByText(/Faltam 6 níveis para equipar/).waitFor();
   assert.equal(await dialog.getByRole('button',{name:'Nível insuficiente',exact:true}).isDisabled(),true);
   await dialog.getByRole('button',{name:'Cancelar',exact:true}).click();
  }
  lockedSave.journal.raw=originalRingRaw;
  await pool.query('UPDATE game_saves SET state=$2::jsonb WHERE account_id=$1',[registeredId,JSON.stringify(lockedSave)]);
  await ringsPage.close();
  checkpoint("Alpha confirmed level-up");
  // A disposable low-level Pokémon needs only one XP to level up.
  // A win, half-XP defeat or beginner draw must cross the threshold.
  const levelFixture=(await pool.query('SELECT state FROM game_saves WHERE account_id=$1',[registeredId])).rows[0].state;
  const levelRaw=JSON.parse(levelFixture.journal.raw);
  const beginner=levelRaw.roster.find(p=>p.uid===4);
  assert.equal(beginner.level,1);
  beginner.xp=86;levelRaw.team=[4];
  levelFixture.journal.raw=JSON.stringify(levelRaw);
  await pool.query('UPDATE game_saves SET state=$2::jsonb WHERE account_id=$1',[registeredId,JSON.stringify(levelFixture)]);
  const levelRegion=await readRegion();
  const levelReserve=await callRegion('reserve',{actionId:'browser-level-reserve-01',expectedRevision:levelRegion.revision,regionId:1});
  const levelId=levelReserve.encounter.id;
  let levelBattle=await callRegion('start',{encounterId:levelId,expectedRevision:levelReserve.revision});
  for(let i=1;levelBattle.encounter.phase==='await-player'&&i<=30;i++)
    levelBattle=await callRegion('turn',{encounterId:levelId,actionId:'browser-level-turn-'+String(i).padStart(2,'0'),expectedRevision:levelBattle.revision,action:{kind:'basic'}});
  assert.equal(levelBattle.encounter.phase,'resolved');
  const levelAlpha=await context.newPage();
  await levelAlpha.goto(origin+'/online',{waitUntil:'domcontentloaded'});
  const skipLevelReplay=levelAlpha.getByRole('button',{name:'Pular apresentação',exact:true});
  await skipLevelReplay.waitFor();
  if(await skipLevelReplay.isEnabled())await skipLevelReplay.click();
  await levelAlpha.getByRole('button',{name:'Receber recompensas',exact:true}).click();
  await levelAlpha.getByTestId('battle-level-up').waitFor({state:'visible'});
  assert.match(await levelAlpha.getByTestId('battle-fighter-player').textContent(),/Nv\. [2-9]/);
  const newLevel=JSON.parse((await pool.query('SELECT state FROM game_saves WHERE account_id=$1',[registeredId])).rows[0].state.journal.raw).roster.find(p=>p.uid===4).level;
  assert.ok(newLevel>1);
  await levelAlpha.getByRole('button',{name:'Seguir sem capturar'}).click();
  await levelAlpha.getByRole('dialog',{name:'Resultado da batalha'}).waitFor();
  await levelAlpha.close();

  checkpoint("Mastery transfer through Alpha");
  // Dedicated disposable fixture after the battle journey. Resolve fixture-only
  // pending loot before this unrelated research scenario.
  const researchSave=(await pool.query('SELECT state FROM game_saves WHERE account_id=$1',[registeredId])).rows[0].state;
  const researchRaw=JSON.parse(researchSave.journal.raw);
  delete researchRaw.pendingRegionalLoot;delete researchRaw.pendingExpeditionLoot;
  const researchLeader=researchRaw.roster.find(p=>p.uid===researchRaw.team[0]);
  const duplicateUid=researchRaw.nextUid++;
  researchRaw.roster.push({...structuredClone(researchLeader),uid:duplicateUid});
  researchSave.journal.raw=JSON.stringify(researchRaw);
  await pool.query('UPDATE game_saves SET state=$2::jsonb WHERE account_id=$1',[registeredId,JSON.stringify(researchSave)]);
  const researchPage=await context.newPage();
  await researchPage.setViewportSize({width:1365,height:768});
  await researchPage.goto(origin+'/online',{waitUntil:'domcontentloaded'});
  await researchPage.getByRole('heading',{name:'Seu centro de comando'}).waitFor();
  await expand(researchPage,'Centro Pokémon');
  await researchPage.getByRole('button',{name:'Centro de Pesquisa',exact:true}).click();
  const selection=researchPage.getByRole('checkbox',{name:'Selecionar Pokémon '+duplicateUid,exact:true});
  await selection.waitFor();
  const researchRead=async()=>{const q=await researchPage.request.get(origin+'/api/v1/mastery/current');assert.equal(q.status(),200);return q.json();};
  const researchBefore=await researchRead();
  assert.equal(researchBefore.busy,false);
  const familyId=researchBefore.pokemon.find(p=>p.uid===duplicateUid).familyId;
  await researchPage.getByTestId('mastery-family-'+familyId).click();
  assert.equal(await researchPage.locator('[data-testid^="mastery-pokemon-"]').count(),researchBefore.pokemon.filter(p=>p.familyId===familyId).length);
  await responseFor(researchPage,'/api/v1/mastery/research',()=>researchPage.getByRole('button',{name:'Favoritar '+duplicateUid,exact:true}).click());
  await researchPage.getByRole('button',{name:'Remover favorito '+duplicateUid,exact:true}).waitFor();
  assert.equal(await selection.isDisabled(),true);
  await responseFor(researchPage,'/api/v1/mastery/research',()=>researchPage.getByRole('button',{name:'Remover favorito '+duplicateUid,exact:true}).click());
  await researchPage.getByRole('button',{name:'Favoritar '+duplicateUid,exact:true}).waitFor();
  await selection.check();
  const send=researchPage.getByRole('button',{name:'Enviar para pesquisa',exact:true});
  await send.click();
  const confirmResearch=researchPage.getByRole('dialog',{name:'Confirmar envio para pesquisa'});
  await confirmResearch.getByRole('button',{name:'Cancelar',exact:true}).click();
  assert.equal((await researchRead()).revision,researchBefore.revision+2);
  await send.click();
  const sent=await responseFor(researchPage,'/api/v1/mastery/research',()=>confirmResearch.getByRole('button',{name:'Confirmar envio',exact:true}).click());
  assert.equal(sent.status,'applied');assert.equal(sent.revision,researchBefore.revision+3);
  await researchPage.getByTestId('mastery-pokemon-'+duplicateUid).waitFor({state:'detached'});
  const researchAfter=await researchRead();
  assert.equal(researchAfter.totalSent,researchBefore.totalSent+1);
  assert.ok(researchAfter.pokemon.some(p=>p.uid===researchLeader.uid));
  assert.equal(researchAfter.history[0].items[0].uid,duplicateUid);
  await researchPage.setViewportSize({width:390,height:844});
  assert.ok(await researchPage.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1));
  await researchPage.close();

  checkpoint("TM teaching through Evolution");
  const tmSave=(await pool.query('SELECT state FROM game_saves WHERE account_id=$1',[registeredId])).rows[0].state;
  const tmRaw=JSON.parse(tmSave.journal.raw);
  const tmUid=tmRaw.nextUid++;
  tmRaw.roster.push({...structuredClone(tmRaw.roster[0]),uid:tmUid,pokemonId:4,level:10,xp:0,affinity:0,moveName:'scratch',equippedMoveNames:['scratch'],upgrades:{},manual:{hp:0,attack:0,defense:0,specialAttack:0,specialDefense:0,speed:0}});
  const tmStudent=tmRaw.roster.at(-1);delete tmStudent.evolutionHistory;delete tmStudent.machineLessons;
  tmRaw.team=[tmUid];tmRaw.machineStock={tm35:2};
  tmSave.journal.raw=JSON.stringify(tmRaw);
  await pool.query('UPDATE game_saves SET state=$2::jsonb WHERE account_id=$1',[registeredId,JSON.stringify(tmSave)]);
  const tmPage=await context.newPage();
  await tmPage.setViewportSize({width:1365,height:768});
  await tmPage.goto(origin+'/online',{waitUntil:'domcontentloaded'});
  await tmPage.getByRole('heading',{name:'Seu centro de comando'}).waitFor();
  await expand(tmPage,'Pokémon');
  const tmNav=tmPage.getByRole('navigation',{name:'Navegação do jogo'});
  await tmNav.getByRole('button',{name:'Evolução',exact:true}).click();
  const tmCard=tmPage.getByTestId('tm-evolution-tm35');
  await tmCard.waitFor();
  assert.match(await tmCard.textContent(),/Na mochila: 2/);
  const learn=tmCard.getByRole('button',{name:'Aprender TM35 — Flamethrower'});
  await learn.click();
  const confirmTm=tmPage.getByRole('dialog',{name:'Confirmar aprendizado de TM'});
  await confirmTm.getByRole('button',{name:'Cancelar',exact:true}).click();
  await learn.click();
  const taught=await responseFor(tmPage,'/api/v1/tm/teach',()=>confirmTm.getByRole('button',{name:'Confirmar aprendizado',exact:true}).click());
  assert.equal(taught.status,'applied');
  await tmCard.getByText('Aprendido via TM',{exact:true}).waitFor();
  assert.match(await tmCard.textContent(),/Na mochila: 1/);
  await tmNav.getByRole('button',{name:'Golpes',exact:true}).click();
  await tmPage.getByRole('button',{name:'Adicionar golpe flamethrower',exact:true}).waitFor();
  await responseFor(tmPage,'/api/v1/moves/equip',()=>tmPage.getByRole('button',{name:'Adicionar golpe flamethrower',exact:true}).click());
  await tmPage.getByTestId('equipped-moves').getByText('flamethrower',{exact:true}).waitFor();
  await expand(tmPage,'Treinador');
  await tmNav.getByRole('button',{name:'Mochila',exact:true}).click();
  const tmTile=tmPage.getByTestId('tm-bag').getByRole('button',{name:'Consultar TM35 — Flamethrower'});
  assert.equal(await tmTile.locator('img[src="/assets/tm-disc.webp"]').count(),1);
  await tmTile.click();
  const bagTm=tmPage.getByRole('dialog',{name:'TM35 — Flamethrower'});
  await bagTm.getByText('Pokémon compatíveis (46)',{exact:true}).waitFor();
  assert.equal(await bagTm.getByText('Squirtle',{exact:true}).count(),0);
  await bagTm.getByRole('button',{name:'Fechar',exact:true}).click();
  await tmPage.setViewportSize({width:390,height:844});
  assert.ok(await tmPage.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1));
  await tmPage.close();

  checkpoint("Mega sanctuary through Alpha");
  const megaPage=await context.newPage();
  await megaPage.setViewportSize({width:1365,height:768});
  await megaPage.goto(origin+'/online',{waitUntil:'domcontentloaded'});
  await megaPage.getByRole('heading',{name:'Seu centro de comando'}).waitFor();
  const megaNav=megaPage.getByRole('navigation',{name:'Navegação do jogo'});
  const megaRead=async()=>{const q=await megaPage.request.get(origin+'/api/v1/mega/current');assert.equal(q.status(),200);return q.json();};
  const megaBefore=await megaRead();
  const megaSave=(await pool.query('SELECT state FROM game_saves WHERE account_id=$1',[registeredId])).rows[0].state;
  const megaRaw=JSON.parse(megaSave.journal.raw);
  megaRaw.research={points:{'4':99},favorites:[],totalSent:0,history:[]};
  megaSave.journal.raw=JSON.stringify(megaRaw);
  await pool.query('UPDATE game_saves SET state=$2::jsonb WHERE account_id=$1',[registeredId,JSON.stringify(megaSave)]);
  await megaPage.reload({waitUntil:'domcontentloaded'});
  await megaPage.getByRole('heading',{name:'Seu centro de comando'}).waitFor();
  await expand(megaPage,'Abrir mapa');
  const lockedMega=await megaRead();
  assert.equal(lockedMega.visible,true);
  assert.equal(lockedMega.challenges.every(c=>!c.unlocked),true);
  await megaNav.getByRole('button',{name:'Santuário Mega',exact:true}).click();
  await megaPage.getByText('Requisitos para desafiar',{exact:true}).waitFor();
  for(const card of await megaPage.getByTestId(/^mega-challenge-/).all()){assert.equal(await card.getByRole('button',{name:'Bloqueado',exact:true}).isDisabled(),true);}
  assert.equal(await megaPage.getByTestId(/^mega-challenge-/).count(),4);
  assert.equal(await megaPage.getByText('Maestria V na família',{exact:true}).isVisible(),true);
  megaRaw.research.points['4']=100;
  megaRaw.trainer.level=100;megaRaw.trainer.manual={hp:40,attack:40,defense:19,specialAttack:40,specialDefense:19,speed:40};
  megaRaw.badges=['boulder','cascade','thunder','rainbow','soul','marsh','volcano','earth'];
  megaRaw.seen=[...new Set([...megaRaw.seen,4,5,6])];
  const megaUid=megaRaw.nextUid++;
  const candidate={...structuredClone(tmStudent),uid:megaUid,pokemonId:6,level:100,affinity:100,moveName:'dragon-claw',equippedMoveNames:['dragon-claw','earthquake'],machineLessons:[{tmId:'tm02',speciesId:6},{tmId:'tm26',speciesId:6}],upgrades:{'dragon-claw':10,earthquake:10},manual:{hp:0,attack:0,defense:0,specialAttack:158,specialDefense:0,speed:40}};
  delete candidate.evolutionHistory;
  megaRaw.roster.push(candidate);megaRaw.team=[megaUid];megaSave.journal.raw=JSON.stringify(megaRaw);
  await pool.query('UPDATE game_saves SET state=$2::jsonb WHERE account_id=$1',[registeredId,JSON.stringify(megaSave)]);
  await megaPage.reload({waitUntil:'domcontentloaded'});
  await megaPage.getByRole('heading',{name:'Seu centro de comando'}).waitFor();
  await expand(megaPage,'Abrir mapa');
  await megaNav.getByRole('button',{name:'Santuário Mega',exact:true}).click();
  const xCard=megaPage.getByTestId('mega-challenge-charizard-mega-x');
  await xCard.waitFor();
  assert.equal(await megaPage.getByTestId('mega-challenge-venusaur-mega').getByRole('button').isDisabled(),true);
  assert.equal(await megaPage.getByTestId('mega-challenge-blastoise-mega').getByRole('button').isDisabled(),true);
  assert.equal(await megaPage.getByTestId('mega-challenge-charizard-mega-y').getByRole('button').isEnabled(),true);
  assert.equal((await megaRead()).revision,megaBefore.revision);
  const forged=await megaPage.request.post(origin+'/api/v1/mega/challenge',{headers:{Origin:origin},data:{actionId:'browser-mega-forged-01',expectedRevision:megaBefore.revision,command:{uid:megaUid,formId:'charizard-mega-x',outcome:'win'}}});
  assert.equal(forged.status(),400);
  let trial;
  for(let i=0;i<24;i++){
    await xCard.getByRole('button',{name:'Desafiar',exact:true}).click();
    const dialog=megaPage.getByRole('dialog',{name:'Confirmar desafio Mega'});
    trial=await responseFor(megaPage,'/api/v1/mega/challenge',()=>dialog.getByRole('button',{name:'Iniciar desafio',exact:true}).click());
    assert.equal(trial.status,'applied');
    const playback=megaPage.getByTestId('mega-trial-replay');
    await playback.waitFor();
    const skip=playback.getByRole('button',{name:'Pular apresentação',exact:true});
    if(await skip.isEnabled())await skip.click();
    await playback.getByRole('button',{name:'Voltar ao Santuário'}).click();
    if(trial.trial.outcome==='win')break;
  }
  assert.equal(trial.trial.outcome,'win');
  await xCard.getByRole('button',{name:'Bloqueado'}).waitFor();
  assert.equal(await megaPage.getByTestId('mega-challenge-charizard-mega-y').getByRole('button').isDisabled(),true);
  await expand(megaPage,'Treinador');
  await megaNav.getByRole('button',{name:'Mochila',exact:true}).click();
  const megaBag=megaPage.getByTestId('mega-bag');
  await megaBag.getByText('Charizardite X',{exact:true}).waitFor();
  await megaBag.getByRole('button',{name:'Ver Pokémon',exact:true}).click();
  const megaEvolution=megaPage.getByTestId('mega-evolution');
  const evolve=megaEvolution.getByRole('button',{name:'Mega Evoluir',exact:true}).filter({hasNotText:'xyz'});
  assert.equal(await evolve.count(),2);
  await evolve.first().click();
  const evolved=await responseFor(megaPage,'/api/v1/mega/evolve',()=>megaPage.getByRole('dialog',{name:'Confirmar Mega Evolução'}).getByRole('button',{name:'Confirmar Mega Evolução',exact:true}).click());
  assert.equal(evolved.status,'applied');
  await megaEvolution.getByText('Forma permanente: Mega Charizard X. O Passe Mega já foi consumido.').waitFor();
  assert.equal((await megaRead()).stones.length,0);
  // The permanent form must survive navigation and not fall back to the
  // national species sprite. Research still protects this individual.
  const megaRevision=(await megaRead()).revision;
  await expand(megaPage,'Pokémon');
  await megaNav.getByRole('button',{name:'Perfil',exact:true}).click();
  await megaPage.getByRole('heading',{name:'Mega Charizard X',exact:true}).waitFor();
  await megaPage.getByTestId('pokemon-type-fire').waitFor();
  assert.equal(await megaPage.getByTestId('pokemon-type-dragon').textContent(),'Dragão');
  assert.equal(await megaPage.getByTestId('pokemon-type-flying').count(),0);
  await expand(megaPage,'Abrir mapa');
  await megaNav.getByRole('button',{name:'Expedição',exact:true}).click();
  await megaPage.getByText('Mega Charizard X',{exact:true}).waitFor();
  assert.ok(await megaPage.locator('img[src*="poke_10034.gif"]').count()>0);
  await expand(megaPage,'Centro Pokémon');
  await megaNav.getByRole('button',{name:'Centro de Pesquisa',exact:true}).click();
  const megaResearchCard=megaPage.getByTestId('mastery-pokemon-'+megaUid);
  await megaResearchCard.getByText('Mega Charizard X · Nv. 100',{exact:true}).waitFor();
  assert.ok(await megaResearchCard.locator('img[src*="poke_10034.gif"]').count()>0);
  assert.equal(await megaResearchCard.getByRole('checkbox').isDisabled(),true);
  assert.equal((await megaRead()).revision,megaRevision);

  await megaPage.setViewportSize({width:390,height:844});
  assert.ok(await megaPage.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1));
  await megaPage.close();

  {
  checkpoint("Arena authenticated desktop and mobile journey");
  const arenaPage=await context.newPage();
  await arenaPage.goto(origin+'/online',{waitUntil:'domcontentloaded'});
  await arenaPage.getByRole('heading',{name:'Seu centro de comando'}).waitFor();
  const arenaNav=arenaPage.getByRole('navigation',{name:'Navegação do jogo'});
  const arenaRead=async()=>{const q=await arenaPage.request.get(origin+'/api/v1/arena/current');assert.equal(q.status(),200);return q.json();};
  const openArena=async()=>{await expand(arenaPage,'Abrir mapa');await arenaNav.getByRole('button',{name:'Arena semanal',exact:true}).click();await arenaPage.getByTestId('arena-screen').waitFor();};
  await openArena();
  assert.equal((await arenaRead()).teamEligible,false);
  assert.equal(await arenaPage.getByRole('button',{name:'Iniciar tentativa',exact:true}).isDisabled(),true);
  // Only the disposable CI account receives the two additional trained members.
  const arenaSave=(await pool.query('SELECT state FROM game_saves WHERE account_id=$1',[registeredId])).rows[0].state;
  const arenaRaw=JSON.parse(arenaSave.journal.raw);
  const arenaUids=[megaUid];
  for(let i=0;i<2;i++){
    const p=structuredClone(arenaRaw.roster.find(p=>p.uid===megaUid));
    p.uid=arenaRaw.nextUid++;delete p.megaForm;delete p.megaTrialForm;
    arenaRaw.roster.push(p);arenaUids.push(p.uid);
  }
  arenaRaw.team=arenaUids;arenaSave.journal.raw=JSON.stringify(arenaRaw);
  await pool.query('UPDATE game_saves SET state=$2::jsonb WHERE account_id=$1',[registeredId,JSON.stringify(arenaSave)]);
  await arenaPage.reload({waitUntil:'domcontentloaded'});
  await arenaPage.getByRole('heading',{name:'Seu centro de comando'}).waitFor();await openArena();
  const initial=await arenaRead();assert.equal(initial.teamEligible,true);
  assert.equal(await arenaPage.getByTestId(/^arena-floor-/).count(),40);
  assert.equal(await arenaPage.getByTestId(/^arena-member-/).count(),3);
  const start=await responseFor(arenaPage,'/api/v1/arena/start',()=>arenaPage.getByRole('button',{name:'Iniciar tentativa',exact:true}).click());
  assert.equal(start.status,'applied');assert.deepEqual(start.result.progress.run.team,arenaUids);
  const challenge=arenaPage.getByRole('button',{name:'Desafiar andar 1',exact:true});
  await challenge.waitFor();
  const state=await arenaRead(),runId=state.run.id;
  const bad=await arenaPage.request.post(origin+'/api/v1/arena/challenge',{headers:{Origin:origin},data:{actionId:'browser-arena-forged-01',expectedRevision:state.revision,command:{type:'challenge',runId,weekStartMs:state.startMs,floor:1,uid:arenaUids[1],outcome:'win'}}});
  assert.equal(bad.status(),400);
  await arenaPage.getByTestId('arena-member-'+arenaUids[1]).click();
  const won=await responseFor(arenaPage,'/api/v1/arena/challenge',()=>challenge.click());
  assert.equal(won.result.duel.outcome,'win');assert.equal(won.result.duel.uid,arenaUids[1]);assert.equal(won.result.points,1);
  const finishReplay=async()=>{
    const replay=arenaPage.getByTestId('arena-replay');await replay.waitFor();
    const skip=replay.getByRole('button',{name:'Pular apresentação',exact:true});if(await skip.isEnabled())await skip.click();
    await replay.getByTestId('arena-reward').waitFor();
    await replay.getByRole('button',{name:'Voltar à Arena'}).click();
  };
  await finishReplay();
  await arenaPage.getByRole('button',{name:'Desafiar andar 2',exact:true}).waitFor();
  assert.equal((await arenaRead()).balance,1);
  await arenaPage.setViewportSize({width:390,height:844});
  assert.ok(await arenaPage.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1));
  await arenaPage.getByRole('button',{name:'Abandonar tentativa',exact:true}).click();
  const abandon=await responseFor(arenaPage,'/api/v1/arena/abandon',()=>arenaPage.getByRole('dialog',{name:'Abandonar tentativa?'}).getByRole('button',{name:'Confirmar',exact:true}).click());
  assert.equal(abandon.result.balance,1);
  await arenaPage.getByRole('button',{name:'Iniciar tentativa',exact:true}).waitFor();
  assert.equal((await arenaRead()).lastDuel.id,won.result.duel.id);
  const restart=await responseFor(arenaPage,'/api/v1/arena/start',()=>arenaPage.getByRole('button',{name:'Iniciar tentativa',exact:true}).click());
  assert.notEqual(restart.result.progress.run.id,runId);
  await challenge.waitFor();await arenaPage.getByTestId('arena-member-'+arenaUids[2]).click();
  const repeat=await responseFor(arenaPage,'/api/v1/arena/challenge',()=>challenge.click());
  assert.equal(repeat.result.duel.outcome,'win');assert.equal(repeat.result.points,0);assert.equal(repeat.result.balance,1);
  assert.deepEqual(repeat.result.reward,{coins:0,trainerXp:0,pokemonXp:0});
  const consecutiveReplay=arenaPage.getByTestId('arena-replay');
  await consecutiveReplay.waitFor();
  await arenaPage.waitForFunction(()=>{const stage=document.querySelector('[data-testid="arena-replay"] [data-testid="battle-stage"]');if(!stage)return false;const r=stage.getBoundingClientRect();return r.top>=-24&&r.top<innerHeight&&r.bottom>0;});
  const consecutiveSkip=consecutiveReplay.getByRole('button',{name:'Pular apresentação',exact:true});if(await consecutiveSkip.isEnabled())await consecutiveSkip.click();
  const floorResult=arenaPage.getByRole('dialog',{name:'Resultado · Andar 1'});
  await floorResult.waitFor();
  const continued=await responseFor(arenaPage,'/api/v1/arena/challenge',()=>floorResult.getByRole('button',{name:'Continuar para o andar 2',exact:true}).click());
  assert.equal(continued.result.duel.floor,2);assert.equal(continued.result.duel.uid,arenaUids[2]);
  await finishReplay();
  await arenaPage.getByRole('button',{name:'Abandonar tentativa',exact:true}).click();
  await responseFor(arenaPage,'/api/v1/arena/abandon',()=>arenaPage.getByRole('dialog',{name:'Abandonar tentativa?'}).getByRole('button',{name:'Confirmar',exact:true}).click());
  assert.equal((await arenaRead()).run,null);
  // CI-only accumulated points fixture; production balance always earned by duels.
  const funded=(await pool.query('SELECT state FROM game_saves WHERE account_id=$1',[registeredId])).rows[0].state;
  const fundedRaw=JSON.parse(funded.journal.raw);fundedRaw.weeklyArena.balance=400;
  fundedRaw.inventory.extraBagSlots=Math.max(fundedRaw.inventory.extraBagSlots,20);
  funded.journal.raw=JSON.stringify(fundedRaw);
  await pool.query('UPDATE game_saves SET state=$2::jsonb WHERE account_id=$1',[registeredId,JSON.stringify(funded)]);
  await arenaPage.setViewportSize({width:1365,height:768});
  await arenaPage.reload({waitUntil:'domcontentloaded'});
  await arenaPage.getByRole('heading',{name:'Seu centro de comando'}).waitFor();await openArena();
  await arenaPage.getByRole('button',{name:'Loja da Arena',exact:true}).click();
  const shop=arenaPage.getByTestId('arena-shop');await shop.waitFor();
  assert.equal(await shop.getByTestId(/^arena-offer-/).count(),9);
  for(const slot of ['hat','jacket','gloves','pants','shoes','necklace','ring1','ring2','earrings']){
   const img=shop.locator('img[src="/assets/gear-arena-'+slot+'.webp"]');
   await img.waitFor();await arenaPage.waitForFunction(src=>{const image=document.querySelector('img[src="'+src+'"]');return image?.complete&&image.naturalWidth>0;},'/assets/gear-arena-'+slot+'.webp');
  }
  await shop.getByTestId('arena-offer-arena-legendary-hat').getByRole('button',{name:'Personalizar'}).click();
  const modal=arenaPage.getByRole('dialog',{name:'Óculos da Arena'});
  await modal.getByTestId('arena-purchase-modal').waitFor();
  assert.equal(await modal.getByTestId('arena-attribute-count').textContent(),'0/4 selecionados');
  assert.match(await modal.getByTestId('arena-purchase-balance').textContent(),/Saldo após compra.*100 PA/);
  await arenaPage.setViewportSize({width:390,height:844});
  assert.ok(await modal.evaluate(el=>{const rect=el.getBoundingClientRect();return rect.left>=0&&rect.right<=innerWidth+1&&el.scrollWidth<=el.clientWidth+1}));
  const confirmPurchase=modal.getByRole('button',{name:'Confirmar compra'});
  assert.equal(await confirmPurchase.isDisabled(),true);
  for(const label of ['HP +15','Ataque +15','Defesa +15','Velocidade +15'])await modal.getByLabel(label,{exact:true}).check();
  assert.equal(await modal.getByLabel('Ataque Especial +15',{exact:true}).isDisabled(),true);
  assert.equal(await modal.getByTestId('arena-attribute-count').textContent(),'4/4 selecionados');
  assert.match(await modal.getByTestId('arena-attribute-preview').textContent(),/HP \+15/);
  await modal.getByLabel('Velocidade +15',{exact:true}).uncheck();
  assert.equal(await confirmPurchase.isDisabled(),true);
  await modal.getByLabel('Velocidade +15',{exact:true}).check();
  const purchase=await responseFor(arenaPage,'/api/v1/arena/purchase',()=>confirmPurchase.click());
  assert.equal(purchase.result.balance,100);
  assert.deepEqual(purchase.result.purchase.gear.stats,{hp:15,attack:15,defense:15,speed:15});
  await shop.getByText('Óculos da Arena adquirido com sucesso!',{exact:true}).waitFor();
  assert.equal((await arenaRead()).shop.gearRemaining,0);
  await shop.getByTestId('arena-offer-arena-legendary-jacket').getByRole('button',{name:'Personalizar'}).click();
  const blockedGear=arenaPage.getByRole('dialog',{name:'Jaqueta da Arena'});
  assert.match(await blockedGear.getByTestId('arena-purchase-balance').textContent(),/Pontos que faltam.*200 PA/);
  assert.equal(await blockedGear.getByRole('button',{name:'Confirmar compra'}).isDisabled(),true);
  await blockedGear.getByRole('button',{name:'Cancelar',exact:true}).click();
  await shop.getByRole('button',{name:'Fragmentos de Reforja',exact:true}).click();
  await shop.getByTestId('arena-offer-reforge-fragments').getByRole('button',{name:'Ver oferta'}).click();
  const fragmentModal=arenaPage.getByRole('dialog',{name:'300 Fragmentos de Reforja'});
  await fragmentModal.getByText('+300 fragmentos para reforjar equipamentos.',{exact:true}).waitFor();
  assert.match(await fragmentModal.getByTestId('arena-purchase-balance').textContent(),/Saldo após compra.*75 PA/);
  await fragmentModal.getByRole('button',{name:'Cancelar',exact:true}).click();
  await arenaPage.setViewportSize({width:390,height:844});
  assert.ok(await arenaPage.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1));
  checkpoint('league locked, unlock, start, reload and abandon');
  const leagueRead=async()=>{const q=await arenaPage.request.get(origin+'/api/v1/league/current');assert.equal(q.status(),200);return q.json();};
  const openLeague=async()=>{const menu=arenaPage.getByRole('button',{name:'Abrir menu',exact:true});if(await menu.isVisible())await menu.click();await expand(arenaPage,'Abrir mapa');await arenaNav.getByRole('button',{name:'Liga Pokémon',exact:true}).click();await arenaPage.getByTestId('league-screen').waitFor();};
  // Earlier Gym journey may already have awarded all eight badges. Make the
  // locked case explicit, only in the disposable fixture, before loading UI.
  const lockedSave=(await pool.query('SELECT state FROM game_saves WHERE account_id=$1',[registeredId])).rows[0].state;
  const lockedRaw=JSON.parse(lockedSave.journal.raw);
  const core=await import(process.env.CORE_BUNDLE_PATH);
  lockedRaw.badges=core.LEAGUE_BADGE_IDS.slice(0,7);lockedRaw.trainer.title='aprendiz';
  lockedSave.journal.raw=JSON.stringify(lockedRaw);
  await pool.query('UPDATE game_saves SET state=$2::jsonb WHERE account_id=$1',[registeredId,JSON.stringify(lockedSave)]);
  await arenaPage.reload({waitUntil:'domcontentloaded'});
  await arenaPage.getByRole('heading',{name:'Seu centro de comando'}).waitFor();
  await openLeague();
  assert.equal((await leagueRead()).unlocked,false);
  assert.equal(await arenaPage.getByRole('button',{name:'Iniciar tentativa',exact:true}).isDisabled(),true);
  assert.equal(await arenaPage.getByTestId(/^league-opponent-/).count(),5);
  const leagueSave=(await pool.query('SELECT state FROM game_saves WHERE account_id=$1',[registeredId])).rows[0].state;
  const leagueRaw=JSON.parse(leagueSave.journal.raw);
  leagueRaw.badges=core.LEAGUE_BADGE_IDS.slice();
  leagueSave.journal.raw=JSON.stringify(leagueRaw);
  await pool.query('UPDATE game_saves SET state=$2::jsonb WHERE account_id=$1',[registeredId,JSON.stringify(leagueSave)]);
  await arenaPage.reload({waitUntil:'domcontentloaded'});
  await arenaPage.getByRole('heading',{name:'Seu centro de comando'}).waitFor();
  await openLeague();
  assert.equal((await leagueRead()).unlocked,true);
  const leagueStart=await responseFor(arenaPage,'/api/v1/league/start',()=>arenaPage.getByRole('button',{name:'Iniciar tentativa',exact:true}).click());
  const leagueId=leagueStart.attempt.id;
  await arenaPage.getByTestId('league-battle').getByTestId('battle-stage').waitFor();
  // Stop the local autoplay before checking persistence; a committed turn can
  // finish while the pause button is waiting, but cannot change the team.
  await arenaPage.getByRole('button',{name:'Pausar combate',exact:true}).click();
  await arenaPage.waitForFunction(()=>{const b=[...document.querySelectorAll('[data-testid="league-battle"] button')].find(e=>e.textContent==='Executar turno');return !!b&&!b.disabled;});
  await arenaPage.reload({waitUntil:'domcontentloaded'});
  await arenaPage.getByTestId('league-screen').waitFor();
  assert.equal((await leagueRead()).active.id,leagueId);
  await arenaPage.getByRole('button',{name:'Continuar combate',exact:true}).waitFor();
  assert.ok(await arenaPage.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1));
  // Install a near-terminal fixture ONLY in the isolated database. The
  // actual victory, pause and transition still use the real motor and HTTP.
  const stored=(await pool.query('SELECT state FROM game_league_attempts WHERE id=$1 AND account_id=$2',[leagueId,registeredId])).rows[0].state;
  const b=stored.battle;
  b.player.fighters[0].hp=0;b.player.activeIndex=1;
  b.leader.fighters[0].hp=0;b.leader.fighters[1].hp=0;b.leader.activeIndex=2;b.leader.fighters[2].hp=1;b.leader.fighters[2].sp=0;
  // The disposable fixture has already frozen its legitimate Collection
  // stats. Only test a victory that the actual engine can produce.
  let winning=null;
  for(let seed=1;seed<=128;seed++){
   stored.seed=seed;
   const candidate=core.stepLeagueAttempt(stored);
   if(candidate.attempt.phase==='between'){winning=structuredClone(stored);break;}
  }
  assert.ok(winning,'League fixture needs a legal winning turn');
  await pool.query('UPDATE game_league_attempts SET state=$2::jsonb,last_turn=NULL WHERE id=$1',[leagueId,JSON.stringify(winning)]);
  await arenaPage.reload({waitUntil:'domcontentloaded'});
  await arenaPage.getByTestId('league-battle').waitFor();
  const leagueTurn=await responseFor(arenaPage,'/api/v1/league/turn',()=>arenaPage.getByRole('button',{name:'Executar turno',exact:true}).click());
  assert.equal(leagueTurn.attempt.id,leagueId);
  assert.equal(leagueTurn.attempt.phase,'between');
  assert.deepEqual(leagueTurn.attempt.lastTurn.reward,{opponentId:'lorelei',first:true,coins:30000,trainerXp:2000,titleUnlocked:false});
  const leagueResult=arenaPage.getByRole('dialog',{name:'Resultado · Lorelei'});
  await leagueResult.getByRole('button',{name:'Parar por aqui',exact:true}).click();
  assert.equal((await leagueRead()).active.phase,'between');
  await arenaPage.reload({waitUntil:'domcontentloaded'});
  const resumed=arenaPage.getByRole('dialog',{name:'Resultado · Lorelei'});
  const continuedLeague=await responseFor(arenaPage,'/api/v1/league/continue',()=>resumed.getByRole('button',{name:'Continuar para Bruno',exact:true}).click());
  assert.equal(continuedLeague.attempt.index,1);
  assert.equal(continuedLeague.attempt.phase,'battle');
  for(const [i,pokemon] of continuedLeague.attempt.battle.player.fighters.entries()){
   const before=leagueTurn.attempt.battle.player.fighters[i];
   assert.equal(pokemon.uid,before.uid);
   assert.equal(pokemon.hp,before.hp===0?0:pokemon.maxHp);
   assert.equal(pokemon.sp,before.hp===0?before.sp:pokemon.maxSp);
  }
  await arenaPage.getByRole('button',{name:'Abandonar tentativa',exact:true}).click();
  await responseFor(arenaPage,'/api/v1/league/abandon',()=>arenaPage.getByRole('dialog',{name:'Abandonar tentativa?'}).getByRole('button',{name:'Confirmar',exact:true}).click());
  assert.equal((await leagueRead()).active,null);
  assert.equal((await leagueRead()).history[0].phase,'abandoned');
  await arenaPage.close();
  }

  checkpoint("password recovery and logout");
  // Recovery is requested using the actual browser form, never a real inbox.
  await page.locator('#reset-link').click();
  assert.ok(page.url().endsWith('/reset-password'));
  await page.locator('#email').fill(email);
  const reset=await responseFor(page,'/api/v1/auth/request-reset',
    ()=>page.locator('#submit').click());
  assert.match(reset.testResetToken,/^[A-Za-z0-9_-]{43}$/);
  await expectFeedback(page,'Se o e-mail estiver cadastrado');
  await page.goto(origin+'/reset-password?token='+reset.testResetToken,
    {waitUntil:'domcontentloaded'});
  await page.getByText('Acesso de testes habilitado.').waitFor();
  assert.ok(!page.url().includes('token='),'reset URL must not retain bearer token');
  await page.locator('#password').fill(replacement);
  await page.locator('#confirm-password').fill('mismatch');
  await page.locator('#submit').click();
  await expectFeedback(page,'As senhas informadas não coincidem');
  await page.locator('#confirm-password').fill(replacement);
  await responseFor(page,'/api/v1/auth/confirm-reset',
    ()=>page.locator('#submit').click());
  await expectFeedback(page,'Senha redefinida');
  assert.equal((await page.request.get(origin+'/api/v1/me')).status(),401,
    'password reset must revoke prior session');
  assert.equal((await page.request.get(origin+'/api/v1/inventory/current')).status(),401);
  const replay=await page.request.post(origin+'/api/v1/auth/confirm-reset',{
    data:{token:reset.testResetToken,password:replacement},
    headers:{Origin:origin}});
  assert.equal(replay.status(),400,'reset token cannot be reused');

  await page.goto(origin+'/',{waitUntil:'domcontentloaded'});
  await page.getByText('Acesso de testes habilitado.').waitFor();
  await page.locator('#email').fill(email);
  await page.locator('#password').fill(password);
  const [oldLogin]=await Promise.all([
    page.waitForResponse(r=>r.url().endsWith('/api/v1/auth/login'),{timeout:15000}),
    page.locator('#submit').click()
  ]);
  assert.equal(oldLogin.status(),401,'old password cannot log in');
  await page.locator('#password').fill(replacement);
  await responseFor(page,'/api/v1/auth/login',()=>page.locator('#submit').click());
  assert.equal((await page.request.get(origin+'/api/v1/me')).status(),200);
  await page.locator('#online-progress').waitFor();
  assert.match(await page.locator('#online-roster').textContent(),/Charmeleon · Nível 16/);
  await responseFor(page,'/api/v1/auth/logout',()=>page.locator('#online-logout').click());
  await page.locator('#auth-form').waitFor();
  assert.equal(await page.locator('#online-panel').isHidden(),true);
  assert.equal((await page.request.get(origin+'/api/v1/me')).status(),401);
  assert.deepEqual(browserErrors,[],'no uncaught browser errors');
  console.log('ONLINE-01C-23E4: browser auth, verification, reset, replay and closed mode PASS');
  await bounded('context close',()=>context.close());
}catch(error){
  console.error('[browser-ci] failed during '+phase,error);
  throw error;
}finally{
  checkpoint('cleanup');
  const errors=[];
  const clean=async(label,action)=>{try{await bounded(label,action,5000);}catch(error){errors.push(error);console.error(error);}};
  // Destroy TLS connections and children even when a browser request was interrupted.
  if(tlsGateway){for(const socket of sockets)socket.destroy();await clean('TLS close',()=>new Promise(resolve=>tlsGateway.close(resolve)));}
  for(const proc of processes)proc.kill('SIGTERM');
  if(browser)await clean('browser close',()=>browser.close());
  if(registeredId)await clean('delete disposable account',()=>pool.query('DELETE FROM game_accounts WHERE id=$1',[registeredId]));
  await clean('pool end',()=>pool.end());
  if(errors.length){clearTimeout(watchdog);process.exit(1);}
  clearTimeout(watchdog);
}
