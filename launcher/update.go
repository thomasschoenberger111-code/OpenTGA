package main

import (
	"bytes"
	"crypto/sha1"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"time"
)

var apiBase = "https://api.github.com"

// The program is one file, OpenTGA.html, in the repository. An update downloads the newest version of that file from the
// branch, checks it against the git checksum of the file (blob sha) and keeps the previous one for the way back.

type Remote struct {
	Commit  string `json:"commit"`
	Message string `json:"message"`
	Date    string `json:"date"`
}

type Meta struct {
	Blob      string `json:"blob"`
	Commit    string `json:"commit"`
	Date      string `json:"date"`
	Message   string `json:"message"`
	Installed string `json:"installed"`
}

type Updater struct {
	Repo, Branch, Token string
	HTTP                *http.Client
}

func blobSHA(b []byte) string { // the checksum git stores for a file
	h := sha1.New()
	fmt.Fprintf(h, "blob %d\x00", len(b))
	h.Write(b)
	return hex.EncodeToString(h.Sum(nil))
}

func looksLikeApp(b []byte) bool {
	head := b
	if len(head) > 4000 {
		head = head[:4000]
	}
	return len(b) > 100000 && bytes.Contains(head, []byte("<title>OpenTGA"))
}

func (u *Updater) get(path, accept string) (*http.Response, error) {
	req, _ := http.NewRequest("GET", apiBase+path, nil)
	req.Header.Set("User-Agent", "OpenTGA-Launcher")
	req.Header.Set("Accept", accept)
	if u.Token != "" {
		req.Header.Set("Authorization", "Bearer "+u.Token)
	}
	cl := u.HTTP
	if cl == nil {
		cl = &http.Client{Timeout: 60 * time.Second}
	}
	r, err := cl.Do(req)
	if err != nil {
		return nil, fmt.Errorf("keine Verbindung zu GitHub: %v", err)
	}
	if r.StatusCode != 200 {
		r.Body.Close()
		switch {
		case r.StatusCode == 404 && u.Token == "":
			return nil, errors.New("Repository nicht gefunden – es ist privat: bitte den Update-Zugang (Token) eintragen")
		case r.StatusCode == 404:
			return nil, errors.New("Repository oder Datei nicht gefunden – das Token hat keinen Lesezugriff auf das Repository")
		case r.StatusCode == 401:
			return nil, errors.New("Token ungültig oder abgelaufen")
		case r.StatusCode == 403:
			return nil, errors.New("GitHub verweigert den Zugriff (Token-Rechte oder Anfragelimit)")
		}
		return nil, fmt.Errorf("GitHub antwortet mit %d", r.StatusCode)
	}
	return r, nil
}

// Latest: the newest commit on the branch that changed OpenTGA.html
func (u *Updater) Latest() (*Remote, error) {
	r, err := u.get(fmt.Sprintf("/repos/%s/commits?path=OpenTGA.html&sha=%s&per_page=1", u.Repo, url.QueryEscape(u.Branch)), "application/vnd.github+json")
	if err != nil {
		return nil, err
	}
	defer r.Body.Close()
	var list []struct {
		Sha    string `json:"sha"`
		Commit struct {
			Message   string `json:"message"`
			Committer struct {
				Date string `json:"date"`
			} `json:"committer"`
		} `json:"commit"`
	}
	if err := json.NewDecoder(r.Body).Decode(&list); err != nil || len(list) == 0 {
		return nil, errors.New("keine Version auf dem Zweig '" + u.Branch + "' gefunden")
	}
	return &Remote{Commit: list[0].Sha, Message: summarize(list[0].Commit.Message), Date: list[0].Commit.Committer.Date}, nil
}

// the commit text as "what is new": without the attribution lines, not too long
func summarize(msg string) string {
	var keep []string
	for _, l := range strings.Split(strings.TrimSpace(msg), "\n") {
		if strings.HasPrefix(l, "Co-Authored-By:") || strings.HasPrefix(l, "Claude-Session:") {
			continue
		}
		keep = append(keep, strings.TrimRight(l, " \r"))
	}
	out := strings.TrimSpace(strings.Join(keep, "\n"))
	if r := []rune(out); len(r) > 900 {
		out = string(r[:900]) + "…"
	}
	return out
}

// Download: the file at exactly that commit, checked against its git checksum
func (u *Updater) Download(rm *Remote) ([]byte, string, error) {
	p := fmt.Sprintf("/repos/%s/contents/OpenTGA.html?ref=%s", u.Repo, rm.Commit)
	mr, err := u.get(p, "application/vnd.github+json")
	if err != nil {
		return nil, "", err
	}
	var info struct {
		Sha string `json:"sha"`
	}
	err = json.NewDecoder(mr.Body).Decode(&info)
	mr.Body.Close()
	if err != nil || info.Sha == "" {
		return nil, "", errors.New("Dateiinformation unlesbar")
	}
	fr, err := u.get(p, "application/vnd.github.raw+json")
	if err != nil {
		return nil, "", err
	}
	defer fr.Body.Close()
	b, err := io.ReadAll(io.LimitReader(fr.Body, 64<<20))
	if err != nil {
		return nil, "", err
	}
	if blobSHA(b) != info.Sha {
		return nil, "", errors.New("Prüfsumme stimmt nicht – Download verworfen")
	}
	if !looksLikeApp(b) {
		return nil, "", errors.New("die Datei sieht nicht wie OpenTGA aus – verworfen")
	}
	return b, info.Sha, nil
}

func appDir(dir string) string { return filepath.Join(dir, "app") }

func readMeta(dir string) *Meta {
	b, err := os.ReadFile(filepath.Join(appDir(dir), "meta.json"))
	if err != nil {
		return nil
	}
	m := &Meta{}
	if json.Unmarshal(b, m) != nil {
		return nil
	}
	return m
}

func applyUpdate(dir string, b []byte, blob string, rm *Remote) error {
	ad := appDir(dir)
	if err := os.MkdirAll(ad, 0o755); err != nil {
		return err
	}
	f, tmp := filepath.Join(ad, "OpenTGA.html"), filepath.Join(ad, "OpenTGA.html.tmp")
	if err := os.WriteFile(tmp, b, 0o644); err != nil {
		return err
	}
	if old, err := os.ReadFile(f); err == nil {
		_ = os.WriteFile(filepath.Join(ad, "OpenTGA.prev.html"), old, 0o644)
	}
	_ = os.Remove(f) // rename over an existing file fails on Windows
	if err := os.Rename(tmp, f); err != nil {
		return err
	}
	m, _ := json.Marshal(Meta{Blob: blob, Commit: rm.Commit, Date: rm.Date, Message: rm.Message, Installed: time.Now().UTC().Format(time.RFC3339)})
	return os.WriteFile(filepath.Join(ad, "meta.json"), m, 0o644)
}

func rollback(dir string) {
	ad := appDir(dir)
	for _, n := range []string{"OpenTGA.html", "OpenTGA.prev.html", "OpenTGA.html.tmp", "meta.json"} {
		_ = os.Remove(filepath.Join(ad, n))
	}
}

// Current: which version runs. A downloaded file wins if it is intact and not older than the build of this program.
type Current struct {
	HTML   []byte
	Blob   string
	Commit string
	Date   string
	Source string // "update" or "bundled"
}

func chooseApp(dir string, embedded []byte, bundledCommit, buildTime string) Current {
	bundled := Current{HTML: embedded, Blob: blobSHA(embedded), Commit: bundledCommit, Source: "bundled"}
	m := readMeta(dir)
	if m == nil {
		return bundled
	}
	b, err := os.ReadFile(filepath.Join(appDir(dir), "OpenTGA.html"))
	if err != nil || blobSHA(b) != m.Blob || !looksLikeApp(b) {
		return bundled
	}
	if buildTime != "" && m.Date != "" { // a newly delivered program with a newer built-in version wins over an old download
		bt, e1 := time.Parse(time.RFC3339, buildTime)
		md, e2 := time.Parse(time.RFC3339, m.Date)
		if e1 == nil && e2 == nil && !md.After(bt) {
			return bundled
		}
	}
	return Current{HTML: b, Blob: m.Blob, Commit: m.Commit, Date: m.Date, Source: "update"}
}
