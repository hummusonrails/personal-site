#!/bin/zsh
# Renders the share image, product images and app icons from the print files, and the favicons from icon.svg.
# Needs Google Chrome, ImageMagick (magick) and librsvg (rsvg-convert). Run: npm run cups:images
set -e
here=${0:A:h}; root=${here:h:h:h}; pub=$root/public/cups; tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
chrome="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"

# shoot <name> <width> <height> <view>: headless Chrome with software WebGL, the cup drawn as on the site.
shoot() {
  "$chrome" --headless=new --hide-scrollbars --use-angle=swiftshader --enable-unsafe-swiftshader \
    --allow-file-access-from-files --force-device-scale-factor=1 --default-background-color=00000000 --window-size=$2,$3 --virtual-time-budget=20000 \
    --user-data-dir=$tmp/profile --screenshot=$tmp/$1.png "file://$here/render.html#w=$2&h=$3&dpr=1&$4" 2>/dev/null
}
price=$(node -p 'Math.min(...Object.values(require(process.argv[1]).options).map((o) => o.price))' $root/src/data/cups.json)
# Three cups on a glossy dark stage: black on black at the back left, white letters in front, a gold pasuk at the right.
shoot og            1200 630  "og=1&price=$price&dist=470&lift=12&tilt=60&pan=-22&cups=galaxy:-125:115:180:none|white:170:115:183:gold|white:25:-30:0:white"
# Product images for search and the cards on the home page, on the site's mist; the banner on the dark stage.
mist=%23eef2f4
shoot cup-1x1       1200 1200 "bg=$mist&model=white&dist=330&lift=-3"
shoot cup-black-1x1 1200 1200 "bg=$mist&model=galaxy&dist=330&lift=-3"
shoot cup-4x3       1200 900  "bg=$mist&model=white&dist=315&lift=-3"
shoot cup-16x9      1600 900  "bg=$mist&model=white&dist=255&lift=-3"
shoot card-black    900  1100 "bg=$mist&dist=330&lift=-3&cups=galaxy:0:0:0:none"
shoot card-white    900  1100 "bg=$mist&dist=330&lift=-3&cups=white:0:0:0:white"
shoot card-gold     900  1100 "bg=$mist&dist=330&lift=-3&cups=white:0:0:0:gold"
shoot card-pasuk    900  1100 "bg=$mist&dist=330&lift=-3&cups=white:0:0:183:white"
# The banner keeps both cups in its right 45%, under the light, so the words on its left never run into them.
shoot banner        1600 900  "og=1&bare=1&glow=74%25&dist=600&lift=6&tilt=55&pan=-148&cups=white:-64:40:-12:white|white:64:40:178:gold"
shoot cup-still     760  760  "bg=transparent&model=white&dist=300&lift=-4"
shoot icon-any      1024 1024 "bg=%23dfe7ec&model=white&dist=360&lift=-2"
shoot icon-mask     1024 1024 "bg=%23dfe7ec&model=white&dist=470&lift=-2"

mkdir -p $pub/share
magick $tmp/og.png -strip -quality 88 $pub/share/og.jpg
for f in cup-1x1 cup-black-1x1 cup-4x3 cup-16x9 card-black card-white card-gold card-pasuk banner; do magick $tmp/$f.png -strip -quality 86 $pub/share/$f.jpg; done
magick $tmp/cup-still.png -quality 88 $pub/cup-white.webp
magick $tmp/icon-any.png -resize 180x180 $pub/apple-touch-icon.png
magick $tmp/icon-any.png -resize 192x192 $pub/icon-192.png
magick $tmp/icon-any.png -resize 512x512 $pub/icon-512.png
magick $tmp/icon-mask.png -resize 512x512 $pub/icon-mask.png
for n in 16 32 48 96; do rsvg-convert -w $n -h $n $pub/icon.svg -o $tmp/fav-$n.png; done
magick $tmp/fav-16.png $tmp/fav-32.png $tmp/fav-48.png $pub/favicon.ico
cp $tmp/fav-96.png $pub/favicon-96.png
echo "Wrote public/share/*.jpg, cup-white.webp, favicon.ico, favicon-96.png, apple-touch-icon.png, icon-192.png, icon-512.png, icon-mask.png"
