"""Side-effect-free C-style watches over the names in one paused snapshot."""
import operator as op
import re

TOKEN=re.compile(r'\s*(0[xX][0-9a-fA-F]+[uUlL]*|0[bB][01]+[uUlL]*|[0-9]+[uUlL]*|[a-zA-Z_]\w*|->|&&|\|\||==|!=|<=|>=|<<|>>|[()\[\].?:!~+*/%<>&^|-])')
PRECEDENCE={s:i for i,row in enumerate(('||','&&','|','^','&','== !=','< <= > >=','<< >>','+ -','* / %'),2) for s in row.split()}
OPS={'+':op.add,'-':op.sub,'*':op.mul,'&':op.and_,'|':op.or_,'^':op.xor,
     '<<':op.lshift,'>>':op.rshift,'==':op.eq,'!=':op.ne,'<':op.lt,
     '>':op.gt,'<=':op.le,'>=':op.ge}

def evaluate(text,lookup):
    if not isinstance(text,str) or len(text)>100:raise ValueError('length')
    text=text.strip()
    if any(x in text for x in ('++','--','**')):raise ValueError('unsupported')
    tokens=[]
    pos=0
    while pos<len(text):
        match=TOKEN.match(text,pos)
        if not match:raise SyntaxError('token')
        tokens.append(match[1])
        pos=match.end()
    tokens.append('')
    idx=0
    def take(expected=None):
        nonlocal idx
        token=tokens[idx]
        if not token or (expected and token!=expected):raise SyntaxError('incomplete')
        idx+=1
        return token
    def parse(level=1):
        token=take()
        if token=='(':
            left=parse()
            take(')')
        elif token in ('!','~','+','-','*'):
            left=('unary',token,parse(12))
        elif token.isidentifier():left=('name',token)
        elif token[0].isdigit():
            raw=token.rstrip('uUlL')
            left=('int',int(raw,8 if len(raw)>1 and raw[0]=='0' and raw.isdigit() else 0))
        else:raise SyntaxError('operand')
        while tokens[idx] in ('[','.','->'):
            kind=take()
            if kind=='[':
                left=('index',left,parse())
                take(']')
            else:
                member=take()
                if not member.isidentifier():raise SyntaxError('field')
                left=('member',left,member)
        while PRECEDENCE.get(tokens[idx],0)>=level:
            kind=take()
            left=('binary',kind,left,parse(PRECEDENCE[kind]+1))
        if level==1 and tokens[idx]=='?':
            take()
            yes=parse()
            take(':')
            left=('choose',left,yes,parse())
        return left
    def key(n):
        if n[0]=='name':return n[1]
        if n[0]=='member':return key(n[1])+'.'+n[2]
        if n[0]=='index':return f'{key(n[1])}[{calc(n[2])}]'
        if n[:2]==('unary','*'):return '*'+key(n[2])
        raise ValueError('not a variable')
    def calc(n):
        if n[0]=='int':return n[1]
        if n[0]=='choose':return calc(n[2] if calc(n[1]) else n[3])
        if n[0]=='unary' and n[1]!='*':
            return int({'!':op.not_,'~':op.invert,'+':op.pos,'-':op.neg}[n[1]](calc(n[2])))
        if n[0]!='binary':return lookup(key(n))
        kind=n[1]
        a=calc(n[2])
        if kind=='&&':return int(bool(a and calc(n[3])))
        if kind=='||':return int(bool(a or calc(n[3])))
        b=calc(n[3])
        if kind in ('<<','>>') and not 0<=b<=31:raise ValueError('shift')
        if kind in ('/','%'):
            q=abs(a)//abs(b)*(-1 if (a<0)!=(b<0) else 1)
            return q if kind=='/' else a-q*b
        return int(OPS[kind](a,b))
    tree=parse()
    if tokens[idx]:raise SyntaxError('trailing tokens')
    return calc(tree)
