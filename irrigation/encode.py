"""Prepare local, verified JPEGs as 224x224 RGB for the frozen MobileNet encoder."""
import hashlib
import json
import sys
from pathlib import Path
from PIL import Image, ImageOps


def encode(index, cache, output):
    with open(output,'wb') as stream:
        for name,_,url,sha,*_ in json.loads(Path(index).read_text()):
            p = Path(cache)/name
            if not p.exists():
                from urllib.request import urlopen
                if not url.startswith('https://raw.githubusercontent.com/spMohanty/PlantVillage-Dataset/'):
                    raise ValueError('未知来源')
                with urlopen(url,timeout=30) as resp:
                    p.write_bytes(resp.read())
            b = p.read_bytes()
            if hashlib.sha1(b'blob %d\0'%len(b)+b).hexdigest()!=sha:
                raise ValueError(name)
            with Image.open(p) as im:
                stream.write(ImageOps.exif_transpose(im).convert('RGB').resize((224,224),Image.Resampling.BILINEAR).tobytes())


if __name__ == '__main__':
    encode(*sys.argv[1:])
