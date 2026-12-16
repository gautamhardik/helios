"""Run two clean offline builds and compare them with the submitted analysis."""
from pathlib import Path
from hashlib import sha256
import csv
import json
import os
import shutil
import sys
import tempfile

ROOT = Path(__file__).resolve().parent


def digest(path):
    return sha256(path.read_bytes()).hexdigest()


def compare(base):
    roots = [ROOT, base / "one", base / "two"]
    files = sorted(p.relative_to(ROOT) for folder in ["data/processed", "results"]
                   for p in (ROOT / folder).glob("*.csv"))
    records = []
    for f in files + [Path("results/Helios.html")]:
        hashes = [digest(d/f) for d in roots]
        if len(set(hashes)) != 1:
            raise ValueError(f"Different bytes for {f}: {hashes}")
        records.append([f.as_posix(), *hashes])
    with (ROOT / "docs/reproduction.csv").open("w",newline="") as out:
        writer = csv.writer(out)
        writer.writerow(["path","submitted_sha256","first_run_sha256","second_run_sha256"])
        writer.writerows(records)
    print(f"Matched {len(records)} files, including all event IDs and metrics.")


def offline(path):
    import contextlib
    import io
    import socket
    def offline_only(event, args):
        if event in {"socket.connect","socket.sendto","socket.getaddrinfo","socket.bind","socket.gethostbyname"}:
            raise PermissionError("Offline replay prohibits network access")
    sys.addaudithook(offline_only)
    os.environ.update(DO_NOT_TRACK="1",OTEL_SDK_DISABLED="true",MPLBACKEND="Agg")
    def deny(*args, **kwargs):
        raise PermissionError("Network disabled for notebook replay")
    socket.socket.connect = socket.socket.connect_ex = socket.socket.sendto = deny
    socket.getaddrinfo = socket.create_connection = deny
    os.environ["MPLBACKEND"]="Agg"
    doc=json.loads(path.read_text(encoding="utf8"))
    ns={"__name__":"__main__"}
    count=0
    for cell in doc["cells"]:
        if cell["cell_type"]!="code":
            continue
        count+=1
        buf=io.StringIO()
        with contextlib.redirect_stdout(buf):
            source="".join(cell["source"]).replace("from IPython.display import display","display = print")
            exec(compile(source,str(path),"exec"),ns)
        cell["execution_count"]=count
        cell["outputs"]=[dict(output_type="stream",name="stdout",text=buf.getvalue())] if buf.getvalue() else []
    if path.name.startswith(("05_", "06_")):
        path.write_text(json.dumps(doc,ensure_ascii=False,indent=1),encoding="utf8")


def build(base):
    import subprocess
    for name in ["one", "two"]:
        d=base/name
        for folder in ["raw","extension"]:
            shutil.copytree(ROOT/"data"/folder,d/"data"/folder)
        (d/"data/processed").mkdir()
        if "--refit" not in sys.argv:
            shutil.copy(ROOT/"data/processed/scores_v2.csv",d/"data/processed")
        (d/"docs").mkdir()
        (d/"notebooks").mkdir()
        for relative in ["data/sources.csv","docs/protocol.json","docs/protocol_v2.json","README.md","requirements.txt"]:
            shutil.copy(ROOT/relative,d/relative)
        # post-hoc tables read by the report's robustness page (made by robustness/*.py, not by the notebooks)
        if (ROOT/"robustness/out").is_dir():
            shutil.copytree(ROOT/"robustness/out",d/"robustness/out")
        for path in sorted((ROOT/"notebooks").glob("*.ipynb")):
            print(name,path.name,flush=True)
            dest=d/"notebooks"/path.name
            shutil.copy(path,dest)
            subprocess.run([sys.executable,"-I","-X","utf8",str(Path(__file__).resolve()),"--offline-cell",str(dest)],
                           cwd=dest.parent,check=True,env=dict(os.environ,MPLCONFIGDIR=str(base/"mpl")))
        if not (d/"docs/Helios-Report.pdf").is_file():
            raise ValueError("Report missing")
    compare(base)
    if "--capture" in sys.argv:
        for path in (base/"one/notebooks").glob("0[56]_*.ipynb"):
            shutil.copy(path,ROOT/"notebooks")
        shutil.copy(base/"one/docs/Helios-Report.pdf",ROOT/"docs")


if __name__=="__main__":
    if sys.argv[1:2]==["--offline-cell"]:
        offline(Path(sys.argv[2]))
    else:
        with tempfile.TemporaryDirectory(prefix="HeliosCheck") as tmp:
            build(Path(tmp))
