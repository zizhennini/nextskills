import unittest
from source_debug import evaluate

class Expressions(unittest.TestCase):
    def test_integer_watch(self):
        env={'cycle':19,'scaled':16,'R0':255}
        for expr,expected in [('scaled == (cycle & 7) * 3 + 7',1),('R0 >> 4',15),
                              ('-7 / 3',-2),('-7 % 3',-1),('~0',-1)]:
            self.assertEqual(evaluate(expr,env.__getitem__),expected)

    def test_reject(self):
        for expr in ['f()', 'a.b', 'a[0]', 'a=2', '1<<99999', '2**99', '0/0','0'*101]:
            with self.assertRaises((SyntaxError,KeyError,ValueError,ZeroDivisionError)):
                evaluate(expr,{}.__getitem__)

if __name__=='__main__':unittest.main()
