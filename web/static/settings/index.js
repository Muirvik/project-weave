import {t,el,ask,div,input,note,button,report,failure,saved} from './ui.js';
import {personal} from './personal.js';
import {admin} from './admin.js';
import {vault} from './vault.js';
import {apply,install} from './effects.js';

const yours=t('Jouw instellingen','Your settings'),server=t('Serverinstellingen','Server settings');
const menus=[
  [yours,[
    ['start','Aan de slag','Getting started','help uitleg guide wizard threads kanalen channels skills routines memory geheugen vault kluis ssh bestanden files ai accounts agents settings'],
    ['profile','Profiel','Profile','naam bio avatar foto'],
    ['preferences','Voorkeuren','Preferences','taal language theme thema appearance weergave spraak voice meldingen notifications achtergrond wallpaper acp stappen steps compact'],
    ['proactivity','Proactiviteit','Proactivity','deadlines controle check routines suggesties'],
    ['keyboard','Toetsenbord','Keyboard','shortcuts sneltoetsen'],
    ['invites','Vrienden uitnodigen','Invite friends','uitnodiging code'],
    ['billing','Facturering','Billing','credits verbruik tokens'],
    ['device','Apparaten en beveiliging','Devices and security','push password wachtwoord koppelen pair']
  ]],
  [server,[['general','Algemeen','General','logo privacy e-mail signal'],['providers','Aanbieders','Providers','model AI ACP accounts lokaal ollama'],['personality','Persoonlijkheid','Personality','stijl regels rules gedrag']]],
  ['Agents',[['defaults','Standaarden voor agents','Agent defaults','threads parallel spraak stem tijdzone voice timezone Gemini credits commits'],['memory','Geheugen','Memory','skills herinneringen leren review'],
    ['vault','Kluis','Vault','logins api csv crypto wachtwoord totp'],['browsers','Browserprofielen','Browser profiles','proxy user-agent'],['sites','Sites','Sites','websites urls']]],
  [t('Personen','People'),[['members','Leden','Members','toegang'],['roles','Machtigingen','Permissions','rollen roles'],['mcp','MCP-toegang','MCP access','tools servers'],['audit','Auditlog','Audit log','geschiedenis log']]],
  ['Server',[['storage','Opslag','Storage','opruimen cleanup ruimte prullenbak'],['google','Google-apps','Google apps','gmail calendar drive'],['updates','Updates','Updates','versie release'],['desktop','Extern bureaublad','Remote desktop','scherm delen screen'],
    ['import','Importeren','Import','csv json'],['transfer','Overdracht','Transfer','exporteren backup'],['experimental','Experimenteel','Experimental','flags beta']]]
];
const routes=menus.flatMap(([,items])=>items);
export const path=k=>k==='vault'?'/vault':'/settings/'+k;
function navlink(key,title,cls=''){
  const a=el('a',{href:path(key),class:cls||null},title);
  a.onclick=e=>{
    if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
    e.preventDefault();
    go(path(key));
  };
  return a;
}
function go(url){
  if(location.pathname!==url)history.pushState(null,'',url);
  dispatchEvent(new PopStateEvent('popstate'));
}
class Settings extends HTMLElement {
  connectedCallback(){
    if(!this.isConnected)return;
    const slug=location.pathname.split('/')[2],id=location.pathname==='/vault'?'vault':slug;
    const [key,nl,en]=routes.find(([k])=>id===k)||routes[0];
    const mine=menus[0][1].some(([k])=>k===key);
    const search=t('Instellingen zoeken','Search settings');
    const q=input(search,'',{type:'search',placeholder:search});
    const list=div('set-links');
    const title=el('h1',{tabIndex:-1},t(nl,en));
    const status=div('set-status');status.setAttribute('role','status');
    const content=div('set-content');
    const menu=button(t('Menu','Menu'),()=>{this.classList.toggle('show-nav');menu.setAttribute('aria-expanded',this.classList.contains('show-nav'));if(this.classList.contains('show-nav'))q.focus();else title.focus()});
    menu.className='set-menu';menu.setAttribute('aria-expanded','false');
    const heading=el('strong',{},mine?yours:server);
    const nav=el('nav',{'aria-label':t('Instellingen','Settings')},heading,q,list,navlink(mine?'general':'profile',mine?server:yours));
    const paint=()=>{
      list.replaceChildren();
      const f=q.value.trim().toLowerCase();
      for(const [i,[name,items]] of menus.entries()){
        if(!f&&mine!==(i===0))continue;
        const hits=items.filter(r=>!f||r.join(' ').toLowerCase().includes(f));
        if(!hits.length)continue;
        if(f||i>1)list.append(el('h2',{},name));
        for(const [k,n,e] of hits){
          const a=navlink(k,t(n,e));
          if(k===key)a.setAttribute('aria-current','page');
          list.append(a);
        }
      }
      if(!list.childElementCount)list.append(note(t('Geen resultaten','No results')));
    };
    q.oninput=paint;q.onkeydown=e=>{if(e.key==='Enter')list.querySelector('a')?.click()};paint();
    this.onkeydown=e=>{if(e.key==='Escape'&&this.classList.contains('show-nav'))menu.click()};
    const close=el('a',{href:'/',class:'button quiet',onclick:e=>{e.preventDefault();go('/')}},t('Sluiten','Close'));
    const scroll=div('set-scroll',content);
    this.replaceChildren(el('header',{},menu,title,close),nav,div('set-main',status,scroll));
    list.querySelector('[aria-current]')?.scrollIntoView({block:'nearest'});
    title.focus({preventScroll:true});
    const ctx={go,navlink:(k,label)=>navlink(k,label,'button'),key,alive:()=>this.isConnected};
    let epoch=0;
    ctx.render=async(reset=false)=>{
      if(!this.isConnected)return;
      const n=++epoch;
      const body=await (key==='vault'?vault:mine?personal:admin)(ctx);
      if(n!==epoch||!this.isConnected)return;
      content.replaceChildren(...[body].flat(Infinity).filter(Boolean));
      if(reset){scroll.scrollTop=0;title.focus({preventScroll:true})}
      if(!mine)heading.textContent=ctx.s.server.server_name||server;
    };
    ctx.write=async(message,redraw=false)=>{
      if(ctx.busy)throw t('Even wachten tot het opslaan klaar is.','Wait for the previous save to finish.');
      ctx.busy=true;
      try{
        const result=await ask(message);
        if(message.save_acp_agent||message.delete_acp_agent||message.save_agent_defaults){
          ctx.start=(await ask('start')).start;
        }
        if(!this.isConnected)return result;
        if(result.settings){ctx.s=result.settings;apply(ctx.s);heading.textContent=mine?yours:ctx.s.server.server_name||server}
        if(redraw)await ctx.render();
        if(message==='check_updates'){
          if(ctx.s.updates.check_error)report(t('Versiecontrole mislukt.','Version check failed.'),true);
          else report(t('Versie gecontroleerd.','Version checked.'));
        }else if(typeof message==='string')report(t('Bijgewerkt.','Refreshed.'));
        else saved();
        return result;
      }finally{ctx.busy=false}
    };
    const load=async()=>{
      content.replaceChildren(note(t('Laden...','Loading...')));
      try{
        const [{settings},{start}]=await Promise.all([ask('settings'),ask('start')]);
        if(!this.isConnected)return;
        ctx.s=settings;ctx.start=start;
        if(key==='providers'&&settings.providers.auto_discover_local&&settings.providers.scan_hosts.length){
          ctx.s=(await ask('refresh_providers')).settings;
          if(!this.isConnected)return;
        }
        apply(ctx.s);await ctx.render();
      }catch(e){
        if(!this.isConnected)return;
        failure(e);content.replaceChildren(button(t('Opnieuw proberen','Retry'),load));
      }
    };
    load();
  }
}
customElements.define('taltho-settings',Settings);
install(go);
