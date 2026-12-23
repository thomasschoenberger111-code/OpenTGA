package main

import (
	_ "embed"
	"encoding/json"
	"fmt"
	"io"
	"log"
	"net"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"sync"
	"time"
)

//go:embed assets/logo_dunkel.svg
var logoSVG []byte

const markerName = "OpenTGA.installed"

// The same OpenTGA.exe is the setup program and the installed program: outside an install folder it opens the
// setup wizard, inside one (marker file next to it) it starts OpenTGA.

func selfDir() string {
	p, err := os.Executable()
	if err != nil {
		return ""
	}
	return filepath.Dir(p)
}

func installedHere() bool { return fileExists(filepath.Join(selfDir(), markerName)) }

type setupReq struct {
	Dir       string `json:"dir"`
	Desktop   bool   `json:"desktop"`
	StartMenu bool   `json:"startMenu"`
}

type setupProg struct {
	State string `json:"state"` // idle, running, done, error
	Pct   int    `json:"pct"`
	Step  string `json:"step"` // stop, copy, icon, shortcuts, register
	Err   string `json:"err,omitempty"`
	Dir   string `json:"dir,omitempty"`
}

type setupSrv struct {
	mu       sync.Mutex
	prog     setupProg
	lastPing time.Time
	pinged   bool
	quit     chan struct{}
	once     sync.Once
	self     string
	port     int
}

func newSetup() *setupSrv {
	self, _ := os.Executable()
	return &setupSrv{prog: setupProg{State: "idle"}, quit: make(chan struct{}), self: self}
}

func (s *setupSrv) setProg(pct int, step string) {
	s.mu.Lock()
	s.prog.State, s.prog.Pct, s.prog.Step = "running", pct, step
	s.mu.Unlock()
}

func (s *setupSrv) fail(err error) {
	log.Println("setup:", err)
	s.mu.Lock()
	s.prog.State, s.prog.Err = "error", err.Error()
	s.mu.Unlock()
}

func copyFileAtomic(src, dst string) error {
	b, err := os.ReadFile(src)
	if err != nil {
		return err
	}
	tmp := dst + ".new"
	if err := os.WriteFile(tmp, b, 0o755); err != nil {
		return err
	}
	var last error
	for i := 0; i < 8; i++ { // a program that was just closed may need a moment to release its file
		_ = os.Remove(dst + ".old")
		if err := os.Rename(dst, dst+".old"); err != nil && fileExists(dst) {
			last = err
			time.Sleep(400 * time.Millisecond)
			continue
		}
		if last = os.Rename(tmp, dst); last == nil {
			_ = os.Remove(dst + ".old")
			return nil
		}
		time.Sleep(400 * time.Millisecond)
	}
	_ = os.Remove(tmp)
	return last
}

func (s *setupSrv) run(o setupReq) {
	dir := filepath.Clean(strings.TrimSpace(o.Dir))
	if dir == "." || !filepath.IsAbs(dir) {
		s.fail(fmt.Errorf("bad folder: %q", o.Dir))
		return
	}
	s.setProg(5, "stop")
	stopRunning()
	if err := os.MkdirAll(dir, 0o755); err != nil {
		s.fail(err)
		return
	}
	s.setProg(25, "copy")
	if err := copyFileAtomic(s.self, filepath.Join(dir, "OpenTGA.exe")); err != nil {
		s.fail(err)
		return
	}
	s.setProg(55, "icon")
	if err := os.WriteFile(filepath.Join(dir, "OpenTGA.ico"), iconICO, 0o644); err != nil {
		s.fail(err)
		return
	}
	if err := os.WriteFile(filepath.Join(dir, markerName), []byte(shellVersion+"\n"), 0o644); err != nil {
		s.fail(err)
		return
	}
	if !webview2Installed() {
		s.setProg(62, "webview")
		if err := installWebView2(); err != nil {
			log.Println("WebView2:", err) // not fatal here: the program offers it again at the first start
		}
	}
	s.setProg(75, "shortcuts")
	if err := makeShortcuts(dir, o.Desktop, o.StartMenu); err != nil {
		log.Println("shortcuts:", err) // not fatal: the program is installed
	}
	s.setProg(90, "register")
	if err := registerUninstall(dir); err != nil {
		log.Println("register:", err)
	}
	s.mu.Lock()
	s.prog = setupProg{State: "done", Pct: 100, Dir: dir}
	s.mu.Unlock()
}

func (s *setupSrv) hostOK(r *http.Request) bool {
	h := r.Host
	if i := strings.LastIndex(h, ":"); i >= 0 {
		h = h[:i]
	}
	if h != "127.0.0.1" && h != "localhost" {
		return false
	}
	if o := r.Header.Get("Origin"); o != "" && o != fmt.Sprintf("http://127.0.0.1:%d", s.port) && o != fmt.Sprintf("http://localhost:%d", s.port) {
		return false
	}
	return true
}

func (s *setupSrv) handler() http.Handler {
	mux := http.NewServeMux()
	page := func(ct string, body []byte) http.HandlerFunc {
		return func(w http.ResponseWriter, r *http.Request) {
			if !s.hostOK(r) {
				http.Error(w, "forbidden", 403)
				return
			}
			w.Header().Set("Content-Type", ct)
			w.Header().Set("Cache-Control", "no-store")
			_, _ = w.Write(body)
		}
	}
	mux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/" {
			http.NotFound(w, r)
			return
		}
		page("text/html; charset=utf-8", []byte(setupPage))(w, r)
	})
	mux.HandleFunc("/logo.svg", page("image/svg+xml", logoSVG))
	mux.HandleFunc("/favicon.ico", page("image/x-icon", iconICO))
	api := func(post bool, f func(r *http.Request) (any, int)) http.HandlerFunc {
		return func(w http.ResponseWriter, r *http.Request) {
			if !s.hostOK(r) || r.Header.Get("X-OpenTGA") != "1" || (post && r.Method != "POST") || (!post && r.Method != "GET") {
				http.Error(w, "forbidden", 403)
				return
			}
			v, code := f(r)
			w.Header().Set("Content-Type", "application/json; charset=utf-8")
			w.Header().Set("Cache-Control", "no-store")
			w.WriteHeader(code)
			_ = json.NewEncoder(w).Encode(v)
		}
	}
	mux.HandleFunc("/api/ping", api(false, func(r *http.Request) (any, int) {
		s.mu.Lock()
		s.lastPing, s.pinged = time.Now(), true
		s.mu.Unlock()
		return map[string]bool{"ok": true}, 200
	}))
	mux.HandleFunc("/api/info", api(false, func(r *http.Request) (any, int) {
		return map[string]any{"version": shellVersion, "defaultDir": defaultInstallDir(), "existing": existingInstall()}, 200
	}))
	mux.HandleFunc("/api/browse", api(true, func(r *http.Request) (any, int) {
		var in struct{ Dir string }
		_ = json.NewDecoder(io.LimitReader(r.Body, 4096)).Decode(&in)
		return map[string]string{"dir": browseFolder(in.Dir)}, 200
	}))
	mux.HandleFunc("/api/install", api(true, func(r *http.Request) (any, int) {
		var in setupReq
		if err := json.NewDecoder(io.LimitReader(r.Body, 4096)).Decode(&in); err != nil {
			return map[string]string{"error": "bad request"}, 400
		}
		s.mu.Lock()
		if s.prog.State == "running" {
			s.mu.Unlock()
			return map[string]string{"error": "already running"}, 409
		}
		s.prog = setupProg{State: "running"}
		s.mu.Unlock()
		go s.run(in)
		return map[string]bool{"ok": true}, 200
	}))
	mux.HandleFunc("/api/progress", api(false, func(r *http.Request) (any, int) {
		s.mu.Lock()
		defer s.mu.Unlock()
		return s.prog, 200
	}))
	mux.HandleFunc("/api/launch", api(true, func(r *http.Request) (any, int) {
		s.mu.Lock()
		dir, st := s.prog.Dir, s.prog.State
		s.mu.Unlock()
		if st != "done" {
			return map[string]string{"error": "not installed"}, 409
		}
		c := exec.Command(filepath.Join(dir, "OpenTGA.exe"))
		c.Dir = dir
		if err := c.Start(); err != nil {
			return map[string]string{"error": err.Error()}, 500
		}
		return map[string]bool{"ok": true}, 200
	}))
	mux.HandleFunc("/api/portable", api(true, func(r *http.Request) (any, int) { // run without installing
		if err := exec.Command(s.self, "-no-install").Start(); err != nil {
			return map[string]string{"error": err.Error()}, 500
		}
		return map[string]bool{"ok": true}, 200
	}))
	mux.HandleFunc("/api/close", api(true, func(r *http.Request) (any, int) {
		go func() { time.Sleep(300 * time.Millisecond); s.once.Do(func() { close(s.quit) }) }()
		return map[string]bool{"ok": true}, 200
	}))
	return mux
}

func (s *setupSrv) lastPingAge() time.Duration {
	s.mu.Lock()
	defer s.mu.Unlock()
	if !s.pinged {
		return 0
	}
	return time.Since(s.lastPing)
}

// runSetup opens the wizard window and returns when it is closed.
func runSetup() {
	s := newSetup()
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		showMessage("OpenTGA", "Setup: "+err.Error())
		return
	}
	s.port = ln.Addr().(*net.TCPAddr).Port
	hs := &http.Server{Handler: s.handler(), ReadHeaderTimeout: 10 * time.Second}
	go func() { _ = hs.Serve(ln) }()
	if runNativeWizard(s.port, s.quit) { // normal Windows window
		return
	}
	log.Println("natives Setup-Fenster nicht möglich, benutze das Browserfenster") // fallback: wizard page in an Edge/Chrome app window
	profile := filepath.Join(os.TempDir(), "OpenTGA-Setup-profile")
	defer os.RemoveAll(profile)
	wait, err := launchApp(fmt.Sprintf("http://127.0.0.1:%d/", s.port), profile, "780,560")
	if err != nil {
		showMessage("OpenTGA", "Das Setup-Fenster konnte nicht geöffnet werden:\n"+err.Error()+"\n\nOpenTGA braucht Microsoft Edge oder Google Chrome.\nНужен Microsoft Edge или Google Chrome.")
		return
	}
	exited := make(chan struct{})
	if wait != nil {
		go func() { _ = wait(); close(exited) }()
	}
	start := time.Now()
	for {
		select {
		case <-s.quit:
			return
		case <-exited:
			exited = nil
			time.Sleep(3 * time.Second) // the window process may only hand over to another one
		case <-time.After(2 * time.Second):
		}
		if a := s.lastPingAge(); a > 20*time.Second || a == 0 && time.Since(start) > 60*time.Second {
			return
		}
	}
}
