# englishWords.json

Word list for Dictionary typeahead suggestions, vendored from
[`word-list`](https://github.com/sindresorhus/word-list) by Sindre Sorhus (MIT License),
~274k English words, one lowercase word per entry, alphabetically sorted.

Regenerate from the repo root with:

```
npm install --no-save word-list
node -e "const fs=require('fs');const words=fs.readFileSync('node_modules/word-list/words.txt','utf8').split('\n').map(w=>w.trim()).filter(Boolean);fs.writeFileSync('apps/mobile/src/data/englishWords.json',JSON.stringify(words));"
npm uninstall word-list
```
