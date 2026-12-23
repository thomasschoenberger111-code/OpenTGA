package main

import (
	"bytes"
	"compress/gzip"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	"net/url"
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
	"strings"
	"time"
)

// Update of OpenTGA.exe itself. The branch holds update/shell.json (version, checksum) and update/OpenTGA.exe.gz.
// The running program file can be renamed but not overwritten on Windows: the old one becomes OpenTGA.alt.exe, the new
// one takes its name and is started. Projects and settings are in other folders and are not touched.

type ShellInfo struct {
	Version string `json:"version"`
	SHA256  string `json:"sha256"`
	Size    int    `json:"size"`
	Notes   string `json:"notes"`
}

func newer(a, b string) bool { // is version a higher than b
	x, y := strings.Split(a, "."), strings.Split(b, ".")
	for i := 0; i < 3; i++ {
		p, q := 0, 0
		if i < len(x) {
			p, _ = strconv.Atoi(x[i])
		}
		if i < len(y) {
			q, _ = strconv.Atoi(y[i])
		}
		if p != q {
			return p > q
		}
	}
	return false
}

func (u *Updater) raw(file string, max int64) ([]byte, error) {
	r, err := u.get(fmt.Sprintf("/repos/%s/contents/%s?ref=%s", u.Repo, file, url.QueryEscape(u.Branch)), "application/vnd.github.raw+json")
	if err != nil {
		return nil, err
	}
	defer r.Body.Close()
	return io.ReadAll(io.LimitReader(r.Body, max))
}

// LatestShell returns the newer program file on offer, nil if there is none.
func (u *Updater) LatestShell(have string) *ShellInfo {
	b, err := u.raw("update/shell.json", 64<<10)
	if err != nil {
		return nil
	}
	i := &ShellInfo{}
	if json.Unmarshal(b, i) != nil || len(i.SHA256) != 64 || i.Size < 1<<20 || !newer(i.Version, have) {
		return nil
	}
	return i
}

func (u *Updater) DownloadShell(i *ShellInfo) ([]byte, error) {
	z, err := u.raw("update/OpenTGA.exe.gz", 200<<20)
	if err != nil {
		return nil, err
	}
	g, err := gzip.NewReader(bytes.NewReader(z))
	if err != nil {
		return nil, errors.New("Download beschädigt / загрузка повреждена")
	}
	b, err := io.ReadAll(io.LimitReader(g, 400<<20))
	if err != nil {
		return nil, errors.New("Download beschädigt / загрузка повреждена")
	}
	h := sha256.Sum256(b)
	if len(b) != i.Size || hex.EncodeToString(h[:]) != strings.ToLower(i.SHA256) || !bytes.HasPrefix(b, exeMagic) {
		return nil, errors.New("Prüfsumme stimmt nicht, verworfen / контрольная сумма не совпала, загрузка отброшена")
	}
	return b, nil
}

func oldExe(exe string) string {
	return strings.TrimSuffix(exe, filepath.Ext(exe)) + ".alt" + filepath.Ext(exe)
}

// swapExe puts the new program in the place of the running one; if anything fails, the old one stays in place.
func swapExe(exe string, b []byte) error {
	tmp, old := exe+".neu", oldExe(exe)
	f, err := os.OpenFile(tmp, os.O_CREATE|os.O_TRUNC|os.O_WRONLY, 0o755)
	if err != nil {
		return err
	}
	_, err = f.Write(b)
	if e := f.Sync(); err == nil {
		err = e
	}
	if e := f.Close(); err == nil {
		err = e
	}
	if err != nil {
		_ = os.Remove(tmp)
		return err
	}
	_ = os.Remove(old)
	if err := os.Rename(exe, old); err != nil {
		_ = os.Remove(tmp)
		return err
	}
	if err := os.Rename(tmp, exe); err != nil {
		_ = os.Rename(old, exe)
		_ = os.Remove(tmp)
		return err
	}
	return nil
}

var exeMagic = []byte("MZ") // every Windows program starts like this

var exePath = os.Executable
var restart = func(exe string) { // starts the new program and ends this one
	c := exec.Command(exe, "-after-update")
	c.Dir = filepath.Dir(exe)
	if err := c.Start(); err != nil {
		log.Println("restart:", err)
		showMessage("OpenTGA", "Update installiert. Bitte OpenTGA neu starten.\n\nОбновление установлено. Запустите OpenTGA снова.")
	}
	time.Sleep(300 * time.Millisecond)
	os.Exit(0)
}

// afterUpdate waits until the previous program has let go of its port and removes its file later.
func afterUpdate(ports []int) {
	for i := 0; i < 40; i++ {
		busy := false
		for _, p := range ports[:min(3, len(ports))] {
			busy = busy || isOurs(p)
		}
		if !busy {
			break
		}
		time.Sleep(250 * time.Millisecond)
	}
	time.Sleep(1500 * time.Millisecond) // the window engine of the previous program is still closing
}

func removeOldExe() {
	if exe, err := exePath(); err == nil {
		_ = os.Remove(oldExe(exe))
		_ = os.Remove(exe + ".neu")
	}
}
