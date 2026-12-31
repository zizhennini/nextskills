import unittest
from source_debug import evaluate

class Expressions(unittest.TestCase):
    def test_integer_watch(self):
        env={'cycle':19,'scaled':16,'R0':255}
        for expr,expected in [('scaled == (cycle & 7) * 3 + 7',1),('R0 >> 4',15),
                              ('-7 / 3',-2),('-7 % 3',-1),('~0',-1)]:
            self.assertEqual(evaluate(expr,env.__getitem__),expected)

    def test_members(self):
        env={'gpio.Pins':8192,'*probe':7}
        self.assertEqual(evaluate('gpio.Pins >> 13',env.__getitem__),1)
        self.assertEqual(evaluate('*probe',env.__getitem__),7)
        self.assertEqual(evaluate('gpio->Pins',env.__getitem__),8192)

    def test_complex(self):
        env={'samples[2]':12,'flags.bias':-3,'flags.mode':5,'*probe':16,'i':1}
        for text,want in [('samples[i+1] + flags.bias',9),('flags.mode==5 && *probe==16 ? 0x10u : 0',16),
                          ('1 || bad[9]',1),('0 && 1/0',0),('1 ? 3 : 1/0',3),('!0',1),
                          ('1 | 2 == 3',1),('1+2*3<<1',14)]:
            self.assertEqual(evaluate(text,env.__getitem__),want)
        from source_debug import extract_bits
        self.assertEqual(extract_bits(0x1ed,3,5,True),-3)
        self.assertEqual(extract_bits(0x1ed,0,3,False),5)

    def test_reject(self):
        for expr in ['f()', 'a.b', 'a[0]', 'a=2','a++','a[-1]','x[','@','1 ? 2','3 + 2)', '1<<99999', '2**99', '0/0','0'*101]:
            with self.assertRaises((SyntaxError,KeyError,ValueError,ZeroDivisionError)):
                evaluate(expr,{}.__getitem__)

if __name__=='__main__':unittest.main()
