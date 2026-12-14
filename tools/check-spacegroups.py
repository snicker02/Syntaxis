"""Check engine/spacegroups.js against spglib: every group's operations and Hall symbol must match spglib's
default setting for that space-group number.  usage: pip install spglib; python3 tools/check-spacegroups.py"""
import json, re, pathlib
import numpy as np, spglib

src = (pathlib.Path(__file__).parent.parent / 'engine' / 'spacegroups.js').read_text(encoding='utf-8')
rots = json.loads('[' + re.search(r'const ROTS = \[(.*?)\n\];', src, re.S).group(1).rstrip().rstrip(',') + ']')
raw = json.loads('[' + re.search(r'const RAW = \[(.*?)\n\];', src, re.S).group(1).rstrip().rstrip(',') + ']')

first = {}
for h in range(1, 531):
    first.setdefault(spglib.get_spacegroup_type(h).number, h)

def key(R, t):
    return tuple(int(v) for v in np.asarray(R).flatten()), tuple(int(round((x % 1) * 12)) % 12 for x in t)

bad = 0
for n, hm, sf, pg, sy, hall, ex, ops in raw:
    h = first[n]
    sym = spglib.get_symmetry_from_database(h)
    ref = {key(R, t) for R, t in zip(sym['rotations'], sym['translations'])}
    mine = {key(np.array(rots[c // 1728]).reshape(3, 3), [(c // 144 % 12) / 12, (c // 12 % 12) / 12, (c % 12) / 12]) for c in ops}
    if ref != mine or spglib.get_spacegroup_type(h).hall_symbol.strip() != hall.strip():
        bad += 1
        print('mismatch', n, hm)
print(f'{len(raw)} groups, {sum(len(r[7]) for r in raw)} operations, {bad} mismatches')
