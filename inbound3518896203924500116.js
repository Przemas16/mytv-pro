const $ = id => document.getElementById(id);
let channels = JSON.parse(localStorage.getItem('mytv_channels') || '[]');
let favorites = new Set(JSON.parse(localStorage.getItem('mytv_favorites') || '[]'));
let favoritesMode = false, hls = null, activeId = null;

function save(){localStorage.setItem('mytv_channels',JSON.stringify(channels));localStorage.setItem('mytv_favorites',JSON.stringify([...favorites]));}
function esc(s){return String(s||'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function parseM3U(text){
  const lines=text.replace(/^\uFEFF/,'').split(/\r?\n/); const out=[]; let meta=null;
  for(const raw of lines){const line=raw.trim();if(!line)continue;
    if(line.startsWith('#EXTINF')){const comma=line.lastIndexOf(',');const attrs=line.slice(0,comma>0?comma:line.length);const name=comma>0?line.slice(comma+1).trim():'Unknown channel';
      const get=(key)=>{const m=attrs.match(new RegExp(key+'="([^"]*)"','i'));return m?m[1]:'';};
      meta={name,group:get('group-title')||'Pozostałe',logo:get('tvg-logo')||'',id:get('tvg-id')||''};
    }else if(!line.startsWith('#')&&meta){out.push({...meta,url:line,key:crypto.randomUUID?crypto.randomUUID():String(Date.now()+Math.random())});meta=null;}
  }return out;
}
function render(){
  const q=$('search').value.toLowerCase(), group=$('groupFilter').value;
  const groups=[...new Set(channels.map(c=>c.group||'Pozostałe'))].sort();
  $('groupFilter').innerHTML='<option value="all">Wszystkie kategorie</option>'+groups.map(g=>`<option value="${esc(g)}">${esc(g)}</option>`).join('');
  $('groupFilter').value=groups.includes(group)?group:'all';
  const visible=channels.filter(c=>(group==='all'||(c.group||'Pozostałe')===group)&&(!favoritesMode||favorites.has(c.key))&&c.name.toLowerCase().includes(q));
  $('channelCount').textContent=channels.length;$('groupCount').textContent=groups.length;$('favoriteCount').textContent=favorites.size;$('listCount').textContent=visible.length+' pozycji';
  $('emptyState').classList.toggle('hidden',channels.length>0);$('channelGrid').innerHTML='';
  visible.forEach(c=>{const b=document.createElement('button');b.className='channel-card'+(c.key===activeId?' active':'');b.innerHTML=`<div class="channel-top"><div class="channel-logo">${c.logo?`<img src="${esc(c.logo)}" alt="" style="width:100%;height:100%;object-fit:contain;border-radius:9px" onerror="this.remove()">`:'▶'}</div><span class="fav ${favorites.has(c.key)?'on':''}" role="button" aria-label="Ulubione">${favorites.has(c.key)?'★':'☆'}</span></div><b>${esc(c.name)}</b><small>${esc(c.group||'Pozostałe')}</small>`;
    b.addEventListener('click',e=>{if(e.target.classList.contains('fav')){e.stopPropagation();favorites.has(c.key)?favorites.delete(c.key):favorites.add(c.key);save();render();}else play(c);});$('channelGrid').appendChild(b);});
  $('favoritesOnly').textContent=favoritesMode?'★ Pokaż wszystkie':'☆ Ulubione';
}
function play(c){
  activeId=c.key;$('playingName').textContent=c.name;$('playingGroup').textContent=c.group||'Pozostałe';$('playerStatus').textContent='Ładowanie…';$('playerPlaceholder').classList.add('hidden');
  const v=$('video');if(hls){hls.destroy();hls=null;}v.pause();v.removeAttribute('src');v.load();
  const url=c.url;
  if(window.Hls&&Hls.isSupported()&&(/\.m3u8($|\?)/i.test(url)||url.includes('.m3u8'))){hls=new Hls();hls.loadSource(url);hls.attachMedia(v);hls.on(Hls.Events.MANIFEST_PARSED,()=>v.play().catch(()=>{}));hls.on(Hls.Events.ERROR,(_,d)=>{if(d.fatal)$('playerStatus').textContent='Nie można odtworzyć';});}
  else {v.src=url;v.play().then(()=>$('playerStatus').textContent='Odtwarzanie').catch(()=>$('playerStatus').textContent='Błąd odtwarzania');}
  v.onplaying=()=>$('playerStatus').textContent='Na żywo';v.onerror=()=>$('playerStatus').textContent='Strumień niedostępny';render();
}
function openImport(){$('importMessage').textContent='';$('importDialog').showModal();}
function importText(text,name){const parsed=parseM3U(text);if(!parsed.length){$('importMessage').textContent='Nie znaleziono kanałów. Sprawdź, czy to poprawny plik M3U.';return;}channels=[...channels,...parsed];save();$('importDialog').close();$('fileInput').value='';render();alert(`Dodano ${parsed.length} kanałów z playlisty ${name}.`);}
['importBtn','heroImport','emptyImport'].forEach(id=>$(id).addEventListener('click',openImport));
$('chooseFile').addEventListener('click',()=>$('fileInput').click());
$('fileInput').addEventListener('change',async e=>{const f=e.target.files[0];if(f)importText(await f.text(),f.name);});
$('urlImport').addEventListener('click',async()=>{const url=$('playlistUrl').value.trim();if(!url)return $('importMessage').textContent='Wpisz adres URL.';try{const r=await fetch(url);if(!r.ok)throw Error('HTTP '+r.status);importText(await r.text(),url);}catch(e){$('importMessage').textContent='Nie udało się pobrać playlisty. Możliwa blokada CORS — pobierz plik M3U i zaimportuj go z telefonu.';}});
$('settingsBtn').addEventListener('click',()=>$('settingsDialog').showModal());
$('clearBtn').addEventListener('click',()=>{if(confirm('Usunąć wszystkie kanały i ulubione?')){channels=[];favorites.clear();save();$('settingsDialog').close();render();}});
$('search').addEventListener('input',render);$('groupFilter').addEventListener('change',render);$('favoritesOnly').addEventListener('click',()=>{favoritesMode=!favoritesMode;render();});
$('stopBtn').addEventListener('click',()=>{const v=$('video');v.pause();v.removeAttribute('src');v.load();if(hls){hls.destroy();hls=null;}activeId=null;$('playingName').textContent='Brak wybranego kanału';$('playingGroup').textContent='Twoja lista TV';$('playerStatus').textContent='Zatrzymano';$('playerPlaceholder').classList.remove('hidden');render();});
if('serviceWorker' in navigator)window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(()=>{}));
render();