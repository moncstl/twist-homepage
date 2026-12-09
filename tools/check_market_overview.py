from pathlib import Path
import sys
root=Path(__file__).resolve().parent.parent
fragment=(root/'market-overview.fragment.html').read_text()
for name in ('market-summary.html','desktop-dashboard.html'):
 p=root/name
 html=p.read_text()
 left,start=html.split('<!-- market-overview:start -->\n',1)
 inner,right=start.split('<!-- market-overview:end -->',1)
 if '--sync' in sys.argv:p.write_text(left+'<!-- market-overview:start -->\n'+fragment+'<!-- market-overview:end -->'+right)
 elif inner!=fragment:raise SystemExit(f'Shared overview differs: {name}')

if (root/'market-summary.html').read_bytes()!=(root/'desktop-dashboard.html').read_bytes():
 raise SystemExit('Summary entry points must use the same dashboard')
