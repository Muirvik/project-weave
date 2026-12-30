import {t,el,ask,div,note,section,actions,row,date,button,group,link,download,byId,read,save,select,empty} from './ui.js';

// Only direct user navigation. No background fetches, credentials or referrer.
export function safeUrl(raw){
  try{
    const u=new URL(raw);
    if(u.protocol==='https:'&&!u.username&&!u.password&&!u.search&&!u.hash)return u;
  }catch{}
}
export function visit(raw,label=t('Openen','Open')){
  const url=safeUrl(raw);
  if(!url)return note(t('Gebruik een HTTPS-adres zonder inloggegevens of parameters.','Use HTTPS without credentials or parameters.'));
  return group(label+' · '+url.host,note(url.href),
    el('a',{class:'button',href:url.href,target:'_blank',rel:'noreferrer noopener',referrerPolicy:'no-referrer'},
      t('Open in huidige browser','Open in current browser')));
}
export function siteTools(c,x){
  const area=div('set-list');
  const match=button(t('Bijpassende logins zoeken','Find matching logins'),async()=>{
    const origin=safeUrl(x.url)?.origin;
    if(!origin)return;
    const {vault_items:items}=await ask('vault_items');
    const matches=items.filter(v=>v.kind==='login'&&safeUrl(v.url)?.origin===origin);
    area.replaceChildren(...matches.map(v=>row(v.name,v.username)),matches.length?c.navlink('vault',t('Kluis openen','Open vault')):empty());
  });
  return div('set-list',visit(x.url),safeUrl(x.url)?match:null,area);
}
export function profiles(c){
  const active=c.s.browser_profiles.filter(p=>p.enabled);
  const title=t('Startlijst per profiel','Launch list by profile');
  const help=note(t('Dit filtert de sites per agent. Links gebruiken je huidige browser en cookies. Taltho kan daar geen apart cookieprofiel, proxy of browseridentiteit afdwingen. Voor een eigen browserprogramma kun je de opties downloaden.','This filters sites by agent. Links use your current browser and cookies. Taltho cannot enforce separate cookies, proxy or browser identity here. Download options for a separate browser program.'));
  if(!active.length)return section(title,help,note(t('Schakel eerst een profiel in.','Enable a profile first.')));
  const key='taltho.profile',body=div('set-list');
  const chosen=active.find(p=>p.id===read(key))?.id||active[0].id;
  const draw=id=>{
    const p=active.find(x=>x.id===id);
    const sites=c.s.sites.filter(x=>!x.agents.length||x.agents.includes(p.agent));
    const exportOptions=button(t('Browseropties downloaden','Download browser options'),()=>{
      const options={};
      if(p.user_agent)options.userAgent=p.user_agent;
      if(p.proxy){
        let u;
        try{u=new URL(p.proxy)}catch{}
        if(!u||!['http:','https:','socks5:'].includes(u.protocol)||u.username||u.password||u.search||u.hash||!['','/'].includes(u.pathname))throw t('Controleer de proxy.','Check proxy settings.');
        options.proxy={server:u.protocol+'//'+u.host};
      }
      download('browser-context.json',options);
    });
    body.replaceChildren(row(byId(c.start.agents,p.agent),exportOptions),...(sites.length?sites.map(x=>visit(x.url,x.name)):[empty()]));
  };
  const chooser=select(title,chosen,active.map(x=>[x.id,x.name]),id=>{save(key,id);draw(id)});
  draw(chosen);
  return section(title,help,chooser,body,c.navlink('sites',t('Sites beheren','Manage sites')));
}
export function connectionStatus(c){
  const result=div('set-list');
  const check=button(t('Status ophalen','Get status'),async()=>{
    const {connections:r}=await ask('connection_status');
    result.replaceChildren(row(t('Gekoppelde AI-accounts','Connected AI accounts'),r.accounts_connected+' / '+r.accounts_total),row('SSH',r.ssh_servers),
      row(t('Browserprofielen','Browser profiles'),r.browser_profiles),row('Sites',r.sites),row(t('MCP-regels','MCP rules'),r.mcp_rules),note(r.note));
  });
  return section(t('Koppelingen','Connections'),note(t('Leest alleen de serverstatus.','Reads server status only.')),check,result,
    actions(link(t('AI-accounts','AI accounts'),'/accounts'),link('SSH','/ssh'),c.navlink('mcp','MCP'),c.navlink('google','Google')));
}
export function google(c){
  if(!c.s.google_apps.enabled)return null;
  return section(t('In de browser','In the browser'),note(t('Opent je eigen Google-sessie. Agents krijgen geen toegang.','Opens your own Google session. No access is granted to agents.')),
    visit('https://mail.google.com/','Gmail'),visit('https://calendar.google.com/','Calendar'),visit('https://drive.google.com/','Drive'));
}
export function speechInfo(){
  const output=el('p',{role:'status'});
  const check=button(t('Spraak controleren','Check voice'),async()=>{
    const {speech_status:r}=await ask('speech_status');
    output.textContent=[(window.SpeechRecognition||window.webkitSpeechRecognition)?t('Dicteren ondersteund','Dictation supported'):t('Geen dicteerfunctie','Dictation unavailable'),
      (window.speechSynthesis?.getVoices().filter(v=>v.localService).length||0)+t(' lokale stemmen',' local voices'),r.note].join(' · ');
  });
  return div('set-list',check,output);
}
export function updates(c){
  const u=c.s.updates;
  const latest=u.latest_version?(u.update_available?t('Nieuwe versie','New version'):t('Geen nieuwere versie','No newer version'))+' · '+u.latest_version:'';
  return [section(c.s.server.server_name,
    note(t('De server vraagt versiegegevens op bij de ingestelde bron, standaard GitHub. Alleen de host kan installeren.','The server contacts its configured release source, GitHub by default. Installation is managed on the host.')),
    row('Taltho '+u.current_version,button(t('Versie controleren','Check version'),()=>c.write('check_updates',true)),date(u.checked_at)),
    u.check_error?el('p',{class:'bad',role:'alert'},u.check_error):latest?el('strong',{},latest):null,
    note(u.detail),!u.check_error&&safeUrl(u.release_url)?visit(u.release_url,t('Versie-informatie','Release notes')):null)];
}
