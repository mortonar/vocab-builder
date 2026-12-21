# Records the README screenshots of the `vocab` command-line app with VHS
# (https://github.com/charmbracelet/vhs). Run from the repo root after
# `npm run build && npm link -w packages/cli`:
#
#   vhs screenshots/cli.tape
#
# It works on a copy of screenshots/sample-words.json and makes no dictionary
# lookups, so the output only changes when the CLI does.

Output screenshots/out/cli/vocab.gif

Require vocab

Set Shell bash
Set Theme "Catppuccin Mocha"
Set FontSize 18
Set Width 1100
Set Height 600
Set Padding 24
Set TypingSpeed 60ms

Env VOCAB_DATA "/tmp/vocab-screenshots.json"
Env TZ "UTC"

Hide
Type "cp screenshots/sample-words.json $VOCAB_DATA && clear"
Enter
Wait
Show

# One-off commands from the shell.
Type "vocab list --sort weakest"
Sleep 400ms
Enter
Wait
Sleep 1.5s
Screenshot screenshots/out/cli/list.png

Hide
Type "clear"
Enter
Wait
Show

# The interactive prompt, with Tab completing commands and saved words.
Type "vocab"
Sleep 400ms
Enter
Wait /vocab> $/
Sleep 500ms
Type "sh"
Sleep 300ms
Tab
Sleep 300ms
Type "lac"
Sleep 300ms
Tab
Sleep 500ms
Enter
Wait /vocab> $/
Sleep 1.5s
Screenshot screenshots/out/cli/show.png

# Tab completion from the bundled dictionary word list.
Type "add halc"
Sleep 300ms
Tab
Sleep 300ms
Tab
Sleep 1.5s
Screenshot screenshots/out/cli/completion.png
Sleep 1s

Ctrl+U
Type "exit"
Enter
Sleep 500ms
