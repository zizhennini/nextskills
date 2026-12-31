"""Read-only ARMCC DWARF and bounded integer watch expressions."""
import ast
import operator as op
from elftools.elf.elffile import ELFFile
from elftools.dwarf.dwarf_expr import DWARFExprParser

def evaluate(text, lookup):
    if not isinstance(text,str) or len(text)>100:raise ValueError()
    binary={ast.Add:op.add,ast.Sub:op.sub,ast.Mult:op.mul,ast.BitAnd:op.and_,
            ast.BitOr:op.or_,ast.BitXor:op.xor,ast.LShift:op.lshift,ast.RShift:op.rshift}
    compare={ast.Eq:op.eq,ast.NotEq:op.ne,ast.Lt:op.lt,ast.Gt:op.gt,ast.LtE:op.le,ast.GtE:op.ge}
    def calc(n):
        if isinstance(n,ast.Constant) and type(n.value)==int:return n.value
        if isinstance(n,ast.Name):return lookup(n.id)
        if isinstance(n,ast.UnaryOp):
            return {ast.USub:op.neg,ast.UAdd:op.pos,ast.Invert:op.invert}[type(n.op)](calc(n.operand))
        if isinstance(n,ast.Compare) and len(n.ops)==1:
            return int(compare[type(n.ops[0])](calc(n.left),calc(n.comparators[0])))
        if isinstance(n,ast.BinOp):
            a,b=calc(n.left),calc(n.right)
            if isinstance(n.op,(ast.LShift,ast.RShift)) and not 0<=b<=31:raise ValueError()
            if isinstance(n.op,(ast.Div,ast.Mod)):
                q=abs(a)//abs(b)*(-1 if (a<0)!=(b<0) else 1)
                return q if isinstance(n.op,ast.Div) else a-q*b
            return binary[type(n.op)](a,b)
        raise ValueError()
    return calc(ast.parse(text.strip(),mode='eval').body)

def frame(path,regs,read):
    pc=regs['PC']
    values={}
    ret=None
    def reg(i):return regs[('R'+str(i)) if i<13 else {13:'SP',14:'LR',15:'PC'}[i]]
    def memory(a,w):
        if not (0x20000000<=a<=0x20002000-w and a%w==0):raise ValueError()
        return read(a&~3)>>(8*(a%4)) & ((1<<(w*8))-1)
    with path.open('rb') as stream:
        d=ELFFile(stream).get_dwarf_info()
        parser=DWARFExprParser(d.structs)
        for f in d.CFI_entries() if d.has_CFI() else []:
            if 'initial_location' not in f.header:continue
            start=f['initial_location']
            if not start<=pc<start+f['address_range']:continue
            row=[r for r in f.get_decoded().table if r['pc']<=pc][-1]
            rule=row.get(14)
            cfa=row['cfa']
            if rule and rule.type=='SAME_VALUE':ret=regs['LR']
            if rule and rule.type=='OFFSET' and cfa.reg==13:
                try:ret=memory(reg(13)+cfa.offset+rule.arg,4)
                except ValueError:pass
            break
        def attr(x,k,default=None):
            a=x.attributes.get('DW_AT_'+k)
            return default if a is None else a.value
        def active(x):
            return attr(x,'low_pc',0)<=pc<attr(x,'high_pc',65536)
        def location(x,k,base=None):
            data=attr(x,k)
            if isinstance(data,int):
                origin=attr(x.cu.get_top_DIE(),'low_pc',0)
                data=next(e.loc_expr for e in d.location_lists().get_location_list_at_offset(data,x)
                          if hasattr(e,'begin_offset') and e.begin_offset<=pc-origin<e.end_offset)
            if not data:raise ValueError()
            inst,=[i for i in parser.parse_expr(data) if i.op_name!='DW_OP_nop']
            name=inst.op_name
            if name=='DW_OP_fbreg':return base+inst.args[0],False
            if name=='DW_OP_addr':return inst.args[0],False
            if name.startswith('DW_OP_breg'):return reg(int(name[10:]))+inst.args[0],False
            if name.startswith('DW_OP_reg'):return reg(int(name[9:])),True
            raise ValueError()
        unavailable=(KeyError,ValueError,TypeError,StopIteration,IndexError)
        def collect(scope,base):
            for var in scope.iter_children():
                if var.tag=='DW_TAG_lexical_block' and active(var):collect(var,base)
                if var.tag not in ('DW_TAG_variable','DW_TAG_formal_parameter') or attr(var,'artificial'):continue
                name=attr(var,'name',b'').decode(errors='replace')
                if not name:continue
                values[name]=None
                try:
                    t=var
                    for _ in range(10):
                        t=t.get_DIE_from_attribute('DW_AT_type')
                        if t.tag in ('DW_TAG_base_type','DW_TAG_pointer_type','DW_TAG_enumeration_type'):break
                    else:continue
                    w=attr(t,'byte_size')
                    if w not in (1,2,4) or attr(t,'encoding')==4:continue
                    a,direct=location(var,'location',base)
                    v=a&((1<<(8*w))-1) if direct else memory(a,w)
                    if attr(t,'encoding') in (5,6) and v>>(8*w-1):v-=1<<(8*w)
                    values[name]=v
                except unavailable:continue
        for cu in d.iter_CUs():
            top=cu.get_top_DIE()
            if not active(top):continue
            for fn in top.iter_children():
                if fn.tag!='DW_TAG_subprogram' or attr(fn,'low_pc') is None or not active(fn):continue
                try:base=location(fn,'frame_base')[0]
                except unavailable:base=None
                collect(fn,base)
                return values,ret
    return values,ret
