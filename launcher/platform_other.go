//go:build !windows

package main

import (
	"encoding/base64"
	"fmt"
	"log"
)

// Development and test builds on Linux/macOS: no window, no installation.
func launchApp(url, profileDir string) (func() error, error) {
	fmt.Println("OpenTGA läuft auf", url)
	return nil, nil
}
func protect(s string) (string, error) { return base64.StdEncoding.EncodeToString([]byte(s)), nil }
func unprotect(s string) (string, error) {
	b, err := base64.StdEncoding.DecodeString(s)
	return string(b), err
}
func selfInstall() (string, bool)    { return "", false }
func doUninstall()                   {}
func showMessage(title, text string) { log.Println(title+":", text) }
