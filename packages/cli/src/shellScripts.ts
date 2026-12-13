/**
 * Shell completion scripts printed by `vocab completion <shell>`. Both ask the CLI
 * itself for candidates (`vocab __complete -- <words…>`, last word = the one being
 * completed), so they never go stale as commands change.
 */
export const ZSH_SCRIPT = `#compdef vocab
# zsh completion for vocab. Load it with one of:
#   eval "$(vocab completion zsh)"                  (in ~/.zshrc, after compinit)
#   vocab completion zsh > "\${fpath[1]}/_vocab"     (then restart zsh)

_vocab() {
  local -a candidates
  candidates=(\${(f)"$(vocab __complete -- "\${(@)words[2,CURRENT]}" 2>/dev/null)"})
  if [[ \${words[CURRENT-1]} == --data ]]; then
    _files
  elif (( \${#candidates} )); then
    compadd -a candidates
  fi
}

# Same detection as cobra-generated completions: autoloaded from fpath, or eval'd.
if [[ "\${funcstack[1]}" == _vocab ]]; then
  _vocab "$@"
elif (( \${+functions[compdef]} )); then
  compdef _vocab vocab
else
  print -u2 "vocab: zsh completion needs compinit. Add 'autoload -Uz compinit && compinit' to ~/.zshrc before loading it."
fi
`;

export const BASH_SCRIPT = `# bash completion for vocab. Load it with:
#   eval "$(vocab completion bash)"    (in ~/.bashrc)

_vocab() {
  local IFS=$'\\n'
  local cur=\${COMP_WORDS[COMP_CWORD]}
  if [[ \${COMP_WORDS[COMP_CWORD-1]} == --data ]]; then
    COMPREPLY=($(compgen -f -- "$cur"))
    return
  fi
  COMPREPLY=($(vocab __complete -- "\${COMP_WORDS[@]:1:COMP_CWORD}" 2>/dev/null))
}

complete -F _vocab vocab
`;
