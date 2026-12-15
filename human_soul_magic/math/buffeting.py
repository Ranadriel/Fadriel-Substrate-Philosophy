"""Unit mass, synthetic velocity kicks. All times in seconds."""
import csv
from math import cos, exp, pi, sin


def drift(state, dt, hz, decay):
    """Exact unforced flow for x'' + 2b x' + (w²+b²)x = 0."""
    x, v = state
    w, b = 2*pi*hz, decay
    c, s, r = cos(w*dt), sin(w*dt)/w, exp(-b*dt)
    return (r*((c+b*s)*x+s*v), r*(c*v-s*(b*v+(w*w+b*b)*x)))


def trace(events, hz=2, decay=1, reset=False):
    state = (0., 0.)
    last = 0.
    for t, kick in events:
        if t < last:
            raise ValueError('Times must be nondecreasing')
        x, v = (0., 0.) if reset else drift(state, t-last, hz, decay)
        state = (x, v+kick)
        last = t
        yield t, kick, x, v, state[1], v*kick+kick*kick/2


def bars(ratio, variant):
    # README A then B; final probe replaces B's first t for omission control.
    a = ratio/(ratio+3)
    times = [0, 2*a/3, a, a+(1-a)/3]
    events = []
    for bar in range(8):
        first = 1 if bar % 2 == 0 else .4
        if bar == 7:
            first = dict(weak=.4, omit=0, strong=1)[variant]
        events.extend((bar+t, j) for t, j in zip(times, [first,.4,1,.4]))
    return events


def cases():
    for ms in (125,250,505,1010):
        yield f'pair_{ms}', [(0,1),(ms/1000,1)]
    for a in (3,4,5):
        for variant in ('weak','omit','strong'):
            yield f'AB_{a}_3_{variant}', bars(a,variant)


if __name__ == '__main__':
    with open('math/events.csv','w') as out:
        rows = csv.writer(out, lineterminator='\n')
        rows.writerow(['case','mode','damped_Hz','decay_per_s','t_s','J',
                       'x_before','v_before','v_after','energy_change'])
        for name, events in cases():
            for hz in (1,2,3):
                for decay in (1,4):
                    for reset in (False, True):
                        for row in trace(events,hz,decay,reset):
                            rows.writerow([name,'reset' if reset else 'carry',hz,decay,
                                           *(round(value,9) for value in row)])
