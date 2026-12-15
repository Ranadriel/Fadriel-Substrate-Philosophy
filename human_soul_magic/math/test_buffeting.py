import unittest
from math import exp, pi
from buffeting import bars, cases, drift, trace


class TestResponse(unittest.TestCase):
    def test_phase(self):
        for t, sign in [(.25,-1),(.5,1)]:
            x,v = drift((0,1),t,2,1)
            self.assertAlmostEqual(x,0)
            self.assertAlmostEqual(v,sign*exp(-t))

    def test_flow(self):
        a = drift(drift((1,2),.14,3,4),.21,3,4)
        for x,y in zip(a,drift((1,2),.35,3,4)):
            self.assertAlmostEqual(x,y)

    def test_energy(self):
        for _, events in cases():
            last = 0
            for _,j,x,v,u,de in trace(events):
                potential = ((4*pi)**2+1)*x*x/2
                self.assertLessEqual(potential+v*v/2,last+1e-10)
                self.assertAlmostEqual(de,(u*u-v*v)/2)
                last = potential+u*u/2

    def test_omission(self):
        events = bars(5,'omit')
        probe = list(trace(events))[28]
        self.assertEqual(probe[0:2],(7,0))
        self.assertNotEqual(probe[3],0)
        self.assertEqual(probe[3],probe[4])
        self.assertEqual(probe[5],0)
        self.assertEqual(list(trace(events,reset=True))[28][2:],(0,0,0,0))
        without = events[:28]+events[29:]
        self.assertAlmostEqual(list(trace(events))[-1][4],list(trace(without))[-1][4])

    def test_order(self):
        with self.assertRaises(ValueError):
            list(trace([(1,1),(0,1)]))
