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
	b, _ := io.ReadAll(io.LimitReader(r.Body, 64))
	return strings.TrimSpace(string(b)) == identity(dataDir())
}

func main() {
	uninstallF := flag.Bool("uninstall", false, "OpenTGA entfernen (Projekte bleiben)")
	noInstall := flag.Bool("no-install", false, "ohne Installation starten (ohne Setup-Fenster)")
	browserF := flag.Bool("browser", false, "Notfall: im Edge/Chrome-Fenster statt im eigenen Programmfenster")
	noBrowser := flag.Bool("no-browser", false, "kein Fenster öffnen (Test)")
	portF := flag.Int("port", 0, "Port (Test)")
	afterF := flag.Bool("after-update", false, "Start nach einem Update")
	flag.Parse()

	dir := dataDir()
	_ = os.MkdirAll(dir, 0o755)
	if lf, err := os.OpenFile(filepath.Join(dir, "launcher.log"), os.O_CREATE|os.O_WRONLY|os.O_APPEND, 0o644); err == nil {
		log.SetOutput(lf)
	}
	log.SetFlags(log.LstdFlags)

	if *uninstallF && !isPortable() {
		doUninstall(selfDir())
		return
	}
	if !*noInstall && !isPortable() && !installedHere() { // not installed yet (or the downloaded setup file): show the setup wizard
		runSetup()
		return
	}

	cfg := loadConfig(dir)
	srv := newServer(dir, cfg, embeddedApp)
	list := ports
	if isPortable() {
		list = portablePorts
		if !strings.HasPrefix(dir, portableRoot()) {
			showMessage("OpenTGA", "Der Datenträger ist schreibgeschützt. Änderungen werden nicht auf ihm gespeichert.\n\nДиск защищён от записи. Изменения на нём не сохранятся.")
		}
	}
	if *portF != 0 {
		list = []int{*portF}
	}
	if *afterF {
		afterUpdate(list)
	}
	go func() { time.Sleep(25 * time.Second); removeOldExe() }()
	var ln net.Listener
	for _, p := range list {
		l, err := net.Listen("tcp", fmt.Sprintf("127.0.0.1:%d", p))
		if err == nil {
			ln, srv.port = l, p
			break
		}
		if isOurs(p) { // already running: just open another window
			if isPortable() { // two windows would overwrite each other's autosave
				showMessage("OpenTGA", "OpenTGA läuft bereits von diesem Datenträger.\n\nOpenTGA уже запущена с этого диска.")
				return
			}
			if !*noBrowser {
				u := fmt.Sprintf("http://127.0.0.1:%d/", p)
				if !*browserF && openProgramWindow(u) {
					return
				}
				if *browserF {
					_, _ = launchApp(u, filepath.Join(dir, "profile"), "1440,900")
				}
			}
			return
		}
	}
	if ln == nil {
		showMessage("OpenTGA", "Kein freier Port. Bitte andere Programme schließen und erneut starten.")
		os.Exit(1)
	}
	if srv.port != ports[0] && *portF == 0 && !isPortable() {
		log.Printf("Port %d statt %d: die Projekte im Browser liegen unter einer anderen Adresse", srv.port, ports[0])
	}
	hs := &http.Server{Handler: srv.handler(), ReadHeaderTimeout: 10 * time.Second}
	go func() { _ = hs.Serve(ln) }()
	go func() { time.Sleep(3 * time.Second); srv.check() }()

	if *noBrowser {
		select {} // tests
	}
	appURL := fmt.Sprintf("http://127.0.0.1:%d/", srv.port)
	if !*browserF && openProgramWindow(appURL) { // own program window with the engine built in; ends when the window is closed
		time.Sleep(700 * time.Millisecond) // the last changes are still being written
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

// openProgramWindow shows the program in its own window. It returns true when that happened (and the window is closed again).
// Without the built-in engine it offers to install it and says plainly if that does not work; it never silently opens a browser.
func openProgramWindow(url string) bool {
	ok, why := nativeWindow(url)
	if ok {
		return true
	}
	if why == "" { // not Windows (development and tests)
		return false
	}
	if isPortable() { // nothing is installed on a foreign computer: use Edge/Chrome there, the data is the same
		log.Println("eigenes Fenster nicht möglich (" + why + "), Edge/Chrome-Fenster")
		return false
	}
	if why == "missing" {
		if !confirm("OpenTGA", "OpenTGA braucht die Microsoft-Komponente WebView2 (ca. 2 MB, einmalig, Download von microsoft.com). Jetzt installieren?\n\nOpenTGA нужен компонент Microsoft WebView2 (около 2 МБ, один раз, скачивается с microsoft.com). Установить сейчас?") {
			return true
		}
		if err := installWebView2(); err != nil {
			log.Println("WebView2 Installation:", err)
		}
		if ok2, why2 := nativeWindow(url); ok2 {
			return true
		} else {
			why = why2
		}
	}
	showMessage("OpenTGA", "Das Programmfenster konnte nicht geöffnet werden: "+why+"\nWebView2 (Microsoft) fehlt oder ist defekt. Installation: https://go.microsoft.com/fwlink/p/?LinkId=2124703\n\nНе удалось открыть окно программы: "+why+"\nВозможно, нет компонента WebView2 (Microsoft). Установка: https://go.microsoft.com/fwlink/p/?LinkId=2124703\n\nLog: "+filepath.Join(dataDir(), "launcher.log"))
	return true
}
