//go:build !windows

package main

import (
	"encoding/base64"
	"fmt"
	"log"
	"os"
	"path/filepath"
)

// Development and test builds on Linux/macOS: no window, no installation.
func launchApp(url, profileDir, size string) (func() error, error) {
	fmt.Println("OpenTGA läuft auf", url)
	return nil, nil
}
func protect(s string) (string, error) { return base64.StdEncoding.EncodeToString([]byte(s)), nil }
func unprotect(s string) (string, error) {
	b, err := base64.StdEncoding.DecodeString(s)
	return string(b), err
}
func defaultInstallDir() string                 { return filepath.Join(os.TempDir(), "opentga-default") }
func existingInstall() string                   { return "" }
func stopRunning()                              {}
func makeShortcuts(dir string, d, s bool) error { return nil }
func removeShortcuts()                          {}
func registerUninstall(dir string) error        { return nil }
func browseFolder(initial string) string        { return "" }
func confirm(title, text string) bool           { return true }
func doUninstall(dir string)                    { log.Println("uninstall", dir) }
func showMessage(title, text string)            { log.Println(title+":", text) }

// the native (WinForms) wizard exists only on Windows; elsewhere the browser wizard is used
func runNativeWizard(port int, quit <-chan struct{}) bool { return false }

// the built-in window exists only on Windows
func nativeWindow(url string) (bool, string) { return false, "" }
func webview2Installed() bool                { return true }
func installWebView2() error                 { return nil }
