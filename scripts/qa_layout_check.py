"""Static top-level Power Fx bounds, not a renderer or an accessibility audit."""
import ast
from functools import lru_cache
from pathlib import Path
import sys, json, zipfile
import yaml

def verify(page, width, height):
    nodes = {k: v['Properties'] for entry in page['Children'] for k, v in entry.items()}
    @lru_cache(None)
    def value(owner, prop):
        expr = str(nodes[owner].get(prop, '=0')).lstrip('=')
        def calc(n):
            if isinstance(n, ast.Constant) and type(n.value) in (int, float):
                return n.value
            if isinstance(n, ast.Attribute) and isinstance(n.value, ast.Name):
                ref = n.value.id
                if ref == 'App':
                    return {'Width': width, 'Height': height}[n.attr]
                return value(owner if ref == 'Self' else ref, n.attr)
            if isinstance(n, ast.BinOp):
                a,b = calc(n.left),calc(n.right)
                if isinstance(n.op, ast.Add): return a+b
                if isinstance(n.op, ast.Sub): return a-b
                if isinstance(n.op, ast.Div): return a/b
            if isinstance(n, ast.Compare) and len(n.ops)==1 and isinstance(n.ops[0],ast.Lt):
                return calc(n.left)<calc(n.comparators[0])
            if isinstance(n, ast.Call) and isinstance(n.func, ast.Name) and not n.keywords:
                if n.func.id=='If' and len(n.args)==3:
                    return calc(n.args[1 if calc(n.args[0]) else 2])
                if n.func.id in ('Min','Max'):
                    return (min if n.func.id=='Min' else max)(map(calc,n.args))
            raise ValueError((owner,prop,expr))
        return calc(ast.parse(expr,mode='eval').body)
    errors=[]
    for owner in nodes:
        x,y,w,h=[value(owner,p) for p in ('X','Y','Width','Height')]
        if min(x,y)<0 or min(w,h)<=0 or x+w>width or y+h>height:
            errors.append((owner,x,y,w,h))
    return len(nodes),errors

def inspect(app):
    with zipfile.ZipFile(app) as archive:
        roots=[json.loads(archive.read(n))['TopParent'] for n in archive.namelist() if n.startswith('Controls/') and n.endswith('.json')]
        compiled={c['Name']:c for c in roots if c['Name']!='App'}
        pages={}
        for n in archive.namelist():
            if n.startswith('Src/') and n.endswith('.pa.yaml'):
                pages.update(yaml.safe_load(archive.read(n)).get('Screens',{}))
        if len(pages)!=8 or set(pages)!=set(compiled):
            raise ValueError('Expected eight matching screens')
        failed=False
        for screen,page in sorted(pages.items()):
            children={v['Name']:v for v in compiled[screen]['Children']}
            source={k:v for item in page['Children'] for k,v in item.items()}
            mismatch=set(children)^set(source)
            if mismatch:
                print(screen,'CONTROL_DRIFT',len(mismatch))
                failed=True
            for k,v in source.items():
                props=v['Properties']
                rules={r['Property']:r.get('InvariantScript','') for r in children.get(k,{}).get('Rules',[])}
                for prop in ('Width','Height'):
                    if prop not in props:
                        props[prop]='='+rules[prop]
                for prop in ('OnSelect','OnChange'):
                    if k in children and 'TravelDeskQA.Execute' in props.get(prop,'') and 'TravelDeskQA.Execute' not in rules.get(prop,''):
                        print(screen,k,prop,'SERVICE_DRIFT')
                        failed=True
            for w,h in [(390,372),(390,844),(1440,900)]:
                count,errors=verify(page,w,h)
                print(screen,w,h,count,errors)
                failed |= bool(errors)
        return failed

if __name__=='__main__':
    sys.exit(int(inspect(Path(sys.argv[1]))))
