//go:build windows

package main

import (
	"encoding/base64"
	"errors"
	"log"
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
	"strings"
	"syscall"
	"time"
	"unsafe"
)

const createNoWindow = 0x08000000

func hidden(c *exec.Cmd) *exec.Cmd {
	c.SysProcAttr = &syscall.SysProcAttr{CreationFlags: createNoWindow} // no console; dialogs of the child still show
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
func launchApp(url, profileDir, size string) (func() error, error) {
	if b := browserPath(); b != "" {
		c := exec.Command(b, "--app="+url, "--user-data-dir="+profileDir, "--no-first-run", "--no-default-browser-check",
			"--disable-features=msEdgeStartupBoost,Translate,msEdgeSidebar", "--window-size="+size)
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

// ---- installation (called by the setup wizard, see setup.go) ----
const uninstKey = `HKCU\Software\Microsoft\Windows\CurrentVersion\Uninstall\OpenTGA`

func defaultInstallDir() string {
	return filepath.Join(os.Getenv("LocalAppData"), "Programs", "OpenTGA")
}

func reg(args ...string) error { return hidden(exec.Command("reg", args...)).Run() }

// existingInstall returns the folder of an installed OpenTGA ("" if none).
func existingInstall() string {
	if out, err := hidden(exec.Command("reg", "query", uninstKey, "/v", "InstallLocation")).Output(); err == nil {
		for _, l := range strings.Split(string(out), "\n") {
			if i := strings.Index(l, "REG_SZ"); i >= 0 && strings.Contains(l, "InstallLocation") {
				if p := strings.TrimSpace(l[i+6:]); fileExists(filepath.Join(p, "OpenTGA.exe")) {
					return p
				}
			}
		}
	}
	if d := defaultInstallDir(); fileExists(filepath.Join(d, "OpenTGA.exe")) {
		return d
	}
	return ""
}

// stopRunning ends a running OpenTGA (so the program file can be replaced), but never the setup itself.
func stopRunning() {
	_ = hidden(exec.Command("taskkill", "/F", "/IM", "OpenTGA.exe", "/FI", "PID ne "+strconv.Itoa(os.Getpid()))).Run()
	time.Sleep(900 * time.Millisecond)
}

func makeShortcuts(dir string, desktop, startMenu bool) error {
	var paths []string
	if desktop {
		paths = append(paths, `([Environment]::GetFolderPath('Desktop')+'\OpenTGA.lnk')`)
	}
	if startMenu {
		paths = append(paths, `([Environment]::GetFolderPath('Programs')+'\OpenTGA.lnk')`)
	}
	rm := `foreach($p in @(([Environment]::GetFolderPath('Desktop')+'\OpenTGA.lnk'),([Environment]::GetFolderPath('Programs')+'\OpenTGA.lnk'))){Remove-Item -LiteralPath $p -ErrorAction SilentlyContinue};`
	if len(paths) == 0 {
		return powershell(rm)
	}
	target, ico := filepath.Join(dir, "OpenTGA.exe"), filepath.Join(dir, "OpenTGA.ico")
	return powershell(rm + `$w=New-Object -ComObject WScript.Shell;foreach($p in @(` + strings.Join(paths, ",") + `)){$s=$w.CreateShortcut($p);$s.TargetPath=` + psq(target) + `;$s.WorkingDirectory=` + psq(dir) + `;$s.IconLocation=` + psq(ico) + `;$s.Description='OpenTGA';$s.Save()}`)
}

func removeShortcuts() {
	_ = powershell(`foreach($p in @(([Environment]::GetFolderPath('Desktop')+'\OpenTGA.lnk'),([Environment]::GetFolderPath('Programs')+'\OpenTGA.lnk'))){Remove-Item -LiteralPath $p -ErrorAction SilentlyContinue}`)
}

// registerUninstall makes OpenTGA appear in Windows "Apps & features" with the logo and an uninstall button.
func registerUninstall(dir string) error {
	exe := filepath.Join(dir, "OpenTGA.exe")
	for _, kv := range [][3]string{
		{"DisplayName", "REG_SZ", "OpenTGA"}, {"DisplayVersion", "REG_SZ", shellVersion}, {"Publisher", "REG_SZ", "Schoenberger Technologies"},
		{"DisplayIcon", "REG_SZ", filepath.Join(dir, "OpenTGA.ico")}, {"InstallLocation", "REG_SZ", dir},
		{"UninstallString", "REG_SZ", `"` + exe + `" --uninstall`}, {"NoModify", "REG_DWORD", "1"}, {"NoRepair", "REG_DWORD", "1"},
		{"EstimatedSize", "REG_DWORD", "9000"}, {"URLInfoAbout", "REG_SZ", "https://open-tga.de"},
	} {
		if err := reg("add", uninstKey, "/v", kv[0], "/t", kv[1], "/d", kv[2], "/f"); err != nil {
			return err
		}
	}
	return nil
}

func browseFolder(initial string) string {
	out, _ := hidden(exec.Command("powershell", "-NoProfile", "-STA", "-ExecutionPolicy", "Bypass", "-Command",
		`Add-Type -AssemblyName System.Windows.Forms;$d=New-Object System.Windows.Forms.FolderBrowserDialog;$d.SelectedPath=`+psq(initial)+`;if($d.ShowDialog() -eq 'OK'){[Console]::Out.Write($d.SelectedPath)}`)).Output()
	return strings.TrimSpace(string(out))
}

func confirm(title, text string) bool {
	out, err := hidden(exec.Command("powershell", "-NoProfile", "-ExecutionPolicy", "Bypass", "-Command",
		`Add-Type -AssemblyName PresentationFramework;[Windows.MessageBox]::Show(`+psq(text)+`,`+psq(title)+`,'YesNo','Question')`)).Output()
	return err == nil && strings.Contains(string(out), "Yes")
}

// doUninstall removes shortcuts, the entry in "Apps & features" and the program folder; projects and settings stay.
func doUninstall(dir string) {
	if !confirm("OpenTGA", "OpenTGA von diesem Computer entfernen?\n\nIhre Projekte und Einstellungen bleiben erhalten.\n\nУдалить OpenTGA с этого компьютера? Проекты и настройки сохранятся.") {
		return
	}
	removeShortcuts()
	_ = reg("delete", uninstKey, "/f")
	_ = hidden(exec.Command("cmd", "/c", "ping -n 3 127.0.0.1 >nul & rmdir /s /q \""+dir+"\"")).Start()
	showMessage("OpenTGA", "OpenTGA wurde entfernt. Projekte und Einstellungen bleiben unter "+dataDir()+" erhalten.")
}

func showMessage(title, text string) {
	log.Println(title+":", text)
	_ = powershell(`Add-Type -AssemblyName PresentationFramework;[void][Windows.MessageBox]::Show(` + psq(text) + `,` + psq(title) + `)`)
}
