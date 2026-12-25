from .computation import number

def shoulder(x,a,b,right=True):
    x,a,b=map(number,(x,a,b))
    if b<=a: raise ValueError('invalid bounds')
    v=max(0.,min(1.,(x-a)/(b-a)))
    return v if right else 1-v

def trapezoid(x,a,b,c,d):
    if not a<b<=c<d: raise ValueError('invalid bounds')
    return min(shoulder(x,a,b),shoulder(x,c,d,False))

def triangle(x,a,b,c):
    return trapezoid(x,a,b,b,c)

def conjunction(*values): return min(values)
def disjunction(*values): return max(values)
def negation(value): return 1-value
