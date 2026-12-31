"""Measure verified read throughput without halting or programming."""
import socket,time,http.client,json,statistics
import cw32 as hw
h=http.client.HTTPConnection(hw.HOST,timeout=5)
h.request('GET','/api/status')
status=json.load(h.getresponse())
assert status['project']=='nexlink' and status['usbmode']=='off' and status['elf']==hw.FAST_ELF
h.close()
image=(hw.OUT/'keil.bin').read_bytes()
with socket.create_connection((hw.HOST,5555),timeout=6) as hw.s:
    hw.s.setsockopt(socket.IPPROTO_TCP,socket.TCP_NODELAY,1)
    assert hw.identify().startswith(b'CW32F030C8T6')
    for hz in (100000,250000,500000):
        print('testing',hz,flush=True)
        hw.set_clock(hz)
        samples=[]
        for _ in range(5):
            start=time.monotonic()
            hw.verify_range(0,image)
            samples.append(time.monotonic()-start)
        print(hz,'Hz',len(image),'bytes x5 verified, median seconds',round(statistics.median(samples),3),flush=True)
