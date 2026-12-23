"""Local server for the parts of Sega Paint, laid out as they will stand on GitHub Pages: /engine/ /editor/ /magazine/
from this folder, /songs/ = player/songs with player/library in it as /songs/library/. No caching, so changes always reach
the browser. As on Pages, only files are served (no lists of folders) and the case of the letters in an address matters.
It only serves: the art editor (player/art.html) and its saves stay with tools/serve.py.
usage: python split/dev.py [port]  (8768)"""
import http.server, os, socket, sys, threading
from urllib.parse import unquote, urlsplit

HERE = os.path.realpath(os.path.dirname(os.path.abspath(__file__)))
PLAYER = os.path.join(os.path.dirname(HERE), 'player')
PARTS = [('/songs/library/', os.path.join(PLAYER, 'library')), ('/songs/', os.path.join(PLAYER, 'songs')),
         *((f'/{p}/', os.path.join(HERE, p)) for p in ('engine', 'editor', 'magazine'))]


class Pages(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, '.js': 'text/javascript', '.json': 'application/json',
                      '.wasm': 'application/wasm', '.css': 'text/css', '.png': 'image/png', '.md': 'text/markdown; charset=utf-8'}

    def translate_path(self, path):
        path = unquote(urlsplit(path).path)
        for url, folder in PARTS:
            if path.startswith(url) or path + '/' == url:
                names = [n for n in path[len(url):].split('/') if n]
                full = os.path.join(folder, *names)
                if '..' not in names and os.path.realpath(full) == full:  # realpath gives the letters as they are on the disk
                    return full + ('/' if path.endswith('/') else '')
        return os.path.join(HERE, 'no such file')

    def do_GET(self):
        if urlsplit(self.path).path == '/':  # only here, for convenience
            self.send_response(302)
            self.send_header('Location', '/editor/')
            self.end_headers()
        else:
            super().do_GET()

    def list_directory(self, path):
        self.send_error(404)

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()


class Server6(http.server.ThreadingHTTPServer):
    address_family = socket.AF_INET6


if __name__ == '__main__':
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8768
    print(f'editor: http://localhost:{port}/editor/  ·  magazine: http://localhost:{port}/magazine/', flush=True)
    # 'localhost' tries IPv6 first: answer there too (loopback only), or every request waits for the fallback
    try:
        threading.Thread(target=Server6(('::1', port), Pages).serve_forever, daemon=True).start()
    except OSError:
        pass
    http.server.ThreadingHTTPServer(('127.0.0.1', port), Pages).serve_forever()
