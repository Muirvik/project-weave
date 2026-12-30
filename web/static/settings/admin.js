import {t,el,ask,div,note,section,actions,row,link,date,input,button,form,group,fields,editor,selector,names,byId,select,filtered,confirmChange,saveLabel,edit,remove,auto,off,empty,media,fileUrl,configOnly,download,report} from './ui.js';
import {members,provider,review,cleanup} from './actions.js';
import {connectionStatus,profiles,siteTools,google,speechInfo,updates} from './connect.js';
import {csvImport} from './vault.js';

const add=t('Toevoegen','Add'),name=t('Naam','Name'),description=t('Beschrijving','Description');
const nameField=['name',name,'text',null,{required:true,maxLength:80}];
const access=[['none',t('Geen toegang','No access')],['chat',t('Kan chatten','Can chat')],['manage',t('Kan beheren','Can manage')]];
const def=t('Standaard','Default');
const yes=(k,n,e,h)=>[k,t(n,e),'bool',h];
const num=(k,n,e,min,max,h)=>[k,t(n,e),'number',h,{min,max}];
function settings(c,part,method,title,defs,redraw=false){
  return editor(title,c.s[part],defs,v=>c.write({[method]:{...c.s[part],...v}},redraw));
}
function general(c){
  const g=c.s.server,logo=media(t('Serverlogo','Server logo'),g.server_logo);
  return [editor(t('Identiteit','Identity'),g,[
    ['server_name',t('Servernaam','Server name'),'text',null,{required:true,maxLength:80}],
    g.server_logo?el('img',{src:fileUrl(g.server_logo),alt:g.server_name,class:'set-portrait'}):null,logo
  ],async v=>c.write({save_server_general:{...c.s.server,...v,server_logo:await logo.valueAsync()}},true)),
  connectionStatus(c),settings(c,'server','save_server_general',t('Verbinding en privacy','Connection and privacy'),[
    note(t('Externe afbeeldingen openen na controle in een nieuw tabblad. Een mailadres opent na bevestiging een leeg concept. Geen automatisch laden, ophalen van mail of gekoppelde signaalserver.','Review external pictures before opening a new tab. Confirm email links to open a blank draft. No automatic loading, mail retrieval or signal connection.')),
    ['signal_server',t('Signal-server','Signal server'),[['auto',auto],['custom',t('Aangepast','Custom')],['off',off]]],
    yes('external_content','Externe inhoud in chats','External content in chats'),yes('email_enabled','E-mailconcepten via mailadres','Email drafts from mail links')
  ]),section(t('Beveiliging','Security'),c.navlink('device',t('Apparaten, wachtwoord en systeemrechten','Devices, password and system access')),link('SSH','/ssh'))];
}
function collection(c,list,key,defs,options={}){
  const change=x=>{
    const allowed=selector(key==='site'?t('Tonen aan','Show to'):t('Agents met toegang','Allowed agents'),names(c.start.agents),x.agents);
    if(key==='site')allowed.prepend(note(t('Zonder selectie krijgen alle agents deze site in hun instructies.','If you select no agents, all agents receive this site in their instructions.')));
    const form=editor(x.id?edit:add,x,[...defs,...(options.agents?[allowed]:[])],async v=>{
      if(v.url||v.proxy){
        let u;try{u=new URL(v.url||v.proxy)}catch{throw t('Vul een geldige URL in.','Enter a valid URL.')}
        if(u.username||u.password||u.search||u.hash)throw t('Gebruik een adres zonder inloggegevens of parameters.','Use an address without credentials or parameters.');
      }
      const updated={...x,...v,...(options.agents?{agents:allowed.values()}:{})};
      if(options.save)return options.save(updated);
      return c.write({['save_'+key]:updated},true);
    });
    const del=x.id?button(remove,()=>confirmChange(remove,x.name,()=>options.drop?options.drop(x):
      c.write({['delete_'+key]:{id:x.id,confirm:true}},true)),'danger'):null;
    return group(x.name||options.newTitle||add,x.id&&key==='site'?siteTools(c,x):null,form,del);
  };
  return [change({id:''}),filtered(t('Zoeken','Search'),list.map(x=>[[x.name,x.description,x.url,x.server].join(' '),x]),change)];
}
function providers(c){
  const p=c.s.providers;
  const items=p.providers.map(x=>[[x.name,x.kind,...(x.models||[])].join(' '),x]);
  const rescan=button(t('Opnieuw scannen','Rescan'),()=>c.write('refresh_providers',true));
  rescan.disabled=!p.scan_hosts.length;
  return [
    editor(t('Standaardmodel','Default model'),p,[
      ['default_provider',t('Aanbieder','Provider'),[['',auto],...names(p.providers)]],
      ['default_model','Model','text',t('Voor nieuwe agents, als de gekozen AI dit model en denkniveau aanbiedt. Vul de model-ID in.','For new agents if supported by their AI. Enter the model ID and effort value.'),{placeholder:auto}],['default_effort',t('Inspanning','Effort'),'text',null,{placeholder:auto}],
      yes('auto_discover_local','Bij openen lokale modellen zoeken','Discover local models when opening this page'),
      ['scan_hosts',t('Lokale adressen','Local addresses'),'lines',t('Eén lokaal adres met poort per regel. Sla op vóór het scannen.','One loopback address with port per line. Save before scanning.'),{placeholder:'127.0.0.1:11434'}]
    ],v=>c.write({save_provider_settings:v},true)),
    section(t('Beschikbaar op deze server','Available on this server'),actions(link(t('AI-accounts beheren','Manage AI accounts'),'/accounts'),c.navlink('updates',t('Updates','Updates'))),
      filtered(t('Aanbieders zoeken','Search providers'),items,provider)),
    section(t('Lokale modellen','Local models'),row(t('Laatste controle','Last check'),rescan,date(p.refreshed_at)||t('Nog niet uitgevoerd','Not checked yet')),
      p.scan_hosts.length?(p.local_models.length?p.local_models.map(m=>row(m.name,m.provider,m.endpoint)):empty()):note(t('Vul eerst een lokaal adres in en sla op.','Save a local address first.'))),
    section(t('Lokaal ACP-register','Local ACP registry'),note(t('Alleen vertrouwde programma’s op de server. Gebruik geen geheimen in opdrachten of argumenten. Installatie en updates gebeuren op de host.','Only trusted programs on the server. Keep secrets out of commands and arguments. Installation and updates are managed on the host.')),
      collection(c,p.acp_agents,'acp_agent',[nameField,['description',description,'area',null,{maxLength:300}],
        ['command',t('Programma','Program'),'text',null,{required:true,maxLength:200}],['args',t('Argumenten','Arguments'),'lines',t('Eén per regel','One per line')]],{newTitle:t('Eigen agent toevoegen','Add custom agent')}))
  ];
}
function defaults(c){
  const d=c.s.defaults,agents=c.start.agents;
  const steer=[['steer',t('Bijsturen','Steer')],['queue',t('Wachtrij','Queue')],['off',off]];
  const policies=[
    yes('local_scripts','Lokale scripts','Local scripts'),yes('start_new_chats','Nieuwe chats starten','Start new chats'),
    yes('plan_before_long_tasks','Plan tonen voor lange taken','Show a plan for long tasks'),
    ['steer_while_working',t('Tijdens het werk','While working'),steer]
  ];
  const zones=Array.from(new Set(['UTC',...(Intl.supportedValuesOf?.('timeZone')||[])]));
  const save=v=>c.write({save_agent_defaults:{...c.s.defaults,...v}});
  const key=input(t('Gemini-sleutel','Gemini key'),'',{type:'password',required:true,autocomplete:'new-password'});
  const voices=()=>window.speechSynthesis?.getVoices().filter(v=>v.localService)||[];
  const individual=a=>{
    const policy=d.agents.find(o=>o.agent===a.id)||{};
    const voice=d.voices.find(o=>o.agent===a.id)||{};
    const choices=[['',def],...voices().map(v=>[v.name,v.name+' · '+v.lang])];
    const defs=policies.map(([k,label,type])=>[k,label,[['',def],...(type==='bool'?[['true',t('Aan','On')],['false',off]]:type)]]);
    const card=group(a.name,link(t('Model en inspanning','Model and effort'),'/agent/'+encodeURIComponent(a.id)),
      editor(t('Afwijkingen en stemmen','Overrides and voices'),{...policy,...voice},[...defs,
        ['speech',t('Gesprek','Conversation'),choices],['answer',t('Antwoorden','Replies'),choices]
      ],v=>{
        const {speech,answer,...rest}=v;
        const o={agent:a.id};
        for(const [k,val] of Object.entries(rest))o[k]=val===''?null:k==='steer_while_working'?val:val==='true';
        return save({agents:[...c.s.defaults.agents.filter(x=>x.agent!==a.id),o],voices:[...c.s.defaults.voices.filter(x=>x.agent!==a.id),{agent:a.id,speech,answer}]});
      }));
    for(const box of card.querySelectorAll('select[name=speech],select[name=answer]')){
      if(!voices().length){box.disabled=true;continue}
      const sample=button(t('Beluisteren','Preview'),()=>{
        const chosen=voices().find(v=>v.name===box.value)||voices()[0];
        if(!chosen)throw t('Geen lokale stem beschikbaar.','No local voice available.');
        const msg=new SpeechSynthesisUtterance(t('Welkom bij Taltho.','Welcome to Taltho.'));
        msg.lang=chosen.lang;msg.voice=chosen;
        msg.onerror=()=>report(t('Voorlezen is mislukt.','Preview failed.'),true);
        speechSynthesis.speak(msg);
      });
      sample.setAttribute('aria-label',box.getAttribute('aria-label')+' · '+sample.textContent);
      box.after(sample);
    }
    return card;
  };
  return [
    section(t('Model en inspanning','Model and effort'),c.navlink('providers',t('Standaardmodel kiezen','Choose default model'))),
    editor(t('Threads en tijdzone','Threads and time zone'),d,[
      ['timezone',t('Tijdzone','Time zone'),[['',auto+' ('+c.start.zone+')'],...zones.map(x=>[x,x])]],
      num('threads_total','Threads tegelijk','Concurrent threads',0,256,'0 = '+auto+t('. Geldt voor nieuwe taken.','. Applies to new jobs.')),
      num('parallel_per_agent','Parallel per agent','Parallel per agent',1,64),
      num('max_agents','Maximum aantal agents','Maximum agents',1,10000,t('Huidig aantal','Current count')+' '+agents.length),
      yes('credits_enabled','Credits toestaan','Allow credits'),num('ask_above_credits','Eerst vragen boven','Ask first above',0,1000000)
    ],save),
    editor(t('Gedrag','Behaviour'),d,[note(t('Deze instructies gelden voor alle agents, tenzij je hieronder afwijkt.','These instructions apply to all agents unless overridden below.')),...policies,
      yes('include_in_commits','Taltho vermelden in commits','Credit Taltho in commits')],save),
    editor(t('Spraak naar tekst','Speech to text'),d,[
      speechInfo(),note(t('Dicteren gebruikt de browser. Dit model is voor de server.','Dictation uses your browser. This model is for the server.')),['speech_to_text_model','Model']
    ],save),
    section('Gemini Live',form(d.gemini_key_set?t('Sleutel vervangen','Replace key'):saveLabel,async()=>{
      await c.write({set_gemini_live_key:{key:key.value}},true);key.value='';
    },row(t('API-sleutel','API key'),key,d.gemini_key_set?t('Opgeslagen','Saved'):t('Niet ingesteld','Not set'))),
      d.gemini_key_set?button(remove,()=>confirmChange(remove,t('Gemini-sleutel verwijderen?','Remove Gemini key?'),()=>c.write('clear_gemini_live_key',true)),'danger'):null),
    section(t('Per agent en agentstemmen','Per-agent settings and voices'),note(voices().length?t('Beluister de lokale stemmen. Start een spraakgesprek via de microfoon in een directe chat.','Preview local voices. Start a voice conversation from the microphone in a direct chat.'):t('Deze browser biedt nu geen lokale stemmen. Opgeslagen keuzes blijven behouden.','This browser currently has no local voices. Saved choices are preserved.')),
      agents.length&&voices().length?button(t('Stemmen willekeurig verdelen','Randomise voices'),async()=>{
        const list=voices();if(!list.length)return;
        for(let i=list.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[list[i],list[j]]=[list[j],list[i]]}
        await save({voices:agents.map((a,i)=>({agent:a.id,speech:list[i%list.length].name,answer:list[i%list.length].name}))});await c.render();
      }):null,filtered(t('Agents zoeken','Search agents'),agents.map(a=>[a.name,a]),individual))
  ];
}
function roles(c){
  const draw=x=>{
    const picks=c.start.agents.map(a=>{
      const choices=x.builtin?access:[['',t('Niet toegewezen','Unassigned')],...access];
      const current=x.agents.find(it=>it.agent===a.id)?.access??choices[0][0];
      const box=select(a.name,current,choices);
      return {node:row(a.name,box),read:()=>({agent:a.id,access:box.value})};
    });
    const refresh=async msg=>{await c.write(msg);await c.write('settings',true)};
    return group(x.name||t('Rol maken','Create role'),editor(x.id?edit:add,x,[nameField,['description',description,'area',null,{maxLength:300}],...picks.map(p=>p.node)],
      v=>refresh({save_role:{...x,...v,agents:picks.map(p=>p.read()).filter(y=>y.access)}})),
      x.id&&!x.builtin?button(remove,()=>confirmChange(remove,x.name,()=>refresh({delete_role:{id:x.id,confirm:true}})),'danger'):null);
  };
  return [note(t('Per agent geldt het hoogste recht uit alle rollen. Beheren omvat routines maken en verwijderen.','The highest permission across roles wins. Management includes creating and deleting routines.')),
    draw({id:'',agents:[]}),filtered(t('Rollen zoeken','Search roles'),c.s.roles.map(x=>[x.name,x]),draw)];
}
async function audit(){
  const q=input(t('Zoeken','Search'),'',{type:'search',placeholder:t('Zoeken','Search')});
  const filter=select(t('Actie','Action'),'',[['',t('Alle wijzigingen','All changes')]]);
  const list=div('set-list'),more=button(t('Meer laden','Load more'),()=>load(true));
  let cursor=null;
  const load=async append=>{
    const {audit:a}=await ask({audit:{query:q.value,action:filter.value,before:append?cursor:null,limit:50}});
    if(!append)list.replaceChildren();
    for(const entry of a.entries){
      if(![...filter.options].some(o=>o.value===entry.action))filter.add(el('option',{value:entry.action},entry.action));
      list.append(row(entry.action+' · '+entry.target,date(entry.at),entry.actor+' · '+entry.before+' → '+entry.after));
    }
    if(!list.childElementCount)list.append(empty());
    cursor=a.entries.at(-1)?.at;more.hidden=!a.more;
  };
  await load(false);
  return [form(t('Zoeken','Search'),()=>load(false),filter,q),list,more];
}
const bytes=n=>{
  const k=Math.max(0,Math.min(4,Math.floor(Math.log(Math.max(n,1))/Math.log(1024))));
  return (n/1024**k).toLocaleString(document.documentElement.lang,{maximumFractionDigits:2})+' '+['B','KiB','MiB','GiB','TiB'][k];
};
function storage(c){
  const s=c.s.storage;
  const label={trash:'Prullenbak',chat_history:'Chatgeschiedenis',chat_files:'Chatbestanden',agent_workspaces:'Agentwerkruimten',runtimes:'Aanbieders',app_data:'Appgegevens'};
  const size=x=>{
    const title=t(label[x.id]||x.name,x.name);
    const part=s.total_bytes?Math.round(1000*x.bytes/s.total_bytes)/10:null;
    return row(title,div('',bytes(x.bytes)+(part==null?'':' · '+part+'%'),el('meter',{'aria-label':title,max:Math.max(s.total_bytes,x.bytes,1),value:x.bytes})),
      x.agent?x.files+t(' bestanden · ',' files · ')+x.chats+' chats':'');
  };
  return [section(c.s.server.server_name,row(bytes(s.total_bytes),button(t('Opnieuw meten','Measure again'),()=>c.write('remeasure_storage',true)),
    date(s.measured_at)+' · '+(s.disk_free_bytes?bytes(s.disk_free_bytes)+t(' vrij',' free'):t('Vrije ruimte onbekend','Free space unknown'))),s.categories.map(size)),
    cleanup(c,bytes),section('Agents',s.agents.length?s.agents.map(size):empty())];
}

function transfer(c){
  // Deliberately exclude secrets, login references, profile, files and agent IDs.
  const allowed=['send_key','chat_sort','show_steps','show_acp_notices','compact_messages','language','theme','bubble_style','chat_background','text_weight','letter_spacing','chat_text_size','chat_line_height','chat_width','glass','moving_faces','pixel_animations','start_animation'];
  const prefs=c.s.preferences;
  const pick=x=>Object.fromEntries(allowed.map(k=>[k,x[k]]));
  if(c.key==='transfer')return [
    section(t('Voorkeuren overdragen','Transfer preferences'),note(t('Exporteert weergave en chatbediening zonder bestanden, accounts, gesprekken of kluis.','Exports appearance and chat controls without files, accounts, chats or vault.')),
      actions(button(t('Voorkeuren downloaden','Download preferences'),()=>download('taltho.json',{format:'taltho.preferences.1',values:pick(prefs)})),c.navlink('import',t('Importeren','Import')))),
    section(t('Ander apparaat','Another device'),c.navlink('device',t('Apparaat koppelen','Pair device')))];
  const file=input(t('Voorkeurenbestand','Preferences file'),'',{type:'file',required:true,accept:'.json'});
  return [csvImport(c),section(t('Taltho-voorkeuren','Taltho preferences'),form(t('Bestand controleren','Check file'),async()=>{
    const f=file.files[0],bad=t('Ongeldig voorkeurenbestand.','Invalid preferences file.');
    if(f.size>16384)throw bad;
    let data;try{data=JSON.parse(await f.text())}catch{throw bad}
    if(data?.format!=='taltho.preferences.1'||!data.values||allowed.some(k=>typeof data.values[k]!==typeof prefs[k]))throw bad;
    const values=pick(data.values);
    const changed=allowed.filter(k=>values[k]!==prefs[k]);
    if(!changed.length){report(t('Voorkeuren zijn al gelijk.','Preferences already match.'));return}
    confirmChange(t('Voorkeuren vervangen','Replace preferences'),changed.join(', '),async()=>{
      await c.write({save_preferences:{...prefs,...values}});
      localStorage.setItem('settings.theme','1');localStorage.setItem('settings.language','1');
      if(values.theme==='system')localStorage.removeItem('theme');
      localStorage.setItem('language',values.language);
      location.reload();
    });
  },file))];
}
export function admin(c){
  const s=c.s;
  switch(c.key){
    case 'general':return general(c);
    case 'providers':return providers(c);
    case 'personality':return settings(c,'personality','save_personality','Agents',[
      ['answer_style',t('Antwoordstijl','Reply style'),[['natural',t('Natuurlijk','Natural')],['classic',t('Klassiek','Classic')]]],
      yes('own_behavior','Eigen gedrag','Custom behaviour',t('Deel deze instructies met alle agents op deze server.','Share these instructions with all agents on this server.')),
      ['about_me',t('Over mij','About me'),'area'],['rules',t('Regels voor elke agent','Rules for every agent'),'area',null,{rows:8}]
    ]);
    case 'defaults':return defaults(c);
    case 'memory':return [settings(c,'memory','save_memory_settings',t('Herinneringen en leren','Memories and learning'),[
      num('memories_per_agent','Herinneringen per agent','Memories per agent',1,100000),
      num('review_every_turns','Controle na aantal beurten','Turns between reviews',0,1000,t('0 schakelt periodieke controles uit.','0 disables periodic reviews.')),
      num('skills_per_agent','Skills per agent','Skills per agent',1,10000),
      ['skill_learning',t('Skills leren','Learn skills'),[['ask',t('Eerst vragen','Ask first')],['auto',auto],['off',off]]],
      yes('learn_from_browser','Leren van browsen','Learn from browsing')
    ]),review(c),actions(link(t('Herinneringen beheren','Manage memories'),'/memory'),link('Skills','/skills'))];
    case 'browsers':return [profiles(c),
      c.start.agents.length?collection(c,s.browser_profiles,'browser_profile',[nameField,['agent','Agent',[['',t('Kies een agent','Choose an agent')],...names(c.start.agents)],null,{required:true}],['proxy','Proxy','text',t('Zonder wachtwoord','Without password')],['user_agent','User agent'],yes('enabled','Actief','Enabled')]):link(t('Eerst een agent maken','Create an agent first'),'/agent/new')];
    case 'sites':return [configOnly(t('De lijst publiceert geen websites en beperkt geen netwerkverkeer.','This list does not publish sites or restrict network traffic.')),
      collection(c,s.sites,'site',[nameField,['url','URL','url',null,{required:true,pattern:'https?://.+'}],['note',t('Notitie','Note'),'area']],{agents:true})];
    case 'members':return members(c);
    case 'roles':return roles(c);
    case 'mcp':{
      const update=rules=>c.write({save_mcp_access:{...c.s.mcp_access,rules}},true);
      return [configOnly(t('Deze regels brengen geen externe verbinding tot stand.','These rules do not open external connections.')),
        settings(c,'mcp_access','save_mcp_access','MCP',[yes('enabled','MCP-toegang','MCP access')]),
        collection(c,s.mcp_access.rules,'mcp',[nameField,['server','Server','text',null,{required:true}],['access',t('Toegang','Access'),access,null,{required:true}]],
          {agents:true,save:x=>update([...c.s.mcp_access.rules.filter(r=>r.id!==x.id),x]),drop:x=>update(c.s.mcp_access.rules.filter(r=>r.id!==x.id))})];
    }
    case 'audit':return audit();
    case 'storage':return storage(c);
    case 'google':return [google(c),settings(c,'google_apps','save_google_apps','Google',[
      configOnly(t('Geen aanmelding of toegang tot Google-gegevens.','No sign-in or access to Google data.')),yes('enabled','Google-apps tonen','Show Google apps')],true)];
    case 'updates':return [...updates(c),
      editor(t('Voorkeur','Preference'),s.updates.settings,[yes('check_on_start','Bij opstarten controleren','Check at startup')],v=>c.write({save_update_settings:v}))];
    case 'desktop':return settings(c,'external_desktop','save_external_desktop',t('Scherm delen','Share screen'),[
      note(t('Na inschakelen kies je in de chat via de microfoon een venster. Kies één beeld of start na controle een reeks in een directe chat. Maximaal 12 beelden in twee minuten. Alleen de eigenaar kan delen. Geen bediening op afstand.','Once enabled, open the microphone menu and choose a window. Choose a single shot or preview and start a series in a direct chat. Up to 12 images in two minutes. Owner only. No remote control.')),
      note(navigator.mediaDevices?.getDisplayMedia?t('Deze browser biedt vensterkeuze.','Window selection is supported.'):t('Deze browser biedt geen schermopname.','Screen capture is unavailable in this browser.')),
      ['access',t('Toegang','Access'),[['nobody',off],['admins',t('Eigenaar met toestemming per opname of sessie','Owner with consent per capture or session')],...(s.external_desktop.access==='all'?[['all',t('Alle leden (oude instelling, alleen eigenaar kan delen)','All members (legacy, only the owner can share)')]]:[])]]]);
    case 'import':case 'transfer':return transfer(c);
    case 'experimental':{
      const labels={live_speech:t('Live spraak','Live speech'),browser_automation:t('Browserbediening','Browser automation'),proactive_sources:t('Proactieve bronnen','Proactive sources')};
      return editor(t('Experimentele functies','Experimental features'),Object.fromEntries(s.experimental.flags.map(x=>[x.id,x.enabled])),
        [configOnly(t('Beschikbaarheid hangt af van de server.','Availability depends on the server.')),...s.experimental.flags.map(x=>[x.id,labels[x.id]||x.description,'bool'])],
        v=>c.write({save_experimental:{flags:s.experimental.flags.map(x=>({...x,enabled:v[x.id]}))}}));
    }
  }
}
