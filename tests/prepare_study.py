"""Rebuild the noncommercial demo subset from the authors' ZIP. Run from refit/."""
from pathlib import Path
from zipfile import ZipFile
from statistics import median
import json, sys
out = {"source":"Niehorster et al. (2026), https://doi.org/10.1145/3803534", "license":"CC BY-NC-SA 4.0", "changes":"p01_rayban_meta Z (inverted, first-second median removed) and roll, medians at 10 Hz", "tasks":[]}
with ZipFile(sys.argv[1]) as archive:
    for task, title in [(10,'Jumping'), (8,'Walking'), (6,'Moving the frame by hand'), (2,'Speaking')]:
        path = f'data_set/p01_rayban_meta/task{task:02d}.tsv'
        table = [list(map(float, line.split())) for line in archive.read(path).splitlines()[1:]]
        base = median(row[3] for row in table[:200])
        data = []
        for i in range(0, len(table), 20):
            block=table[i:i+20]
            data.append({'y':round(base-median(r[3] for r in block),4),'roll':round(median(r[5] for r in block),4)})
        out["tasks"].append({"name":title,"file":path,"data":data})
Path("dist/study.json").write_text(json.dumps(out,allow_nan=False),encoding='utf-8')
