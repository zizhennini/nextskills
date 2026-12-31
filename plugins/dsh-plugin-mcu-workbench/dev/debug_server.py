"""Loopback-only NexLink lab. One serialized target session per process."""
import ipaddress
from source_debug import frame,evaluate
import contextlib,io,json,os,re,socket,subprocess,time,http.client,traceback
from http.server import ThreadingHTTPServer,BaseHTTPRequestHandler
from threading import Lock
gate=Lock()
from pathlib import Path
from elftools.elf.elffile import ELFFile
import cw32 as hw
from cw32 import ROOT,OUT,check,read,write,block,DH,FP,KEY,until,getreg
PORT=17321
ORIGIN=f'http://127.0.0.1:{PORT}'
names=[f'R{i}' for i in range(13)]+['SP','LR','PC','xPSR']

def registers():
    # Fetch the full register file in one CMSIS-DAP transfer.
    values={}
    for start in range(0,len(names),17):
        ops=[]
        for r in range(start,min(start+17,len(names))):
            ops.extend([(5,DH+4),(13,r),(5,DH),(15,0),(5,DH+8),(15,0)])
        # Re-read a register snapshot only. No program execution commands here.
        try:raw=hw.tx(*ops)
        except hw.TransferError:
            hw.identify()
            check(read(DH)&0x20000,'暂停状态丢失')
            raw=hw.tx(*ops)
        for i in range(0,len(raw),2):
            reg=start+i//2
            values[names[reg]]=raw[i+1] if raw[i]&65536 else getreg(reg)
    check(values['PC']==getreg(15),'PC 复核失败')
    return values

def metadata(root):
    path=root/'workbench.json'
    if path.exists():return json.loads(path.read_text('utf8'))
    return dict(project='Project/MDK/Project.uvprojx',target='Project',device='CW32F030C8',files=[],groups=[],axf='Project/MDK/Objects/Project.axf')
def sources():
    root=Path((OUT/'keil-build.txt').read_text().strip()).resolve()
    check(root.parent==ROOT/'.local' and root.name.startswith('cw32-build-'),'Invalid build path')
    image=(root/'image.bin').read_bytes()
    check(image==(OUT/'keil.bin').read_bytes(),'请重新编译 Keil 工程')
    files={}
    lines={}
    meta=metadata(root)
    folder=(root/meta['project']).parent
    with (root/meta['axf']).open('rb') as f:
        elf=ELFFile(f)
        debug=elf.get_dwarf_info()
        for cu in debug.iter_CUs():
            lp=debug.line_program_for_CU(cu)
            if not lp:continue
            last=None
            for entry in lp.get_entries():
                st=entry.state
                if not st:continue
                if last:
                    start,key,line=last
                    for addr in range(start,min(st.address,len(image)),2):lines[addr]=(key,line)
                last=None
                if st.end_sequence or not st.line or not 0<st.address<len(image) or st.address%2:continue
                path=lp['file_entry'][st.file-1].name.decode(errors='replace').replace('\\','/')
                src=(folder/path).resolve()
                if root not in src.parents or src.suffix.lower() not in ['.c','.h','.s'] or not src.is_file():continue
                key=src.relative_to(root).as_posix()
                if key not in files:
                    raw=src.read_bytes()
                    try:text=raw.decode('utf-8-sig')
                    except UnicodeError:text=raw.decode('gb18030',errors='replace')
                    files[key]={'text':text,'rows':{}}
                last=(st.address,key,st.line)
                files[key]['rows'].setdefault(st.line,st.address)
    syms={}
    for name,address,size in re.findall(r'(?m)^ +(\w+) +(0x\w+) +Data +([124]) +',(OUT/'keil.map').read_text(errors='replace')):
        a=int(address,16)
        if 0x20000000<=a<0x20002000:syms[name]=[a,int(size)]
    check(files,'AXF 缺少源码行号')
    return dict(project=meta,lines=lines,files=files,variables=syms,size=len(image),host=hw.HOST,sha=hw.hashlib.sha256(image).hexdigest())

def command(args):
    p=subprocess.run(args,cwd=ROOT,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,timeout=160,
        creationflags=subprocess.CREATE_NO_WINDOW)
    log=p.stdout.decode('utf8','replace')[-1800:]
    print(log)
    check(not p.returncode,log)

class Session:
    def __init__(self):
        self.sock=None
        self.held=False
        self.verified=False
        self.last=time.monotonic()
        self.owner=None
        self.model=None
    def connect(self):
        if self.sock:return
        h=http.client.HTTPConnection(hw.HOST,timeout=4)
        try:
            h.request('GET','/api/status')
            status=json.load(h.getresponse())
        finally:h.close()
        check(status['project']=='nexlink' and status['usbmode']=='off' and status['elf'] in hw.SUPPORTED,'NexLink 固件或 USB 模式不匹配')
        self.sock=hw.s=socket.create_connection((hw.HOST,5555),timeout=6)
        self.sock.setsockopt(socket.IPPROTO_TCP,socket.TCP_NODELAY,1)
        if status['elf'] in hw.CLOCK_ELFS:
            rate=int(getattr(self,'speed',250000))
            hw.set_clock(rate)
            print('SWD nominal',rate,'Hz')
        else:print('当前固件固定为 100 kHz，升级后支持切换')
        sig=hw.identify()
        check(sig.startswith(b'CW32F030C8T6-LQFP48') and hw.num(sig[24:28])==65536 and hw.num(sig[28:])==8192,'目标芯片不匹配')
        check(not read(DH)&0x20001 and not read(FP)&1,'目标已被其他调试器占用')
        self.verified=False
    def resume(self):
        if self.held:
            write(DH,KEY|3)
            write(DH,KEY|1)
            write(DH,KEY)
            check(not read(DH)&0x20000,'目标未恢复')
            self.held=False
    def close(self):
        self.resume()
        if self.sock:self.sock.close()
        self.sock=None
        self.owner=None
        self.verified=False
    def verify(self):
        if self.verified:return
        im=(OUT/'keil.bin').read_bytes()
        check(self.model['sha']==hw.hashlib.sha256(im).hexdigest(),'请重新载入构建')
        for a in range(0,len(im),512):
            part=im[a:a+512]
            for retry in range(3):
                try:
                    if block(a,len(part))==part:break
                except hw.TransferError:hw.identify()
            else:raise ValueError(f'固件与源码不匹配或读取不稳定 @ {a:#x}')
        self.verified=True
    def step(self):
        check(self.held and read(DH)&0x20000,'请先暂停')
        # Poll the stop flag before clearing MASKINTS. Never retry STEP.
        flag=hw.tx((5,DH),(13,KEY|11),(5,DH),(13,KEY|13),(5,DH),(15,0))[0]
        if not flag&0x20000:until(DH,0x20000,0x20000)
        ready,pc=hw.tx((5,DH),(13,KEY|3),(5,DH+4),(13,15),(5,DH),(15,0),(5,DH+8),(15,0))
        return pc if ready&65536 else getreg(15)
    def frame(self,regs,reader=read,info=None):
        root=Path((OUT/'keil-build.txt').read_text().strip()).resolve()
        check(root.parent==ROOT/'.local' and (root/'image.bin').read_bytes()==(OUT/'keil.bin').read_bytes(),'请重新编译')
        return frame(root/metadata(root)['axf'],regs,reader,info)
    def source_step(self,mode):
        check(self.held,'请先暂停')
        self.verify()
        image=(OUT/'keil.bin').read_bytes()
        lines=self.model['lines']
        pc=getreg(15)
        origin=lines.get(pc)
        if mode=='out':
            _,ra=self.frame(registers())
            check(ra and ra&1 and (ra-1) in lines,'无法定位调用者')
            self.runto([ra-1],True)
            return
        for _ in range(64):
            check(0<=pc<len(image)-1,'超出镜像')
            h=int.from_bytes(image[pc:pc+2],'little')
            h2=int.from_bytes(image[pc+2:pc+4],'little')
            size=4 if h&0xf800==0xf000 and h2&0xd000==0xd000 else 2 if h&0xff87==0x4780 else 0
            if mode=='over' and size:
                self.runto([pc+size],True)
                pc=getreg(15)
            else:pc=self.step()
            if lines.get(pc)!=origin or origin is None:return
        print('达到 64 条指令上限，已暂停')
    def runto(self,points,internal=False):
        valid={a for f in self.model['files'].values() for a in f['rows'].values()}
        if internal:valid=self.model['lines']
        check(0<len(points)<=4 and all(type(p)==int and p in valid for p in points),'请在有地址的行设置 1–4 个断点')
        self.verify()
        if self.held and getreg(15) in points:self.step()
        slots=[FP+8+i*4 for i in range(len(points))]
        saved=[read(a) for a in slots]
        check(not read(FP)&1 and all(not v&1 for v in saved),'比较器已占用')
        self.held=True
        try:
            write(DH,KEY|3)
            until(DH,0x20000,0x20000)
            for a,p in zip(slots,points):
                write(a,(p&~3)|1|((2 if p&2 else 1)<<30))
            write(FP,3)
            write(DH,KEY|1)
            until(DH,0x20000,0x20000,6)
            check(getreg(15) in points,'未命中所选断点')
        finally:
            write(FP,2)
            for a,v in zip(slots,saved):write(a,v)
    def snapshot(self,q):
        addr=int(q.get('addr','0x20000000'),0)
        check(addr%4==0 and (0<=addr<=65536-64 or 0x20000000<=addr<=0x20002000-64),'内存窗口需 4 字节对齐，限用户 Flash 或 SRAM 内的 64 字节')
        def sample(a,n):
            try:return block(a,n)
            except hw.TransferError:
                hw.identify()
                return block(a,n)
        out={'address':addr,'bytes':list(sample(addr,64)),'watch':{}}
        if self.held:
            check(read(DH)&0x20000,'暂停状态丢失')
            out['registers']=registers()
        if not self.verified:return out
        words={addr+i:hw.num(bytes(out['bytes'][i:i+4])) for i in range(0,64,4)}
        def cached(a):
            if a not in words:words[a]=read(a)
            return words[a]
        if self.held:
            sp=out['registers']['SP']
            if 0x20000000<=sp<0x20002000 and sp%4==0:
                raw=sample(sp,min(96,0x20002000-sp))
                words.update({sp+i:hw.num(raw[i:i+4]) for i in range(0,len(raw),4)})
            local,_=self.frame(out['registers'],cached,out)
            out['locals']=local
            env={**out['registers'],**local}
            def lookup(n):
                if n not in env:
                    a,w=self.model['variables'][n]
                    env[n]=(cached(a&~3)>>((a%4)*8))&((1<<(8*w))-1)
                if env[n] is None:raise ValueError()
                return env[n]
            out['results']={}
            for expr in q.get('expressions',[])[:8]:
                try:out['results'][expr]=evaluate(expr,lookup)
                except (ArithmeticError,KeyError,SyntaxError,TypeError,ValueError):out['results'][expr]=None
        for n in q.get('watch',[])[:12]:
            if n not in self.model['variables']:continue
            a,w=self.model['variables'][n]
            out['watch'][n]=(cached(a&~3)>>((a%4)*8))&((1<<(8*w))-1)
        return out
    def handle(self,q):
        op=q['op']
        who=q['client']
        check(isinstance(who,str) and 0<len(who)<80,'invalid client')
        if op=='load':
            if not self.model:
                if not (OUT/'keil-build.txt').is_file():
                    return {'error':'请先点击 Keil 编译来载入源码'}
                self.model=sources()
            return {'model':self.model}
        check(self.owner in (None,who),'另一窗口正在调试，请先断开')
        self.last=time.monotonic()
        if op=='close':
            self.close()
            return {}
        if op=='ping':
            if self.sock:read(DH)
            return {}
        if op=='build' or op=='download':
            check(not self.held,'请先继续运行')
            report('Keil 编译')
            command(['pwsh','-NoProfile','-File','dev/cw32.ps1','build'])
            self.model=sources()
            self.verified=False
            if op=='build':return {'model':self.model}
        check(self.model,'请先编译工程')
        ip=ipaddress.IPv4Address(q.get('ip',''))
        check(any(ip in ipaddress.ip_network(n) for n in ['10.0.0.0/8','172.16.0.0/12','192.168.0.0/16']),'请输入局域网 IPv4 地址')
        if self.sock:check(str(ip)==hw.HOST,'更换地址前请断开')
        hw.HOST=str(ip)
        os.environ['NEXLINK_IP']=hw.HOST
        if not self.sock:self.speed=q.get('speed',250000)
        self.owner=who
        self.connect()
        if op=='uart':
            check(not self.held,'请先继续运行')
            command(['node','dev/cw32-uart.mjs','--echo'])
            return {}
        if op in ('trial','download','backup'):
            check(not self.held,'请先继续运行')
            self.verified=False
            if op=='backup':hw.backup();hw.confirm()
            else:
                report('校验目标与备份')
                hw.flash(op)
                report('复读目标镜像')
                self.verify()
                report('下载完成',1,1)
            return {'model':self.model}
        if op in ('pause','snapshot','break','step','read'):self.verify()
        if op=='pause' or (op=='snapshot' and not self.held):
            self.held=True
            write(DH,KEY|3)
            until(DH,0x20000,0x20000)
        elif op=='break':self.runto(q['points'])
        elif op=='resume':self.resume()
        elif op=='step':self.step()
        elif op in ('into','over','out'):self.source_step(op)
        elif op not in ('connect','read','snapshot'):raise ValueError('未知动作')
        out=self.snapshot(q)
        if op=='snapshot':self.resume()
        return out

progress={}
def report(stage,done=0,total=0):
    global progress
    progress=dict(stage=stage,done=done,total=total)
hw.progress=report
session=Session()
class Local(ThreadingHTTPServer):
    def service_actions(self):
        if not gate.acquire(False):return
        try:self.expire()
        finally:gate.release()
    def expire(self):
        if session.owner and time.monotonic()-session.last>45:
            try:session.close()
            except Exception:traceback.print_exc()
class Handler(BaseHTTPRequestHandler):
    def reply(self,n,data,kind='application/json'):
        self.send_response(n)
        self.send_header('Content-Type',kind)
        self.send_header('Cache-Control','no-store')
        self.send_header('Content-Security-Policy',"frame-ancestors 'none'; object-src 'none'; base-uri 'none'")
        self.send_header('Content-Length',str(len(data)))
        self.end_headers()
        self.wfile.write(data)
    def do_GET(self):
        if self.headers.get('Host')!=ORIGIN[7:]:return self.send_error(403)
        if self.path=='/progress' and self.headers.get('X-MCU-Lab')=='1':
            return self.reply(200,json.dumps(progress).encode())
        if self.path=='/':return self.reply(200,(ROOT/'preview.html').read_bytes(),'text/html; charset=utf-8')
        if self.path=='/client.js':return self.reply(200,(ROOT/'client.js').read_bytes(),'text/javascript')
        self.send_error(404)
    def do_POST(self):
        if (self.path!='/debug' or self.headers.get('Host')!=ORIGIN[7:] or
            self.headers.get('Origin')!=ORIGIN or self.headers.get('X-MCU-Lab')!='1'):return self.send_error(403)
        size=int(self.headers.get('Content-Length',0))
        if not 0<size<=4096:return self.send_error(400)
        body=self.rfile.read(size)
        if not gate.acquire(False):return self.reply(409,b"{}")
        try:self.dispatch(body)
        finally:gate.release()
    def dispatch(self,body):
        log=io.StringIO()
        with contextlib.redirect_stdout(log):
            q={}
            try:
                q=json.loads(body)
                out=session.handle(q)
            except Exception as e:
                traceback.print_exc()
                out={'error':'连接超时，请检查板子供电、IP 和 WLAN' if isinstance(e,TimeoutError) else str(e)}
                if session.owner and isinstance(q,dict) and session.owner==q.get('client'):
                    try:session.close()
                    except Exception as cleanup:
                        out['error']+=f' · 无法确认恢复运行 {cleanup}'
        if isinstance(q,dict) and session.owner==q.get('client'):session.last=time.monotonic()
        out.update(log=log.getvalue()[-16000:],connected=bool(session.sock),held=session.held,verified=session.verified)
        self.reply(200,json.dumps(out).encode())
if __name__=='__main__':
    with Local(('127.0.0.1',PORT),Handler) as server:
        print(ORIGIN+'/#debug',flush=True)
        if '--open' in __import__('sys').argv:os.startfile(ORIGIN+'/#debug')
        try:server.serve_forever()
        finally:session.close()



