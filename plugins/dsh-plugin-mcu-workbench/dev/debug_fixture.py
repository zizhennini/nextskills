"""Test-only DAP substitute for browser regression, never imported by production."""
import debug_server as d
from debug_server import DH,FP,OUT
import struct
class Fake:
    def close(self):pass
def connect(self):
    if not self.sock:self.sock=Fake()
memory={DH:0,FP:64,FP+8:0,FP+12:0,FP+16:0,FP+20:0,0x20000000:32000000,0x20000004:952}
memory[d.sources()['variables']['SystemCoreClock'][0]]=64000000
regs=[0]*17
regs[15]=0x16e8
def write(a,v):
    if a==DH:
        if v&4:regs[15]+=2
        if v&1 and v&7==1 and memory[FP]&1:
            b=memory[FP+8]
            regs[15]=(b&0x1ffffffc)+(2 if b>>30==2 else 0)
            v|=2
        memory[DH]=(v&15)|(0x20000 if v&6 else 0)
    else:memory[a]=v
def read(a):return memory.get(a,0)
def block(a,n):
    if a<65536:return (OUT/'keil.bin').read_bytes()[a:a+n].ljust(n,b'\xff')
    return b''.join(struct.pack('<I',read(x)) for x in range(a,a+n,4))
def until(a,m,v,*args):assert read(a)&m==v
def fake_tx(*ops):
    addr=0
    result=[]
    for code,value in ops:
        if code==5:addr=value
        elif code==13:write(addr,value)
        elif code==15:result.append(read(addr))
    return result
d.hw.tx=fake_tx
d.Session.connect=connect
d.write=write
d.read=read
d.block=block
d.getreg=lambda r:regs[r]
d.registers=lambda:dict(zip(d.names,regs))
d.until=until
def stub(*args): print('Test fixture only')
d.command=stub
d.hw.flash=stub
d.hw.backup=stub
d.hw.confirm=stub
with d.Local(('127.0.0.1',d.PORT),d.Handler) as server:
    print('Test only',flush=True)
    server.serve_forever()

