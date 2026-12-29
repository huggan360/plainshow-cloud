"""Checks photos, months, folders and albums on a throwaway Cloud with two accounts:
python3 ops/albums-test.py address user password user2 password2   (needs Pillow)"""
import base64, io, json, sys, time, urllib.error, urllib.parse, urllib.request
from PIL import Image

base, *who = [a for a in sys.argv[1:] if a != "--keep"]
A, B = (who[0], who[1]), (who[2], who[3])
bad = 0

def call(user, method, path, data=None, kind='application/json'):
    body = data if isinstance(data, bytes) else None if data is None else json.dumps(data).encode()
    head = {'Authorization': 'Basic ' + base64.b64encode(':'.join(user).encode()).decode(), 'OCS-APIRequest': 'true', 'Accept': 'application/json'}
    if body is not None: head['Content-Type'] = kind
    try: r = urllib.request.urlopen(urllib.request.Request(base + path, body, head, method=method), timeout=60)
    except urllib.error.HTTPError as e: r = e
    raw = r.read()
    try: return r.status, json.loads(raw)
    except ValueError: return r.status, raw

def web(user, method, path, data=None): return call(user, method, '/index.php/apps/plainshow/api/web' + path, data)
def ok(name, good, said=''):
    global bad
    bad += not good; print('ok  ' if good else 'FAIL', name, '' if good else said)

def photo(path, day, color):
    path = path.replace('.jpg', f' {day} 120000.jpg')  # dates in names count at once, those in the picture after cron
    im = Image.new('RGB', (640, 420), color);
    out = io.BytesIO(); im.save(out, 'JPEG')
    s, _ = call(A, 'PUT', '/remote.php/dav/files/%s/%s' % (A[0], urllib.parse.quote(path)), out.getvalue(), 'image/jpeg'); assert s in (201, 204), (path, s)

for d in ('Test pictures', 'Test pictures/Trip to Åre', 'Test pictures/Trip to Åre/Day 2', "Test pictures/50% o'clock_x", 'Elsewhere'):
    call(A, 'MKCOL', '/remote.php/dav/files/%s/%s' % (A[0], urllib.parse.quote(d)))
for i in range(4): photo(f'Test pictures/a{i}.jpg', f'2025-03-0{i + 1}', (40 * i, 90, 60))
for i in range(5): photo(f'Test pictures/Trip to Åre/b{i}.jpg', f'2025-04-1{i}', (200, 40 * i, 60))
for i in range(2): photo(f'Test pictures/Trip to Åre/Day 2/c{i}.jpg', f'2025-04-2{i}', (20, 40, 100 * i))
photo("Test pictures/50% o'clock_x/d.jpg", '2024-12-31', (9, 9, 9)); photo('Elsewhere/e.jpg', '2025-04-01', (99, 9, 9))
before = web(A, 'GET', '/photos/settings')[1].get('folder', '')
web(A, 'PUT', '/photos/settings', {'folder': 'Test pictures'})

months = {m['month']: m['count'] for m in web(A, 'GET', '/photos/months')[1]}
ok('months', months == {'2025-04': 7, '2025-03': 4, '2024-12': 1}, months)
april = web(A, 'GET', '/photos/range?from=1743465600&to=1746057600')[1]
ok('a whole month', len(april) == 7 and all(p['name'][0] in 'bc' for p in april), april)
top = web(A, 'GET', '/photos/folder?path=')[1]
ok('the photo folder', [(f['name'], f['count']) for f in top['folders']] == [("50% o'clock_x", 1), ('Trip to Åre', 7)] and len(top['photos']) == 4, top)
trip = web(A, 'GET', '/photos/folder?path=' + urllib.parse.quote('Trip to Åre'))[1]
ok('a folder in it', [(f['path'], f['count']) for f in trip['folders']] == [('Trip to Åre/Day 2', 2)] and len(trip['photos']) == 5, trip)
ok('not outside it', web(A, 'GET', '/photos/folder?path=../Elsewhere')[0] >= 400)

album = web(A, 'POST', '/albums', {'name': 'Åre 2025', 'location': 'Åre'})[1]['id']
s, r = web(A, 'POST', f'/albums/{album}/photos', {'ids': [top['photos'][0]['id']], 'folders': ['Trip to Åre']})
ok('add a folder and a photo', r.get('added') == 8, (s, r))
ok('again adds nothing', web(A, 'POST', f'/albums/{album}/photos', {'ids': [top['photos'][0]['id']], 'folders': ['Trip to Åre/Day 2']})[1].get('added') == 0)
page = web(A, 'GET', f'/albums/{album}')[1]
ok('the album holds them', page['album']['count'] == 8 == len(page['photos']) and all(p['added'] for p in page['photos']), page['album'])
b0 = next(p for p in page['photos'] if p['name'].startswith('b0'))
s, r = web(A, 'PUT', f'/albums/{album}', {'cover': b0['id'], 'sort': 'name'})
ok('cover and order', r.get('cover') == b0['id'] and r.get('chosenCover') and r.get('sort') == 'name', (s, r))
ok('no wrong order', web(A, 'PUT', f'/albums/{album}', {'sort': 'drop table'})[1].get('sort') != 'drop table')
s, r = web(A, 'PUT', f'/albums/{album}', {'name': 'Trip', 'location': 'Jämtland'})
ok('name and place keep the cover', r.get('name') == 'Trip' and r.get('location') == 'Jämtland' and r.get('cover') == b0['id'], (s, r))
ok('bob cannot see it', web(B, 'GET', f'/albums/{album}')[0] >= 400)
ok('bob cannot add', web(B, 'POST', f'/albums/{album}/photos', {'ids': [b0['id']]})[0] >= 400)
ok('bob cannot change it', web(B, 'PUT', f'/albums/{album}', {'name': 'x'})[0] >= 400)
s, r = web(A, 'POST', f'/albums/{album}/people', {'person': B[0]})
page = web(B, 'GET', f'/albums/{album}')
ok('bob sees a shared one', page[0] == 200 and len(page[1]['photos']) == 8, (s, r, page))
s, r = web(B, 'POST', f'/albums/{album}/remove', {'ids': [b0['id']]})
ok("bob cannot take out alice's", len(web(A, 'GET', f'/albums/{album}')[1]['photos']) == 8, (s, r))
ok("bob cannot add alice's photos to his own", web(B, 'POST', '/albums', {'name': 'mine'})[0] < 400 and all(web(B, 'POST', f"/albums/{a['id']}/photos", {'ids': [b0['id']], 'folders': []})[1].get('added', 0) == 0 for a in web(B, 'GET', '/albums')[1] if a['mine']))
web(A, 'POST', f'/albums/{album}/remove', {'ids': [b0['id']] + [p['id'] for p in trip['photos'] if p['name'].startswith('b1')]})
r = web(A, 'GET', f'/albums/{album}')[1]
ok('take out several; the cover follows', len(r['photos']) == 6 and r['album']['cover'] != b0['id'] and r['album']['cover'], r['album'])
if '--keep' not in sys.argv:
    web(A, 'DELETE', f'/albums/{album}'); [web(B, 'DELETE', f"/albums/{a['id']}") for a in web(B, 'GET', '/albums')[1] if a['mine']]
    for d in ('Test pictures', 'Elsewhere'): call(A, 'DELETE', '/remote.php/dav/files/%s/%s' % (A[0], urllib.parse.quote(d)))
    web(A, 'PUT', '/photos/settings', {'folder': before})
print(bad, 'failed'); sys.exit(bad > 0)
