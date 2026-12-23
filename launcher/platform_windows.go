//go:build windows

package main

import (
	"encoding/base64"
	"errors"
	"log"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"syscall"
	"unsafe"
)

const createNoWindow = 0x08000000

func hidden(c *exec.Cmd) *exec.Cmd {
	c.SysProcAttr = &syscall.SysProcAttr{HideWindow: true, CreationFlags: createNoWindow}
	return c
}

func powershell(script string) error {
	return hidden(exec.Command("powershell", "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", script)).Run()
}

func psq(s string) string { return "'" + strings.ReplaceAll(s, "'", "''") + "'" }

func browserPath() string {
	pf, pf86, local := os.Getenv("ProgramFiles"), os.Getenv("ProgramFiles(x86)"), os.Getenv("LocalAppData")
	for _, p := range []string{
		filepath.Join(pf86, `Microsoft\Edge\Application\msedge.exe`), filepath.Join(pf, `Microsoft\Edge\Application\msedge.exe`),
		filepath.Join(pf, `Google\Chrome\Application\chrome.exe`), filepath.Join(pf86, `Google\Chrome\Application\chrome.exe`),
		filepath.Join(local, `Google\Chrome\Application\chrome.exe`),
	} {
		if fileExists(p) {
			return p
		}
	}
	return ""
}

// launchApp opens the program in its own window (Edge/Chrome "app" mode with a separate profile, so the projects stay in one place).
func launchApp(url, profileDir string) (func() error, error) {
	if b := browserPath(); b != "" {
		c := exec.Command(b, "--app="+url, "--user-data-dir="+profileDir, "--no-first-run", "--no-default-browser-check",
			"--disable-features=msEdgeStartupBoost,Translate,msEdgeSidebar", "--window-size=1440,900")
		if err := c.Start(); err != nil {
			return nil, err
		}
		return c.Wait, nil
	}
	if err := exec.Command("rundll32", "url.dll,FileProtocolHandler", url).Start(); err != nil { // default browser as a tab
		return nil, errors.New("weder Edge noch Chrome gefunden")
	}
	return nil, nil
}

// ---- encryption of the token with the Windows user key (DPAPI) ----
type dataBlob struct {
	cb uint32
	pb *byte
}

var (
	crypt32  = syscall.NewLazyDLL("crypt32.dll")
	kernel32 = syscall.NewLazyDLL("kernel32.dll")
	pProtect = crypt32.NewProc("CryptProtectData")
	pUnprot  = crypt32.NewProc("CryptUnprotectData")
	pFree    = kernel32.NewProc("LocalFree")
)

func dpapi(proc *syscall.LazyProc, in []byte) ([]byte, error) {
	if len(in) == 0 {
		return nil, errors.New("leer")
	}
	src := dataBlob{uint32(len(in)), &in[0]}
	var out dataBlob
	r, _, err := proc.Call(uintptr(unsafe.Pointer(&src)), 0, 0, 0, 0, 0, uintptr(unsafe.Pointer(&out)))
	if r == 0 {
		return nil, err
	}
	defer pFree.Call(uintptr(unsafe.Pointer(out.pb)))
	res := make([]byte, out.cb)
	copy(res, unsafe.Slice(out.pb, out.cb))
	return res, nil
}
func protect(s string) (string, error) {
	b, err := dpapi(pProtect, []byte(s))
	return base64.StdEncoding.EncodeToString(b), err
}
func unprotect(s string) (string, error) {
	raw, err := base64.StdEncoding.DecodeString(s)
	if err != nil {
		return "", err
	}
	b, err := dpapi(pUnprot, raw)
	return string(b), err
}

// ---- installation: copy to %LOCALAPPDATA%\Programs\OpenTGA, shortcuts on the desktop and in the start menu ----
func installDir() string { return filepath.Join(os.Getenv("LocalAppData"), "Programs", "OpenTGA") }

func selfInstall() (string, bool) {
	self, err := os.Executable()
	if err != nil {
		return "", false
	}
	dir := installDir()
	target := filepath.Join(dir, "OpenTGA.exe")
	if strings.EqualFold(filepath.Dir(self), dir) {
		return "", false
	}
	if err := os.MkdirAll(dir, 0o755); err != nil {
		log.Println("install:", err)
		return "", false
	}
	b, err := os.ReadFile(self)
	if err == nil {
		err = os.WriteFile(target, b, 0o755)
	}
	if err != nil { // the installed copy is running right now: use it, it is the same program or newer
		log.Println("install copy:", err)
		if !fileExists(target) {
			return "", false
		}
		return target, true
	}
	ico := filepath.Join(dir, "OpenTGA.ico")
	_ = os.WriteFile(ico, iconICO, 0o644)
	script := `$w=New-Object -ComObject WScript.Shell;foreach($p in @(([Environment]::GetFolderPath('Desktop')+'\OpenTGA.lnk'),([Environment]::GetFolderPath('Programs')+'\OpenTGA.lnk'))){$s=$w.CreateShortcut($p);$s.TargetPath=` + psq(target) + `;$s.WorkingDirectory=` + psq(dir) + `;$s.IconLocation=` + psq(ico) + `;$s.Description='OpenTGA';$s.Save()}`
	if err := powershell(script); err != nil {
		log.Println("shortcuts:", err)
	}
	return target, true
}

func doUninstall() {
	dir := installDir()
	_ = powershell(`foreach($p in @(([Environment]::GetFolderPath('Desktop')+'\OpenTGA.lnk'),([Environment]::GetFolderPath('Programs')+'\OpenTGA.lnk'))){Remove-Item -LiteralPath $p -ErrorAction SilentlyContinue}`)
	_ = hidden(exec.Command("cmd", "/c", "ping -n 3 127.0.0.1 >nul & rmdir /s /q \""+dir+"\"")).Start()
	showMessage("OpenTGA", "OpenTGA wurde entfernt. Ihre Projekte und Einstellungen bleiben unter "+dataDir()+" erhalten.")
}

func showMessage(title, text string) {
	log.Println(title+":", text)
	_ = powershell(`Add-Type -AssemblyName PresentationFramework;[void][Windows.MessageBox]::Show(` + psq(text) + `,` + psq(title) + `)`)
}
