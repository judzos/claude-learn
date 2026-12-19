#!/usr/bin/env python3
"""Learn desktop. Keep the web view on the private, per-launch server."""
from pathlib import Path
import os
import re
import select
import signal
import subprocess
import sys
import gi

gi.require_version('Gtk', '3.0')
gi.require_version('WebKit2', '4.1')
from gi.repository import Gio, GLib, Gtk, WebKit2

ROOT = Path(__file__).resolve().parents[1]


def start(args):
    env = os.environ.copy()
    env['PATH'] = str(Path.home() / '.local/bin') + ':' + env['PATH']
    process = subprocess.Popen(['node', str(ROOT / 'app.mjs'), '--port', '0', *args],
                               stdout=subprocess.PIPE, env=env, text=True)
    try:
        if not select.select([process.stdout], [], [], 30)[0]:
            raise RuntimeError('Timed out while opening your learning folder.')
        line = process.stdout.readline().strip()
        match = re.fullmatch(r'Learn  (http://127\.0\.0\.1:\d+/)', line)
        if not match:
            raise RuntimeError('Could not open Learn. Check Node 24+ and the workspace folder.')
        return process, match[1]
    except BaseException:
        stop(process)
        raise


def stop(process):
    if process.poll() is None:
        process.terminate()
        try:
            process.wait(timeout=4)
        except subprocess.TimeoutExpired:
            process.kill()
            process.wait()


def desktop(url):
    window = Gtk.Window(title='Learn')
    window.set_default_size(1190, 800)
    window.set_icon_from_file(str(ROOT / 'linux/learn.svg'))
    view = WebKit2.WebView.new_with_context(WebKit2.WebContext.new_ephemeral())

    def policy(webview, decision, kind):
        if kind not in (WebKit2.PolicyDecisionType.NAVIGATION_ACTION,
                        WebKit2.PolicyDecisionType.NEW_WINDOW_ACTION):
            return False
        action = decision.get_navigation_action()
        uri = action.get_request().get_uri()
        if uri == url or uri.startswith(url + '#'):
            return False
        decision.ignore()
        if action.is_user_gesture() and uri.startswith(('https://', 'http://')):
            Gio.AppInfo.launch_default_for_uri(uri, None)
        return True

    view.connect('decide-policy', policy)
    window.add(view)
    window.connect('destroy', Gtk.main_quit)
    window.show_all()
    view.load_uri(url)
    GLib.unix_signal_add(GLib.PRIORITY_DEFAULT, signal.SIGTERM, Gtk.main_quit)
    Gtk.main()


if __name__ == '__main__':
    GLib.set_application_name('Learn')
    GLib.set_prgname('learn-workspace')
    check = '--check' in sys.argv
    args = [a for a in sys.argv[1:] if a != '--check']
    try:
        process, url = start(args)
    except Exception as exc:
        if check:
            raise
        dialog = Gtk.MessageDialog(text=str(exc), message_type=Gtk.MessageType.ERROR,
                                   buttons=Gtk.ButtonsType.CLOSE)
        dialog.run()
        dialog.destroy()
        sys.exit(1)
    try:
        if check:
            print('GTK, WebKit and local Learn server ready')
        else:
            desktop(url)
    finally:
        stop(process)
