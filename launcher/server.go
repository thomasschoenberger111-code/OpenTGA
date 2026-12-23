package main

import (
	"bytes"
	"encoding/json"
	"io"
	"net"
	"net/http"
	"os"
	"strings"
	"sync"
	"time"
)

type Server struct {
	dir      string
	cfg      *Config
	embedded []byte
	port     int

	mu        sync.RWMutex
	cur       Current
	available *Remote
	lastErr   string
	lastCheck string
	lastPing  time.Time
}

func newServer(dir string, cfg *Config, embedded []byte) *Server {
	s := &Server{dir: dir, cfg: cfg, embedded: embedded}
	s.cur = chooseApp(dir, embedded, bundledCommit, buildTime)
	return s
}

func (s *Server) updater() *Updater {
	return &Updater{Repo: s.cfg.Repo, Branch: s.cfg.Branch, Token: s.cfg.token()}
}

func (s *Server) check() {
	rm, err := s.updater().Latest()
	s.mu.Lock()
	defer s.mu.Unlock()
	s.lastCheck = time.Now().Format("02.01.2006 15:04")
	if err != nil {
		s.lastErr, s.available = err.Error(), nil
		return
	}
	s.lastErr = ""
	if s.cur.Commit != rm.Commit {
		s.available = rm
	} else {
		s.available = nil
	}
}

func (s *Server) apply() error {
	s.mu.RLock()
	rm := s.available
	s.mu.RUnlock()
	if rm == nil {
		return nil
	}
	b, blob, err := s.updater().Download(rm)
	if err == nil {
		err = applyUpdate(s.dir, b, blob, rm)
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	if err != nil {
		s.lastErr = err.Error()
		return err
	}
	s.cur = chooseApp(s.dir, s.embedded, bundledCommit, buildTime)
	s.available, s.lastErr = nil, ""
	return nil
}

func (s *Server) hostOK(r *http.Request) bool { // against other web pages talking to this local server
	h, _, err := net.SplitHostPort(r.Host)
	if err != nil || (h != "127.0.0.1" && h != "localhost") {
		return false
	}
	if o := r.Header.Get("Origin"); o != "" && o != "http://"+r.Host {
		return false
	}
	return true
}

func inject(html []byte) []byte {
	tag := []byte("<script>" + injectJS + "</script><script>" + handJS + "</script>")
	if i := bytes.LastIndex(html, []byte("</body>")); i >= 0 {
		out := append([]byte{}, html[:i]...)
		out = append(out, tag...)
		return append(out, html[i:]...)
	}
	return append(append([]byte{}, html...), tag...)
}

func writeJSON(w http.ResponseWriter, code int, v any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(code)
	_ = json.NewEncoder(w).Encode(v)
}

func (s *Server) handler() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		if !s.hostOK(r) {
			http.Error(w, "forbidden", 403)
			return
		}
		switch r.URL.Path {
		case "/", "/index.html":
			s.mu.RLock()
			page := inject(s.cur.HTML)
			if isPortable() {
				page = portablePage(page, s.dir)
			}
			s.mu.RUnlock()
			w.Header().Set("Content-Type", "text/html; charset=utf-8")
			w.Header().Set("Cache-Control", "no-store")
			_, _ = w.Write(page)
		case "/favicon.ico":
			w.Header().Set("Content-Type", "image/x-icon")
			_, _ = w.Write(iconICO)
		case "/__otga/ping":
			s.mu.Lock()
			s.lastPing = time.Now()
			s.mu.Unlock()
			_, _ = io.WriteString(w, identity(s.dir))
		case "/__otga/update":
			w.Header().Set("Content-Type", "text/html; charset=utf-8")
			w.Header().Set("Cache-Control", "no-store")
			_, _ = io.WriteString(w, updatePage)
		default:
			http.NotFound(w, r)
		}
	})
	api := func(post bool, f func(r *http.Request) (any, int)) http.HandlerFunc {
		return func(w http.ResponseWriter, r *http.Request) {
			if !s.hostOK(r) || r.Header.Get("X-OpenTGA") != "1" || (post && r.Method != "POST") || (!post && r.Method != "GET") {
				http.Error(w, "forbidden", 403)
				return
			}
			v, code := f(r)
			writeJSON(w, code, v)
		}
	}
	s.handAPI(mux, api)
	if isPortable() {
		s.portableAPI(mux, api)
	}
	mux.HandleFunc("/__otga/api/status", api(false, func(r *http.Request) (any, int) { return s.status(), 200 }))
	mux.HandleFunc("/__otga/api/check", api(true, func(r *http.Request) (any, int) { s.check(); return s.status(), 200 }))
	mux.HandleFunc("/__otga/api/apply", api(true, func(r *http.Request) (any, int) {
		if err := s.apply(); err != nil {
			return map[string]any{"error": err.Error()}, 500
		}
		return s.status(), 200
	}))
	mux.HandleFunc("/__otga/api/rollback", api(true, func(r *http.Request) (any, int) {
		rollback(s.dir)
		s.mu.Lock()
		s.cur = chooseApp(s.dir, s.embedded, bundledCommit, buildTime)
		s.mu.Unlock()
		s.check()
		return s.status(), 200
	}))
	mux.HandleFunc("/__otga/api/token", api(true, func(r *http.Request) (any, int) {
		var in struct {
			Token string `json:"token"`
		}
		if err := json.NewDecoder(io.LimitReader(r.Body, 4096)).Decode(&in); err != nil {
			return map[string]any{"error": "ungültige Eingabe"}, 400
		}
		if err := s.cfg.setToken(strings.TrimSpace(in.Token)); err != nil {
			return map[string]any{"error": err.Error()}, 500
		}
		if err := s.cfg.save(s.dir); err != nil {
			return map[string]any{"error": err.Error()}, 500
		}
		s.check()
		return s.status(), 200
	}))
	return mux
}

func (s *Server) status() map[string]any {
	s.mu.RLock()
	defer s.mu.RUnlock()
	return map[string]any{
		"shell": shellVersion, "source": s.cur.Source, "commit": s.cur.Commit, "date": s.cur.Date,
		"repo": s.cfg.Repo, "branch": s.cfg.Branch, "hasToken": s.cfg.token() != "",
		"available": s.available, "error": s.lastErr, "lastCheck": s.lastCheck, "data": s.dir,
	}
}

func (s *Server) lastPingAge() time.Duration {
	s.mu.RLock()
	defer s.mu.RUnlock()
	if s.lastPing.IsZero() {
		return 0
	}
	return time.Since(s.lastPing)
}

func fileExists(p string) bool { _, err := os.Stat(p); return err == nil }
