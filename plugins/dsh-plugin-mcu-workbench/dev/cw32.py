"""NexLink TCP DAP client. Use one transfer per command; batch at TCP level."""
import socket,struct,time,sys,json,http.client,re,hashlib
from pathlib import Path
import os
HOST=os.getenv('NEXLINK_IP','192.168.4.1')
ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'.local/reports'
MDK=ROOT/'.local/cw32/Project/MDK'
def check(ok,msg):
    if not ok: raise RuntimeError(msg)
def word(v):return struct.pack('<I',v)
def num(b):return int.from_bytes(b,'little')
def recv(n):
    b=b''
    while len(b)<n:
        p=s.recv(n-len(b))
        check(p,'DAP connection closed')
        b+=p
    return b
class TransferError(RuntimeError):pass
def tx(*ops):
    s.sendall(b''.join(bytes([5,0,1,r])+ (b'' if r&2 else word(v)) for r,v in ops))
    values=[];failed=False
    for r,v in ops:
        h=recv(3)
        if h!=bytes([5,1,1]):failed=True;continue
        if r&2: values.append(num(recv(4)))
    if failed:raise TransferError("SWD transfer failed")
    return values
def read(addr):return tx((5,addr),(15,0))[0]
def write(addr,v):tx((5,addr),(13,v),(14,0))
def block(addr,n):
    data=bytearray()
    while n:
        k=min(n,128,1024-addr%1024)
        data+=b''.join(map(word,tx((5,addr),*([(15,0)]*(k//4)))))
        n-=k;addr+=k
    return bytes(data)
def identify():
    s.sendall(b'\x02\x01')
    check(recv(2)==b'\x02\x01','connect')
    dp=tx((2,0))[0]
    check(dp==0xbc11477,hex(dp))
    tx((0,0x1e),(4,0x50000000),(8,0))
    ctrl=tx((6,0))[0]
    print('DP',hex(dp),'CTRL',hex(ctrl),flush=True)
    check(ctrl&0xa0000000==0xa0000000,'power up')
    tx((1,0x23000052))
    print('CSW',hex(tx((3,0))[0]),flush=True)
    cpu=read(0xe000ed00)
    print('CPUID',hex(cpu),'DHCSR',hex(read(0xe000edf0)),'FP_CTRL',hex(read(0xe0002000)),flush=True)
    check((cpu>>4)&4095==0xc60,'expected M0+')
    sig=block(0x12610,32)
    print('Part',sig[:22].rstrip(b'\0\xff '),'pins',num(sig[22:24]),'flash',num(sig[24:28]),'RAM',num(sig[28:]))
    print('vectors',block(0,16).hex())
    return sig
def backup():
    data=bytearray()
    for off in range(0,65536,1024):
        print(hex(off),end=" ",flush=True)
        for attempt in range(5):
            try:
                data+=block(off,1024)
                break
            except TransferError:
                print("retry",hex(off),flush=True)
                identify()
        else: raise RuntimeError("unstable read")
        (OUT/"partial.bin").write_bytes(data)
    old=bytes(data)
    name=OUT/('cw32-'+hashlib.sha256(old).hexdigest()[:12]+'.bin')
    name.write_bytes(old)
    new=(OUT/'keil.bin').read_bytes()
    print(name,len(old),'matches',old.startswith(new),'different bytes',sum(x!=y for x,y in zip(old,new)),'tail used',sum(x!=255 for x in old[len(new):]))

DH=0xe000edf0
FP=0xe0002000
KEY=0xa05f0000
def until(a,mask,expected,timeout=3):
    end=time.monotonic()+timeout
    while True:
        v=read(a)
        if v&mask==expected:return v
        check(time.monotonic()<end,f'timeout {a:x} value {v:x}')
def getreg(r):
    write(DH+4,r)
    until(DH,65536,65536)
    return read(DH+8)
def step():
    image=(OUT/'keil.bin').read_bytes()
    check(block(0,len(image))==image,'image differs from Keil build')
    symbols=(OUT/'keil.map').read_text(errors='replace')
    addr=int(re.search(r'(?m)^ +GPIO_WritePin +0x([a-fA-F0-9]+) +Thumb Code',symbols)[1],16)&~1
    check(image[addr:addr+2]==bytes.fromhex('012a'),'expected CMP r2,#1')
    fp=read(FP)
    check(fp&1==0 and (fp>>4)&15 and not read(FP+8)&1 and read(DH)&0x20001==0,'debugger busy')
    comp=read(FP+8)
    try:
        write(DH,KEY|1)
        write(FP+8,addr&~3|1|(2 if addr&2 else 1)<<30)
        write(FP,3)
        until(DH,0x20000,0x20000)
        write(FP,2)
        pc=getreg(15)
        print('breakpoint',hex(pc),'R0,R1,R2,SP,LR,xPSR',*[hex(getreg(i)) for i in [0,1,2,13,14,16]],flush=True)
        check(pc==addr,'wrong PC')
        write(DH,KEY|11)
        write(DH,KEY|13)
        until(DH,0x20000,0x20000)
        nxt=getreg(15)
        print('after step',hex(nxt),flush=True)
        check(nxt==addr+2,'unexpected step')
    finally:
        write(FP,2)
        write(FP+8,comp)
        if read(DH)&0x20000:write(DH,KEY|3)
        write(DH,KEY|1)
        write(DH,KEY)
        print('resumed',hex(read(DH)),hex(read(FP)))

def confirm():
    data=bytearray((OUT/'partial.bin').read_bytes())
    for i in range(0,len(data),512):
        # Confirm empty pages too before making a backup eligible for restore.
        for n in range(6):
            try:
                fresh=block(i,512)
                if data[i:i+512]==fresh:break
                print('rechecking',hex(i),flush=True)
                data[i:i+512]=fresh
            except TransferError:identify()
        else: raise RuntimeError('unstable backup')
    (OUT/('cw32-'+hashlib.sha256(data).hexdigest()[:12]+'.bin')).write_bytes(data)
    (OUT/'partial.bin').write_bytes(data)
    print('confirmed',hashlib.sha256(data).hexdigest(),'tail used',sum(x!=255 for x in data[6420:]))

BASE=0x20000800
BUF=BASE+0x400
STOP=BASE+0x300
def loadram(addr,b):
    check(BASE<=addr and addr+len(b)<=BUF+512 and len(b)%4==0,'RAM range')
    for i in range(0,len(b),64):
        part=b[i:i+64]
        tx((5,addr+i),*((13,x[0]) for x in struct.iter_unpack('<I',part)),(14,0))
    verify_range(addr,b)
def reg(r,value):
    tx((5,DH+8),(13,value),(5,DH+4),(13,65536+r),(14,0))
    until(DH,65536,65536)
def call(off,*args):
    check(off in [9,0xb9,0x171,0x1d9],'unsupported FLM function')
    values=[*enumerate(args),(9,BASE+0x254),(13,0x20001f00),(14,STOP+1),(16,0x1000000),(15,BASE+off-1)]
    # Batch DCRSR commands, check register readiness and read arguments back.
    ops=[]
    for r,value in values:
        ops.extend([(5,DH+8),(13,value),(5,DH+4),(13,65536+r),(5,DH),(15,0)])
    check(all(flag&65536 for flag in tx(*ops)),'register not ready')
    ops=[]
    for r,value in values:
        ops.extend([(5,DH+4),(13,r),(5,DH),(15,0),(5,DH+8),(15,0)])
    actual=tx(*ops)
    for (r,value),flag,v in zip(values,actual[::2],actual[1::2]):
        check(flag&65536 and (v==value if r!=16 else v&0x1000000),'FLM register verification failed')
    write(DH,KEY|9)
    until(DH,0x20000,0x20000,4)
    pc=getreg(15)
    result=getreg(0)
    print('FLM',hex(off),hex(pc),hex(result),flush=True)
    check(pc in [STOP,STOP+2] and result==0,'FLM failure')
def restart():
    write(DH,KEY|3)
    tx((5,0xe000ed0c),(13,0x05fa0004))
    time.sleep(.5)
    write(DH,KEY)
    print('restart DHCSR',hex(read(DH)))
def verify_range(address,expected,repeats=1):
    # Retry reads only. Never repeat an erase or programming command.
    for offset in range(0,len(expected),512):
        addr=address+offset
        want=expected[offset:offset+512]
        matched=0
        for attempt in range(5):
            try:
                data=block(addr,len(want))
            except TransferError:
                identify()
                data=None
            if data==want:
                matched+=1
                if matched>=repeats:break
            else:
                print('SWD read retry',hex(addr),attempt+1,flush=True)
                matched=0
        else:raise RuntimeError(f'校验失败 @{addr:#x}，请检查接线和备份')

def flash(mode):
    flm=Path('D:/Backup/STM32packs/WHXY/CW32F030_DFP/1.0.5/Flash/FlashCW32F030.FLM').read_bytes()
    check(hashlib.sha256(flm).hexdigest()=='66277efe431af0184a0c5fb3ac44239235b94d0af0b47c5ec60d21e468c06b31','unexpected FLM')
    image=(OUT/'keil.bin').read_bytes()
    check(512<=len(image)<=65536 and 0x20000000<num(image[:4])<=0x20002000 and num(image[4:8])&1 and num(image[4:8])<len(image),'bad image')
    if mode=='download' and not (OUT/'partial.bin').exists():
        verify_range(0,image)
        print('Keil image verified, no changed pages')
        return
    check((OUT/'partial.bin').exists(),'请先备份 CW32')
    old=(OUT/'partial.bin').read_bytes()
    check(len(old)==65536 and (OUT/('cw32-'+hashlib.sha256(old).hexdigest()[:12]+'.bin')).read_bytes()==old,'need backup')
    blank=b'\xff'*512
    if mode=='trial':
        check(old.startswith(image) and old[0x4000:0x4200]==blank and len(image)<0x4000,'no free test page')
        pages=[(0x4000,image[:512])]
    else:
        pages=[(a,(image[a:a+512]+old[a+len(image[a:a+512]):a+512])) for a in range(0,len(image),512) if image[a:a+512]!=old[a:a+len(image[a:a+512])]]
        pages.reverse()
    if mode=='download' and pages and block(0,128)==image[:128]:
        try:verify_range(0,image)
        except RuntimeError:pass
        else:
            print('Keil image verified, no changed pages')
            return
    verify_range(0,old[:len(image)])
    if not pages:
        print('Keil image verified, no changed pages');return
    for a,_ in pages:verify_range(a,old[a:a+512],2)
    check(read(DH)&0x20001==0,'target busy')
    pending=OUT/'write-pending.json'
    check(not pending.exists(),'Previous programming incomplete; check write-pending.json')
    write(DH,KEY|3)
    try:
        until(DH,0x20000,0x20000)
        check(getreg(16)&511==0,'retry outside interrupt')
        write(DH,KEY|11)
        loadram(BASE,flm[52:684])
        loadram(STOP,word(0xe7febe00))
        def erase(a):
            call(9,0,8000000,1)
            call(0x171,a)
            call(0xb9,1)
            verify_range(a,blank)
        print('write plan',len(pages),'pages',flush=True)
        for a,b in pages:
            print('page',hex(a),flush=True)
            loadram(BUF,b)
            pending.write_text(json.dumps(dict(address=a,image=hashlib.sha256(image).hexdigest(),backup=hashlib.sha256(old).hexdigest())))
            if old[a:a+512]!=blank:erase(a)
            call(9,0,8000000,2)
            call(0x1d9,a,512,BUF)
            call(0xb9,2)
            verify_range(a,b)
            print('page verified',hex(a),flush=True)
            if mode=='trial':
                erase(a)
                print('blank restored',flush=True)
        verify_range(0,image)
        pending.unlink(missing_ok=True)
    finally:
        if not pending.exists():restart()
        else: print('Programming interrupted. Leave power connected for recovery.',flush=True)
    verify_range(0,image)
    if mode=='download':
        refreshed=image+old[len(image):]
        (OUT/('cw32-'+hashlib.sha256(refreshed).hexdigest()[:12]+'.bin')).write_bytes(refreshed)
        (OUT/'partial.bin').write_bytes(refreshed)
    print('verified',len(image))

def main():
    global s
    h=http.client.HTTPConnection(HOST,timeout=4)
    h.request('GET','/api/status')
    j=json.load(h.getresponse());h.close()
    check(j['project']=='nexlink' and j['usbmode']=='off' and j['elf'].startswith('6675b8dfdcdd'),'wrong probe')
    with socket.create_connection((HOST,5555),timeout=5) as s:
        s.setsockopt(socket.IPPROTO_TCP,socket.TCP_NODELAY,1)
        sig=identify()
        check(sig.startswith(b"CW32F030C8T6-LQFP48") and num(sig[24:28])==65536,"unexpected device")
        if "registers" in sys.argv:
            check(not read(DH)&0x20001,"target busy")
            try:
                write(DH,KEY|3)
                until(DH,0x20000,0x20000)
                regs={name:hex(getreg(i)) for i,name in enumerate([f"R{x}" for x in range(13)]+["SP","LR","PC","xPSR"])}
                print(regs)
                (OUT/"registers.json").write_text(json.dumps(regs,indent=2))
            finally:
                write(DH,KEY|1)
                write(DH,KEY)
                check(not read(DH)&0x20000,"not resumed")
        if "trial" in sys.argv: flash("trial")
        if "download" in sys.argv: flash("download")
        if "confirm" in sys.argv: confirm()
        if "step" in sys.argv: step()
        if "backup" in sys.argv:
            backup()
            confirm()
        s.sendall(b'\x03')
if __name__=='__main__':main()
