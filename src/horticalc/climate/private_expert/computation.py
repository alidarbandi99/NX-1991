from math import isfinite

def number(x):
    if isinstance(x,bool) or not isinstance(x,(int,float)) or not isfinite(x):
        raise ValueError('finite numeric input required')
    return float(x)

def ratio(a,b):
    a,b=number(a),number(b)
    return None if b==0 else a/b
