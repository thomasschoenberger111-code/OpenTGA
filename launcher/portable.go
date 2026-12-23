package main

import (
	"bytes"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"sync"
	"time"
)

// Portable build (one OpenTGA.exe in any folder, no installation): everything is kept next to the program.
//
//	OpenTGA.exe
//	OpenTGA-Daten\   settings, autosave (speicher\*.json), engine cache, downloaded updates
//	Projekte\        everything saved or exported in the program
//
// The page keeps its state in localStorage; in the portable build that state is mirrored to plain files, so it does not
// depend on the computer, the port or the browser engine.

var portable = "" // "1" is set when building OpenTGA.exe

// The same OpenTGA.exe also updates an installed OpenTGA; next to the marker file of the setup it behaves as installed.
func isPortable() bool { return portable == "1" && !installedHere() }

var portablePorts = func() (p []int) {
	for i := 47641; i <= 47660; i++ {
		p = append(p, i)
	}
	return
}()

func portableRoot() string {
	if d := os.Getenv("OPENTGA_ROOT"); d != "" { // tests
		return d
	}
	return selfDir()
}

func canWrite(dir string) bool {
	if os.MkdirAll(dir, 0o755) != nil {
		return false
	}
	f := filepath.Join(dir, "test.tmp")
	if os.WriteFile(f, []byte("x"), 0o644) != nil {
		return false
	}
	_ = os.Remove(f)
	return true
}

// identity tells a second start from the same folder apart from an installed OpenTGA or one on another stick.
func identity(dir string) string {
	if !isPortable() {
		return "OpenTGA"
	}
	h := sha256.Sum256([]byte(strings.ToLower(filepath.Clean(dir))))
	return "OpenTGA-" + hex.EncodeToString(h[:6])
}

// writeSafe writes a new file first and then replaces the old one: a pulled-out stick does not leave half a file.
func writeSafe(path string, b []byte) error {
	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		return err
	}
	f, err := os.Create(path + ".neu")
	if err != nil {
		return err
	}
	_, err = f.Write(b)
	if e := f.Sync(); err == nil {
		err = e
	}
	if e := f.Close(); err == nil {
		err = e
	}
	if err != nil {
		return err
	}
	return os.Rename(path+".neu", path)
}

var reKey = regexp.MustCompile(`^otga_[a-z0-9_]{1,40}$`)
var storeMu sync.Mutex

func storeDir(dir string) string { return filepath.Join(dir, "speicher") }

func loadStore(dir string) map[string]string {
	m := map[string]string{}
	files, _ := filepath.Glob(filepath.Join(storeDir(dir), "otga_*.json"))
	for _, f := range files {
		k := strings.TrimSuffix(filepath.Base(f), ".json")
		if b, err := os.ReadFile(f); err == nil && reKey.MatchString(k) {
			m[k] = string(b)
		}
	}
	return m
}

func saveStore(dir, k, v string) error {
	if !reKey.MatchString(k) {
		return errors.New("bad key")
	}
	storeMu.Lock()
	defer storeMu.Unlock()
	return writeSafe(filepath.Join(storeDir(dir), k+".json"), []byte(v))
}

var reBad = regexp.MustCompile(`[\\/:*?"<>|\x00-\x1f]+`)

// saveExport puts a saved file into Projekte. An existing file with other content is moved to "Alte Versionen" first.
func saveExport(root, name string, b []byte) (string, error) {
	name = strings.Trim(reBad.ReplaceAllString(name, "_"), " .")
	if name == "" {
		return "", errors.New("no name")
	}
	p := filepath.Join(root, "Projekte", name)
	if old, err := os.ReadFile(p); err == nil && !bytes.Equal(old, b) {
		ext := filepath.Ext(name)
		if strings.HasSuffix(name, ".opentga.json") {
			ext = ".opentga.json"
		}
		keep := filepath.Join(root, "Projekte", "Alte Versionen", strings.TrimSuffix(name, ext)+" "+time.Now().Format("2006-01-02 15-04-05.000")+ext)
		if err := writeSafe(keep, old); err != nil {
			return "", err
		}
	}
	return filepath.Join("Projekte", name), writeSafe(p, b)
}

// portablePage prepares the program page: state from the files first, then every change goes back to the files.
func portablePage(html []byte, dir string) []byte {
	st, _ := json.Marshal(loadStore(dir)) // json.Marshal escapes < and >, so the text cannot end the script
	js := "<script>(function(){var S=" + string(st) + portableJS + "})();</script>"
	html = bytes.Replace(html, []byte("<head>"), append([]byte("<head>"), js...), 1)
	// the web font must not hold up the start on a computer without internet
	return bytes.Replace(html, []byte(`&display=swap" rel="stylesheet">`), []byte(`&display=swap" rel="stylesheet" media="print" onload="this.media='all'">`), 1)
}

const portableJS = `;var L=window.localStorage,H={'X-OpenTGA':'1','Content-Type':'application/json'},ru=function(){return (L.getItem('otga_lang')||navigator.language||'de').slice(0,2)==='ru'};
var set=Storage.prototype.setItem,q={},busy=false;
if(Object.keys(S).length){for(var i=L.length-1;i>=0;i--){var k=L.key(i);if(k&&k.indexOf('otga_')===0&&!(k in S))L.removeItem(k)}for(var k2 in S)try{set.call(L,k2,S[k2])}catch(e){}}
function note(t,bad){var d=document.createElement('div');d.textContent=t;d.style.cssText='position:fixed;left:50%;bottom:104px;transform:translateX(-50%);z-index:2147483001;padding:9px 16px;border-radius:9px;color:#fff;font:14px system-ui,sans-serif;background:'+(bad?'#b3261e':'#14161c');document.body.appendChild(d);setTimeout(function(){d.remove()},bad?9000:4000)}
function go(){if(busy)return;var k=Object.keys(q)[0];if(!k)return;var v=q[k];delete q[k];busy=true;fetch('/__otga/api/store',{method:'POST',headers:H,body:JSON.stringify({key:k,value:v})}).then(function(r){if(!r.ok)throw 0}).catch(function(){note(ru()?'Не удалось сохранить на диск. Проверьте, что флешка или SSD подключены.':'Speichern auf den Datenträger fehlgeschlagen. Ist der Stick oder die SSD angeschlossen?',true)}).then(function(){busy=false;go()})}
Storage.prototype.setItem=function(k,v){v=String(v);var same=this===L&&L.getItem(k)===v;try{set.call(this,k,v)}catch(e){if(this!==L||String(k).indexOf('otga_')!==0)throw e}if(this===L&&String(k).indexOf('otga_')===0&&!same){q[k]=v;go()}};
var click=HTMLAnchorElement.prototype.click;
HTMLAnchorElement.prototype.click=function(){var a=this;if(!a.download||a.href.indexOf('blob:')!==0)return click.call(a);
fetch(a.href).then(function(r){return r.blob()}).then(function(b){return new Promise(function(ok){var f=new FileReader();f.onload=function(){ok(String(f.result).split(',')[1]||'')};f.readAsDataURL(b)})}).then(function(d){return fetch('/__otga/api/export',{method:'POST',headers:H,body:JSON.stringify({name:a.download,data:d})})}).then(function(r){return r.json().then(function(j){if(!r.ok)throw new Error(j.error);note((ru()?'Сохранено: ':'Gespeichert: ')+j.path)})}).catch(function(e){note((ru()?'Файл не сохранён: ':'Datei nicht gespeichert: ')+(e.message||e),true)})};
`

func (s *Server) portableAPI(mux *http.ServeMux, api func(bool, func(*http.Request) (any, int)) http.HandlerFunc) {
	mux.HandleFunc("/__otga/api/store", api(true, func(r *http.Request) (any, int) {
		var in struct{ Key, Value string }
		if err := json.NewDecoder(io.LimitReader(r.Body, 256<<20)).Decode(&in); err != nil {
			return map[string]string{"error": err.Error()}, 400
		}
		if err := saveStore(s.dir, in.Key, in.Value); err != nil {
			return map[string]string{"error": err.Error()}, 500
		}
		return map[string]bool{"ok": true}, 200
	}))
	mux.HandleFunc("/__otga/api/export", api(true, func(r *http.Request) (any, int) {
		var in struct{ Name, Data string }
		if err := json.NewDecoder(io.LimitReader(r.Body, 512<<20)).Decode(&in); err != nil {
			return map[string]string{"error": err.Error()}, 400
		}
		b, err := base64.StdEncoding.DecodeString(in.Data)
		if err != nil {
			return map[string]string{"error": err.Error()}, 400
		}
		p, err := saveExport(portableRoot(), in.Name, b)
		if err != nil {
			return map[string]string{"error": err.Error()}, 500
		}
		return map[string]string{"path": p}, 200
	}))
}
