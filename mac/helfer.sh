#!/bin/sh
# Übersetzt die drei kleinen Mac-Helfer nach mac/bin (braucht die Xcode-Befehlszeilenwerkzeuge)
set -e
cd "$(dirname "$0")"; mkdir -p bin; T="$(mktemp -d)"; trap 'rm -rf "$T"' EXIT
clang -O2 -Wall -arch arm64 -arch x86_64 -mmacosx-version-min=12.0 -o bin/termdeck-proz proz.c
for a in arm64 x86_64; do swiftc -O -swift-version 5 -target $a-apple-macos12.0 -Xlinker -sectcreate -Xlinker __TEXT -Xlinker __info_plist -Xlinker ton.plist -o "$T/$a" ton.swift; done
lipo -create -output bin/termdeck-ton "$T/arm64" "$T/x86_64"
for a in arm64 x86_64; do swiftc -O -swift-version 5 -target $a-apple-macos12.0 -o "$T/l-$a" lesen.swift; done
lipo -create -output bin/termdeck-lesen "$T/l-arm64" "$T/l-x86_64"
codesign --force -s - bin/termdeck-proz bin/termdeck-ton bin/termdeck-lesen 2>/dev/null
echo "Mac-Helfer sind fertig."
