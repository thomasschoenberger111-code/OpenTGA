//go:build windows

package main

import (
	"log"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"

	webview2 "github.com/jchv/go-webview2"
	"golang.org/x/sys/windows"
)

// The Microsoft WebView2 runtime (the Edge engine as a component) is part of current Windows 10/11.
func webview2Installed() bool {
	const guid = `{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}`
	for _, key := range []string{
		`HKLM\SOFTWARE\WOW6432Node\Microsoft\EdgeUpdate\Clients\` + guid,
		`HKLM\SOFTWARE\Microsoft\EdgeUpdate\Clients\` + guid,
		`HKCU\Software\Microsoft\EdgeUpdate\Clients\` + guid,
	} {
		out, err := hidden(exec.Command("reg", "query", key, "/v", "pv")).Output()
		if err != nil {
			continue
		}
		for _, l := range strings.Split(string(out), "\n") {
			if i := strings.Index(l, "REG_SZ"); i >= 0 && strings.Contains(l, "pv") {
				if v := strings.TrimSpace(l[i+6:]); v != "" && v != "0.0.0.0" {
					return true
				}
			}
		}
	}
	return false
}

// nativeWindow shows the program in its own window with the engine built in (no browser window, no address bar).
// It returns false if that is not possible; the caller then opens the Edge/Chrome app window instead.
// When it returns true the window has been closed by the user.
func nativeWindow(url string) (ok bool) {
	if !webview2Installed() {
		log.Println("WebView2-Laufzeit nicht gefunden")
		return false
	}
	defer func() {
		if r := recover(); r != nil {
			log.Println("WebView2:", r)
			ok = false
		}
	}()
	runtime.LockOSThread()
	defer runtime.UnlockOSThread()
	// the screen scaling of Windows must not blur the drawing
	if p := windows.NewLazySystemDLL("user32.dll").NewProc("SetProcessDPIAware"); p.Find() == nil {
		_, _, _ = p.Call()
	}
	w := webview2.NewWithOptions(webview2.WebViewOptions{
		DataPath:  filepath.Join(dataDir(), "webview"),
		AutoFocus: true,
		WindowOptions: webview2.WindowOptions{
			Title: "OpenTGA", Width: 1440, Height: 900, IconId: 1, Center: true,
		},
	})
	if w == nil {
		log.Println("WebView2: Fenster nicht erstellt")
		return false
	}
	defer w.Destroy()
	w.SetSize(1440, 900, webview2.HintNone)
	w.Navigate(url)
	w.Run()
	return true
}
