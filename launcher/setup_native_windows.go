//go:build windows

package main

import (
	_ "embed"
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
)

//go:embed assets/setup.ps1
var setupScript []byte

//go:embed assets/logo_dunkel.png
var logoPNG []byte

// runNativeWizard shows the setup as a normal Windows window (WinForms through PowerShell) and returns true if it ran.
// false means: could not be shown, the caller falls back to the browser wizard.
func runNativeWizard(port int, quit <-chan struct{}) bool {
	tmp := filepath.Join(os.TempDir(), "OpenTGA-Setup-ui")
	if os.MkdirAll(tmp, 0o755) != nil {
		return false
	}
	defer os.RemoveAll(tmp)
	script, logo, ico := filepath.Join(tmp, "setup.ps1"), filepath.Join(tmp, "logo.png"), filepath.Join(tmp, "icon.ico")
	if os.WriteFile(script, append([]byte{0xEF, 0xBB, 0xBF}, setupScript...), 0o644) != nil ||
		os.WriteFile(logo, logoPNG, 0o644) != nil || os.WriteFile(ico, iconICO, 0o644) != nil {
		return false
	}
	c := hidden(exec.Command("powershell", "-NoProfile", "-STA", "-ExecutionPolicy", "Bypass", "-File", script,
		"-Port", strconv.Itoa(port), "-Logo", logo, "-Icon", ico))
	if err := c.Start(); err != nil {
		return false
	}
	done := make(chan error, 1)
	go func() { done <- c.Wait() }()
	select {
	case err := <-done:
		return err == nil
	case <-quit:
		_ = c.Process.Kill()
		return true
	}
}
