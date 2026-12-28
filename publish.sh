#!/bin/bash
# Crea bundle.json firmato, che le app installate scaricano da sole. Prima aumenta VERSION in assets/engine.js. Serve coach.keystore, che non sta nel repository.
set -euo pipefail
cd "$(dirname "$0")"
for f in engine app read world; do node --check "assets/$f.js"; done
cat assets/engine.js assets/world.js assets/app.js > build/all.js && node --check build/all.js # nomi doppi tra i due file
dup=$(grep -ohE '^function [A-Za-z_$]+' assets/engine.js assets/app.js | sort | uniq -d); [ -z "$dup" ] || { echo "funzioni doppie: $dup"; exit 1; }
node test.js >/dev/null
openssl pkcs12 -in coach.keystore -passin pass:coachogame -nodes -nocerts 2>/dev/null | openssl pkey -out build/key.pem
trap 'rm -f build/key.pem' EXIT
node -e '
const fs=require("fs"),c=require("crypto"),v=require("./assets/engine.js").VERSION;
const files={};for(const f of ["index.html","engine.js","app.js","read.js"])files[f]=fs.readFileSync("assets/"+f,"utf8");
const tag="<script src=\"world.js\"></script>",w=fs.readFileSync("assets/world.js","utf8");if(!files["index.html"].includes(tag)||/<\/script/i.test(w))throw new Error("world.js");
files["index.html"]=files["index.html"].replace(tag,()=>"<script>"+w+"</script>"); // le app installate scaricano solo quattro file
const payload=JSON.stringify({version:v,needs:3,files});
fs.writeFileSync("bundle.json",JSON.stringify({sig:c.sign("sha256",payload,fs.readFileSync("build/key.pem")).toString("base64"),payload}));'
