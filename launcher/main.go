package main

import (
	_ "embed"
	"flag"
	"fmt"
	"io"
	"log"
	"net"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"
)

var (
	shellVersion  = "1.2.0"
	buildTime     = "" // RFC 3339, set when building
	bundledCommit = "" // last commit that changed OpenTGA.html, set when building
)

//go:embed app/OpenTGA.html
var embeddedApp []byte

//go:embed assets/icon.ico
var iconICO []byte

var ports = []int{47631, 47632, 47633, 47634, 47635} // fixed: the browser storage (projects) belongs to this address

func isOurs(port int) bool {
	c := &http.Client{Timeout: 2 * time.Second}
	r, err := c.Get(fmt.Sprintf("http://127.0.0.1:%d/__otga/ping", port))
	if err != nil {
		return false
	}
	defer r.Body.Close()
	b, _ := io.ReadAll(io.LimitReader(r.Body, 16))
	return strings.TrimSpace(string(b)) == "OpenTGA"
}

func main() {
	uninstallF := flag.Bool("uninstall", false, "OpenTGA entfernen (Projekte bleiben)")
	noInstall := flag.Bool("no-install", false, "ohne Installation starten (ohne Setup-Fenster)")
	noBrowser := flag.Bool("no-browser", false, "kein Fenster öffnen (Test)")
	portF := flag.Int("port", 0, "Port (Test)")
	flag.Parse()

	dir := dataDir()
	_ = os.MkdirAll(dir, 0o755)
	if lf, err := os.OpenFile(filepath.Join(dir, "launcher.log"), os.O_CREATE|os.O_WRONLY|os.O_APPEND, 0o644); err == nil {
		log.SetOutput(lf)
	}
	log.SetFlags(log.LstdFlags)

	if *uninstallF {
		doUninstall(selfDir())
		return
	}
	if !*noInstall && !installedHere() { // not installed yet (or the downloaded setup file): show the setup wizard
		runSetup()
		return
	}

	cfg := loadConfig(dir)
	srv := newServer(dir, cfg, embeddedApp)
	list := ports
	if *portF != 0 {
		list = []int{*portF}
	}
	var ln net.Listener
	for _, p := range list {
		l, err := net.Listen("tcp", fmt.Sprintf("127.0.0.1:%d", p))
		if err == nil {
			ln, srv.port = l, p
			break
		}
		if isOurs(p) { // already running: just open another window
			if !*noBrowser {
				u := fmt.Sprintf("http://127.0.0.1:%d/", p)
				if !nativeWindow(u) {
					_, _ = launchApp(u, filepath.Join(dir, "profile"), "1440,900")
				}
			}
			return
		}
	}
	if ln == nil {
		showMessage("OpenTGA", "Kein freier Port (47631–47635). Bitte andere Programme schließen und erneut starten.")
		os.Exit(1)
	}
	if srv.port != ports[0] && *portF == 0 {
		log.Printf("Port %d statt %d: die Projekte im Browser liegen unter einer anderen Adresse", srv.port, ports[0])
	}
	hs := &http.Server{Handler: srv.handler(), ReadHeaderTimeout: 10 * time.Second}
	go func() { _ = hs.Serve(ln) }()
	go func() { time.Sleep(3 * time.Second); srv.check() }()

	if *noBrowser {
		select {} // tests
	}
	appURL := fmt.Sprintf("http://127.0.0.1:%d/", srv.port)
	if nativeWindow(appURL) { // own program window with the engine built in; ends when the window is closed
		return
	}
	wait, err := launchApp(appURL, filepath.Join(dir, "profile"), "1440,900")
	if err != nil {
		log.Println("Fenster:", err)
		showMessage("OpenTGA", "Das Programmfenster konnte nicht geöffnet werden:\n"+err.Error()+"\n\nOpenTGA braucht Microsoft Edge oder Google Chrome.")
		os.Exit(1)
	}
	// The program ends when no page has reported for a while: right after the window process ended, later if there is no process to watch.
	exited := make(chan struct{})
	if wait != nil {
		go func() { _ = wait(); close(exited) }()
	}
	limit := 3 * time.Minute
	for {
		select {
		case <-exited:
			limit, exited = 45*time.Second, nil // pages report every 20 s, a still open window shows up in this time
		case <-time.After(5 * time.Second):
		}
		if a := srv.lastPingAge(); a > limit || a == 0 && time.Since(startTime) > limit {
			return
		}
	}
}

var startTime = time.Now()
