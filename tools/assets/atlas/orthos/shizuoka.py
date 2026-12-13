"""SRS §7.2 RF-3D-03. Virtual Shizuoka 2019 LP sheet planner for Fuji Speedway."""
import argparse
import json
import xml.etree.ElementTree as ET
from surveys import CACHE, DOCS, download, extent

BUCKET="https://virtual-shizuoka.s3.ap-northeast-1.amazonaws.com/"
TERMS="https://registry.opendata.aws/virtual_shizuoka/"
CREDIT=("Virtual Shizuoka, 3D Point Cloud Data was accessed on 2026-12-13 from "
        "https://registry.opendata.aws/virtual_shizuoka. © Shizuoka Prefecture / AIGID. Adapted from the 2019 LP survey.")
NS="{http://s3.amazonaws.com/doc/2006-03-01/}"


def plan(kind):
    if kind not in ("Ground","Grid","Ortho"):
        raise ValueError(kind)
    west,south,east,north=extent(38,6676)
    result=[]
    for group in ("29","39"):
        base=f"2019/LP/{kind}/08/ME/{group}/"
        name=f"jp19{kind}{group}.xml"
        index=DOCS/name
        if not index.is_file():
            index=CACHE/name
            listing=BUCKET+"?list-type=2&prefix="+base.replace("/","%2F")
            download([{"url":listing,"name":name}])
        root=ET.parse(index).getroot()
        if root.findtext(NS+"IsTruncated")!="false":
            raise ValueError("Incomplete Virtual Shizuoka tile index")
        for record in root.findall(NS+"Contents"):
            key=record.findtext(NS+"Key")
            code=key.split("/")[-1].removesuffix(".zip")
            if not code.startswith("08ME"+group) or len(code)!=8:
                continue
            left=int(group[1])*4000+int(code[-1])*400
            top=-60_000-int(group[0])*3000-int(code[-2])*300
            if left+400<=west or left>=east or top<=south or top-300>=north:
                continue
            result.append({"name":f"jp-{kind}-{code}.zip","url":BUCKET+key,
                           "size":int(record.findtext(NS+"Size")),"left":left,"top":top,"date":"2019"})
    if len(result)!=54:
        raise ValueError(f"{kind}: check missing coverage ({len(result)})")
    return result


if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--acquire",action="store_true")
    parser.add_argument("products",nargs="*")
    args=parser.parse_args()
    for product in args.products or ["Grid","Ortho"]:
        rows=plan(product)
        print(product,len(rows),sum(r["size"] for r in rows),"bytes",flush=True)
        if args.acquire:
            download(rows)
            (CACHE/f"jp38-{product}.json").write_text(json.dumps(rows),encoding="utf-8")
