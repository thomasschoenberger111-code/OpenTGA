package main

import (
	"encoding/base64"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

// A fake GitHub with two versions of OpenTGA.html on a branch.
type fakeGH struct {
	html, commit, msg, date string
	private                 bool
	hits                    []string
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
