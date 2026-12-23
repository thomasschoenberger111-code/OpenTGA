package main

import (
	"crypto/ecdsa"
	"crypto/elliptic"
	"crypto/rand"
	"crypto/tls"
	"crypto/x509"
	"crypto/x509/pkix"
	"embed"
	"encoding/base64"
	"encoding/json"
	"encoding/pem"
	"errors"
	"fmt"
	"io"
	"log"
	"math/big"
	"mime"
	"net"
	"net/http"
	"os"
	"path"
	"path/filepath"
	"strings"
	"sync"
	"time"
)

// Hand control: a phone (or the camera of this computer) recognises the hands and sends only the 21 hand points.
// The network part runs only while the user has the hand control switched on. It accepts hand points and nothing else.

//go:embed hand/cam.html hand/gesture.js hand/guide.js hand/hands.js hand/hands.binarypb hand/hand_landmark_lite.tflite hand/hands_solution_packed_assets.data hand/hands_solution_packed_assets_loader.js hand/hands_solution_simd_wasm_bin.js hand/hands_solution_simd_wasm_bin.wasm hand/qrcode.js hand/LICENSE-mediapipe.txt
var handFS embed.FS

type handHub struct {
	mu    sync.Mutex
	subs  map[chan []byte]bool
	srv   *http.Server
	token string
	urls  []string
}

func newHandHub() *handHub { return &handHub{subs: map[chan []byte]bool{}} }

func (h *handHub) push(b []byte) {
	h.mu.Lock()
	defer h.mu.Unlock()
	for c := range h.subs {
		select {
		case c <- b:
		default: // a slow window skips a frame, old positions are of no use
		}
	}
}

type handMsg struct {
	T float64        `json:"t"`
	A float64        `json:"a"` // width / height of the camera picture
	H [][][2]float64 `json:"h"`
	S string         `json:"s,omitempty"` // state of the phone page without hand data: open, load, wait, err
	E string         `json:"e,omitempty"` // error text of the phone
}

// receive accepts one message with at most two hands of 21 points and writes it again itself, nothing else gets through.
func (h *handHub) receive(w http.ResponseWriter, r *http.Request) {
	var m handMsg
	if r.Method != "POST" || r.Header.Get("X-OpenTGA") != "1" {
		http.Error(w, "forbidden", 403)
		return
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 8192)).Decode(&m); err != nil || len(m.H) > 2 {
		http.Error(w, "bad data", 400)
		return
	}
	switch m.S {
	case "", "open", "load", "wait", "err":
	default:
		http.Error(w, "bad data", 400)
		return
	}
	if r := []rune(m.E); len(r) > 200 {
		m.E = string(r[:200])
	}
	for _, p := range m.H {
		if len(p) != 21 {
			http.Error(w, "bad data", 400)
			return
		}
	}
	if m.A < 0.2 || m.A > 5 { // also an old phone page that does not send it
		m.A = 4.0 / 3
	}
	if m.H == nil {
		m.H = [][][2]float64{}
	}
	b, _ := json.Marshal(m)
	h.push(b)
	w.WriteHeader(204)
}

func handFile(w http.ResponseWriter, name string) {
	if name == "" {
		name = "cam.html"
	}
	b, err := handFS.ReadFile("hand/" + path.Base(name))
	if err != nil {
		http.Error(w, "not found", 404)
		return
	}
	ct := mime.TypeByExtension(path.Ext(name))
	switch path.Ext(name) {
	case ".js":
		ct = "text/javascript; charset=utf-8"
	case ".wasm":
		ct = "application/wasm"
	case ".html":
		ct = "text/html; charset=utf-8"
	default:
		if ct == "" {
			ct = "application/octet-stream"
		}
	}
	w.Header().Set("Content-Type", ct)
	if strings.HasPrefix(name, "hand") { // the large recognition files; pages and own scripts change with every version
		w.Header().Set("Cache-Control", "private, max-age=86400")
	} else {
		w.Header().Set("Cache-Control", "no-store")
	}
	w.Header().Set("Referrer-Policy", "no-referrer")
	_, _ = w.Write(b)
}

// lanIPs lists the private addresses of this computer, the one of the default route first.
func lanIPs() (out []string) {
	first := ""
	if c, err := net.Dial("udp4", "192.0.2.1:9"); err == nil { // sends nothing, only asks for the route
		first = c.LocalAddr().(*net.UDPAddr).IP.String()
		_ = c.Close()
	}
	ifs, _ := net.Interfaces()
	for _, i := range ifs {
		if i.Flags&net.FlagUp == 0 || i.Flags&net.FlagLoopback != 0 {
			continue
		}
		as, _ := i.Addrs()
		for _, a := range as {
			n, ok := a.(*net.IPNet)
			if !ok || n.IP.To4() == nil || n.IP.IsLinkLocalUnicast() {
				continue
			}
			if s := n.IP.String(); s == first {
				out = append([]string{s}, out...)
			} else {
				out = append(out, s)
			}
		}
	}
	return
}

// handCert returns the certificate for the phone page (phones allow the camera only on https). It is kept, so that the
// phone has to confirm it only once per network address.
func handCert(dir string, ips []string) (tls.Certificate, error) {
	f := filepath.Join(dir, "hand-cert.pem")
	if b, err := os.ReadFile(f); err == nil {
		if c, err := tls.X509KeyPair(b, b); err == nil {
			if x, err := x509.ParseCertificate(c.Certificate[0]); err == nil && time.Now().Before(x.NotAfter.Add(-24*time.Hour)) {
				ok := true
				for _, ip := range ips {
					ok = ok && x.VerifyHostname(ip) == nil
				}
				if ok {
					return c, nil
				}
			}
		}
	}
	key, err := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
	if err != nil {
		return tls.Certificate{}, err
	}
	sn, _ := rand.Int(rand.Reader, new(big.Int).Lsh(big.NewInt(1), 120))
	t := x509.Certificate{SerialNumber: sn, Subject: pkix.Name{CommonName: "OpenTGA"}, NotBefore: time.Now().Add(-24 * time.Hour), NotAfter: time.Now().Add(390 * 24 * time.Hour),
		KeyUsage: x509.KeyUsageDigitalSignature, ExtKeyUsage: []x509.ExtKeyUsage{x509.ExtKeyUsageServerAuth}, BasicConstraintsValid: true}
	for _, ip := range ips {
		t.IPAddresses = append(t.IPAddresses, net.ParseIP(ip))
	}
	der, err := x509.CreateCertificate(rand.Reader, &t, &t, &key.PublicKey, key)
	if err != nil {
		return tls.Certificate{}, err
	}
	kb, err := x509.MarshalPKCS8PrivateKey(key)
	if err != nil {
		return tls.Certificate{}, err
	}
	b := append(pem.EncodeToMemory(&pem.Block{Type: "CERTIFICATE", Bytes: der}), pem.EncodeToMemory(&pem.Block{Type: "PRIVATE KEY", Bytes: kb})...)
	if err := os.WriteFile(f, b, 0o600); err != nil {
		log.Println("hand cert:", err)
	}
	return tls.X509KeyPair(b, b)
}

// handKey is the random part of the address. It is kept, so that the page on the phone connects again by itself after the
// program or the hand control was closed.
func handKey(dir string) (string, error) {
	f := filepath.Join(dir, "hand-key.txt")
	if b, err := os.ReadFile(f); err == nil {
		if k, err := base64.RawURLEncoding.DecodeString(strings.TrimSpace(string(b))); err == nil && len(k) == 16 {
			return strings.TrimSpace(string(b)), nil
		}
	}
	k := make([]byte, 16)
	if _, err := rand.Read(k); err != nil {
		return "", err
	}
	s := base64.RawURLEncoding.EncodeToString(k)
	if err := os.WriteFile(f, []byte(s), 0o600); err != nil {
		log.Println("hand key:", err)
	}
	return s, nil
}

// start opens the page for the phone in the local network. The address contains a random key.
func (h *handHub) start(dir string) ([]string, error) {
	h.mu.Lock()
	defer h.mu.Unlock()
	if h.srv != nil {
		return h.urls, nil
	}
	ips := lanIPs()
	if len(ips) == 0 {
		return nil, errors.New("no network")
	}
	cert, err := handCert(dir, ips)
	if err != nil {
		return nil, err
	}
	if h.token, err = handKey(dir); err != nil {
		return nil, err
	}
	var ln net.Listener
	for i := 0; i < 8; i++ { // the same port every time; a program that has just closed may still hold it for a moment
		if ln, err = net.Listen("tcp4", ":47671"); err == nil {
			break
		}
		time.Sleep(250 * time.Millisecond)
	}
	for p := 47672; err != nil && p < 47680; p++ {
		if ln, err = net.Listen("tcp4", fmt.Sprintf(":%d", p)); err == nil {
			break
		}
	}
	if err != nil {
		return nil, err
	}
	pre := "/" + h.token + "/"
	mux := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if !strings.HasPrefix(r.URL.Path, pre) {
			http.Error(w, "not found", 404)
			return
		}
		if n := strings.TrimPrefix(r.URL.Path, pre); n == "data" {
			h.receive(w, r)
		} else {
			handFile(w, n)
		}
	})
	h.srv = &http.Server{Handler: mux, TLSConfig: &tls.Config{Certificates: []tls.Certificate{cert}, MinVersion: tls.VersionTLS12}, ReadHeaderTimeout: 10 * time.Second, ErrorLog: log.New(io.Discard, "", 0)}
	go func(s *http.Server) { _ = s.ServeTLS(ln, "", "") }(h.srv)
	h.urls = nil
	for _, ip := range ips {
		h.urls = append(h.urls, fmt.Sprintf("https://%s:%d%s", ip, ln.Addr().(*net.TCPAddr).Port, pre))
	}
	return h.urls, nil
}

func (h *handHub) stop() {
	h.mu.Lock()
	defer h.mu.Unlock()
	if h.srv != nil {
		_ = h.srv.Close()
		h.srv, h.urls = nil, nil
	}
}

func (s *Server) handAPI(mux *http.ServeMux, api func(bool, func(*http.Request) (any, int)) http.HandlerFunc) {
	h := newHandHub()
	mux.HandleFunc("/__otga/api/hand/start", api(true, func(r *http.Request) (any, int) {
		u, err := h.start(s.dir)
		if err != nil {
			return map[string]string{"error": err.Error()}, 500
		}
		return map[string]any{"urls": u}, 200
	}))
	mux.HandleFunc("/__otga/api/hand/stop", api(true, func(r *http.Request) (any, int) { h.stop(); return map[string]bool{"ok": true}, 200 }))
	mux.HandleFunc("/__otga/hand/", func(w http.ResponseWriter, r *http.Request) { // the same page for the camera of this computer
		if !s.hostOK(r) {
			http.Error(w, "forbidden", 403)
			return
		}
		if n := strings.TrimPrefix(r.URL.Path, "/__otga/hand/"); n == "data" {
			h.receive(w, r)
		} else {
			handFile(w, n)
		}
	})
	mux.HandleFunc("/__otga/hand/stream", func(w http.ResponseWriter, r *http.Request) {
		f, ok := w.(http.Flusher)
		if !s.hostOK(r) || !ok {
			http.Error(w, "forbidden", 403)
			return
		}
		c := make(chan []byte, 2)
		h.mu.Lock()
		h.subs[c] = true
		h.mu.Unlock()
		defer func() {
			h.mu.Lock()
			delete(h.subs, c)
			h.mu.Unlock()
			time.AfterFunc(20*time.Second, func() { // a short interruption must not cut off the phone
				h.mu.Lock()
				last := len(h.subs) == 0
				h.mu.Unlock()
				if last {
					h.stop()
				}
			})
		}()
		w.Header().Set("Content-Type", "text/event-stream")
		w.Header().Set("Cache-Control", "no-store")
		_, _ = io.WriteString(w, ": ok\n\n")
		f.Flush()
		for {
			select {
			case b := <-c:
				if _, err := fmt.Fprintf(w, "data: %s\n\n", b); err != nil {
					return
				}
				f.Flush()
			case <-time.After(15 * time.Second):
				if _, err := io.WriteString(w, ": .\n\n"); err != nil {
					return
				}
				f.Flush()
			case <-r.Context().Done():
				return
			}
		}
	})
}
