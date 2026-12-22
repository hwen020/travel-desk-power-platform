"""Stage experimental sources for conversion only. Do not deploy this intermediate package."""
import json
import shutil
from pathlib import Path
from uuid import uuid4
import sys

APP = 'Travel Desk Pages QA'


def prepare(root):
    root.mkdir()
    app = root/'app'
    shutil.copytree('src/canvas-app/TravelDesk', app)
    manifest = app/'CanvasManifest.json'
    data = json.loads(manifest.read_bytes())
    key = str(uuid4())
    data['Properties'].update(Name=APP, FileID=key, Id=key)
    data['PublishInfo']['AppName'] = APP
    if len(set(data['ScreenOrder'])) != 8:
        raise ValueError('Unexpected screen inventory')
    manifest.write_text(json.dumps(data), encoding='utf8')


if __name__ == '__main__':
    prepare(Path(sys.argv[1]))
