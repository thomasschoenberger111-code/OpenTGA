package main

import (
	"bytes"
	"compress/gzip"
	"crypto/sha256"
	"crypto/tls"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"testing"
	"time"
)

// A fake GitHub with two versions of OpenTGA.html on a branch.
type fakeGH struct {
	html, commit, msg, date string
	private                 bool
	hits                    []string
	shell                   string
	exe                     []byte
}

func (f *fakeGH) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	f.hits = append(f.hits, r.URL.Path)
	if f.private && r.Header.Get("Authorization") != "Bearer good" {
		http.NotFound(w, r)
		return
	}
	switch {
	case strings.HasSuffix(r.URL.Path, "/commits"):
		if r.URL.Query().Get("path") != "OpenTGA.html" || r.URL.Query().Get("sha") != "dds-analogs" {
			http.Error(w, "bad query", 400)
			return
		}
		_ = json.NewEncoder(w).Encode([]map[string]any{{"sha": f.commit, "commit": map[string]any{"message": f.msg, "committer": map[string]any{"date": f.date}}}})
	case strings.HasSuffix(r.URL.Path, "/contents/OpenTGA.html"):
		if r.URL.Query().Get("ref") != f.commit {
			http.Error(w, "wrong ref", 404)
			return
		}
		if strings.Contains(r.Header.Get("Accept"), "raw") {
			_, _ = io.WriteString(w, f.html)
			return
		}
		_ = json.NewEncoder(w).Encode(map[string]any{"sha": blobSHA([]byte(f.html)), "content": base64.StdEncoding.EncodeToString([]byte(f.html))})
	case strings.HasSuffix(r.URL.Path, "/contents/update/shell.json") && f.shell != "":
		_, _ = io.WriteString(w, f.shell)
	case strings.HasSuffix(r.URL.Path, "/contents/update/OpenTGA.exe.gz"):
		g := gzip.NewWriter(w)
		_, _ = g.Write(f.exe)
		_ = g.Close()
	default:
		http.NotFound(w, r)
	}
}

func appHTML(tag string) string {
	return "<!doctype html><html><head><title>OpenTGA</title></head><body>" + tag + strings.Repeat("x", 120000) + "</body></html>"
}

func setup(t *testing.T, gh *fakeGH) (*Server, string, func()) {
	t.Helper()
	ts := httptest.NewServer(gh)
	apiBase = ts.URL
	dir := t.TempDir()
	cfg := &Config{Repo: "o/r", Branch: "dds-analogs"}
	bundledCommit, buildTime = "c0", ""
	srv := newServer(dir, cfg, []byte(appHTML("v0")))
	return srv, dir, ts.Close
}

func do(h http.Handler, method, path string, hdr map[string]string, body string) *httptest.ResponseRecorder {
	req := httptest.NewRequest(method, "http://127.0.0.1:47631"+path, strings.NewReader(body))
	for k, v := range hdr {
		req.Header.Set(k, v)
	}
	w := httptest.NewRecorder()
	h.ServeHTTP(w, req)
	return w
}

var api = map[string]string{"X-OpenTGA": "1"}

func TestBlobShaMatchesGit(t *testing.T) {
	if got := blobSHA([]byte("hello\n")); got != "ce013625030ba8dba906f756967f9e9ca394464a" { // git hash-object of "hello\n"
		t.Fatal(got)
	}
}

func TestUpdateCycle(t *testing.T) {
	gh := &fakeGH{html: appHTML("v1"), commit: "c1", msg: "Neu: Fix", date: "2026-12-23T10:00:00Z"}
	srv, dir, done := setup(t, gh)
	defer done()
	h := srv.handler()

	// the program starts with the built-in version, with the button injected
	page := do(h, "GET", "/", nil, "").Body.String()
	if !strings.Contains(page, "v0") || !strings.Contains(page, "otga-upd") || !strings.Contains(page, "</script></body>") {
		t.Fatal("start page wrong")
	}
	// check finds the new commit
	st := do(h, "POST", "/__otga/api/check", api, "").Body.String()
	if !strings.Contains(st, `"commit":"c1"`) || !strings.Contains(st, "Neu: Fix") {
		t.Fatal(st)
	}
	// apply
	if w := do(h, "POST", "/__otga/api/apply", api, ""); w.Code != 200 {
		t.Fatal(w.Body.String())
	}
	if p := do(h, "GET", "/", nil, "").Body.String(); !strings.Contains(p, "v1") || strings.Contains(p, "v0") {
		t.Fatal("new version not served")
	}
	// next start: the downloaded file is chosen; previous version is kept
	if c := chooseApp(dir, []byte(appHTML("v0")), "c0", ""); c.Source != "update" || c.Commit != "c1" {
		t.Fatal("not chosen", c.Source)
	}
	gh.html, gh.commit = appHTML("v2"), "c2"
	do(h, "POST", "/__otga/api/check", api, "")
	do(h, "POST", "/__otga/api/apply", api, "")
	if b, _ := os.ReadFile(filepath.Join(dir, "app", "OpenTGA.prev.html")); !strings.Contains(string(b), "v1") {
		t.Fatal("previous version not kept")
	}
	// nothing new -> no update offered
	if st := do(h, "POST", "/__otga/api/check", api, "").Body.String(); !strings.Contains(st, `"available":null`) {
		t.Fatal(st)
	}
	// way back
	do(h, "POST", "/__otga/api/rollback", api, "")
	if p := do(h, "GET", "/", nil, "").Body.String(); !strings.Contains(p, "v0") {
		t.Fatal("rollback failed")
	}
}

func TestDamagedAndOlderDownloads(t *testing.T) {
	gh := &fakeGH{html: appHTML("v1"), commit: "c1", date: "2026-12-23T10:00:00Z"}
	srv, dir, done := setup(t, gh)
	defer done()
	h := srv.handler()
	do(h, "POST", "/__otga/api/check", api, "")
	do(h, "POST", "/__otga/api/apply", api, "")
	// a newer program (built after the download) beats the old download
	if c := chooseApp(dir, []byte(appHTML("v9")), "c9", "2026-12-24T00:00:00Z"); c.Source != "bundled" {
		t.Fatal("newer build must win")
	}
	// damaged file -> built-in version
	f := filepath.Join(dir, "app", "OpenTGA.html")
	b, _ := os.ReadFile(f)
	_ = os.WriteFile(f, append(b, "broken"...), 0o644)
	if c := chooseApp(dir, []byte(appHTML("v0")), "c0", ""); c.Source != "bundled" {
		t.Fatal("damaged file must be ignored")
	}
}

func TestBadDownloadIsRejected(t *testing.T) {
	gh := &fakeGH{html: "<html>too small</html>", commit: "c1"}
	srv, dir, done := setup(t, gh)
	defer done()
	h := srv.handler()
	do(h, "POST", "/__otga/api/check", api, "")
	if w := do(h, "POST", "/__otga/api/apply", api, ""); w.Code != 500 {
		t.Fatal("must fail")
	}
	if fileExists(filepath.Join(dir, "app", "OpenTGA.html")) {
		t.Fatal("bad file stored")
	}
	gh.html = appHTML("x") // checksum from the server does not match what is delivered
	gh2 := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if strings.Contains(r.Header.Get("Accept"), "raw") {
			_, _ = io.WriteString(w, appHTML("tampered"))
			return
		}
		gh.ServeHTTP(w, r)
	}))
	defer gh2.Close()
	apiBase = gh2.URL
	_, _, err := srv.updater().Download(&Remote{Commit: "c1"})
	if err == nil || !strings.Contains(err.Error(), "Prüfsumme") {
		t.Fatal("tampered download accepted:", err)
	}
}

func TestPrivateRepoNeedsToken(t *testing.T) {
	gh := &fakeGH{html: appHTML("v1"), commit: "c1", private: true}
	srv, _, done := setup(t, gh)
	defer done()
	h := srv.handler()
	if st := do(h, "POST", "/__otga/api/check", api, "").Body.String(); !strings.Contains(st, "Token") {
		t.Fatal("hint missing:", st)
	}
	do(h, "POST", "/__otga/api/token", api, `{"token":"good"}`)
	st := do(h, "GET", "/__otga/api/status", api, "").Body.String()
	if !strings.Contains(st, `"hasToken":true`) || !strings.Contains(st, `"commit":"c1"`) || strings.Contains(st, "good") {
		t.Fatal(st)
	}
	if b, _ := os.ReadFile(filepath.Join(srv.dir, "config.json")); strings.Contains(string(b), "good") && !strings.Contains(string(b), base64.StdEncoding.EncodeToString([]byte("good"))) {
		t.Fatal("token stored in the clear")
	}
}

func TestLocalApiIsProtected(t *testing.T) {
	srv, _, done := setup(t, &fakeGH{commit: "c1"})
	defer done()
	h := srv.handler()
	for name, c := range map[string]int{
		"no header":      do(h, "POST", "/__otga/api/check", nil, "").Code,
		"foreign origin": do(h, "POST", "/__otga/api/check", map[string]string{"X-OpenTGA": "1", "Origin": "http://evil.example"}, "").Code,
		"GET on POST":    do(h, "GET", "/__otga/api/check", api, "").Code,
		"POST on GET":    do(h, "POST", "/__otga/api/status", api, "").Code,
	} {
		if c != 403 {
			t.Errorf("%s: %d", name, c)
		}
	}
	req := httptest.NewRequest("GET", "http://evil.example:47631/", nil) // DNS rebinding
	w := httptest.NewRecorder()
	h.ServeHTTP(w, req)
	if w.Code != 403 {
		t.Error("foreign host accepted")
	}
	if w := do(h, "GET", "/__otga/api/status", api, ""); w.Code != 200 {
		t.Error("status not reachable")
	}
	if w := do(h, "GET", "/__otga/ping", nil, ""); w.Body.String() != "OpenTGA" {
		t.Error("ping")
	}
}

func TestInjectWithoutBodyTag(t *testing.T) {
	if out := string(inject([]byte("<html>no body end"))); !strings.HasSuffix(out, "</script>") {
		t.Fatal(out)
	}
}

func TestSummarize(t *testing.T) {
	got := summarize("Titel\n\nText\n\nCo-Authored-By: X <x@y>\nClaude-Session: https://z\n")
	if got != "Titel\n\nText" {
		t.Fatalf("%q", got)
	}
	if len([]rune(summarize(strings.Repeat("ä", 2000)))) > 901 {
		t.Fatal("not shortened")
	}
}

func TestSetupInstallFlow(t *testing.T) {
	s := newSetup()
	s.port = 1
	ts := httptest.NewServer(s.handler())
	defer ts.Close()
	u, _ := url.Parse(ts.URL)
	s.port, _ = strconv.Atoi(u.Port())
	do := func(method, path, body string, hdr bool) (int, string) {
		req, _ := http.NewRequest(method, ts.URL+path, strings.NewReader(body))
		if hdr {
			req.Header.Set("X-OpenTGA", "1")
		}
		r, err := http.DefaultClient.Do(req)
		if err != nil {
			t.Fatal(err)
		}
		defer r.Body.Close()
		b, _ := io.ReadAll(r.Body)
		return r.StatusCode, string(b)
	}
	if c, b := do("GET", "/", "", false); c != 200 || !strings.Contains(b, "OpenTGA") {
		t.Fatal("page", c)
	}
	if c, _ := do("GET", "/logo.svg", "", false); c != 200 {
		t.Fatal("logo")
	}
	if c, _ := do("GET", "/api/info", "", false); c != 403 {
		t.Fatal("api without header must be refused, got", c)
	}
	if c, _ := do("POST", "/api/install", `{"dir":"relative/x"}`, true); c != 200 {
		t.Fatal("start")
	}
	deadline := time.Now().Add(5 * time.Second)
	for time.Now().Before(deadline) {
		if _, b := do("GET", "/api/progress", "", true); strings.Contains(b, `"error"`) {
			break
		}
		time.Sleep(50 * time.Millisecond)
	}
	if _, b := do("GET", "/api/progress", "", true); !strings.Contains(b, `"state":"error"`) {
		t.Fatalf("relative folder must fail: %s", b)
	}
	dir := filepath.Join(t.TempDir(), "Pfad mit Leerzeichen", "OpenTGA")
	body, _ := json.Marshal(setupReq{Dir: dir, Desktop: true, StartMenu: true})
	if c, _ := do("POST", "/api/install", string(body), true); c != 200 {
		t.Fatal("start 2")
	}
	for time.Now().Before(deadline.Add(5 * time.Second)) {
		if _, b := do("GET", "/api/progress", "", true); strings.Contains(b, `"state":"done"`) {
			break
		}
		time.Sleep(50 * time.Millisecond)
	}
	if _, b := do("GET", "/api/progress", "", true); !strings.Contains(b, `"state":"done"`) {
		t.Fatalf("not done: %s", b)
	}
	self, _ := os.ReadFile(s.self)
	got, err := os.ReadFile(filepath.Join(dir, "OpenTGA.exe"))
	if err != nil || len(got) != len(self) {
		t.Fatal("program file not copied", err)
	}
	for _, f := range []string{"OpenTGA.ico", markerName} {
		if !fileExists(filepath.Join(dir, f)) {
			t.Fatal("missing", f)
		}
	}
	// installing again over the same folder (update) works
	if c, _ := do("POST", "/api/install", string(body), true); c != 200 {
		t.Fatal("update start")
	}
	time.Sleep(300 * time.Millisecond)
	end := time.Now().Add(3 * time.Second)
	for time.Now().Before(end) {
		if _, b := do("GET", "/api/progress", "", true); strings.Contains(b, `"state":"done"`) {
			break
		}
		time.Sleep(50 * time.Millisecond)
	}
	if _, b := do("GET", "/api/progress", "", true); !strings.Contains(b, `"state":"done"`) {
		t.Fatalf("update not done: %s", b)
	}
	if fileExists(filepath.Join(dir, "OpenTGA.exe.old")) || fileExists(filepath.Join(dir, "OpenTGA.exe.new")) {
		t.Fatal("leftover temp files")
	}
}

func TestPortableStoreAndExport(t *testing.T) {
	portable = "1"
	defer func() { portable = "" }()
	root := filepath.Join(t.TempDir(), "Stick Ü тест")
	t.Setenv("OPENTGA_ROOT", root)
	t.Setenv("OPENTGA_DATA", "")
	dir := dataDir()
	if dir != filepath.Join(root, "OpenTGA-Daten") {
		t.Fatal(dir)
	}
	if err := saveStore(dir, "otga_project", `{"name":"</script><b>"}`); err != nil {
		t.Fatal(err)
	}
	for _, k := range []string{"../x", "otga_../a", "other", ""} {
		if saveStore(dir, k, "x") == nil {
			t.Fatal("bad key accepted:", k)
		}
	}
	p := string(portablePage([]byte("<html><head></head><body></body></html>"), dir))
	if strings.Count(p, "</script>") != 1 || !strings.Contains(p, "otga_project") {
		t.Fatal("state not embedded safely")
	}
	for i := 0; i < 2; i++ {
		if _, err := saveExport(root, `..\Haus: "A"/x.opentga.json`, []byte{byte(i)}); err != nil {
			t.Fatal(err)
		}
	}
	f, _ := filepath.Glob(filepath.Join(root, "Projekte", "*.json"))
	o, _ := filepath.Glob(filepath.Join(root, "Projekte", "Alte Versionen", "*.json"))
	if len(f) != 1 || len(o) != 1 {
		t.Fatal("files", f, o)
	}
	if identity("/a") == identity("/b") || identity("/a") == "OpenTGA" {
		t.Fatal("identity")
	}
}

func TestHandLink(t *testing.T) {
	h := newHandHub()
	c := make(chan []byte, 2)
	h.subs[c] = true
	dir := t.TempDir()
	urls, err := h.start(dir)
	if err != nil {
		t.Skip("no network here:", err)
	}
	defer h.stop()
	cl := &http.Client{Timeout: 5 * time.Second, Transport: &http.Transport{TLSClientConfig: &tls.Config{InsecureSkipVerify: true}}}
	do := func(method, u, body string, hdr bool) int {
		rq, _ := http.NewRequest(method, u, strings.NewReader(body))
		if hdr {
			rq.Header.Set("X-OpenTGA", "1")
		}
		r, err := cl.Do(rq)
		if err != nil {
			t.Fatal(err)
		}
		r.Body.Close()
		return r.StatusCode
	}
	p := strings.TrimSuffix(strings.Repeat("[0.5,0.5],", 21), ",")
	good := `{"t":1,"h":[[` + p + `]]}`
	base := urls[0][:strings.LastIndex(strings.TrimSuffix(urls[0], "/"), "/")+1]
	for _, x := range []struct {
		m, u, b string
		h       bool
		want    int
	}{{"GET", urls[0], "", false, 200}, {"POST", urls[0] + "data", good, true, 204}, {"POST", urls[0] + "data", good, false, 403}, {"POST", urls[0] + "data", `{"h":[[[1,2]]]}`, true, 400},
		{"POST", urls[0] + "data", `{"h":"x"}`, true, 400}, {"POST", urls[0] + "data", `{"s":"load"}`, true, 204}, {"POST", urls[0] + "data", `{"s":"<b>"}`, true, 400}, {"GET", base, "", false, 404}, {"GET", base + "wrong/", "", false, 404}, {"GET", base + "__otga/api/status", "", true, 404}, {"GET", urls[0] + "../launcher.log", "", false, 404}, {"GET", urls[0] + "hands.js", "", false, 200}} {
		if got := do(x.m, x.u, x.b, x.h); got != x.want {
			t.Errorf("%s %s: %d, want %d", x.m, x.u, got, x.want)
		}
	}
	h.stop() // closed and opened again: the phone finds the same address
	if again, err := h.start(dir); err != nil || again[0] != urls[0] {
		t.Fatal("address changed", err, urls, again)
	}
	if len(c) != 2 {
		t.Fatal("messages", len(c))
	}
}

func TestProgramUpdatesItself(t *testing.T) {
	exeNew := append([]byte("MZ"), bytes.Repeat([]byte("n"), 1<<20)...)
	sum := sha256.Sum256(exeNew)
	man := func(v, h string) string {
		return fmt.Sprintf(`{"version":%q,"sha256":%q,"size":%d,"notes":"Neu"}`, v, h, len(exeNew))
	}
	gh := &fakeGH{html: appHTML("v0"), commit: "c0", exe: exeNew, shell: man("9.0.0", strings.Repeat("0", 64))}
	srv, _, done := setup(t, gh)
	defer done()
	exe := filepath.Join(t.TempDir(), "OpenTGA.exe")
	_ = os.WriteFile(exe, []byte("old"), 0o755)
	started := make(chan string, 1)
	keepE, keepR := exePath, restart
	exePath, restart = func() (string, error) { return exe, nil }, func(p string) { started <- p }
	defer func() { exePath, restart = keepE, keepR }()
	h := srv.handler()
	read := func(p string) string { b, _ := os.ReadFile(p); return string(b) }

	// wrong checksum: refused, the old program stays
	do(h, "POST", "/__otga/api/check", api, "")
	if w := do(h, "POST", "/__otga/api/apply", api, ""); w.Code != 500 || read(exe) != "old" {
		t.Fatal("damaged download accepted", w.Code)
	}
	// same or older version: nothing offered
	gh.shell = man(shellVersion, hex.EncodeToString(sum[:]))
	if st := do(h, "POST", "/__otga/api/check", api, "").Body.String(); !strings.Contains(st, `"newShell":null`) {
		t.Fatal(st)
	}
	gh.shell = man("9.0.0", hex.EncodeToString(sum[:]))
	if st := do(h, "POST", "/__otga/api/check", api, "").Body.String(); !strings.Contains(st, `"version":"9.0.0"`) {
		t.Fatal(st)
	}
	if w := do(h, "POST", "/__otga/api/apply", api, ""); w.Code != 200 || !strings.Contains(w.Body.String(), `"restarting":true`) {
		t.Fatal(w.Body.String())
	}
	if read(exe) != string(exeNew) || read(oldExe(exe)) != "old" {
		t.Fatal("not exchanged")
	}
	select {
	case p := <-started:
		if p != exe {
			t.Fatal(p)
		}
	case <-time.After(5 * time.Second):
		t.Fatal("no restart")
	}
	for _, x := range [][2]string{{"1.10.0", "1.9.9"}, {"2.0", "1.9.9"}, {"1.6.1", "1.6.0"}} {
		if !newer(x[0], x[1]) || newer(x[1], x[0]) || newer(x[0], x[0]) {
			t.Fatal(x)
		}
	}
}

func TestSimulatorPage(t *testing.T) {
	p := simPage()
	if len(p) < 1<<20 || !bytes.Contains(p, []byte("Симулятор пожара")) || !bytes.Contains(p, []byte(`id="worker-src"`)) || !bytes.Contains(p, []byte(`id="ifc-wasm"`)) {
		t.Fatalf("simulator page is incomplete: %d bytes", len(p))
	}
	dir := t.TempDir()
	s := newServer(dir, &Config{}, []byte("<html><head></head><body></body></html>"))
	h := s.handler()
	get := func(path, host string) *httptest.ResponseRecorder {
		r := httptest.NewRequest("GET", path, nil)
		r.Host = host
		w := httptest.NewRecorder()
		h.ServeHTTP(w, r)
		return w
	}
	if w := get("/sim/", "127.0.0.1:47631"); w.Code != 200 || !strings.Contains(w.Body.String(), "/__otga/update") {
		t.Fatalf("simulator not served: %d", w.Code)
	}
	if w := get("/sim", "127.0.0.1:47631"); w.Code != 302 {
		t.Fatalf("no redirect: %d", w.Code)
	}
	if w := get("/sim/", "evil.example"); w.Code != 403 {
		t.Fatalf("foreign host allowed: %d", w.Code)
	}
}
