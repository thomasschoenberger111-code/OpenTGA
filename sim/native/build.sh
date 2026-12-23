#!/bin/sh
# C kernel of the gas step -> src/gaswasm.js (needs clang and wasm-ld; the result is part of the repository)
set -e; cd "$(dirname "$0")"
clang --target=wasm32 -O3 -mbulk-memory -msign-ext -ffp-contract=off -fno-math-errno -nostdlib -Wall -Wl,--no-entry -Wl,--import-memory -Wl,--export=__heap_base -Wl,-z,stack-size=16384 -o /tmp/gas.wasm gas.c
printf '// built by native/build.sh from native/gas.c\nexport const GAS = "%s";\n' "$(base64 -w0 /tmp/gas.wasm)" > ../src/gaswasm.js
wc -c /tmp/gas.wasm
