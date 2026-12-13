"""Download a pinned monthly release. Run from the repository root."""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import hashlib
import subprocess

root = Path('data/raw')
root.mkdir(parents=True, exist_ok=True)
base = 'https://d37ci6vzurychx.cloudfront.net/'
name = 'fhvhv_tripdata_2025-01.parquet'
size = 491076642
step = 8 * 1024**2
curl = ['curl','-fsSL','--max-time','55','--retry','8','--retry-all-errors','--retry-delay','1']

def fetch(start):
    end = min(start+step,size)-1
    part = root / f'{start}.part'
    if part.exists() and part.stat().st_size == end-start+1: return part
    headers = subprocess.check_output(curl+['-r',f'{start}-{end}','-D','-','-o',str(part),base+'trip-data/'+name])
    assert f'bytes {start}-{end}/{size}'.encode() in headers and part.stat().st_size == end-start+1
    return part

if __name__ == '__main__':
    zone = root/'taxi_zone_lookup.csv'
    if not zone.exists():
        subprocess.run(curl+['-o',str(zone),base+'misc/'+zone.name],check=True)
    assert hashlib.md5(zone.read_bytes()).hexdigest() == 'c6064b7c144c716450641f769659d178'
    dest = root/name
    if not dest.exists() or dest.stat().st_size != size:
        tmp = root/'month.tmp'
        with ThreadPoolExecutor(6) as pool, tmp.open('ab') as out:
            for part in pool.map(fetch,range(out.tell(),size,step)):
                out.write(part.read_bytes())
                part.unlink()
                print(out.tell(),flush=True)
        assert tmp.stat().st_size == size
        tmp.replace(dest)
    with dest.open('rb') as stream:
        blocks = [hashlib.md5(b).digest() for b in iter(lambda:stream.read(5242880),b'')]
    assert hashlib.md5(b''.join(blocks)).hexdigest() == '82b3922bcddc3e88ef5b27d1329be178'
    print('Multipart ETag verified')

