"""RF-3D-01/03 RNF-03/04 SRS §7.2. Package the checked Atlas snapshot."""
from archive import BANDS, FORMATS, FORMER, bundle, bundle_former, finalize


if __name__=="__main__":
    for start,end in BANDS:
        bundle(start,end,FORMATS)
    for start,end in FORMER:
        bundle_former(start,end)
    finalize()
