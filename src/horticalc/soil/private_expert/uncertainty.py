from .computation import number

def interval(value,error):
    if value is None or error is None: return None
    value,error=number(value),number(error)
    if error<0: raise ValueError('negative uncertainty')
    return value-error,value+error

def divide(a,b):
    if a is None or b is None or b[0]<=0<=b[1]: return None
    v=[x/y for x in a for y in b]; return min(v),max(v)

def classify(bounds,threshold):
    if bounds is None: return 'unknown'
    return 'above' if bounds[0]>threshold else 'below' if bounds[1]<threshold else 'overlap'
