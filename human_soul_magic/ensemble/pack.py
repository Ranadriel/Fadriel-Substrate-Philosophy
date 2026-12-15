"""Bundle the lab for file:// use. Private source data can only be written below .local."""
import argparse
import base64
import json
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
OUT = ROOT / '.local' / 'ensemble'


def pack(private=False):
    html = (HERE / 'index.html').read_text()
    for name in ['voices', 'score', 'render', 'audio', 'desk']:
        src = (HERE / (name+'.js')).read_text()
        assert '</script' not in src.lower()
        html = html.replace(f'<script src="{name}.js"></script>', f'<script>\n{src}\n</script>')
    css = (HERE / 'desk.css').read_text()
    html = html.replace('<link rel="stylesheet" href="desk.css">', f'<style>\n{css}\n</style>')
    OUT.mkdir(parents=True, exist_ok=True)
    path = OUT / ('Private listening desk.html' if private else 'The Held Beat.html')
    if private:
        if not path.resolve().is_relative_to((ROOT / '.local').resolve()):
            raise ValueError('Local source audio cannot be bundled outside the private cache')
        data = {}
        for key in ('source', 'guided'):
            wav = (OUT / (key+'.wav')).read_bytes()
            assert wav[:4] == b'RIFF' and wav[36:40] == b'data'
            assert int.from_bytes(wav[22:24], 'little') == 2
            assert int.from_bytes(wav[24:28], 'little') == 48000
            data[key] = base64.b64encode(wav).decode('ascii')
        html = html.replace('<!-- PRIVATE_LISTENING_DATA -->', '<script>window.privateListening='+
                            json.dumps(data,separators=(',',':'))+';</script>')
        html = html.replace('<title>The Held Beat', '<title>Local comparison • The Held Beat')
    path.write_text(html)
    print(path, path.stat().st_size)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--private', action='store_true', help='Also prepare the local C01 comparison')
    args = parser.parse_args()
    pack()
    if args.private:
        pack(private=True)
