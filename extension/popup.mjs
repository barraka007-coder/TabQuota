import {domain} from './core.mjs';
const $ = id=>document.getElementById(id);
const words = {
 cs:{subtitle:'Automatická správa karet',openLabel:'Otevřené karty',enabledLabel:'Automaticky zavírat',limitLabel:'Limit karet',scopeLabel:'Rozsah limitu',globalLabel:'Celý Chrome',windowLabel:'Každé okno',protectionLabel:'Ochrana před zavřením',pinnedLabel:'Připnuté karty',audibleLabel:'Karty přehrávající zvuk',domainsLabel:'Chráněné domény',domainHint:'Jedna na řádek nebo oddělené čárkou. Platí i pro subdomény.',save:'Uložit nastavení',pause:'Pozastavit 30 min',resume:'Pokračovat',historyLabel:'Automaticky zavřené',clear:'Vymazat',historyHint:'Obnovení znovu otevře adresu; může zavřít jinou kartu.',localLabel:'Data pouze v tomto zařízení',active:'Aktivní',disabled:'Vypnuto',paused:'Pozastaveno',over:'Nad limitem',blocked:n=>n+' karet nelze zavřít kvůli ochraně.',remaining:n=>'Přebytek: '+n,within:'Limit je dodržen',limits:n=>n+' oken',until:'Do ',empty:'Historie je prázdná.',restore:'Obnovit',saved:'Nastavení uloženo.',invalid:'Neplatná doména: ',error:'Operace se nezdařila. Zkus to znovu.',confirm:'Vymazat celou historii automaticky zavřených karet?',unsaved:'Neuložené změny.'},
 en:{subtitle:'Automatic tab management',openLabel:'Open tabs',enabledLabel:'Automatically close tabs',limitLabel:'Tab limit',scopeLabel:'Limit scope',globalLabel:'Entire Chrome',windowLabel:'Each window',protectionLabel:'Protect from closing',pinnedLabel:'Pinned tabs',audibleLabel:'Tabs playing audio',domainsLabel:'Protected domains',domainHint:'One per line or comma-separated. Includes subdomains.',save:'Save settings',pause:'Pause for 30 min',resume:'Resume',historyLabel:'Automatically closed',clear:'Clear',historyHint:'Restoring reopens the URL; another tab may be closed.',localLabel:'Data stays on this device',active:'Active',disabled:'Disabled',paused:'Paused',over:'Over limit',blocked:n=>n+' tabs cannot be closed due to protection.',remaining:n=>'Excess: '+n,within:'Within limit',limits:n=>n+' windows',until:'Until ',empty:'No closed tabs yet.',restore:'Restore',saved:'Settings saved.',invalid:'Invalid domain: ',error:'Operation failed. Please try again.',confirm:'Clear the entire automatically closed tab history?',unsaved:'Unsaved changes.'}
};
let state, language='en', dirty=false, busy=false;
const keys = ['subtitle','openLabel','enabledLabel','limitLabel','scopeLabel','globalLabel','windowLabel','protectionLabel','pinnedLabel','audibleLabel','domainsLabel','domainHint','save','historyLabel','clear','historyHint','localLabel'];
const t = key => words[language][key];
function localize(choice) {
 language=choice==='auto'?(chrome.i18n.getUILanguage().startsWith('cs')?'cs':'en'):choice;
 document.documentElement.lang=language;
 for (const key of keys) $(key).textContent=t(key);
}
async function request(type, extra={}) {
 const res=await chrome.runtime.sendMessage({type,...extra});
 if (!res?.ok) throw new Error(res?.error || 'No response');
 return res.data;
}
function notice(message='', error=false) { $('notice').textContent=message;$('notice').classList.toggle('error',error); }
function render(data, sync=false) {
 state=data;
 const s=data.settings;
 if (sync) {
  $('language').value=s.language;localize(s.language);
  $('enabled').checked=s.enabled;$('limit').value=s.limit;$('scope').value=s.scope;
  $('pinned').checked=s.protectPinned;$('audible').checked=s.protectAudible;
  $('domains').value=s.domains.join('\n');dirty=false;
 }
 const paused=s.pauseUntil>Date.now();
 $('count').textContent=data.count;
 $('statusBadge').textContent=!s.enabled?t('disabled'):paused?t('paused'):data.excess?t('over'):t('active');
 $('statusBadge').classList.toggle('warn',data.excess>0&&s.enabled&&!paused);
 $('statusDetails').textContent=paused?t('until')+new Date(s.pauseUntil).toLocaleTimeString(language,{hour:'2-digit',minute:'2-digit'}):data.blocked?t('blocked')(data.blocked):data.excess?t('remaining')(data.excess):t('within');
 $('statusDetails').title=t('limits')(Object.keys(data.windows).length);
 $('pause').textContent=paused?t('resume'):t('pause');
 $('pause').disabled=busy||!s.enabled;
 $('history').replaceChildren();
 $('clear').disabled=busy||!data.history.length;
 if(!data.history.length){const li=document.createElement('li');li.className='empty';li.textContent=t('empty');$('history').append(li);}
 for(const entry of data.history){
  const li=document.createElement('li'), info=document.createElement('div'), title=document.createElement('strong'), sub=document.createElement('small'), btn=document.createElement('button');
  info.className='info';title.textContent=entry.title;title.title=entry.url;
  sub.textContent=entry.url+' · '+new Date(entry.closedAt).toLocaleString(language);
  sub.title=sub.textContent;info.append(title,sub);
  btn.type='button';btn.textContent=t('restore');btn.disabled=busy;btn.addEventListener('click',()=>act('restore',{id:entry.id}));
  li.append(info,btn);$('history').append(li);
 }
}
async function act(type, extra={}) {
 if(busy)return;
 busy=true;
 $('save').disabled=true;$('pause').disabled=true;$('clear').disabled=true;
 try {
  const result=await request(type,extra);
  render(result,type==='save');
  if(type==='save')notice(t('saved'));else if(!dirty)notice();
 } catch(e){console.error(e);notice(t('error'),true);}
 finally{busy=false;$('save').disabled=false;if(state)render(state,false);}
}
$('settings').addEventListener('input',()=>{dirty=true;notice(t('unsaved'));});
$('language').addEventListener('change',()=>{localize($('language').value);dirty=true;notice(t('unsaved'));if(state)render(state,false);});
$('settings').addEventListener('submit',e=>{
 e.preventDefault();
 const limit=Number($('limit').value);
 if(!Number.isInteger(limit)||limit<1||limit>999){$('limit').reportValidity();return;}
 const raw=$('domains').value.split(/[\n,;]+/).map(x=>x.trim()).filter(Boolean);
 const invalid=raw.find(x=>!domain(x));if(invalid){notice(t('invalid')+invalid,true);return;}
 act('save',{settings:{enabled:$('enabled').checked,limit,scope:$('scope').value,protectPinned:$('pinned').checked,protectAudible:$('audible').checked,domains:raw,language:$('language').value}});
});
$('pause').addEventListener('click',()=>act(state?.settings.pauseUntil>Date.now()?'resume':'pause'));
$('clear').addEventListener('click',()=>{if(confirm(t('confirm')))act('clear');});
localize('auto');
try{render(await request('state'),true);}catch(e){console.error(e);notice(t('error'),true);}
setInterval(async()=>{if(!busy){try{const result=await request('state');if(!busy)render(result,false);}catch{}}},3000);
