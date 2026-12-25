#!/usr/bin/env bash
# Sets up a coding agent that runs on your own laptop (macOS or Ubuntu):
# Ollama + a Qwen model + OpenCode + the oh-my-opencode plugin.
#
#   curl -fsSL https://context-lab.com/llm-course/slides/week3/setup/setup.sh | bash
#
# Safe to run again: it skips whatever is already done and picks up where it stopped.
#
# Options (after "bash -s --" when piping from curl):
#   --check         show what would be installed, and change nothing
#   --model NAME    use this Ollama model instead of the one picked for your laptop
set -Eeuo pipefail

SITE="${COURSE_SETUP_URL:-https://context-lab.com/llm-course/slides/week3/setup}"
OPENCODE=1.19.6  # the plugin doesn't work with OpenCode 2 yet
CONTEXT=65536   # OpenCode needs at least 64k tokens; Ollama's own default is much less

say()  { STEP="$*"; printf '\n\033[1;32m==>\033[0m \033[1m%s\033[0m\n' "$*"; }
note() { printf '    %s\n' "$*"; }
have() { command -v "$1" >/dev/null 2>&1; }

# ---- If something goes wrong: a report to paste into a GitHub issue ----
ISSUES="https://github.com/ContextLab/llm-course/issues/new?title=Laptop+setup+problem"
LOG="$(mktemp)"   # what the quiet steps printed
STEP="starting"; SYSTEM="$(uname -sm)"; MODEL="not chosen yet"

version_of() { if have "$1"; then "$1" --version 2>&1 | grep -oE '[0-9]+(\.[0-9]+)+' | head -1; else echo "not installed"; fi || true; }

die() {
  trap - ERR
  set +e
  printf '\n\033[1;31mStopped:\033[0m %s\n' "$*" >&2
  {
    printf '\nRunning the setup again often fixes it. If it stops here again, please file an issue:\n'
    printf '  1. Open  %s\n' "$ISSUES"
    printf '  2. Copy everything between the two lines below, and paste it into the issue\n\n'
    printf -- '---------------- copy from here ----------------\n'
    {
      printf '**What happened:** %s\n' "$*"
      printf '**Step:** %s\n' "$STEP"
      printf '**Laptop:** %s\n' "$SYSTEM"
      printf '**Model:** %s\n' "$MODEL"
      printf '**Versions:** Ollama %s, OpenCode %s, Bun %s\n' "$(version_of ollama)" "$(version_of opencode)" "$(version_of bun)"
      printf '\n```\n'
      tr '\r' '\n' < "$LOG" | sed $'s/\033\\[[0-9;?]*[a-zA-Z]//g' | grep -v '^[[:space:]]*$' | tail -25
      printf '```\n'
    } | sed -e "s#$HOME#~#g" -e "s#$(id -un)#(me)#g"   # issues are public, so leave out your name
    printf -- '----------------- copy to here -----------------\n'
  } >&2
  rm -f "$LOG"
  exit 1
}
trap 'die "a command failed (line $LINENO): $BASH_COMMAND"' ERR

main() {
  local check=0 choice="" os arch ram vram=0 tag label size
  while [ $# -gt 0 ]; do
    case "$1" in
      --check) check=1 ;;
      --model) [ $# -ge 2 ] || die "--model needs a name"; choice="$2"; shift ;;
      *) die "unknown option: $1" ;;
    esac
    shift
  done
  export PATH="$HOME/.opencode/bin:$HOME/.bun/bin:/usr/local/bin:$PATH"

  # ---- What kind of laptop is this? ----
  os="$(uname -s)"; arch="$(uname -m)"
  case "$os" in
    Darwin) ram=$(( $(sysctl -n hw.memsize) / 1073741824 )) ;;
    Linux)
      ram=$(( $(awk '/^MemTotal/ {print $2}' /proc/meminfo) / 1048576 + 1 ))
      if have nvidia-smi; then
        vram="$(nvidia-smi --query-gpu=memory.total --format=csv,noheader,nounits 2>/dev/null | sort -n | tail -1 || true)"
        case "$vram" in ''|*[!0-9]*) vram=0 ;; *) vram=$(( (vram + 512) / 1024 )) ;; esac
      fi ;;
    *) die "this script is for macOS and Ubuntu. On Windows, use setup.ps1." ;;
  esac

  # The "q4_K_M" versions run on Ollama's llama.cpp engine. On a Mac, the plain names
  # get its MLX engine instead, which kept crashing on agent-sized prompts
  # (https://github.com/ollama/ollama/issues/19278).
  # The full Qwen4 takes about 26 GB of memory while it runs.
  if [ -n "$choice" ]; then
    tag="$choice"; label="$choice"; size=0
  elif [ "$os" = Darwin ] && [ "$arch" = arm64 ] && [ "$ram" -ge 36 ]; then
    tag="qwen4:35b-a3b-q4_K_M"; label="Qwen4 35B"; size=37
  elif [ "$os" = Linux ] && { [ "$ram" -ge 46 ] || { [ "$vram" -ge 24 ] && [ "$ram" -ge 30 ]; }; }; then
    tag="qwen4:35b-a3b-q4_K_M"; label="Qwen4 35B"; size=37
  elif { [ "$os" = Darwin ] && [ "$arch" = arm64 ] && [ "$ram" -ge 16 ]; } || [ "$vram" -ge 10 ] || [ "$ram" -ge 30 ]; then
    tag="qwen3.5:9b-q4_K_M"; label="Qwen3.5 9B"; size=8
  else
    tag="qwen3.5:4b-q4_K_M"; label="Qwen3.5 4B"; size=4
  fi
  local name; name="course-$(printf '%s' "$tag" | tr '/:' '--')"

  local system="Linux ($arch)"
  if [ "$os" = Darwin ]; then
    if [ "$arch" = arm64 ]; then system="Mac with Apple silicon"; else system="Mac with an Intel chip"; fi
  fi
  SYSTEM="$system, ${ram} GB of memory, graphics card: ${vram} GB"; MODEL="$tag"
  say "Your laptop"
  if [ "$vram" -gt 0 ]; then note "$system, ${ram} GB of memory, graphics card with ${vram} GB"
  else note "$system, ${ram} GB of memory"; fi
  note "Model to run on it: $label ($tag)$([ "$size" -gt 0 ] && echo ", about a ${size} GB download" || true)"
  case "$tag" in
    qwen4*) ;;
    *) note "(Qwen4 35B needs about 36 GB of memory. You can still use it through Hugging Face.)" ;;
  esac
  if [ "$check" = 1 ]; then note "Nothing was installed (--check)."; return 0; fi

  if [ "$size" -gt 0 ] && ! { have ollama && ollama show "$tag" >/dev/null 2>&1; }; then
    local free; free="$(df -Pk "$HOME" | awk 'NR==2 {print int($4 / 1048576)}')"
    [ "$free" -ge $((size + 10)) ] || die "you need about $((size + 10)) GB of free disk space, and have ${free} GB."
  fi

  # ---- Small tools the installers need ----
  if [ "$os" = Linux ]; then
    local missing=()
    for t in curl unzip zstd git; do have "$t" || missing+=("$t"); done
    if [ ${#missing[@]} -gt 0 ]; then
      say "Installing ${missing[*]}"
      have apt-get || die "please install these first: ${missing[*]}"
      local sudo=""; [ "$(id -u)" = 0 ] || sudo=sudo
      $sudo apt-get update -qq
      $sudo env DEBIAN_FRONTEND=noninteractive apt-get install -y -qq ca-certificates "${missing[@]}" >>"$LOG" 2>&1
    fi
  elif ! xcode-select -p >/dev/null 2>&1; then
    note "Git isn't installed. To add it later, run: xcode-select --install"
  fi

  # ---- Ollama ----
  say "Ollama (runs the model)"
  if have ollama; then note "already installed"
  else curl -fsSL https://ollama.com/install.sh | sh || die "Ollama couldn't be installed."; hash -r; fi
  start_ollama

  say "Model: $label"
  if ollama show "$tag" >/dev/null 2>&1; then note "already downloaded"
  elif ! ollama pull "$tag"; then
    note "That didn't work. Updating Ollama, then trying once more."
    curl -fsSL https://ollama.com/install.sh | sh; hash -r
    start_ollama
    ollama pull "$tag" 2> >(tee -a "$LOG" >&2) || die "the download failed. Check your connection and run this again: it continues where it stopped."
  fi
  local recipe; recipe="$(mktemp)"
  printf 'FROM %s\nPARAMETER num_ctx %s\n' "$tag" "$CONTEXT" > "$recipe"
  ollama create "$name" -f "$recipe" >>"$LOG" 2>&1 || { rm -f "$recipe"; die "Ollama couldn't prepare the model."; }
  rm -f "$recipe"
  note "ready, as $name"

  # ---- OpenCode and the plugin ----
  say "OpenCode (the coding agent)"
  local current; current="$(opencode --version 2>/dev/null | tr -d '[:alpha:] ' || true)"
  case "$current" in
    1.*) note "already installed ($current)" ;;
    *)
      if [ -n "$current" ]; then note "You have version $current. The plugin needs version 1, so I'm switching to $OPENCODE."; fi
      curl -fsSL https://opencode.ai/install | bash -s -- --version "$OPENCODE" >>"$LOG" 2>&1 || die "OpenCode couldn't be installed."; hash -r
      current="$(opencode --version 2>/dev/null | tr -d '[:alpha:] ' || true)"
      case "$current" in
        1.*) note "installed ($current)" ;;
        *) die "OpenCode $OPENCODE was installed, but the terminal finds ${current:-nothing} at $(command -v opencode || echo 'no location'). Remove that copy, then run this again." ;;
      esac ;;
  esac

  say "Bun (installs the plugin)"
  if have bun; then note "already installed"
  else curl -fsSL https://bun.sh/install | bash >>"$LOG" 2>&1 || die "Bun couldn't be installed."; hash -r; fi
  have bun || die "Bun was installed but can't be found. Open a new terminal and run this again."

  say "oh-my-opencode plugin"
  local folder="${XDG_CONFIG_HOME:-$HOME/.config}/opencode"
  if grep -qsE 'oh-my-(opencode|openagent)' "$folder/opencode.json" "$folder/opencode.jsonc"; then note "already installed"
  else
    bunx oh-my-openagent install --no-tui --platform=opencode --skip-auth \
      --claude=no --openai=no --gemini=no --copilot=no >>"$LOG" 2>&1 || die "the plugin couldn't be installed."
    note "installed"
  fi

  say "Settings"
  local script here
  here="$(cd "$(dirname "${BASH_SOURCE[0]:-.}")" 2>/dev/null && pwd || true)"
  if [ -n "${BASH_SOURCE[0]:-}" ] && [ -f "$here/configure.mjs" ]; then
    script="$here/configure.mjs"
  else
    script="$(mktemp -d)/configure.mjs"
    curl -fsSL "$SITE/configure.mjs" -o "$script" || die "couldn't download the settings script from $SITE."
  fi
  bun "$script" --model "$name" --label "$label" --context "$CONTEXT" 2>&1 | tee -a "$LOG" || die "the settings couldn't be saved."

  say "Starting OpenCode once"
  note "The first time, it downloads the plugin. That can take a few minutes."
  local listed; listed="$(opencode models ollama </dev/null 2>>"$LOG" || true)"
  grep -q "$name" <<<"$listed" || die "OpenCode doesn't list the model."

  rm -f "$LOG"
  say "All set!"
  note "1. Open a NEW terminal window."
  note "2. Go to your project's folder:  cd my-project"
  case "$tag" in
    qwen4*) note "3. Start the agent:              opencode" ;;
    *)
      note "3. Start the agent:              opencode --pure"
      note ""
      note "\"--pure\" leaves out the plugin, whose long instructions are slow on a smaller laptop."
      note "Leave off \"--pure\" when you use Qwen4 through Hugging Face." ;;
  esac
}

start_ollama() {
  local i
  for i in $(seq 1 60); do
    curl -fsS -m 2 http://127.0.0.1:11434/api/version >/dev/null 2>&1 && return 0
    if [ "$i" = 1 ]; then
      if [ "$(uname -s)" = Darwin ] && [ -d /Applications/Ollama.app ]; then open -a Ollama
      else nohup ollama serve >/dev/null 2>&1 & fi
    fi
    sleep 1
  done
  die "Ollama didn't start. Open the Ollama app, then run this again."
}

main "$@"
