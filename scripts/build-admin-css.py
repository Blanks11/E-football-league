import re,sys
src=open('adminTheme.src.css').read()
FONT='@import url("https://fonts.googleapis.com/css2?family=Barlow:wght@500;600;700&family=Barlow+Condensed:wght@600;700;800&display=swap");'
A='html #root .admin-shell'
B='html .efh-pop.efh-pop.efh-pop.efh-pop.efh-pop .admin-shell'
src=src.replace('~@@IMPORT@@',FONT)

def expand(sel):
    sel=sel.strip()
    if sel.startswith('~'): return [sel[1:].strip()]
    out=[]
    for pre in (A,B):
        s=sel.replace('&',pre) if sel.startswith('&') else pre+' '+sel
        out.append(s)
    return out

def split_top(text):
    parts=[];buf='';depth=0;q=None
    for ch in text:
        if q:
            buf+=ch
            if ch==q: q=None
            continue
        if ch in '"\'': q=ch; buf+=ch; continue
        if ch in '([': depth+=1
        elif ch in ')]': depth-=1
        if ch==',' and depth==0:
            parts.append(buf); buf=''
        else:
            buf+=ch
    parts.append(buf)
    return parts

def process(text):
    # returns css; handles top-level rules and @media/@keyframes blocks
    out=[];i=0;n=len(text)
    while i<n:
        # skip whitespace and comments
        m=re.match(r'\s+|/\*.*?\*/',text[i:],re.S)
        if m: out.append(m.group(0)); i+=m.end(); continue
        if text.startswith('@import',i):
            j=text.index('");',i)+3; out.append(text[i:j].lstrip('~')); i=j; continue
        j=text.index('{',i); head=text[i:j]
        depth=1;k=j+1
        while depth:
            c=text[k]
            if c=='{':depth+=1
            elif c=='}':depth-=1
            k+=1
        body=text[j+1:k-1]
        h=head.strip()
        if h.startswith('~@keyframes') :
            out.append(h[1:]+'{'+body+'}')
        elif h.startswith('~@media'):
            out.append(h[1:]+'{'+body+'}')   # absolute rules inside
        elif h.startswith('@media'):
            out.append(h+'{'+process(body)+'}')
        else:
            sels=[]
            for s in split_top(head):
                sels+=expand(s)
            out.append(',\n'.join(sels)+' {'+body+'}')
        i=k
    return ''.join(out)
res=process(src)
open('adminTheme.css','w').write(res)
print(len(res),'bytes', res.count('{'),'blocks')
