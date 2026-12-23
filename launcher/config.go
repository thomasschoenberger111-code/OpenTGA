package main

import (
	"encoding/json"
	"os"
	"path/filepath"
)

const (
	defaultRepo   = "thomasschoenberger111-code/OpenTGA"
	defaultBranch = "dds-analogs" // the branch the finished versions are pushed to
)

type Config struct {
	Repo     string `json:"repo,omitempty"`
	Branch   string `json:"branch,omitempty"`
	TokenEnc string `json:"tokenEnc,omitempty"` // read-only GitHub token, encrypted with the Windows key store
}

func dataDir() string {
	if d := os.Getenv("OPENTGA_DATA"); d != "" {
		return d
	}
	if isPortable() {
		if d := filepath.Join(portableRoot(), "OpenTGA-Daten"); canWrite(d) {
			return d
		}
		return filepath.Join(os.TempDir(), "OpenTGA-Portable") // write-protected stick
	}
	base, err := os.UserConfigDir() // %APPDATA% on Windows
	if err != nil {
		base = "."
	}
	return filepath.Join(base, "OpenTGA")
}

func loadConfig(dir string) *Config {
	c := &Config{}
	if b, err := os.ReadFile(filepath.Join(dir, "config.json")); err == nil {
		_ = json.Unmarshal(b, c)
	}
	if c.Repo == "" {
		c.Repo = defaultRepo
	}
	if c.Branch == "" {
		c.Branch = defaultBranch
	}
	return c
}

func (c *Config) save(dir string) error {
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return err
	}
	b, _ := json.MarshalIndent(c, "", "  ")
	return os.WriteFile(filepath.Join(dir, "config.json"), b, 0o600)
}

func (c *Config) token() string {
	if t := os.Getenv("OPENTGA_UPDATE_TOKEN"); t != "" {
		return t
	}
	if c.TokenEnc == "" {
		return ""
	}
	t, err := unprotect(c.TokenEnc)
	if err != nil {
		return ""
	}
	return t
}

func (c *Config) setToken(t string) error {
	if t == "" {
		c.TokenEnc = ""
		return nil
	}
	enc, err := protect(t)
	if err != nil {
		return err
	}
	c.TokenEnc = enc
	return nil
}
