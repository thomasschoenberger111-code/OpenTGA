package main

// The setup wizard window (served by setup.go). Languages: German and Russian.
const setupPage = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>OpenTGA Setup</title>
<link rel="icon" href="/favicon.ico"><meta name="viewport" content="width=device-width,initial-scale=1">
<style>
*{box-sizing:border-box}html,body{height:100%;margin:0}
body{font:14px/1.5 "Segoe UI",system-ui,sans-serif;color:#202326;background:#f3f5f7;display:flex;flex-direction:column;user-select:none}
header{background:#202326;height:104px;flex:none;display:flex;align-items:center;justify-content:space-between;padding:0 28px;border-bottom:3px solid #06AFCE}
header img{height:64px}
.lang{display:flex;gap:6px}.lang button{background:none;border:1px solid #4a5058;color:#aeb5bd;border-radius:6px;padding:3px 10px;font:inherit;font-size:12px;cursor:pointer}
.lang button.on{background:#06AFCE;border-color:#06AFCE;color:#fff}
main{flex:1;padding:26px 36px;overflow:auto}
h1{font-size:21px;margin:0 0 10px;font-weight:600}
p{margin:0 0 12px;color:#3d444b}.small{font-size:12.5px;color:#6a727a}
footer{flex:none;background:#e6eaee;border-top:1px solid #d3d9df;padding:12px 24px;display:flex;justify-content:space-between;align-items:center;gap:10px}
footer .r{display:flex;gap:10px;margin-left:auto}
button.b{font:inherit;padding:7px 22px;border-radius:6px;border:1px solid #b9c1c9;background:#fff;color:#202326;cursor:pointer;min-width:104px}
button.b:hover{background:#f6f8fa}button.p{background:#06AFCE;border-color:#06AFCE;color:#fff;font-weight:600}button.p:hover{background:#0598b4}
button:disabled{opacity:.5;cursor:default}
a.l{color:#0a86a0;cursor:pointer;font-size:12.5px;text-decoration:underline}
.row{display:flex;gap:8px;margin:6px 0 16px}
input[type=text]{flex:1;font:inherit;padding:7px 10px;border:1px solid #b9c1c9;border-radius:6px;user-select:text}
label.c{display:flex;gap:9px;align-items:center;margin:7px 0;cursor:pointer}
input[type=checkbox]{width:17px;height:17px;accent-color:#06AFCE}
.bar{height:12px;background:#d9dfe5;border-radius:6px;overflow:hidden;margin:20px 0 10px}.bar i{display:block;height:100%;width:0;background:#06AFCE;transition:width .35s}
.ok{width:54px;height:54px;border-radius:50%;background:#06AFCE;color:#fff;font-size:32px;display:flex;align-items:center;justify-content:center;margin-bottom:14px}
.err{background:#fdeceb;border:1px solid #f2b8b4;color:#8a1f17;border-radius:6px;padding:10px 12px;margin:10px 0;user-select:text}
.note{background:#e3f6fa;border:1px solid #b5e5ee;border-radius:6px;padding:9px 12px;margin:0 0 14px;color:#0b5566}
.hide{display:none}
</style></head><body>
<header><img src="/logo.svg" alt="OpenTGA"><div class="lang"><button id="l-de">Deutsch</button><button id="l-ru">Русский</button></div></header>
<main id="main"></main>
<footer><a class="l" id="portable"></a><div class="r"><button class="b" id="bBack"></button><button class="b p" id="bNext"></button><button class="b" id="bCancel"></button></div></footer>
<script>
var T={de:{
title:"Willkommen bei OpenTGA",ver:"Version ",intro:"Dieser Assistent installiert OpenTGA, das CAD für Gebäudetechnik (TGA/MEP), auf Ihrem Computer. Es werden keine Administratorrechte benötigt.",
upd:"OpenTGA ist bereits installiert in %s. Es wird aktualisiert, Ihre Projekte und Einstellungen bleiben erhalten.",portable:"Ohne Installation starten",
next:"Weiter",back:"Zurück",cancel:"Abbrechen",install:"Installieren",finish:"Fertig",
h2:"Installationsort und Verknüpfungen",folder:"Zielordner",browse:"Durchsuchen…",desk:"Verknüpfung auf dem Desktop anlegen",start:"Verknüpfung im Startmenü anlegen",
keep:"Projekte werden getrennt vom Programm gespeichert und bleiben bei Updates und beim Entfernen erhalten. Updates holen Sie später direkt im Programm (Knopf unten links).",
h3:"OpenTGA wird installiert…",steps:{stop:"Laufendes OpenTGA wird beendet…",copy:"Programmdateien werden kopiert…",icon:"Symbol wird angelegt…",webview:"Microsoft WebView2 wird installiert (einmalig)…",shortcuts:"Verknüpfungen werden erstellt…",register:"Eintrag in Windows „Apps & Features“…"},
h4:"OpenTGA ist installiert",done:"Die Installation ist abgeschlossen.",launch:"OpenTGA jetzt starten",
h5:"Installation fehlgeschlagen",errhint:"Wählen Sie einen Ordner, in den Sie schreiben dürfen (zum Beispiel unter Ihrem Benutzerordner).",
bad:"Bitte einen vollständigen Ordnerpfad angeben, zum Beispiel C:\\Users\\Name\\OpenTGA"},
ru:{
title:"Добро пожаловать в OpenTGA",ver:"Версия ",intro:"Мастер установит OpenTGA, CAD для инженерных систем зданий (TGA/MEP), на ваш компьютер. Права администратора не нужны.",
upd:"OpenTGA уже установлена в %s. Программа будет обновлена, проекты и настройки сохранятся.",portable:"Запустить без установки",
next:"Далее",back:"Назад",cancel:"Отмена",install:"Установить",finish:"Готово",
h2:"Папка установки и ярлыки",folder:"Папка установки",browse:"Обзор…",desk:"Создать ярлык на рабочем столе",start:"Создать ярлык в меню «Пуск»",
keep:"Проекты хранятся отдельно от программы и сохраняются при обновлении и удалении. Обновления потом ставятся прямо в программе (кнопка внизу слева).",
h3:"Установка OpenTGA…",steps:{stop:"Закрываю запущенную OpenTGA…",copy:"Копирую файлы программы…",icon:"Создаю значок…",webview:"Устанавливаю Microsoft WebView2 (один раз)…",shortcuts:"Создаю ярлыки…",register:"Запись в «Приложения и возможности» Windows…"},
h4:"OpenTGA установлена",done:"Установка завершена.",launch:"Запустить OpenTGA сейчас",
h5:"Не удалось установить",errhint:"Выберите папку, в которую можно писать (например, в папке пользователя).",
bad:"Укажите полный путь к папке, например C:\\Users\\Имя\\OpenTGA"}};
var L=(navigator.language||"de").slice(0,2)==="ru"?"ru":"de",info={},step="welcome",prog={},pollT=null;
function $(i){return document.getElementById(i)}
function api(p,b){var o={headers:{"X-OpenTGA":"1","Content-Type":"application/json"}};if(b!==undefined){o.method="POST";o.body=JSON.stringify(b)}return fetch("/api/"+p,o).then(function(r){return r.json()})}
function esc(s){return String(s).replace(/[&<>"]/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]})}
function show(b,n,c,bk){$("bBack").style.visibility=bk?"visible":"hidden";$("bNext").textContent=n||"";$("bNext").style.display=n?"":"none";$("bCancel").textContent=c||"";$("bCancel").style.display=c?"":"none"}
function render(){var t=T[L];$("l-de").className=L==="de"?"on":"";$("l-ru").className=L==="ru"?"on":"";
$("bBack").textContent=t.back;$("portable").textContent=t.portable;$("portable").style.display=step==="welcome"?"":"none";var m=$("main");
if(step==="welcome"){m.innerHTML="<h1>"+t.title+"</h1><p>"+t.intro+"</p>"+(info.existing?'<div class="note">'+esc(t.upd.replace("%s",info.existing))+"</div>":"")+'<p class="small">'+t.ver+esc(info.version||"")+" · Schoenberger Technologies</p>";show(0,t.next,t.cancel,0)}
else if(step==="options"){var v=($("dir")||{}).value||info.existing||info.defaultDir||"",d=$("desk")?$("desk").checked:true,s=$("start")?$("start").checked:true;
m.innerHTML="<h1>"+t.h2+'</h1><p>'+t.folder+'</p><div class="row"><input type="text" id="dir" spellcheck="false"><button class="b" id="br" style="min-width:0">'+t.browse+'</button></div><label class="c"><input type="checkbox" id="desk"'+(d?" checked":"")+'>'+t.desk+'</label><label class="c"><input type="checkbox" id="start"'+(s?" checked":"")+'>'+t.start+'</label><p class="small" style="margin-top:16px">'+t.keep+'</p><div id="msg"></div>';
$("dir").value=v;$("br").onclick=function(){api("browse",{dir:$("dir").value}).then(function(r){if(r.dir)$("dir").value=r.dir})};show(0,t.install,t.cancel,1)}
else if(step==="progress"){m.innerHTML="<h1>"+t.h3+'</h1><div class="bar"><i id="pb"></i></div><p id="pt" class="small"></p>';show(0,"","",0);paint()}
else if(step==="done"){m.innerHTML='<div class="ok">✓</div><h1>'+t.h4+"</h1><p>"+t.done+'</p><label class="c"><input type="checkbox" id="go" checked>'+t.launch+"</label>";show(0,t.finish,"",0)}
else if(step==="error"){m.innerHTML="<h1>"+t.h5+'</h1><div class="err">'+esc(prog.err||"")+"</div><p>"+t.errhint+"</p>";show(0,"",t.cancel,1)}}
function paint(){if($("pb")){$("pb").style.width=(prog.pct||2)+"%";$("pt").textContent=(T[L].steps[prog.step]||"")}}
function poll(){api("progress").then(function(p){prog=p;if(p.state==="done"){step="done";render()}else if(p.state==="error"){step="error";render()}else{paint();pollT=setTimeout(poll,300)}})}
$("l-de").onclick=function(){L="de";render()};$("l-ru").onclick=function(){L="ru";render()};
$("portable").onclick=function(){api("portable",{}).then(function(){api("close",{})})};
$("bCancel").onclick=function(){api("close",{}).then(function(){window.close()})};
$("bBack").onclick=function(){step=step==="options"?"welcome":"options";render()};
$("bNext").onclick=function(){
 if(step==="welcome"){step="options";render()}
 else if(step==="options"){var dir=$("dir").value.trim();if(!/^[A-Za-z]:[\\\/]/.test(dir)&&dir.indexOf("\\\\")!==0){$("msg").innerHTML='<div class="err">'+T[L].bad+"</div>";return}
  api("install",{dir:dir,desktop:$("desk").checked,startMenu:$("start").checked}).then(function(){step="progress";prog={};render();poll()})}
 else if(step==="done"){var go=$("go").checked;(go?api("launch",{}):Promise.resolve()).then(function(){return api("close",{})}).then(function(){window.close()})}};
setInterval(function(){api("ping")},4000);api("ping");
api("info").then(function(i){info=i;render()});render();
</script></body></html>`
