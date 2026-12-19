#!/bin/sh
set -eu
cd "$(dirname "$0")/../.."
node -e "if(Number(process.versions.node.split('.')[0])<24)process.exit(1)" || { echo 'Install Node 24 or later.'; exit 1; }
python3 -c 'import gi; gi.require_version("Gtk","3.0"); gi.require_version("WebKit2","4.1"); from gi.repository import Gtk, WebKit2' || { echo 'Install Python 3, PyGObject, GTK 3 and WebKitGTK 4.1.'; exit 1; }
test -f workspace/node_modules/yaml/package.json || { echo 'Run npm ci --prefix workspace in the project root first.'; exit 1; }
data=${XDG_DATA_HOME:-"$HOME/.local/share"}
app="$data/learn-workspace"
mkdir -p "$app/workspace/node_modules" "$app/hooks" "$data/applications" "$HOME/.local/bin"
cp -R workspace/adapters workspace/ui workspace/linux workspace/*.mjs workspace/package.json workspace/recall.js "$app/workspace/"
cp -R workspace/node_modules/yaml "$app/workspace/node_modules/"
cp hooks/plan.ts hooks/format.ts "$app/hooks/"
cp LICENSE "$app/"
launcher="$HOME/.local/bin/learn-workspace"
cat > "$launcher" <<'LAUNCH'
#!/bin/sh
export PATH="$HOME/.local/bin:$PATH"
config=${XDG_CONFIG_HOME:-"$HOME/.config"}/learn-workspace
if [ -z "${SYMPOSIUM_VAULT:-}" ] && [ -s "$config/symposium" ]; then
  SYMPOSIUM_VAULT=$(cat "$config/symposium")
  export SYMPOSIUM_VAULT
fi
exec python3 "${XDG_DATA_HOME:-$HOME/.local/share}/learn-workspace/workspace/linux/learn.py" "$@"
LAUNCH
chmod 755 "$launcher"
cat > "$data/applications/learn-workspace.desktop" <<ENTRY
[Desktop Entry]
Name=Learn
Comment=Lessons, exploration and your personal Atlas
Type=Application
Categories=Education;
Icon=$app/workspace/linux/learn.svg
Exec="$launcher"
StartupWMClass=learn-workspace
Terminal=false
ENTRY
echo 'Installed Learn. Find it in your applications menu.'
