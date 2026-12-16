from datetime import datetime, timezone
from pathlib import Path
import hashlib,csv,sys
if len(sys.argv)!=2: raise SystemExit('Provide a new protocol path before scoring')
p=Path(sys.argv[1])
with open('docs/lock_history.csv','a',newline='') as stream:
    csv.writer(stream).writerow([datetime.now(timezone.utc).isoformat(),p.as_posix(),hashlib.sha256(p.read_bytes()).hexdigest(),'local lock'])
