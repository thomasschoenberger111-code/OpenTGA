package main

// Small button inside the program (bottom left) that opens the update window; polls the server for a new version.
const injectJS = `(function(){try{
var H={'X-OpenTGA':'1'};
var b=document.createElement('button');b.id='otga-upd';b.title='OpenTGA Update';b.textContent='\u27F3';
b.style.cssText='position:fixed;left:8px;bottom:8px;z-index:2147483000;width:30px;height:30px;border-radius:15px;border:1px solid rgba(255,255,255,.25);background:rgba(20,22,28,.78);color:#cfd6e4;font:16px/1 system-ui,sans-serif;cursor:pointer;padding:0;opacity:.55';
b.onmouseenter=function(){b.style.opacity=1};b.onmouseleave=function(){b.style.opacity=b.dataset.n?1:.55};
var dot=document.createElement('span');dot.style.cssText='position:absolute;right:-1px;top:-1px;width:10px;height:10px;border-radius:5px;background:#f59e0b;display:none';b.appendChild(dot);
b.onclick=function(){window.open('/__otga/update','otga-update','width=560,height=720')};
function st(){fetch('/__otga/api/status',{headers:H}).then(function(r){return r.json()}).then(function(s){var n=!!(s.available||s.newShell);dot.style.display=n?'block':'none';b.dataset.n=n?'1':'';b.style.opacity=n?1:.55;b.title=(n?'OpenTGA: neue Version – klicken':'OpenTGA Update')+' ('+s.shell+')'}).catch(function(){})}
function ping(){fetch('/__otga/ping').catch(function(){})}
document.body.appendChild(b);setTimeout(st,5000);setInterval(st,60000);ping();setInterval(ping,20000);
}catch(e){}})();`

const updatePage = `<!doctype html><html lang="ru"><head><meta charset="utf-8"><title>OpenTGA – Обновление</title>
<style>
body{margin:0;padding:22px;font:14px/1.5 system-ui,Segoe UI,sans-serif;background:#14161c;color:#dfe5f1}
h1{font-size:18px;margin:0 0 14px}h2{font-size:13px;text-transform:uppercase;letter-spacing:.06em;color:#8f9bb3;margin:22px 0 8px}
.box{background:#1d212b;border:1px solid #2c3342;border-radius:10px;padding:12px 14px}
button{font:inherit;padding:8px 14px;border-radius:8px;border:1px solid #3b4558;background:#262c3a;color:#dfe5f1;cursor:pointer;margin:6px 6px 0 0}
button.p{background:#2563eb;border-color:#2563eb;color:#fff}button:disabled{opacity:.5;cursor:default}
input{width:100%;box-sizing:border-box;padding:8px;border-radius:8px;border:1px solid #3b4558;background:#14161c;color:#dfe5f1;font:13px Consolas,monospace}
.k{color:#8f9bb3}.err{color:#fca5a5}.ok{color:#86efac}.msg{white-space:pre-wrap;margin-top:6px}small{color:#8f9bb3}
</style></head><body>
<h1>OpenTGA – Обновление</h1>
<div class="box"><div id="ver" class="k">…</div><div id="state" class="msg"></div>
<button class="p" id="chk">Проверить обновления</button><button class="p" id="app" style="display:none">Установить</button></div>
<h2>Доступ к обновлениям</h2>
<div class="box"><small>Репозиторий приватный. Один раз вставьте токен GitHub (fine-grained, только чтение «Contents»). Он хранится зашифрованным и действует только на этом компьютере: на другом его нужно вставить снова.</small>
<input id="tok" type="password" placeholder="github_pat_…" style="margin-top:8px"><button id="save">Сохранить</button><span id="tokst" class="k"></span></div>
<h2>Если что-то пошло не так</h2>
<div class="box"><button id="rb">Вернуться к версии из программы</button><div><small>Отбрасывает скачанные обновления. Проекты не затрагиваются.</small></div></div>
<script>
var H={'X-OpenTGA':'1'},$=function(i){return document.getElementById(i)};
function call(p,m,b){return fetch('/__otga/api/'+p,{method:m||'GET',headers:Object.assign({'Content-Type':'application/json'},H),body:b?JSON.stringify(b):undefined}).then(function(r){return r.json().then(function(j){if(!r.ok)throw new Error(j.error||r.status);return j})})}
function show(s){
 $('ver').textContent='Чертёжная часть: '+(s.source==='update'?'обновление '+(s.commit||'').slice(0,7)+(s.date?' от '+s.date.slice(0,10):''):'версия из установки'+(s.commit?' ('+s.commit.slice(0,7)+')':''))+'\nПрограмма '+s.shell+' · '+s.repo+' @ '+s.branch;
 $('ver').style.whiteSpace='pre-wrap';
 var st=$('state'),a=$('app');a.style.display='none';
 if(s.error){st.className='msg err';st.textContent=s.error}
 else if(s.newShell){st.className='msg ok';st.textContent='Доступна новая программа '+s.newShell.version+' (сейчас '+s.shell+'):\n'+(s.newShell.notes||'')+'\n\nРазмер загрузки около '+Math.round(s.newShell.size/2e6)+' МБ. Программа перезапустится сама, проекты останутся.';a.style.display=''}
 else if(s.available){st.className='msg ok';var m=(s.available.message||'').split('\n'),rest=m.slice(1).join('\n').trim();st.textContent='Доступна новая версия от '+(s.available.date||'').slice(0,10)+':\n'+m[0];if(rest){var d=document.createElement('details'),y=document.createElement('summary');y=d.appendChild(y);y.textContent='Подробнее';y.style.cssText='cursor:pointer;color:#8f9bb3;margin-top:6px';var t=document.createElement('div');t.className='k';t.style.cssText='white-space:pre-wrap;margin-top:6px;font-size:12px';t.textContent=rest;d.appendChild(t);st.appendChild(d)}a.style.display=''}
 else if(s.lastCheck){st.className='msg k';st.textContent='Установлена последняя версия (проверено '+s.lastCheck+')'}
 else{st.className='msg k';st.textContent=''}
 $('tokst').textContent=s.hasToken?' токен сохранён':' токена нет';
}
function busy(b,on){b.disabled=on}
$('chk').onclick=function(){var b=this;busy(b,1);$('state').className='msg k';$('state').textContent='Проверяю…';call('check','POST').then(show).catch(function(e){$('state').className='msg err';$('state').textContent=e.message}).then(function(){busy(b,0)})};
$('app').onclick=function(){var b=this;busy(b,1);$('state').textContent='Загружаю…';call('apply','POST').then(function(s){show(s);$('state').className='msg ok';$('state').textContent=s.restarting?'Установлено. Программа перезапускается…':'Установлено. Перезагружаю программу…';if(s.restarting)return;setTimeout(function(){try{window.opener.location.reload()}catch(e){}window.close()},900)}).catch(function(e){$('state').className='msg err';$('state').textContent=e.message;busy(b,0)})};
$('save').onclick=function(){call('token','POST',{token:$('tok').value}).then(function(s){$('tok').value='';show(s)}).catch(function(e){$('tokst').textContent=' '+e.message})};
$('rb').onclick=function(){if(confirm('Отбросить загруженные обновления?'))call('rollback','POST').then(function(s){show(s);try{window.opener.location.reload()}catch(e){}}).catch(function(e){$('state').className='msg err';$('state').textContent=e.message})};
call('status').then(function(s){show(s);if(!s.lastCheck&&s.hasToken)$('chk').click()});
</script></body></html>`
