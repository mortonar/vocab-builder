# englishWords.json

Word list for typeahead suggestions (the app's Dictionary search and the CLI's tab completion),
vendored from [`word-list`](https://github.com/sindresorhus/word-list) by Sindre Sorhus (MIT License),
~274k English words, one lowercase word per entry.

The list **must stay sorted by plain string comparison** (JavaScript `<`): suggestions use a
binary search to find a prefix's matches. `test/englishWords.test.ts` enforces this.

Regenerate from the repo root with:

```
npm install --no-save word-list
node -e "const fs=require('fs');const words=fs.readFileSync('node_modules/word-list/words.txt','utf8').split('\n').map(w=>w.trim()).filter(Boolean);words.sort((a,b)=>a<b?-1:a>b?1:0);fs.writeFileSync('packages/core/data/englishWords.json',JSON.stringify(words));"
npm uninstall word-list
```
