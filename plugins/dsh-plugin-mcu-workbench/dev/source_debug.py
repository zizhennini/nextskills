"""Read-only ARMCC DWARF and bounded integer watch expressions."""
import io
from functools import lru_cache
from elftools.elf.elffile import ELFFile
from elftools.dwarf.dwarf_expr import DWARFExprParser
from watch_expr import evaluate

def extract_bits(raw,shift,width,signed):
    if not 0<=shift<32 or not 1<=width<=32-shift:raise ValueError()
    value=(raw>>shift)&((1<<width)-1)
    if signed and value&(1<<(width-1)):value-=1<<width
    return value

@lru_cache(maxsize=2)
def symbols(path,mtime):
    elf=ELFFile(io.BytesIO(path.read_bytes()))
    d=elf.get_dwarf_info()
    frames=[]
    for f in d.CFI_entries() if d.has_CFI() else []:
        if 'initial_location' in f.header:
            a=f['initial_location']
            frames.append((a,a+f['address_range'],f))
    funcs=[(s['st_value']&~1,(s['st_value']&~1)+s['st_size'],s.name)
           for s in elf.get_section_by_name('.symtab').iter_symbols() if s['st_info']['type']=='STT_FUNC']
    return d,frames,funcs

def frame(path,regs,read,info=None):
    pc=regs['PC']
    values={}
    ret=None
    def reg(i):return regs[('R'+str(i)) if i<13 else {13:'SP',14:'LR',15:'PC'}[i]]
    def memory(a,w):
        if not (0x20000000<=a<=0x20002000-w and a%w==0):raise ValueError()
        return read(a&~3)>>(8*(a%4)) & ((1<<(w*8))-1)
    d,frames,funcs=symbols(path,path.stat().st_mtime_ns)
    parser=DWARFExprParser(d.structs)
    if info is None:info={}
    stack=info['stack']=[]
    tree=info['tree']=[]
    addr,sp,lr=pc,regs['SP'],regs['LR']
    seen=set()
    for level in range(16):
        if (addr,sp) in seen or not 0<=addr<65536:break
        seen.add((addr,sp))
        name=next((n for lo,hi,n in funcs if lo<=addr<hi),'?')
        stack.append(dict(pc=addr,sp=sp,name=name))
        f=next((entry for lo,hi,entry in frames if lo<=addr<hi),None)
        if f is None:break
        row=next((r for r in reversed(f.get_decoded().table) if r['pc']<=addr),None)
        if not row or not row.get(14) or row['cfa'].reg!=13:break
        rule=row[14]
        sp+=row['cfa'].offset
        if not 0x20000000<=sp<=0x20002000:break
        if rule.type=='OFFSET':
            try:lr=memory(sp+rule.arg,4)
            except ValueError:break
        elif rule.type!='SAME_VALUE' or level:break
        if not lr&1 or not 3<=lr<65536:break
        if not level:ret=lr
        addr=lr-3  # Thumb call site, not the instruction after the call
    def inspect_scope():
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
        def resolve(obj):
            for _ in range(10):
                obj=obj.get_DIE_from_attribute('DW_AT_type')
                if obj.tag not in ('DW_TAG_typedef','DW_TAG_volatile_type','DW_TAG_const_type','DW_TAG_restrict_type'):return obj
            raise ValueError()
        budget=[64]
        def expand(t,a,direct,name,key,depth):
            if depth>4 or budget[0]<=0:raise ValueError()
            budget[0]-=1
            tag=t.tag[7:]
            node=dict(name=name,type=attr(t,'name',b'').decode(errors='replace') or tag,
                      address=None if direct else a,value=None,children=[])
            if tag=='array_type':
                if direct:return node
                element=resolve(t)
                size=attr(element,'byte_size')
                dims=[]
                for dim in t.iter_children():
                    if dim.tag!='DW_TAG_subrange_type':continue
                    length=attr(dim,'count')
                    if length is None:length=attr(dim,'upper_bound',-1)+1
                    if not isinstance(length,int) or length<=0:return node
                    dims.append(length)
                if not size or not dims or len(dims)>4:return node
                node['type']='array'+''.join(f'[{n}]' for n in dims)
                def visit(parent,base,prefix,level):
                    stride=size
                    for count in dims[level+1:]:stride*=count
                    for i in range(dims[level]):
                        if budget[0]<=0:
                            parent['type']+=' …'
                            break
                        address=base+stride*i
                        label=f'[{i}]'
                        if level==len(dims)-1:
                            child=expand(element,address,False,label,prefix+label,depth+level+1)
                        else:
                            budget[0]-=1
                            child=dict(name=label,address=address,type='array',children=[])
                            visit(child,address,prefix+label,level+1)
                        parent['children'].append(child)
                visit(node,a,key,0)
                return node
            if tag in ('structure_type','union_type'):
                if direct:return node
                for m in t.iter_children():
                    if m.tag!='DW_TAG_member' or budget[0]<=0:continue
                    member=attr(m,'name',b'').decode(errors='replace')
                    if not member:continue
                    try:
                        offset=attr(m,'data_member_location',0)
                        if isinstance(offset,list):
                            inst,=parser.parse_expr(offset)
                            if inst.op_name!='DW_OP_plus_uconst':continue
                            offset=inst.args[0]
                        childkey=key+'.'+member
                        target=resolve(m)
                        bits=attr(m,'bit_size')
                        if bits is None:
                            child=expand(target,a+offset,False,member,childkey,depth+1)
                        else:
                            w=attr(m,'byte_size',attr(target,'byte_size'))
                            if w not in (1,2,4):continue
                            dataoffset=attr(m,'data_bit_offset')
                            if dataoffset is None:shift=8*w-attr(m,'bit_offset')-bits
                            else:
                                offset=(dataoffset//(8*w))*w
                                shift=dataoffset%(8*w)
                            if shift+bits>8*w:continue
                            v=extract_bits(memory(a+offset,w),shift,bits,attr(target,'encoding') in (5,6))
                            budget[0]-=1
                            values[childkey]=v
                            child=dict(name=member,type=f'bits [{shift+bits-1}:{shift}]',address=a+offset,value=v)
                        node['children'].append(child)
                    except unavailable:continue
                return node
            if tag not in ('base_type','enumeration_type','pointer_type'):return node
            w=attr(t,'byte_size',4)
            if w not in (1,2,4) or attr(t,'encoding')==4:return node
            v=a&((1<<(8*w))-1) if direct else memory(a,w)
            if attr(t,'encoding') in (5,6) and v>>(8*w-1):v-=1<<(8*w)
            node['value']=values[key]=v
            if tag=='pointer_type' and 0x20000000<=v<0x20002000:
                try:
                    target=resolve(t)
                    child=key if target.tag in ('DW_TAG_structure_type','DW_TAG_union_type') else '*'+key
                    node['children'].append(expand(target,v,False,'*'+name,child,depth+1))
                except unavailable:pass
            return node
        def collect(scope,base):
            for var in scope.iter_children():
                if var.tag=='DW_TAG_lexical_block' and active(var):collect(var,base)
                if var.tag not in ('DW_TAG_variable','DW_TAG_formal_parameter') or attr(var,'artificial'):continue
                name=attr(var,'name',b'').decode(errors='replace')
                if not name:continue
                values[name]=None
                try:
                    a,direct=location(var,'location',base)
                    tree.append(expand(resolve(var),a,direct,name,name,0))
                except unavailable:tree.append(dict(name=name,type='不可用'))
        for cu in d.iter_CUs():
            top=cu.get_top_DIE()
            if not active(top):continue
            for fn in top.iter_children():
                if fn.tag!='DW_TAG_subprogram' or attr(fn,'low_pc') is None or not active(fn):continue
                try:base=location(fn,'frame_base')[0]
                except unavailable:base=None
                collect(fn,base)
                return values,ret
    inspect_scope()
    return values,ret
