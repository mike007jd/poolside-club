#!/bin/sh
# Encode matching Cycles renders and their retouched PNGs for the offline gallery.
set -eu
cd "$(dirname "$0")/.."
originals=${1:-out/originals}
finishes=${2:-out/finishes}

encode() {
    mkdir -p "$2/thumbs"
    for venue in sunset rain baths station aurora; do
        for shot in "$venue" "$venue-portrait"; do
            cwebp -quiet -mt -m 5 -q "$3" -sharp_yuv "$1/$shot.png" -o "$2/$shot.webp"
        done
        cwebp -quiet -mt -m 5 -q 85 -resize 384 240 -sharp_yuv "$1/$venue.png" -o "$2/thumbs/$venue.webp"
    done
}

encode "$originals" design/venues/base 88
encode "$finishes" design/venues 89
