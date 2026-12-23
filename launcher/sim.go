package main

import (
	"bytes"
	"compress/gzip"
	_ "embed"
	"io"
	"sync"
)

// The fire simulator (sim/ in the repository), one packed page.
//
//go:embed app/sim.html.gz
var simPacked []byte

var simPage = sync.OnceValue(func() []byte {
	z, err := gzip.NewReader(bytes.NewReader(simPacked))
	if err != nil {
		return []byte("<!doctype html><p>" + err.Error())
	}
	b, err := io.ReadAll(z)
	if err != nil {
		return []byte("<!doctype html><p>" + err.Error())
	}
	return b
})
