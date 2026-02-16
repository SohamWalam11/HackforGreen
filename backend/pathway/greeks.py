import numpy as np
from scipy.stats import norm

def delta(S, K=450, T=0.25, r=0.05, sigma=0.2):
    d1 = (np.log(S/K)+(r+0.5*sigma**2)*T)/(sigma*np.sqrt(T))
    return norm.cdf(d1)

def gamma(S, K=450, T=0.25, r=0.05, sigma=0.2):
    d1 = (np.log(S/K)+(r+0.5*sigma**2)*T)/(sigma*np.sqrt(T))
    return norm.pdf(d1)/(S*sigma*np.sqrt(T))
