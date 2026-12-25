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
set -euo pipefail

SITE="${COURSE_SETUP_URL:-https://context-lab.com/llm-course/slides/week3/setup}"
OPENCODE=1.19.6  # the plugin doesn't work with OpenCode 2 yet
CONTEXT=65536   # OpenCode needs at least 64k tokens; Ollama's own default is much less

say()  { printf '\n\033[1;32m==>\033[0m \033[1m%s\033[0m\n' "$*"; }
note() { printf '    %s\n' "$*"; }
die()  { printf '\n\033[1;31mStopped:\033[0m %s\n' "$*" >&2; exit 1; }
have() { command -v "$1" >/dev/null 2>&1; }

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
      $sudo env DEBIAN_FRONTEND=noninteractive apt-get install -y -qq ca-certificates "${missing[@]}" >/dev/null
    fi
  elif ! xcode-select -p >/dev/null 2>&1; then
    note "Git isn't installed. To add it later, run: xcode-select --install"
  fi

  # ---- Ollama ----
  say "Ollama (runs the model)"
  if have ollama; then note "already installed"
  else curl -fsSL https://ollama.com/install.sh | sh; hash -r; fi
  start_ollama

  say "Model: $label"
  if ollama show "$tag" >/dev/null 2>&1; then note "already downloaded"
  elif ! ollama pull "$tag"; then
    note "That didn't work. Updating Ollama, then trying once more."
    curl -fsSL https://ollama.com/install.sh | sh; hash -r
    start_ollama
    ollama pull "$tag" || die "the download failed. Check your connection and run this again: it continues where it stopped."
  fi
  local recipe; recipe="$(mktemp)"
  printf 'FROM %s\nPARAMETER num_ctx %s\n' "$tag" "$CONTEXT" > "$recipe"
  ollama create "$name" -f "$recipe" >/dev/null 2>&1 || { rm -f "$recipe"; die "Ollama couldn't prepare the model."; }
  rm -f "$recipe"
  note "ready, as $name"

  # ---- OpenCode and the plugin ----
  say "OpenCode (the coding agent)"
  local current; current="$(opencode --version 2>/dev/null | tr -d '[:alpha:] ' || true)"
  case "$current" in
    1.*) note "already installed ($current)" ;;
    *)
      if [ -n "$current" ]; then note "You have version $current. The plugin needs version 1, so I'm switching to $OPENCODE."; fi
      curl -fsSL https://opencode.ai/install | bash -s -- --version "$OPENCODE" >/dev/null; hash -r
      current="$(opencode --version 2>/dev/null | tr -d '[:alpha:] ' || true)"
      case "$current" in
        1.*) note "installed ($current)" ;;
        *) die "OpenCode $OPENCODE was installed, but the terminal finds ${current:-nothing} at $(command -v opencode || echo 'no location'). Remove that copy, then run this again." ;;
      esac ;;
  esac

  say "Bun (installs the plugin)"
  if have bun; then note "already installed"
  else curl -fsSL https://bun.sh/install | bash >/dev/null; hash -r; fi
  have bun || die "Bun was installed but can't be found. Open a new terminal and run this again."

  say "oh-my-opencode plugin"
  local folder="${XDG_CONFIG_HOME:-$HOME/.config}/opencode"
  if grep -qsE 'oh-my-(opencode|openagent)' "$folder/opencode.json" "$folder/opencode.jsonc"; then note "already installed"
  else
    bunx oh-my-openagent install --no-tui --platform=opencode --skip-auth \
      --claude=no --openai=no --gemini=no --copilot=no >/dev/null || die "the plugin couldn't be installed. Run this again."
    note "installed"
  fi

  say "Settings"
  local script here
  here="$(cd "$(dirname "${BASH_SOURCE[0]:-.}")" 2>/dev/null && pwd || true)"
  if [ -n "${BASH_SOURCE[0]:-}" ] && [ -f "$here/configure.mjs" ]; then
    bun "$here/configure.mjs" --model "$name" --label "$label" --context "$CONTEXT"
  else
    script="$(mktemp -d)/configure.mjs"
    curl -fsSL "$SITE/configure.mjs" -o "$script" || die "couldn't download the settings script from $SITE."
    bun "$script" --model "$name" --label "$label" --context "$CONTEXT"
  fi

  say "Starting OpenCode once"
  note "The first time, it downloads the plugin. That can take a few minutes."
  local listed; listed="$(opencode models ollama 2>/dev/null || true)"
  grep -q "$name" <<<"$listed" || die "OpenCode doesn't list the model. Please send this whole output to your instructor."

  say "All set!"
  note "1. Open a NEW terminal window."
  note "2. Go to your project's folder:  cd my-project"
  note "3. Start the agent:              opencode"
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
