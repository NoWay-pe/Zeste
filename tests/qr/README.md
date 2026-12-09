# Test du QR code

`qr.test.mjs` encode des textes de 1 à 213 octets (versions 1 à 10 du QR code) avec `qr.js`, et relit chaque code avec jsQR,
un décodeur indépendant. jsQR n'est pas une dépendance de l'appli : l'installer à part.

```sh
mkdir -p /tmp/qrtest && (cd /tmp/qrtest && npm i jsqr@1.4.0)
JSQR_DIR=/tmp/qrtest/node_modules node tests/qr/qr.test.mjs
```
